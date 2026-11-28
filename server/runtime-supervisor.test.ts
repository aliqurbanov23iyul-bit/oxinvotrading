import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { test } from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';

test('the supervisor restarts a crashed child and stops its replacement on request', async () => {
  const root = mkdtempSync(path.join(os.tmpdir(), 'oxinvo-supervisor-'));
  const data = path.join(root, 'data');
  writeFileSync(path.join(root, 'fixture.cjs'), `
    const fs = require('node:fs');
    if (!fs.existsSync('crashed')) {
      fs.writeFileSync('crashed', '');
      process.exit(42);
    }
    console.log('replacement ready');
    process.on('disconnect', () => process.exit(0));
    process.on('message', (message) => {
      if (message === 'oxinvo:shutdown') process.exit(0);
    });
  `);
  const child = spawn(process.execPath, ['-e',
    "require('./runtime-supervisor.cjs').supervise(process.argv[1], 'fixture.cjs', [], 100)", root], {
    stdio: 'ignore', windowsHide: true,
  });
  const exited = once(child, 'exit');
  try {
    let log = '';
    for (let i = 0; i < 70; i++) {
      try { log = readFileSync(path.join(data, 'runtime.log'), 'utf8'); } catch {}
      if (log.includes('replacement ready')) break;
      await delay(100);
    }
    assert.match(log, /Backend process exited: 42/);
    assert.match(log, /replacement ready/);
    const lease = JSON.parse(readFileSync(path.join(data, 'runtime-supervisor.json'), 'utf8'));
    writeFileSync(path.join(data, 'runtime-stop-' + lease.nonce), '');
    const result = await Promise.race([exited, delay(10_000, null, { ref: false })]);
    assert.deepEqual(result, [0, null], readFileSync(path.join(data, 'runtime.log'), 'utf8'));
    assert.match(readFileSync(path.join(data, 'runtime.log'), 'utf8'), /OXINVO supervisor stopped/);
  } finally {
    if (child.exitCode === null && child.signalCode === null) {
      child.kill();
      await exited;
    }
    rmSync(root, { recursive: true, force: true });
  }
});
