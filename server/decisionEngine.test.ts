import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateDecision } from './decisionEngine';
import type { SystemSettings, TechnicalEvaluation } from '../shared/types';

const baseSettings: SystemSettings = {
  coinCount: 60,
  watchlist: [],
  scannerIntervalSec: 60,
  analysisIntervalSec: 300,
  newsIntervalSec: 600,
  activeStrategies: ['multi_indicator_v1'],
  activeTimeframes: ['5m', '15m', '1h'],
  aiProvider: 'none',
  riskLevel: 'Orta',
  minRiskReward: 1.5,
  maxOpenTrades: 3,
  capitalPerTradeUsdt: 10,
  maxDailyLossUsdt: 6,
  telegramNotifySignals: true,
  telegramNotifyTpSl: true,
  telegramNotifyDaily: true,
  paperTradingEnabled: true,
  dailyReportTime: '21:00',
  emergencyStop: false,
};

const bullTech: TechnicalEvaluation = {
  direction: 'LONG',
  timeframe: '15m',
  bullScore: 7,
  bearScore: 1,
  riskLevel: 'Orta',
  reasons: ['EMA20 > EMA50 yüksəliş trendi'],
  indicators: {
    rsi14: 48,
    macdLine: 1.2,
    macdSignal: 0.8,
    macdHist: 0.4,
    ema20: 102,
    ema50: 99,
    sma20: 101,
    atr14: 1.5,
    bbUpper: 106,
    bbMiddle: 101,
    bbLower: 96,
    adx14: 28,
    plusDi: 30,
    minusDi: 14,
    volumeRatio: 1.4,
    buyPressurePct: 65,
    roc5: 1.2,
    roc14: 2.5,
    support: 97,
    resistance: 108,
    trend: 'Yüksəliş',
  },
};

test('Decision engine rejects stale market data', () => {
  const now = Date.now();
  const out = evaluateDecision({
    symbol: 'BTCUSDT',
    price: 103,
    marketUpdatedAtMs: now - 10 * 60 * 1000,
    nowMs: now,
    technical: bullTech,
    newsSentimentScore: 0.2,
    orderBookImbalance: 0.2,
    activeSignals: [],
    openPaperTradesCount: 0,
    dailyPnlUsdt: 0,
    settings: baseSettings,
  });
  assert.equal(out.action, 'REJECTED');
});

test('Decision engine blocks signals on Emergency Stop', () => {
  const now = Date.now();
  const out = evaluateDecision({
    symbol: 'BTCUSDT',
    price: 103,
    marketUpdatedAtMs: now - 5000,
    nowMs: now,
    technical: bullTech,
    newsSentimentScore: 0.1,
    orderBookImbalance: 0.1,
    activeSignals: [],
    openPaperTradesCount: 0,
    dailyPnlUsdt: 0,
    settings: { ...baseSettings, emergencyStop: true },
  });
  assert.equal(out.action, 'REJECTED');
});

test('Decision engine outputs valid LONG signal with TP1/TP2/TP3 and SL', () => {
  const now = Date.now();
  const out = evaluateDecision({
    symbol: 'ETHUSDT',
    price: 2500,
    marketUpdatedAtMs: now - 2000,
    nowMs: now,
    technical: bullTech,
    newsSentimentScore: 0.3,
    orderBookImbalance: 0.25,
    activeSignals: [],
    openPaperTradesCount: 0,
    dailyPnlUsdt: 0,
    settings: baseSettings,
  });
  assert.equal(out.action, 'LONG');
  assert.ok(out.tp1! > out.entryPrice! && out.tp2! > out.tp1! && out.tp3! > out.tp2!);
  assert.ok(out.sl! < out.entryPrice!);
  assert.ok(out.riskReward! >= 1.5);
});
