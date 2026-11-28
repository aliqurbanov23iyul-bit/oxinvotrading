import assert from 'node:assert/strict';
import { IncomingMessage, ServerResponse } from 'node:http';
import { Duplex } from 'node:stream';
import { mkdtempSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';

const runtimeDir = mkdtempSync(path.join(os.tmpdir(), 'oxinvo-runtime-'));
process.env.OXINVO_DATA_DIR = runtimeDir;

const { hashPassword } = await import('./auth');
const { db, initDatabase, DB_PATH } = await import('./db');
const { telegramService } = await import('./telegramService');
const { newsService } = await import('./newsService');
const { openPaperTrade, closePaperTrade, getPaperSummary } = await import('./paperTrading');

initDatabase();

test('cookie authorization, CSRF, session expiry, rate limit and HTML fallback', async (t) => {
  const password = 'fixture-admin-password';
  const username = 'fixture-admin';
  const port = 33000 + (process.pid % 19000);
  const origin = 'http://127.0.0.1:' + port;
  process.env.ADMIN_USERNAME = username;
  process.env.ADMIN_PASSWORD_HASH = hashPassword(password);
  process.env.APP_ORIGINS = 'https://oxinvo.com';
  process.env.PORT = String(port);
  const { createApp } = await import('../server');
  const app = await createApp();
  const request = (url: string, options?: RequestInit) => new Promise<Response>((resolve, reject) => {
    const chunks: Buffer[] = [];
    const socket = new Duplex({
      read() {},
      write(chunk, _encoding, callback) { chunks.push(Buffer.from(chunk)); callback(); },
    });
    const req = new IncomingMessage(socket as never);
    req.method = options?.method ?? 'GET';
    req.url = url;
    req.httpVersion = '1.1';
    req.httpVersionMajor = 1;
    req.httpVersionMinor = 1;
    req.headers = Object.fromEntries(new Headers(options?.headers));
    req.headers.host = '127.0.0.1:' + port;
    if (typeof options?.body === 'string') {
      req.headers['content-length'] = String(Buffer.byteLength(options.body));
      req.push(options.body);
    }
    req.push(null);
    const res = new ServerResponse(req);
    res.assignSocket(socket as never);
    res.on('error', reject);
    res.on('finish', () => {
      const raw = Buffer.concat(chunks).toString();
      const split = raw.indexOf('\r\n\r\n');
      const headers = new Headers();
      for (const line of raw.slice(0, split).split('\r\n').slice(1)) {
        const colon = line.indexOf(':');
        if (colon >= 0) headers.append(line.slice(0, colon), line.slice(colon + 1).trim());
      }
      const body = raw.slice(split + 4);
      resolve(new Response(body, { status: res.statusCode, headers }));
    });
    app(req, res);
  });
  assert.equal((await request('/api/dashboard')).status, 401);
  const health = await request('/api/health');
  assert.equal(health.status, 200);
  assert.deepEqual(await health.json(), { status: 'online' });
  assert.equal((await request('/api/settings', { headers: { authorization: 'Bearer fake' } })).status, 401);
  const post = (operation: string, body: object, browserOrigin = origin, cookie = '') => request('/api/auth/' + operation, {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'OXINVO', origin: browserOrigin, cookie },
    body: JSON.stringify(body),
  });
  assert.equal((await post('login', { username, password, rememberMe: false }, 'https://external.example')).status, 403);
  assert.equal((await post('setup', { username, password })).status, 401);
  const login = await post('login', { username, password, rememberMe: false });
  assert.equal(login.status, 200);
  const body = await login.json() as Record<string, unknown>;
  assert.equal(body.username, username);
  assert.equal('token' in body, false);
  const cookieHeader = login.headers.get('set-cookie')!;
  assert.match(cookieHeader, /HttpOnly/i);
  assert.match(cookieHeader, /SameSite=Strict/i);
  assert.doesNotMatch(cookieHeader, /Max-Age/i);
  const cookie = cookieHeader.split(';')[0];
  assert.equal((await request('/api/dashboard', { headers: { cookie } })).status, 200);
  const setSettings = (settings: object) => request('/api/settings', {
    method: 'PUT',
    headers: { origin, cookie, 'Content-Type': 'application/json', 'X-Requested-With': 'OXINVO' },
    body: JSON.stringify(settings),
  });
  assert.equal((await setSettings({ watchlist: 'BTCUSDT' })).status, 400);
  assert.equal((await setSettings({ riskLevel: 'Aşağı', watchlist: ['BTCUSDT'] })).status, 200);
  assert.equal((await request('/api/market/demo/status', { headers: { cookie } })).status, 200);
  assert.match((await request('/api/signals/export/csv', { headers: { cookie } })).headers.get('content-type') ?? '', /csv/);
  assert.equal((await request('/paper')).status, 200);
  assert.equal((await post('logout', {}, 'https://external.example', cookie)).status, 403);
  db.prepare("UPDATE sessions SET expires_at = '2000-01-01T00:00:00Z'").run();
  assert.equal((await request('/api/dashboard', { headers: { cookie } })).status, 401);
  const secure = await post('login', { username, password, rememberMe: true }, 'https://oxinvo.com');
  const secureCookie = secure.headers.get('set-cookie')!;
  assert.match(secureCookie, /^__Host-oxinvo_session=/);
  assert.match(secureCookie, /; Secure/i);
  assert.match(secureCookie, /Max-Age=2592000/i);
  assert.equal((await post('logout', {}, 'https://oxinvo.com', secureCookie.split(';')[0])).status, 200);
  assert.equal((await request('/api/dashboard', { headers: { cookie: secureCookie.split(';')[0] } })).status, 401);
  for (let n = 0; n < 5; n++) {
    assert.equal((await post('login', { username, password: 'incorrect', rememberMe: false })).status, 401);
  }
  assert.equal((await post('login', { username, password, rememberMe: false })).status, 429);
});

