import { db, getSettings, writeSystemLog } from './db';
import {
  calculateEntryExecution,
  calculateTradeClose,
  canOpenPaperTrade,
  computePaperMetrics,
  evaluatePriceAgainstTrade,
} from './paperTradingMath';
import type { PaperAccount, PaperMode, PaperTrade, SignalDirection } from '../shared/types';

export function getPaperAccount(mode: PaperMode): PaperAccount {
  const r = db.prepare(`SELECT * FROM paper_accounts WHERE mode = ?`).get(mode) as Record<string, unknown>;
  return {
    mode: String(r.mode) as PaperMode,
    initialBalance: Number(r.initial_balance),
    currentBalance: Number(r.current_balance),
    lockedMargin: Number(r.locked_margin),
    realizedPnl: Number(r.realized_pnl),
    totalTrades: Number(r.total_trades),
    winningTrades: Number(r.winning_trades),
    losingTrades: Number(r.losing_trades),
    peakBalance: Number(r.peak_balance),
    maxDrawdownPct: Number(r.max_drawdown_pct),
    leverageEnabled: Number(r.leverage_enabled) === 1,
    updatedAt: String(r.updated_at),
  };
}

export function getPaperTrades(mode?: PaperMode): PaperTrade[] {
  const rows = (
    mode
      ? db.prepare(`SELECT * FROM paper_trades WHERE mode = ? ORDER BY opened_at DESC LIMIT 200`).all(mode)
      : db.prepare(`SELECT * FROM paper_trades ORDER BY opened_at DESC LIMIT 200`).all()
  ) as Array<Record<string, unknown>>;

  return rows.map((r) => ({
    id: Number(r.id),
    signalUid: r.signal_uid ? String(r.signal_uid) : null,
    mode: String(r.mode) as PaperMode,
    symbol: String(r.symbol),
    direction: String(r.direction) as SignalDirection,
    entryPrice: Number(r.entry_price),
    exitPrice: r.exit_price === null ? null : Number(r.exit_price),
    quantity: Number(r.quantity),
    notionalUsdt: Number(r.notional_usdt),
    feeUsdt: Number(r.fee_usdt),
    slippageUsdt: Number(r.slippage_usdt),
    tp1: Number(r.tp1),
    tp2: Number(r.tp2),
    tp3: Number(r.tp3),
    sl: Number(r.sl),
    tp1Hit: Number(r.tp1_hit),
    tp2Hit: Number(r.tp2_hit),
    status: String(r.status) as 'OPEN' | 'CLOSED',
    pnlUsdt: Number(r.pnl_usdt),
    pnlPct: Number(r.pnl_pct),
    openedAt: String(r.opened_at),
    closedAt: r.closed_at ? String(r.closed_at) : null,
    closeReason: r.close_reason ? String(r.close_reason) : null,
  }));
}

export function getEquityCurve(mode: PaperMode): Array<{ balance: number; equity: number; recordedAt: string }> {
  const rows = db
    .prepare(`SELECT balance, equity, recorded_at FROM equity_history WHERE mode = ? ORDER BY id ASC LIMIT 200`)
    .all(mode) as Array<{ balance: number; equity: number; recorded_at: string }>;
  return rows.map((r) => ({
    balance: Number(r.balance),
    equity: Number(r.equity),
    recordedAt: String(r.recorded_at),
  }));
}

export function setPaperBalance(mode: PaperMode, newBalance: number): PaperAccount {
  const clean = Math.max(0, Number(newBalance));
  const now = new Date().toISOString();
  const acc = getPaperAccount(mode);
  if (clean < acc.lockedMargin) {
    throw new Error(`Balans hazırda açıq əməliyyatlarda bloklanmış məbləğdən (${acc.lockedMargin.toFixed(2)} USDT) az ola bilməz.`);
  }
  db.prepare(
    `UPDATE paper_accounts SET current_balance = ?, initial_balance = ?, peak_balance = MAX(peak_balance, ?), updated_at = ? WHERE mode = ?`
  ).run(clean, clean, clean, now, mode);
  db.prepare(`INSERT INTO equity_history (mode, balance, equity, recorded_at) VALUES (?, ?, ?, ?)`).run(
    mode,
    clean,
    clean,
    now
  );
  writeSystemLog('INFO', 'PaperTrading', `${mode.toUpperCase()} virtual balansı yeniləndi: ${clean.toFixed(2)} USDT`);
  return getPaperAccount(mode);
}

