import type { PaperAccount, PaperMode, PaperTrade, SignalDirection } from '../shared/types';

export const MIN_ORDER_USDT = 5;
export const SLIPPAGE_RATE = 0.0005; // 0.05%

export function getFeeRate(mode: PaperMode): number {
  return mode === 'futures' ? 0.0004 : 0.001; // 0.04% futures taker, 0.1% spot
}

export function canOpenPaperTrade(params: {
  account: PaperAccount;
  notionalUsdt: number;
  openTradesForSymbol: number;
}): { ok: boolean; reason?: string } {
  const freeBalance = params.account.currentBalance - params.account.lockedMargin;
  if (params.notionalUsdt < MIN_ORDER_USDT) {
    return { ok: false, reason: `Minimum sifariş məbləği ${MIN_ORDER_USDT} USDT olmalıdır.` };
  }
  if (freeBalance < params.notionalUsdt) {
    return {
      ok: false,
      reason: `Yetərli sərbəst virtual balans yoxdur (Mövcud: ${freeBalance.toFixed(2)} USDT, Tələb: ${params.notionalUsdt.toFixed(2)} USDT).`,
    };
  }
  if (params.openTradesForSymbol > 0) {
    return { ok: false, reason: 'Bu coin üçün artıq açıq virtual əməliyyat mövcuddur.' };
  }
  return { ok: true };
}

export function calculateEntryExecution(
  rawPrice: number,
  direction: SignalDirection,
  notionalUsdt: number,
  mode: PaperMode
): {
  executedEntryPrice: number;
  quantity: number;
  feeUsdt: number;
  slippageUsdt: number;
} {
  const slippageFactor = direction === 'LONG' ? 1 + SLIPPAGE_RATE : 1 - SLIPPAGE_RATE;
  const executedEntryPrice = rawPrice * slippageFactor;
  const quantity = notionalUsdt / executedEntryPrice;
  const feeUsdt = notionalUsdt * getFeeRate(mode);
  const slippageUsdt = notionalUsdt * SLIPPAGE_RATE;
  return { executedEntryPrice, quantity, feeUsdt, slippageUsdt };
}

export function calculateTradeClose(params: {
  trade: PaperTrade;
  rawExitPrice: number;
  closeReason: string;
}): {
  executedExitPrice: number;
  exitFeeUsdt: number;
  exitSlippageUsdt: number;
  netPnlUsdt: number;
  netPnlPct: number;
} {
  const { trade, rawExitPrice } = params;
  const slippageFactor = trade.direction === 'LONG' ? 1 - SLIPPAGE_RATE : 1 + SLIPPAGE_RATE;
  const executedExitPrice = rawExitPrice * slippageFactor;
  const exitNotional = trade.quantity * executedExitPrice;
  const exitFeeUsdt = exitNotional * getFeeRate(trade.mode);
  const exitSlippageUsdt = exitNotional * SLIPPAGE_RATE;

  const grossPnl =
    trade.direction === 'LONG'
      ? (executedExitPrice - trade.entryPrice) * trade.quantity
      : (trade.entryPrice - executedExitPrice) * trade.quantity;

  const netPnlUsdt = grossPnl - trade.feeUsdt - exitFeeUsdt;
  const netPnlPct = trade.notionalUsdt > 0 ? (netPnlUsdt / trade.notionalUsdt) * 100 : 0;

  return {
    executedExitPrice,
    exitFeeUsdt,
    exitSlippageUsdt,
    netPnlUsdt,
    netPnlPct,
  };
}

export function evaluatePriceAgainstTrade(
  trade: PaperTrade,
  currentPrice: number
): 'SL' | 'TP3' | 'TP2' | 'TP1' | null {
  if (trade.direction === 'LONG') {
    if (currentPrice <= trade.sl) return 'SL';
    if (currentPrice >= trade.tp3) return 'TP3';
    if (currentPrice >= trade.tp2 && !trade.tp2Hit) return 'TP2';
    if (currentPrice >= trade.tp1 && !trade.tp1Hit) return 'TP1';
  } else {
    if (currentPrice >= trade.sl) return 'SL';
    if (currentPrice <= trade.tp3) return 'TP3';
    if (currentPrice <= trade.tp2 && !trade.tp2Hit) return 'TP2';
    if (currentPrice <= trade.tp1 && !trade.tp1Hit) return 'TP1';
  }
  return null;
}

export function computePaperMetrics(account: PaperAccount, closedTrades: PaperTrade[]) {
  let grossProfit = 0;
  let grossLoss = 0;
  for (const t of closedTrades) {
    if (t.pnlUsdt >= 0) grossProfit += t.pnlUsdt;
    else grossLoss += Math.abs(t.pnlUsdt);
  }
  const total = account.winningTrades + account.losingTrades;
  const winRate = total > 0 ? (account.winningTrades / total) * 100 : 0;
  const profitFactor = grossLoss > 0 ? grossProfit / grossLoss : grossProfit > 0 ? grossProfit : 0;
  return {
    grossProfit: Number(grossProfit.toFixed(4)),
    grossLoss: Number(grossLoss.toFixed(4)),
    netProfit: Number((grossProfit - grossLoss).toFixed(4)),
    winRatePct: Number(winRate.toFixed(2)),
    profitFactor: Number(profitFactor.toFixed(2)),
  };
}
