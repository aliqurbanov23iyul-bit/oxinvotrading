import { createHmac } from 'node:crypto';

const DEMO_BASE = 'https://demo-api.binance.com';

export async function checkBinanceDemo(): Promise<{ status: string; canTrade?: boolean }> {
  const key = process.env.BINANCE_DEMO_API_KEY;
  const secret = process.env.BINANCE_DEMO_API_SECRET;
  if (!key || !secret) return { status: 'not_configured' };

  const options = { signal: AbortSignal.timeout(8000), redirect: 'error' as const };
  const timeResponse = await fetch(DEMO_BASE + '/api/v3/time', options);
  if (!timeResponse.ok) throw new Error('Binance Demo clock unavailable');
  const { serverTime } = await timeResponse.json() as { serverTime?: number };
  if (!Number.isSafeInteger(serverTime)) throw new Error('Invalid Binance Demo timestamp');

  const query = new URLSearchParams({ timestamp: String(serverTime), recvWindow: '5000' });
  query.set('signature', createHmac('sha256', secret).update(query.toString()).digest('hex'));
  const response = await fetch(DEMO_BASE + '/api/v3/account?' + query, {
    ...options, headers: { 'X-MBX-APIKEY': key },
  });
  if (!response.ok) throw new Error('Binance Demo account check failed: HTTP ' + response.status);
  const account = await response.json() as { canTrade?: boolean };
  return { status: 'connected', canTrade: account.canTrade === true };
}
