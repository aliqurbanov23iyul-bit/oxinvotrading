import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateEMA,
  calculateRSI,
  calculateMACD,
  calculateATR,
  calculateBollingerBands,
  evaluateTechnicalStrategy,
} from './indicators';
import type { Candle } from '../shared/types';

function makeTrendCandles(count: number, startPrice: number, step: number): Candle[] {
  const candles: Candle[] = [];
  let price = startPrice;
  for (let i = 0; i < count; i++) {
    const wave = (i % 3 === 0 ? -0.2 : 0.4) * Math.abs(step);
    const open = price;
    const close = price + step + wave;
    const high = Math.max(open, close) + Math.abs(step) * 0.5;
    const low = Math.min(open, close) - Math.abs(step) * 0.3;
    candles.push({
      openTime: 1700000000000 + i * 300000,
      open,
      high,
      low,
      close,
      volume: 1000 + (i > count - 5 ? 800 : i * 5),
      closeTime: 1700000000000 + (i + 1) * 300000 - 1,
    });
    price = close;
  }
  return candles;
}

test('calculateEMA and calculateRSI produce valid bounded values', () => {
  const closes = Array.from({ length: 40 }, (_, i) => 100 + i * 1.5);
  const ema = calculateEMA(closes, 10);
  const rsi = calculateRSI(closes, 14);
  assert.ok(ema.length > 0);
  assert.ok(rsi.length > 0);
  assert.ok(rsi[rsi.length - 1] > 70, 'Monotonic uptrend should yield high RSI');
});

test('calculateMACD and BollingerBands compute consistent outputs', () => {
  const closes = Array.from({ length: 60 }, (_, i) => 100 + Math.sin(i / 4) * 5 + i * 0.4);
  const macd = calculateMACD(closes);
  const bb = calculateBollingerBands(closes, 20, 2);
  assert.ok(macd.histogram.length > 0);
  assert.ok(bb.upper > bb.middle && bb.middle > bb.lower);
});

test('calculateATR returns positive volatility on candle series', () => {
  const candles = makeTrendCandles(30, 50, 0.5);
  const atr = calculateATR(candles, 14);
  assert.ok(atr.length > 0);
  assert.ok(atr[atr.length - 1] > 0);
});

test('evaluateTechnicalStrategy detects bullish trend and returns LONG or HOLD cleanly', () => {
  const uptrend = makeTrendCandles(80, 100, 0.8);
  const evalBull = evaluateTechnicalStrategy(uptrend, '5m');
  assert.equal(evalBull.indicators.trend, 'Yüksəliş');
  assert.ok(evalBull.bullScore > evalBull.bearScore);

  const shortSeries = makeTrendCandles(20, 100, 0.5);
  const evalShort = evaluateTechnicalStrategy(shortSeries, '5m');
  assert.equal(evalShort.direction, 'HOLD');
});
