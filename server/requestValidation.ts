import type { Timeframe } from '../shared/types';

const timeframes = new Set(['1m', '3m', '5m', '15m', '30m', '1h', '4h', '1d']);

export function parseTimeframe(value: unknown): Timeframe {
  if (typeof value === 'string' && timeframes.has(value)) return value as Timeframe;
  throw new Error('Timeframe yanlışdır.');
}

export function parseSymbol(value: unknown) {
  if (typeof value === 'string' && /^[A-Z0-9]{2,20}USDT$/i.test(value)) return value.toUpperCase();
  throw new Error('USDT simvolu yanlışdır.');
}