export function resetPaperAccount(mode: PaperMode, defaultBalance = 30): PaperAccount {
  const now = new Date().toISOString();
  db.exec('BEGIN IMMEDIATE;');
  try {
    db.prepare(`DELETE FROM paper_trades WHERE mode = ?`).run(mode);
    db.prepare(`DELETE FROM equity_history WHERE mode = ?`).run(mode);
    db.prepare(`
      UPDATE paper_accounts SET
        initial_balance = ?, current_balance = ?, locked_margin = 0, realized_pnl = 0,
        total_trades = 0, winning_trades = 0, losing_trades = 0, peak_balance = ?,
        max_drawdown_pct = 0, updated_at = ?
      WHERE mode = ?
    `).run(defaultBalance, defaultBalance, defaultBalance, now, mode);
    db.prepare(`INSERT INTO equity_history (mode, balance, equity, recorded_at) VALUES (?, ?, ?, ?)`).run(
      mode,
      defaultBalance,
      defaultBalance,
      now
    );
    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }
  writeSystemLog('INFO', 'PaperTrading', `${mode.toUpperCase()} virtual hesabı sıfırlandı (${defaultBalance} USDT).`);
  return getPaperAccount(mode);
}

export function openPaperTrade(params: {
  mode: PaperMode;
  symbol: string;
  direction: SignalDirection;
  rawPrice: number;
  notionalUsdt: number;
  tp1: number;
  tp2: number;
  tp3: number;
  sl: number;
  signalUid?: string | null;
}): PaperTrade {
  const settings = getSettings();
  if (![params.rawPrice, params.notionalUsdt, params.tp1, params.tp2, params.tp3, params.sl].every((n) => Number.isFinite(n) && n > 0)) {
    throw new Error('Qiymətlər və məbləğ müsbət ədəd olmalıdır.');
  }
  if (!settings.paperTradingEnabled) {
    throw new Error('Paper Trading ayarlarda deaktiv edilib.');
  }
  if (settings.emergencyStop) {
    throw new Error('Emergency Stop aktivdir.');
  }
  if (params.mode === 'spot' && params.direction === 'SHORT') {
    throw new Error('Spot rejimində SHORT simulyasiyası açılmır (Futures rejimindən istifadə edin).');
  }

  const limit = db.prepare("SELECT COUNT(*) as open FROM paper_trades WHERE status = 'OPEN'").get() as { open: number };
  if (limit.open >= settings.maxOpenTrades) throw new Error('Açıq əməliyyat limiti dolub.');
  const account = getPaperAccount(params.mode);
  const openCountRow = db
    .prepare(`SELECT COUNT(*) as cnt FROM paper_trades WHERE mode = ? AND symbol = ? AND status = 'OPEN'`)
    .get(params.mode, params.symbol) as { cnt: number };

  const check = canOpenPaperTrade({
    account,
    notionalUsdt: params.notionalUsdt,
    openTradesForSymbol: openCountRow.cnt,
  });
  if (!check.ok) {
    throw new Error(check.reason || 'Virtual əməliyyat açmaq mümkün olmadı.');
  }

  const exec = calculateEntryExecution(params.rawPrice, params.direction, params.notionalUsdt, params.mode);
  const now = new Date().toISOString();

  db.exec('BEGIN IMMEDIATE;');
  let tradeId = 0;
  try {
    const res = db
      .prepare(`
        INSERT INTO paper_trades (
          signal_uid, mode, symbol, direction, entry_price, quantity, notional_usdt,
          fee_usdt, slippage_usdt, tp1, tp2, tp3, sl, status, opened_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'OPEN', ?)
      `)
      .run(
        params.signalUid ?? null,
        params.mode,
        params.symbol,
        params.direction,
        exec.executedEntryPrice,
        exec.quantity,
        params.notionalUsdt,
        exec.feeUsdt,
        exec.slippageUsdt,
        params.tp1,
        params.tp2,
        params.tp3,
        params.sl,
        now
      );
    tradeId = Number(res.lastInsertRowid);

    db.prepare(
      `UPDATE paper_accounts SET locked_margin = locked_margin + ?, total_trades = total_trades + 1, updated_at = ? WHERE mode = ?`
    ).run(params.notionalUsdt, now, params.mode);

    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }

  writeSystemLog(
    'INFO',
    'PaperTrading',
    `${params.mode.toUpperCase()} ${params.direction} ${params.symbol} açıldı: ${params.notionalUsdt} USDT @ ${exec.executedEntryPrice.toFixed(4)}`
  );

  const row = db.prepare(`SELECT * FROM paper_trades WHERE id = ?`).get(tradeId) as Record<string, unknown>;
  return {
    id: Number(row.id),
    signalUid: row.signal_uid ? String(row.signal_uid) : null,
    mode: String(row.mode) as PaperMode,
    symbol: String(row.symbol),
    direction: String(row.direction) as SignalDirection,
    entryPrice: Number(row.entry_price),
    exitPrice: null,
    quantity: Number(row.quantity),
    notionalUsdt: Number(row.notional_usdt),
    feeUsdt: Number(row.fee_usdt),
    slippageUsdt: Number(row.slippage_usdt),
    tp1: Number(row.tp1),
    tp2: Number(row.tp2),
    tp3: Number(row.tp3),
    sl: Number(row.sl),
    tp1Hit: 0,
    tp2Hit: 0,
    status: 'OPEN',
    pnlUsdt: 0,
    pnlPct: 0,
    openedAt: String(row.opened_at),
    closedAt: null,
    closeReason: null,
  };
}

