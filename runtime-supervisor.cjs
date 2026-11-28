const fs = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { fork } = require('node:child_process');

function supervise(root, entry = 'server.ts', execArgv = ['--import', 'tsx'], restartDelay = 2500) {
  const data = path.join(root, 'data');
  const lease = path.join(data, 'runtime-supervisor.json');
  const nonce = randomUUID();
  const stopFile = path.join(data, 'runtime-stop-' + nonce);
  fs.mkdirSync(data, { recursive: true });

  // Only PID liveness is checked. Stop and restart never signal a PID read from a file.
  const info = JSON.stringify({ pid: process.pid, nonce });
  try {
    fs.writeFileSync(lease, info, { flag: 'wx' });
  } catch (error) {
    if (error.code !== 'EEXIST') throw error;
    const old = JSON.parse(fs.readFileSync(lease, 'utf8'));
    if (!Number.isInteger(old.pid) || old.pid <= 0) throw new Error('Invalid OXINVO supervisor record');
    try {
      process.kill(old.pid, 0);
      return;
    } catch (checkError) {
      if (checkError.code !== 'ESRCH') throw checkError;
    }
    fs.unlinkSync(lease);
    fs.writeFileSync(lease, info, { flag: 'wx' });
  }

  const log = fs.openSync(path.join(data, 'runtime.log'), 'a');
  const note = (line) => fs.writeSync(log, new Date().toISOString() + ' ' + line + '\n');
  let child;
  let retry;
  let force;
  let stopping = false;
  const watcher = setInterval(() => {
    if (fs.existsSync(stopFile)) stop();
  }, 500);

  function finish() {
    clearInterval(watcher);
    clearTimeout(force);
    fs.rmSync(stopFile, { force: true });
    if (fs.existsSync(lease) && fs.readFileSync(lease, 'utf8') === info) fs.unlinkSync(lease);
    note('OXINVO supervisor stopped');
    fs.closeSync(log);
  }

  function startChild() {
    const options = { cwd: root, execArgv, env: { ...process.env, NODE_ENV: 'production' },
      windowsHide: true, stdio: ['ignore', log, log, 'ipc'] };
    child = fork(path.join(root, entry), ['--prod'], options);
    child.on('error', (error) => note('Backend process error: ' + error.code));
    child.once('exit', (code, signal) => {
      child = undefined;
      note('Backend process exited: ' + (signal ?? code));
      if (stopping) finish();
      else retry = setTimeout(startChild, restartDelay);
    });
    note('Backend child PID: ' + child.pid);
  }

  function stop() {
    if (stopping) return;
    stopping = true;
    clearTimeout(retry);
    if (!child) return finish();
    if (child.connected) child.send('oxinvo:shutdown', () => {});
    force = setTimeout(() => child?.kill(), 8000);
  }

  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);
  startChild();
}

module.exports = { supervise };
if (require.main === module) supervise(__dirname);
