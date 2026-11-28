import type { SystemSettings, Timeframe } from '../shared/types';
import { DEFAULT_SETTINGS } from './db';

const timeframes = new Set(['1m', '5m', '15m', '1h', '4h']);

export function parseTimeframe(value: unknown): Timeframe {
  if (typeof value === 'string' && timeframes.has(value)) return value as Timeframe;
  throw new Error('Timeframe yanlışdır.');
}

export function parseSymbol(value: unknown) {
  if (typeof value === 'string' && /^[A-Z0-9]{2,20}USDT$/i.test(value)) return value.toUpperCase();
  throw new Error('USDT simvolu yanlışdır.');
}

export function parseSettings(body: unknown): Partial<SystemSettings> {
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw new Error('Ayarlar obyekt olmalıdır.');
  const entries = Object.entries(body).map(([key, value]) => {
    if (!Object.hasOwn(DEFAULT_SETTINGS, key)) throw new Error('Naməlum ayar: ' + key);
    const defaultValue = DEFAULT_SETTINGS[key as keyof SystemSettings];
    if (key === 'watchlist' || key === 'activeTimeframes' || key === 'activeStrategies') {
      if (!Array.isArray(value) || value.length > 100) throw new Error('Siyahı formatı yanlışdır.');
      if (key === 'watchlist') return [key, [...new Set(value.map(parseSymbol))]];
      if (key === 'activeTimeframes' && value.length) return [key, [...new Set(value.map(parseTimeframe))]];
      if (key === 'activeStrategies' && value.length === 1 && value[0] === 'multi_indicator_v1') return [key, value];
      throw new Error('Aktiv strategiya və ya interval yanlışdır.');
    }
    if (typeof defaultValue !== typeof value ||
        (typeof value === 'number' && (!Number.isFinite(value) || value <= 0 || value > 1_000_000)) ||
        (key === 'aiProvider' && !['none', 'gemini', 'ollama'].includes(value)) ||
        (key === 'riskLevel' && !['Aşağı', 'Orta', 'Yüksək'].includes(value)) ||
        (key === 'dailyReportTime' && !/^([01]\d|2[0-3]):[0-5]\d$/.test(value))) {
      throw new Error('Ayarın formatı yanlışdır: ' + key);
    }
    return [key, value];
  });
  return Object.fromEntries(entries);
}