export function closePaperTrade(tradeId: number, rawExitPrice: number, closeReason: string): PaperTrade {
  const trades = getPaperTrades();
  const trade = trades.find((t) => t.id === tradeId);
  if (!trade) throw new Error('Virtual əməliyyat tapılmadı.');
  if (trade.status !== 'OPEN') throw new Error('Bu əməliyyat artıq bağlanıb.');

  const calc = calculateTradeClose({ trade, rawExitPrice, closeReason });
  const now = new Date().toISOString();
  const account = getPaperAccount(trade.mode);
  const newBalance = Math.max(0, account.currentBalance + calc.netPnlUsdt);
  const newPeak = Math.max(account.peakBalance, newBalance);
  const drawdown = newPeak > 0 ? ((newPeak - newBalance) / newPeak) * 100 : 0;
  const maxDd = Math.max(account.maxDrawdownPct, drawdown);

  db.exec('BEGIN IMMEDIATE;');
  try {
    db.prepare(`
      UPDATE paper_trades SET
        exit_price = ?, fee_usdt = fee_usdt + ?, slippage_usdt = slippage_usdt + ?,
        status = 'CLOSED', pnl_usdt = ?, pnl_pct = ?, closed_at = ?, close_reason = ?
      WHERE id = ?
    `).run(
      calc.executedExitPrice,
      calc.exitFeeUsdt,
      calc.exitSlippageUsdt,
      calc.netPnlUsdt,
      calc.netPnlPct,
      now,
      closeReason,
      trade.id
    );

    db.prepare(`
      UPDATE paper_accounts SET
        current_balance = ?,
        locked_margin = MAX(0, locked_margin - ?),
        realized_pnl = realized_pnl + ?,
        winning_trades = winning_trades + ?,
        losing_trades = losing_trades + ?,
        peak_balance = ?,
        max_drawdown_pct = ?,
        updated_at = ?
      WHERE mode = ?
    `).run(
      newBalance,
      trade.notionalUsdt,
      calc.netPnlUsdt,
      calc.netPnlUsdt >= 0 ? 1 : 0,
      calc.netPnlUsdt < 0 ? 1 : 0,
      newPeak,
      maxDd,
      now,
      trade.mode
    );

    db.prepare(`INSERT INTO equity_history (mode, balance, equity, recorded_at) VALUES (?, ?, ?, ?)`).run(
      trade.mode,
      newBalance,
      newBalance,
      now
    );
    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }

  writeSystemLog(
    'INFO',
    'PaperTrading',
    `${trade.symbol} bağlandı (${closeReason}): ${calc.netPnlUsdt >= 0 ? '+' : ''}${calc.netPnlUsdt.toFixed(2)} USDT`
  );

  return getPaperTrades().find((t) => t.id === trade.id)!;
}