test('Telegram ignores unlisted and group senders and blocks outbound messages', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => Response.json({ ok: true, result: {} }));
  process.env.TELEGRAM_BOT_TOKEN = 'fixture-token';
  t.after(() => { delete process.env.TELEGRAM_BOT_TOKEN; });
  telegramService.addAllowlistId('111111', 'Fixture');
  const internal = telegramService as unknown as { handleUpdate: (event: unknown) => Promise<void> };
  await internal.handleUpdate({ message: { chat: { id: 222222, type: 'private' }, from: { id: 222222 }, text: '/start' } });
  await internal.handleUpdate({ message: { chat: { id: 111111, type: 'group' }, from: { id: 111111 }, text: '/start' } });
  await internal.handleUpdate({ callback_query: { id: 'ignored', data: 'menu:status',
    message: { chat: { id: 222222, type: 'private' } }, from: { id: 222222 } } });
  assert.equal(await telegramService.sendToUser('222222', 'fixture', 'test'), false);
  assert.equal((globalThis.fetch as unknown as { mock: { callCount(): number } }).mock.callCount(), 0);
  assert.equal(await telegramService.sendToUser('111111', 'fixture', 'test'), true);
  assert.equal((globalThis.fetch as unknown as { mock: { callCount(): number } }).mock.callCount(), 1);
});

test('RSS keeps dated HTTPS articles and rejects false publication dates', async (t) => {
  t.mock.method(globalThis, 'fetch', async (url: string) => {
    if (url.includes('alternative.me')) return Response.json({ data: [] });
    return new Response(`<rss><channel>
      <item><title>Bitcoin rally</title><link>https://example.com/news</link><pubDate>${new Date().toUTCString()}</pubDate></item>
      <item><title>Invalid</title><link>https://example.com/invalid</link><pubDate>not-a-date</pubDate></item>
      <item><title>Unsafe</title><link>javascript:alert(1)</link><pubDate>${new Date().toUTCString()}</pubDate></item>
    </channel></rss>`);
  });
  await newsService.scanNewsAndSentiment();
  const news = newsService.getLatestNews();
  assert.equal(news.length, 1);
  assert.equal(news[0].title, 'Bitcoin rally');
});

test('economic calendar converts Eastern release times to UTC', async () => {
  const { parseEconomicCalendar } = await import('./economicCalendar');
  const feed = 'BEGIN:VCALENDAR\nBEGIN:VEVENT\nSUMMARY:Jobs report\nDTSTART;TZID=America/New_York:20261204T083000\nEND:VEVENT\nEND:VCALENDAR';
  const events = parseEconomicCalendar(feed, Date.parse('2026-11-29T00:00:00Z'));
  assert.equal(events[0]?.startsAt, '2026-12-04T13:30:00.000Z');
});

test('paper trades persist and spot and futures ledgers stay separate', async () => {
  const before = getPaperSummary('spot').account.currentBalance;
  assert.equal(before, 30);
  const trade = openPaperTrade({ mode: 'futures', symbol: 'BTCUSDT', direction: 'SHORT', rawPrice: 100,
    notionalUsdt: 10, sl: 103, tp1: 98, tp2: 96, tp3: 94 });
  const closed = closePaperTrade(trade.id, 95, 'Fixture');
  assert.ok(closed.pnlUsdt > 0);
  assert.equal(getPaperSummary('spot').account.currentBalance, before);
  const { DatabaseSync } = await import('node:sqlite');
  const reopened = new DatabaseSync(DB_PATH, { readOnly: true });
  try {
    const persisted = reopened.prepare('SELECT status, pnl_usdt FROM paper_trades WHERE id = ?').get(trade.id);
    assert.equal(persisted?.status, 'CLOSED');
    assert.equal(persisted?.pnl_usdt, closed.pnlUsdt);
  } finally {
    reopened.close();
  }
});

test.after(() => {
  db.close();
  rmSync(runtimeDir, { recursive: true, force: true });
});
