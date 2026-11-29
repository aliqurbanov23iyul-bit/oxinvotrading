import assert from 'node:assert/strict';
import { test } from 'node:test';
import { apiFetch, checkBackendHealth } from '../src/lib/api';

test('frontend checks the live health endpoint without using a cached response', async (t) => {
  t.mock.method(globalThis, 'fetch', async (url: string, options: RequestInit) => {
    assert.equal(url, '/api/health');
    assert.equal(options.mode, 'same-origin');
    assert.equal(options.credentials, 'same-origin');
    assert.equal(options.cache, 'no-store');
    assert.equal(options.redirect, 'error');
    return Response.json({ status: 'online' });
  });
  assert.equal(await checkBackendHealth(), true);
});

test('health requires a successful JSON response that explicitly reports online', async (t) => {
  const fetch = t.mock.method(globalThis, 'fetch', async () => Response.json({ status: 'online' }, { status: 503 }));
  assert.equal(await checkBackendHealth(), false);
  fetch.mock.mockImplementation(async () => Response.json({ status: 'offline' }));
  assert.equal(await checkBackendHealth(), false);
  fetch.mock.mockImplementation(async () => new Response('<html>404</html>', {
    status: 404, headers: { 'content-type': 'text/html' },
  }));
  assert.equal(await checkBackendHealth(), false);
  fetch.mock.mockImplementation(async () => { throw new DOMException('Timed out', 'TimeoutError'); });
  assert.equal(await checkBackendHealth(), false);
});

test('frontend blocks absolute API URLs and paths that normalize outside /api/', async (t) => {
  const fetch = t.mock.method(globalThis, 'fetch', async () => Response.json({}));
  await assert.rejects(apiFetch('https://api.oxinvo.com/api/health'), /same-origin/);
  await assert.rejects(apiFetch('/api/../health'), /same-origin/);
  assert.equal(fetch.mock.callCount(), 0);
});

const originalWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
test.before(() => {
  Object.defineProperty(globalThis, 'window', {
    configurable: true, value: { location: { origin: 'https://oxinvo.com' } },
  });
});
test.after(() => {
  if (originalWindow) Object.defineProperty(globalThis, 'window', originalWindow);
  else Reflect.deleteProperty(globalThis, 'window');
});