export function processLivePriceForPaperTrades(symbol: string, currentPrice: number) {
  const openTrades = getPaperTrades().filter((t) => t.status === 'OPEN' && t.symbol === symbol);
  for (const trade of openTrades) {
    const hit = evaluatePriceAgainstTrade(trade, currentPrice);
    if (!hit) continue;
    if (hit === 'SL') {
      closePaperTrade(trade.id, currentPrice, 'Stop Loss Hit');
    } else if (hit === 'TP3') {
      closePaperTrade(trade.id, currentPrice, 'TP3 Hit');
    } else if (hit === 'TP2') {
      db.prepare(`UPDATE paper_trades SET tp2_hit = 1, tp1_hit = 1 WHERE id = ?`).run(trade.id);
      writeSystemLog('INFO', 'PaperTrading', `${trade.symbol} TP2 səviyyəsinə çatdı (${currentPrice}).`);
    } else if (hit === 'TP1') {
      db.prepare(`UPDATE paper_trades SET tp1_hit = 1 WHERE id = ?`).run(trade.id);
      writeSystemLog('INFO', 'PaperTrading', `${trade.symbol} TP1 səviyyəsinə çatdı (${currentPrice}).`);
    }
  }
}

export function getPaperSummary(mode: PaperMode) {
  const account = getPaperAccount(mode);
  const trades = getPaperTrades(mode);
  const closed = trades.filter((t) => t.status === 'CLOSED');
  const open = trades.filter((t) => t.status === 'OPEN');
  const metrics = computePaperMetrics(account, closed);

  const now = Date.now();
  const dayAgo = now - 24 * 60 * 60 * 1000;
  const weekAgo = now - 7 * 24 * 60 * 60 * 1000;
  const dailyPnl = closed
    .filter((t) => t.closedAt && new Date(t.closedAt).getTime() >= dayAgo)
    .reduce((acc, t) => acc + t.pnlUsdt, 0);
  const weeklyPnl = closed
    .filter((t) => t.closedAt && new Date(t.closedAt).getTime() >= weekAgo)
    .reduce((acc, t) => acc + t.pnlUsdt, 0);

  return {
    account,
    openTrades: open,
    closedTrades: closed,
    metrics,
    dailyPnl: Number(dailyPnl.toFixed(4)),
    weeklyPnl: Number(weeklyPnl.toFixed(4)),
    equityCurve: getEquityCurve(mode),
    binanceDemoStatus: getBinanceDemoStatus(),
  };
}

export function getBinanceDemoStatus() {
  const hasKey = Boolean(process.env.BINANCE_TESTNET_API_KEY?.trim() && process.env.BINANCE_TESTNET_SECRET?.trim());
  return {
    configured: hasKey,
    status: hasKey ? 'Configured (Testnet)' : 'Not Configured',
    detail: hasKey
      ? 'Binance Demo/Testnet açarları aşkarlandı. Real pul əməliyyatları qapalıdır.'
      : 'Binance Demo API açarı qoşulmayıb — lokal Paper Trading mühərriki aktivdir.',
  };
}
