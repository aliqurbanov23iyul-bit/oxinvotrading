import crypto from 'node:crypto';
import { db, getSettings, writeSystemLog } from './db';
import { binanceService } from './binanceService';
import { evaluateTechnicalStrategy } from './indicators';
import { evaluateDecision } from './decisionEngine';
import { newsService } from './newsService';
import { openPaperTrade } from './paperTrading';
import { aiEngine } from './aiEngine';
import type { SignalDirection, SignalRecord, SignalStatus, Timeframe } from '../shared/types';

export type SignalNotifyCallback = (event: 'NEW_SIGNAL' | 'TP_SL_HIT', signal: SignalRecord, note?: string) => Promise<void>;

let notifyCallback: SignalNotifyCallback | null = null;

export function setSignalNotifyCallback(cb: SignalNotifyCallback) {
  notifyCallback = cb;
}

function mapRow(r: Record<string, unknown>): SignalRecord {
  return {
    id: Number(r.id),
    signalUid: String(r.signal_uid),
    symbol: String(r.symbol),
    direction: String(r.direction) as SignalDirection,
    entryPrice: Number(r.entry_price),
    entryLow: Number(r.entry_low),
    entryHigh: Number(r.entry_high),
    tp1: Number(r.tp1),
    tp2: Number(r.tp2),
    tp3: Number(r.tp3),
    sl: Number(r.sl),
    riskReward: Number(r.risk_reward),
    timeframe: String(r.timeframe) as Timeframe,
    riskLevel: String(r.risk_level) as SignalRecord['riskLevel'],
    reason: String(r.reason),
    status: String(r.status) as SignalStatus,
    exitPrice: r.exit_price === null ? null : Number(r.exit_price),
    pnlPct: r.pnl_pct === null ? null : Number(r.pnl_pct),
    expiresAt: String(r.expires_at),
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at),
    closedAt: r.closed_at ? String(r.closed_at) : null,
  };
}

export function getSignals(filters?: { search?: string; status?: string; from?: string; to?: string; limit?: number }): SignalRecord[] {
  const clauses: string[] = [];
  const params: (string | number)[] = [];

  if (filters?.search?.trim()) {
    clauses.push(`(symbol LIKE ? OR signal_uid LIKE ? OR reason LIKE ?)`);
    const q = `%${filters.search.trim()}%`;
    params.push(q, q, q);
  }
  if (filters?.status && filters.status !== 'ALL') {
    clauses.push(`status = ?`);
    params.push(filters.status);
  }
  if (filters?.from) {
    clauses.push(`created_at >= ?`);
    params.push(filters.from);
  }
  if (filters?.to) {
    clauses.push(`created_at <= ?`);
    params.push(filters.to);
  }

  const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
  const limit = Math.min(500, filters?.limit || 200);
  const rows = db
    .prepare(`SELECT * FROM signals ${where} ORDER BY created_at DESC LIMIT ?`)
    .all(...params, limit) as Array<Record<string, unknown>>;
  return rows.map(mapRow);
}

export function getSignalByUid(signalUid: string): SignalRecord | null {
  const row = db.prepare(`SELECT * FROM signals WHERE signal_uid = ?`).get(signalUid) as Record<string, unknown> | undefined;
  return row ? mapRow(row) : null;
}

export function getActiveSignals(): SignalRecord[] {
  const rows = db
    .prepare(`SELECT * FROM signals WHERE status IN ('Pending', 'Active', 'TP1 Hit', 'TP2 Hit') ORDER BY created_at DESC`)
    .all() as Array<Record<string, unknown>>;
  return rows.map(mapRow);
}

export function cancelSignal(signalUid: string): SignalRecord | null {
  const now = new Date().toISOString();
  db.prepare(`UPDATE signals SET status = 'Cancelled', updated_at = ?, closed_at = ? WHERE signal_uid = ?`).run(
    now,
    now,
    signalUid
  );
  return getSignalByUid(signalUid);
}

