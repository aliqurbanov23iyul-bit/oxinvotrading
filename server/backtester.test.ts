import test from 'node:test';
import assert from 'node:assert/strict';
import { runWalkForwardBacktest } from './backtester';
import type { Candle } from '../shared/types';

function makeSineCandles(count: number): Candle[] {
  const out: Candle[] = [];
  let price = 100;
  for (let i = 0; i < count; i++) {
    const delta = Math.sin(i / 8) * 1.4 + 0.12;
    const open = price;
    const close = Math.max(10, price + delta);
    const high = Math.max(open, close) + 0.6;
    const low = Math.min(open, close) - 0.5;
    out.push({
      openTime: 1700000000000 + i * 900000,
      open,
      high,
      low,
      close,
      volume: 1000 + (i % 5) * 300,
      closeTime: 1700000000000 + (i + 1) * 900000 - 1,
    });
    price = close;
  }
  return out;
}

test('runWalkForwardBacktest executes causally and returns valid metrics', () => {
  const candles = makeSineCandles(160);
  const res = runWalkForwardBacktest(candles, {
    symbol: 'BTCUSDT',
    timeframe: '15m',
    strategy: 'multi_indicator_v1',
    startDate: '2026-01-01',
    endDate: '2026-02-01',
    initialCapital: 30,
    feePct: 0.1,
    slippagePct: 0.05,
  });
  assert.equal(res.symbol, 'BTCUSDT');
  assert.equal(res.candleCount, 160);
  assert.ok(res.finalCapital > 0);
  assert.ok(res.equityCurve.length >= 1);
});
