import { binanceService } from './binanceService';
import { evaluateTechnicalStrategy } from './indicators';
import { roundPrice } from './decisionEngine';
import type { BacktestRequest, BacktestResult, BacktestTrade, Candle, SignalDirection } from '../shared/types';

export function runWalkForwardBacktest(
  candles: Candle[],
  req: BacktestRequest
): BacktestResult {
  if (candles.length < 70) {
    throw new Error('Backtest üçün ən azı 70 tarixi şam tələb olunur.');
  }

  const feeRate = Math.max(0, req.feePct) / 100;
  const slippageRate = Math.max(0, req.slippagePct) / 100;
  let capital = req.initialCapital;
  let peakCapital = capital;
  let maxDrawdownPct = 0;

  let activePos: {
    direction: SignalDirection;
    entryPrice: number;
    entryTime: string;
    quantity: number;
    notional: number;
    entryFee: number;
    tp2: number;
    sl: number;
    reason: string;
  } | null = null;

  const trades: BacktestTrade[] = [];
  const equityCurve: Array<{ time: string; equity: number }> = [
    { time: new Date(candles[55].openTime).toISOString(), equity: Number(capital.toFixed(2)) },
  ];

  // Strictly causal walk-forward loop: at index i, ONLY candles[0..i] are visible!
  for (let i = 55; i < candles.length - 1; i++) {
    const currentCandle = candles[i];
    const nextCandle = candles[i + 1];

    if (activePos) {
      let exitPrice: number | null = null;
      let exitReason = '';

      if (activePos.direction === 'LONG') {
        if (currentCandle.low <= activePos.sl) {
          exitPrice = activePos.sl * (1 - slippageRate);
          exitReason = 'Stop Loss';
        } else if (currentCandle.high >= activePos.tp2) {
          exitPrice = activePos.tp2 * (1 - slippageRate);
          exitReason = 'Take Profit 2';
        }
      } else {
        if (currentCandle.high >= activePos.sl) {
          exitPrice = activePos.sl * (1 + slippageRate);
          exitReason = 'Stop Loss';
        } else if (currentCandle.low <= activePos.tp2) {
          exitPrice = activePos.tp2 * (1 + slippageRate);
          exitReason = 'Take Profit 2';
        }
      }

      if (exitPrice !== null) {
        const exitFee = activePos.quantity * exitPrice * feeRate;
        const grossPnl =
          activePos.direction === 'LONG'
            ? (exitPrice - activePos.entryPrice) * activePos.quantity
            : (activePos.entryPrice - exitPrice) * activePos.quantity;
        const netPnl = grossPnl - activePos.entryFee - exitFee;
        const pnlPct = activePos.notional > 0 ? (netPnl / activePos.notional) * 100 : 0;

        capital += netPnl;
        peakCapital = Math.max(peakCapital, capital);
        const dd = peakCapital > 0 ? ((peakCapital - capital) / peakCapital) * 100 : 0;
        maxDrawdownPct = Math.max(maxDrawdownPct, dd);

        trades.push({
          direction: activePos.direction,
          entryTime: activePos.entryTime,
          exitTime: new Date(currentCandle.closeTime).toISOString(),
          entryPrice: roundPrice(activePos.entryPrice),
          exitPrice: roundPrice(exitPrice),
          pnlUsdt: Number(netPnl.toFixed(4)),
          pnlPct: Number(pnlPct.toFixed(2)),
          reason: `${exitReason} (${activePos.reason})`,
        });

        equityCurve.push({
          time: new Date(currentCandle.closeTime).toISOString(),
          equity: Number(capital.toFixed(2)),
        });
        activePos = null;
        continue;
      }
    }

    if (!activePos && capital >= 5) {
      const windowSlice = candles.slice(Math.max(0, i - 100), i + 1);
      const evalRes = evaluateTechnicalStrategy(windowSlice, req.timeframe);
      if (evalRes.direction === 'LONG' || evalRes.direction === 'SHORT') {
        const dir = evalRes.direction;
        const rawEntry = nextCandle.open; // Enter on next candle open (no look-ahead!)
        const entryPrice = dir === 'LONG' ? rawEntry * (1 + slippageRate) : rawEntry * (1 - slippageRate);
        const atr = Math.max(evalRes.indicators.atr14, entryPrice * 0.005);
        const slDist = atr * 1.5;
        const sl = dir === 'LONG' ? entryPrice - slDist : entryPrice + slDist;
        const tp2 = dir === 'LONG' ? entryPrice + slDist * 2.0 : entryPrice - slDist * 2.0;

        const notional = Math.min(capital, capital * 0.33);
        const quantity = notional / entryPrice;
        const entryFee = notional * feeRate;

        activePos = {
          direction: dir,
          entryPrice,
          entryTime: new Date(nextCandle.openTime).toISOString(),
          quantity,
          notional,
          entryFee,
          tp2,
          sl,
          reason: evalRes.reasons[0] || 'Texniki strategiya',
        };
      }
    }
  }

  let grossProfit = 0;
  let grossLoss = 0;
  let wins = 0;
  let losses = 0;
  for (const t of trades) {
    if (t.pnlUsdt >= 0) {
      wins++;
      grossProfit += t.pnlUsdt;
    } else {
      losses++;
      grossLoss += Math.abs(t.pnlUsdt);
    }
  }

  const netPnlUsdt = capital - req.initialCapital;
  const netPnlPct = req.initialCapital > 0 ? (netPnlUsdt / req.initialCapital) * 100 : 0;
  const winRatePct = trades.length > 0 ? (wins / trades.length) * 100 : 0;
  const profitFactor = grossLoss > 0 ? grossProfit / grossLoss : grossProfit > 0 ? grossProfit : 0;

  return {
    symbol: req.symbol.toUpperCase(),
    timeframe: req.timeframe,
    strategy: req.strategy,
    candleCount: candles.length,
    initialCapital: req.initialCapital,
    finalCapital: Number(capital.toFixed(2)),
    netPnlUsdt: Number(netPnlUsdt.toFixed(2)),
    netPnlPct: Number(netPnlPct.toFixed(2)),
    totalTrades: trades.length,
    winningTrades: wins,
    losingTrades: losses,
    winRatePct: Number(winRatePct.toFixed(1)),
    profitFactor: Number(profitFactor.toFixed(2)),
    maxDrawdownPct: Number(maxDrawdownPct.toFixed(2)),
    trades: trades.slice(-50).reverse(),
    equityCurve,
  };
}

export async function executeLiveBacktest(req: BacktestRequest): Promise<BacktestResult> {
  const startMs = Date.parse(req.startDate);
  const endMs = Date.parse(req.endDate);
  const candles = await binanceService.fetchKlines(
    req.symbol,
    req.timeframe,
    500,
    Number.isNaN(startMs) ? undefined : startMs,
    Number.isNaN(endMs) ? undefined : endMs
  );
  return runWalkForwardBacktest(candles, req);
}
