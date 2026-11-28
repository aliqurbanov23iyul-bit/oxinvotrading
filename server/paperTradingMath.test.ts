import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canOpenPaperTrade,
  calculateEntryExecution,
  calculateTradeClose,
  evaluatePriceAgainstTrade,
} from './paperTradingMath';
import type { PaperAccount, PaperTrade } from '../shared/types';

const spotAccount: PaperAccount = {
  mode: 'spot',
  initialBalance: 30,
  currentBalance: 30,
  lockedMargin: 10,
  realizedPnl: 0,
  totalTrades: 1,
  winningTrades: 0,
  losingTrades: 0,
  peakBalance: 30,
  maxDrawdownPct: 0,
  leverageEnabled: false,
  updatedAt: new Date().toISOString(),
};

test('canOpenPaperTrade prevents capital reuse and enforces 5 USDT minimum', () => {
  const lowAmount = canOpenPaperTrade({
    account: spotAccount,
    notionalUsdt: 3,
    openTradesForSymbol: 0,
  });
  assert.equal(lowAmount.ok, false);

  const overFreeBalance = canOpenPaperTrade({
    account: spotAccount,
    notionalUsdt: 25, // free is 30 - 10 = 20
    openTradesForSymbol: 0,
  });
  assert.equal(overFreeBalance.ok, false);

  const valid = canOpenPaperTrade({
    account: spotAccount,
    notionalUsdt: 10,
    openTradesForSymbol: 0,
  });
  assert.equal(valid.ok, true);
});

test('calculateEntryExecution and calculateTradeClose account for fees and slippage', () => {
  const entry = calculateEntryExecution(100, 'LONG', 10, 'spot');
  assert.ok(entry.executedEntryPrice > 100);
  assert.ok(entry.feeUsdt > 0);

  const trade: PaperTrade = {
    id: 1,
    signalUid: 'SIG-1',
    mode: 'spot',
    symbol: 'SOLUSDT',
    direction: 'LONG',
    entryPrice: entry.executedEntryPrice,
    exitPrice: null,
    quantity: entry.quantity,
    notionalUsdt: 10,
    feeUsdt: entry.feeUsdt,
    slippageUsdt: entry.slippageUsdt,
    tp1: 105,
    tp2: 110,
    tp3: 115,
    sl: 95,
    tp1Hit: 0,
    tp2Hit: 0,
    status: 'OPEN',
    pnlUsdt: 0,
    pnlPct: 0,
    openedAt: new Date().toISOString(),
    closedAt: null,
    closeReason: null,
  };

  const closed = calculateTradeClose({
    trade,
    rawExitPrice: 110,
    closeReason: 'TP2 Hit',
  });
  assert.ok(closed.netPnlUsdt > 0);
  assert.equal(evaluatePriceAgainstTrade(trade, 111), 'TP2');
  assert.equal(evaluatePriceAgainstTrade(trade, 94), 'SL');
});
