import assert from 'node:assert/strict';
import { test } from 'node:test';
import proxy from '../api/proxy';

test('proxy forwards configured HTTPS API requests and preserves host-only cookies', async (t) => {
  process.env.API_UPSTREAM_URL = 'https://api.oxinvo.com';
  t.mock.method(globalThis, 'fetch', async (url: URL, init: RequestInit) => {
    assert.equal(url.href, 'https://api.oxinvo.com/api/auth/login?from=test');
    const headers = new Headers(init.headers);
    assert.equal(headers.get('origin'), 'https://oxinvo.com');
    assert.equal(headers.get('x-requested-with'), 'OXINVO');
    assert.equal(headers.get('x-forwarded-for'), null);
    assert.equal(new TextDecoder().decode(init.body as ArrayBuffer), '{}');
    return Response.json({ username: 'fixture' }, { headers: {
      'set-cookie': '__Host-oxinvo_session=fixture; Path=/; HttpOnly; Secure; SameSite=Strict',
    } });
  });
  const response = await proxy.fetch(new Request('https://oxinvo.com/api/proxy?__oxinvo_path=auth%2Flogin&from=test', {
    method: 'POST', headers: { origin: 'https://oxinvo.com', 'content-type': 'application/json',
      'x-requested-with': 'OXINVO', 'x-forwarded-for': '192.0.2.1' }, body: '{}',
  }));
  assert.equal(response.status, 200);
  assert.match(response.headers.getSetCookie()[0], /HttpOnly; Secure; SameSite=Strict/);
  assert.equal(response.headers.get('cache-control'), 'no-store');
});

test('proxy rejects a rewritten path outside the API prefix', async (t) => {
  process.env.API_UPSTREAM_URL = 'https://api.oxinvo.com';
  const upstreamFetch = t.mock.method(globalThis, 'fetch', async () => Response.json({}));
  const response = await proxy.fetch(new Request('https://oxinvo.com/api/proxy?__oxinvo_path=..%2Felsewhere'));
  assert.equal(response.status, 404);
  assert.equal(upstreamFetch.mock.callCount(), 0);
});

test('proxy returns HTTP 503 when the origin is invalid or the tunnel fails', async (t) => {
  const upstreamFetch = t.mock.method(globalThis, 'fetch', async () => {
    throw new Error('fixture upstream unavailable');
  });
  process.env.API_UPSTREAM_URL = 'http://api.oxinvo.com';
  const request = () => new Request('https://oxinvo.com/api/health');
  assert.equal((await proxy.fetch(request())).status, 503);
  assert.equal(upstreamFetch.mock.callCount(), 0);
  process.env.API_UPSTREAM_URL = 'https://api.oxinvo.com';
  const response = await proxy.fetch(request());
  assert.equal(upstreamFetch.mock.callCount(), 1);
  assert.equal(response.status, 503);
  assert.deepEqual(await response.json(), { status: 'offline', error: 'Backend Offline' });
});