export async function analyzeSymbolAndMaybeEmitSignal(symbol: string, timeframe: Timeframe): Promise<{
  symbol: string;
  timeframe: Timeframe;
  action: string;
  reasons: string[];
  signal?: SignalRecord;
}> {
  const settings = getSettings();
  const candles = (await binanceService.fetchKlines(symbol, timeframe, 120))
    .filter((candle) => candle.closeTime <= Date.now());
  if (candles.length < 60) return { symbol, timeframe, action: 'HOLD', reasons: ['Kifayət qədər bağlanmış şam yoxdur.'] };
  const tech = evaluateTechnicalStrategy(candles, timeframe);
  const lastPrice = candles[candles.length - 1]?.close || 0;
  const nowIso = new Date().toISOString();

  // Save updated indicator snapshot to market_snapshots
  db.prepare(`
    UPDATE market_snapshots SET
      price = ?, trend = ?, rsi_14 = ?, macd_line = ?, macd_signal = ?, macd_hist = ?,
      ema_20 = ?, ema_50 = ?, atr_14 = ?, bb_upper = ?, bb_lower = ?, adx_14 = ?,
      support_level = ?, resistance_level = ?, timeframe = ?, analyzed_at = ?
    WHERE symbol = ?
  `).run(
    lastPrice,
    tech.indicators.trend,
    tech.indicators.rsi14,
    tech.indicators.macdLine,
    tech.indicators.macdSignal,
    tech.indicators.macdHist,
    tech.indicators.ema20,
    tech.indicators.ema50,
    tech.indicators.atr14,
    tech.indicators.bbUpper,
    tech.indicators.bbLower,
    tech.indicators.adx14,
    tech.indicators.support,
    tech.indicators.resistance,
    timeframe,
    nowIso,
    symbol
  );

  // Only invoke AI / OrderBook when technical engine finds a potential LONG/SHORT setup
  let orderBookImbalance = 0;
  let aiNote: string | null = null;
  let mlPrediction: { direction: 'LONG' | 'SHORT' | 'NEUTRAL'; isTrained: boolean } | null = null;

  if (tech.direction === 'LONG' || tech.direction === 'SHORT') {
    const ob = await binanceService.fetchOrderBookImbalance(symbol);
    if (ob.imbalance === null) return { symbol, timeframe, action: 'HOLD', reasons: ['Order book məlumatı əlçatan deyil.'] };
    orderBookImbalance = ob.imbalance;

    // Query ML model only if trained
    mlPrediction = await aiEngine.predictIfTrained(symbol, timeframe, candles);

    // Optional AI provider review if configured
    if (settings.aiProvider !== 'none') {
      aiNote = await aiEngine.reviewSetup(symbol, timeframe, tech, lastPrice);
    }
  }

  const activeSignals = getActiveSignals();
  const openTradesRow = db
    .prepare(`SELECT COUNT(*) as cnt FROM paper_trades WHERE status = 'OPEN'`)
    .get() as { cnt: number };

  const dayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const dailyPnlRow = db
    .prepare(`SELECT COALESCE(SUM(pnl_usdt), 0) as total FROM paper_trades WHERE status = 'CLOSED' AND closed_at >= ?`)
    .get(dayAgo) as { total: number };

  const liveInfo = binanceService.getFreshPrice(symbol);
  const marketUpdatedAtMs = liveInfo?.updatedAtMs ?? 0;

  const decision = evaluateDecision({
    symbol,
    price: liveInfo?.price ?? lastPrice,
    marketUpdatedAtMs,
    nowMs: Date.now(),
    technical: tech,
    newsSentimentScore: newsService.getAverageSentimentScore(),
    orderBookImbalance,
    mlPrediction,
    aiNote,
    activeSignals,
    openPaperTradesCount: openTradesRow.cnt,
    dailyPnlUsdt: Number(dailyPnlRow.total || 0),
    settings,
  });

  if (decision.action !== 'LONG' && decision.action !== 'SHORT') {
    return {
      symbol,
      timeframe,
      action: decision.action,
      reasons: decision.reasons,
    };
  }

  if (getSettings().emergencyStop) return { symbol, timeframe, action: 'HOLD', reasons: ['Emergency Stop aktivdir.'] };
  const signalUid = `OX-${symbol.replace('USDT', '')}-${crypto.randomBytes(6).toString('hex').toUpperCase()}`;
  const reasonText = decision.reasons.join(' ');

  db.prepare(`
    INSERT INTO signals (
      signal_uid, symbol, direction, entry_price, entry_low, entry_high,
      tp1, tp2, tp3, sl, risk_reward, timeframe, risk_level, reason,
      status, expires_at, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Active', ?, ?, ?)
  `).run(
    signalUid,
    symbol,
    decision.direction!,
    decision.entryPrice!,
    decision.entryLow!,
    decision.entryHigh!,
    decision.tp1!,
    decision.tp2!,
    decision.tp3!,
    decision.sl!,
    decision.riskReward!,
    timeframe,
    decision.riskLevel,
    reasonText,
    decision.expiresAt!,
    nowIso,
    nowIso
  );

  db.prepare(`INSERT INTO signal_events (signal_uid, event_type, price, note, created_at) VALUES (?, 'CREATED', ?, ?, ?)`).run(
    signalUid,
    decision.entryPrice!,
    'Siqnal yaradıldı',
    nowIso
  );

  const createdSignal = getSignalByUid(signalUid)!;
  writeSystemLog('INFO', 'DecisionEngine', `Yeni siqnal: ${signalUid} ${symbol} ${decision.direction} @ ${decision.entryPrice}`);

  // Auto-open paper trade if enabled (Futures for LONG/SHORT, Spot for LONG)
  if (settings.paperTradingEnabled && !settings.emergencyStop) {
    try {
      const mode = decision.direction === 'SHORT' ? 'futures' : 'spot';
      openPaperTrade({
        mode,
        symbol,
        direction: decision.direction!,
        rawPrice: decision.entryPrice!,
        notionalUsdt: settings.capitalPerTradeUsdt,
        tp1: decision.tp1!,
        tp2: decision.tp2!,
        tp3: decision.tp3!,
        sl: decision.sl!,
        signalUid,
      });
    } catch (err) {
      writeSystemLog('WARN', 'PaperTrading', `${signalUid} üçün virtual əməliyyat açılmadı: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  if (notifyCallback && settings.telegramNotifySignals) {
    await notifyCallback('NEW_SIGNAL', createdSignal).catch(() => {});
  }

  return {
    symbol,
    timeframe,
    action: decision.action,
    reasons: decision.reasons,
    signal: createdSignal,
  };
}

export function processPriceTickForSignals(symbol: string, currentPrice: number) {
  const active = db
    .prepare(`SELECT * FROM signals WHERE symbol = ? AND status IN ('Pending', 'Active', 'TP1 Hit', 'TP2 Hit')`)
    .all(symbol) as Array<Record<string, unknown>>;

  const nowIso = new Date().toISOString();
  const settings = getSettings();

  for (const row of active) {
    const sig = mapRow(row);
    if (new Date(sig.expiresAt).getTime() <= Date.now()) {
      db.prepare(`UPDATE signals SET status = 'Expired', exit_price = ?, updated_at = ?, closed_at = ? WHERE signal_uid = ?`).run(
        currentPrice,
        nowIso,
        nowIso,
        sig.signalUid
      );
      continue;
    }

    let nextStatus: SignalStatus | null = null;
    let isTerminal = false;

    if (sig.direction === 'LONG') {
      if (currentPrice <= sig.sl) {
        nextStatus = 'Stop Loss Hit';
        isTerminal = true;
      } else if (currentPrice >= sig.tp3) {
        nextStatus = 'TP3 Hit';
        isTerminal = true;
      } else if (currentPrice >= sig.tp2 && sig.status !== 'TP2 Hit') {
        nextStatus = 'TP2 Hit';
      } else if (currentPrice >= sig.tp1 && sig.status === 'Active') {
        nextStatus = 'TP1 Hit';
      }
    } else {
      if (currentPrice >= sig.sl) {
        nextStatus = 'Stop Loss Hit';
        isTerminal = true;
      } else if (currentPrice <= sig.tp3) {
        nextStatus = 'TP3 Hit';
        isTerminal = true;
      } else if (currentPrice <= sig.tp2 && sig.status !== 'TP2 Hit') {
        nextStatus = 'TP2 Hit';
      } else if (currentPrice <= sig.tp1 && sig.status === 'Active') {
        nextStatus = 'TP1 Hit';
      }
    }

    if (!nextStatus) continue;

    const pnlPct =
      sig.direction === 'LONG'
        ? ((currentPrice - sig.entryPrice) / sig.entryPrice) * 100
        : ((sig.entryPrice - currentPrice) / sig.entryPrice) * 100;

    db.prepare(`
      UPDATE signals SET
        status = ?, exit_price = ?, pnl_pct = ?, updated_at = ?, closed_at = ?
      WHERE signal_uid = ?
    `).run(
      nextStatus,
      currentPrice,
      Number(pnlPct.toFixed(2)),
      nowIso,
      isTerminal ? nowIso : null,
      sig.signalUid
    );

    db.prepare(`INSERT INTO signal_events (signal_uid, event_type, price, note, created_at) VALUES (?, ?, ?, ?, ?)`).run(
      sig.signalUid,
      nextStatus,
      currentPrice,
      `${nextStatus} səviyyəsinə çatıldı`,
      nowIso
    );

    const updated = getSignalByUid(sig.signalUid)!;
    writeSystemLog('INFO', 'SignalTracker', `${sig.signalUid} (${symbol}): ${nextStatus} @ ${currentPrice}`);

    if (notifyCallback && settings.telegramNotifyTpSl) {
      notifyCallback('TP_SL_HIT', updated, nextStatus).catch(() => {});
    }
  }
}

export function exportSignalsCsv(): string {
  const rows = getSignals({ limit: 500 });
  const header = [
    'Signal ID',
    'Coin',
    'Istiqamet',
    'Giris Qiymeti',
    'Cixis Qiymeti',
    'TP1',
    'TP2',
    'TP3',
    'SL',
    'R/R',
    'Timeframe',
    'Risk',
    'Status',
    'PnL %',
    'Yaradilma Vaxti',
    'Sebeb',
  ].join(',');

  const escapeCsv = (val: unknown) => {
    const s = String(val ?? '').replace(/"/g, '""');
    return `"${s}"`;
  };

  const lines = rows.map((r) =>
    [
      r.signalUid,
      r.symbol,
      r.direction,
      r.entryPrice,
      r.exitPrice ?? '',
      r.tp1,
      r.tp2,
      r.tp3,
      r.sl,
      r.riskReward,
      r.timeframe,
      r.riskLevel,
      r.status,
      r.pnlPct ?? '',
      r.createdAt,
      r.reason,
    ]
      .map(escapeCsv)
      .join(',')
  );

  return [header, ...lines].join('\n');
}
