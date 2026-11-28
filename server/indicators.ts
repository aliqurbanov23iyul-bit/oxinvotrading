import type { Candle, RiskLevel, TechnicalEvaluation, TechnicalIndicators, Timeframe } from '../shared/types';

export function calculateSMA(values: number[], period: number): number[] {
  if (period <= 0 || values.length < period) return [];
  const result: number[] = [];
  let sum = 0;
  for (let i = 0; i < values.length; i++) {
    sum += values[i];
    if (i >= period) {
      sum -= values[i - period];
    }
    if (i >= period - 1) {
      result.push(sum / period);
    }
  }
  return result;
}

export function calculateEMA(values: number[], period: number): number[] {
  if (period <= 0 || values.length < period) return [];
  const k = 2 / (period + 1);
  const result: number[] = [];
  let ema = values.slice(0, period).reduce((acc, v) => acc + v, 0) / period;
  result.push(ema);
  for (let i = period; i < values.length; i++) {
    ema = values[i] * k + ema * (1 - k);
    result.push(ema);
  }
  return result;
}

export function calculateRSI(closes: number[], period = 14): number[] {
  if (closes.length <= period) return [];
  const gains: number[] = [];
  const losses: number[] = [];
  for (let i = 1; i < closes.length; i++) {
    const diff = closes[i] - closes[i - 1];
    gains.push(diff > 0 ? diff : 0);
    losses.push(diff < 0 ? Math.abs(diff) : 0);
  }

  let avgGain = gains.slice(0, period).reduce((a, b) => a + b, 0) / period;
  let avgLoss = losses.slice(0, period).reduce((a, b) => a + b, 0) / period;
  const rsi: number[] = [];

  const toRsi = (g: number, l: number) => {
    if (l === 0) return g === 0 ? 50 : 100;
    const rs = g / l;
    return 100 - 100 / (1 + rs);
  };

  rsi.push(toRsi(avgGain, avgLoss));
  for (let i = period; i < gains.length; i++) {
    avgGain = (avgGain * (period - 1) + gains[i]) / period;
    avgLoss = (avgLoss * (period - 1) + losses[i]) / period;
    rsi.push(toRsi(avgGain, avgLoss));
  }
  return rsi;
}

export function calculateMACD(
  closes: number[],
  fastPeriod = 12,
  slowPeriod = 26,
  signalPeriod = 9
): { macdLine: number[]; signalLine: number[]; histogram: number[] } {
  if (closes.length < slowPeriod + signalPeriod) {
    return { macdLine: [], signalLine: [], histogram: [] };
  }
  const emaFast = calculateEMA(closes, fastPeriod);
  const emaSlow = calculateEMA(closes, slowPeriod);
  const offset = slowPeriod - fastPeriod;
  const macdLine: number[] = [];
  for (let i = 0; i < emaSlow.length; i++) {
    macdLine.push(emaFast[i + offset] - emaSlow[i]);
  }
  const signalLine = calculateEMA(macdLine, signalPeriod);
  const sigOffset = signalPeriod - 1;
  const histogram: number[] = [];
  for (let i = 0; i < signalLine.length; i++) {
    histogram.push(macdLine[i + sigOffset] - signalLine[i]);
  }
  return {
    macdLine: macdLine.slice(sigOffset),
    signalLine,
    histogram,
  };
}

export function calculateATR(candles: Candle[], period = 14): number[] {
  if (candles.length <= period) return [];
  const trs: number[] = [];
  for (let i = 1; i < candles.length; i++) {
    const c = candles[i];
    const prevClose = candles[i - 1].close;
    const tr = Math.max(
      c.high - c.low,
      Math.abs(c.high - prevClose),
      Math.abs(c.low - prevClose)
    );
    trs.push(tr);
  }
  let atr = trs.slice(0, period).reduce((a, b) => a + b, 0) / period;
  const result = [atr];
  for (let i = period; i < trs.length; i++) {
    atr = (atr * (period - 1) + trs[i]) / period;
    result.push(atr);
  }
  return result;
}

export function calculateBollingerBands(
  closes: number[],
  period = 20,
  stdDevMultiplier = 2
): { upper: number; middle: number; lower: number } {
  if (closes.length < period) {
    const last = closes[closes.length - 1] ?? 0;
    return { upper: last, middle: last, lower: last };
  }
  const slice = closes.slice(-period);
  const mean = slice.reduce((a, b) => a + b, 0) / period;
  const variance = slice.reduce((a, b) => a + (b - mean) ** 2, 0) / period;
  const stdDev = Math.sqrt(variance);
  return {
    upper: mean + stdDevMultiplier * stdDev,
    middle: mean,
    lower: mean - stdDevMultiplier * stdDev,
  };
}

export function calculateADX(
  candles: Candle[],
  period = 14
): { adx: number; plusDi: number; minusDi: number } {
  if (candles.length < period * 2 + 1) {
    return { adx: 15, plusDi: 20, minusDi: 20 };
  }

  const trList: number[] = [];
  const plusDmList: number[] = [];
  const minusDmList: number[] = [];

  for (let i = 1; i < candles.length; i++) {
    const curr = candles[i];
    const prev = candles[i - 1];
    const upMove = curr.high - prev.high;
    const downMove = prev.low - curr.low;
    const plusDm = upMove > downMove && upMove > 0 ? upMove : 0;
    const minusDm = downMove > upMove && downMove > 0 ? downMove : 0;
    const tr = Math.max(
      curr.high - curr.low,
      Math.abs(curr.high - prev.close),
      Math.abs(curr.low - prev.close)
    );
    trList.push(tr);
    plusDmList.push(plusDm);
    minusDmList.push(minusDm);
  }

  let smoothTr = trList.slice(0, period).reduce((a, b) => a + b, 0);
  let smoothPlusDm = plusDmList.slice(0, period).reduce((a, b) => a + b, 0);
  let smoothMinusDm = minusDmList.slice(0, period).reduce((a, b) => a + b, 0);

  const dxList: number[] = [];
  let lastPlusDi = 0;
  let lastMinusDi = 0;

  for (let i = period; i < trList.length; i++) {
    smoothTr = smoothTr - smoothTr / period + trList[i];
    smoothPlusDm = smoothPlusDm - smoothPlusDm / period + plusDmList[i];
    smoothMinusDm = smoothMinusDm - smoothMinusDm / period + minusDmList[i];

    const plusDi = smoothTr > 0 ? (100 * smoothPlusDm) / smoothTr : 0;
    const minusDi = smoothTr > 0 ? (100 * smoothMinusDm) / smoothTr : 0;
    const diSum = plusDi + minusDi;
    const dx = diSum > 0 ? (100 * Math.abs(plusDi - minusDi)) / diSum : 0;
    dxList.push(dx);
    lastPlusDi = plusDi;
    lastMinusDi = minusDi;
  }

  if (dxList.length < period) {
    return { adx: dxList[dxList.length - 1] ?? 15, plusDi: lastPlusDi, minusDi: lastMinusDi };
  }

  let adx = dxList.slice(0, period).reduce((a, b) => a + b, 0) / period;
  for (let i = period; i < dxList.length; i++) {
    adx = (adx * (period - 1) + dxList[i]) / period;
  }

  return { adx, plusDi: lastPlusDi, minusDi: lastMinusDi };
}

export function findSupportResistance(candles: Candle[], lookback = 40): { support: number; resistance: number } {
  const slice = candles.slice(-Math.min(lookback, candles.length));
  if (slice.length === 0) return { support: 0, resistance: 0 };
  let minLow = Infinity;
  let maxHigh = -Infinity;
  for (const c of slice) {
    if (c.low < minLow) minLow = c.low;
    if (c.high > maxHigh) maxHigh = c.high;
  }
  return { support: minLow, resistance: maxHigh };
}

export function computeIndicators(candles: Candle[]): TechnicalIndicators {
  const closes = candles.map((c) => c.close);
  const volumes = candles.map((c) => c.volume);
  const lastPrice = closes[closes.length - 1] ?? 0;

  const rsiArr = calculateRSI(closes, 14);
  const rsi14 = rsiArr[rsiArr.length - 1] ?? 50;

  const macd = calculateMACD(closes, 12, 26, 9);
  const macdLine = macd.macdLine[macd.macdLine.length - 1] ?? 0;
  const macdSignal = macd.signalLine[macd.signalLine.length - 1] ?? 0;
  const macdHist = macd.histogram[macd.histogram.length - 1] ?? 0;

  const ema20Arr = calculateEMA(closes, 20);
  const ema50Arr = calculateEMA(closes, 50);
  const sma20Arr = calculateSMA(closes, 20);
  const ema20 = ema20Arr[ema20Arr.length - 1] ?? lastPrice;
  const ema50 = ema50Arr[ema50Arr.length - 1] ?? lastPrice;
  const sma20 = sma20Arr[sma20Arr.length - 1] ?? lastPrice;

  const atrArr = calculateATR(candles, 14);
  const atr14 = atrArr[atrArr.length - 1] ?? lastPrice * 0.01;

  const bb = calculateBollingerBands(closes, 20, 2);
  const adxData = calculateADX(candles, 14);

  const volSmaArr = calculateSMA(volumes, 20);
  const volSma = volSmaArr[volSmaArr.length - 1] ?? volumes[volumes.length - 1] ?? 1;
  const lastVol = volumes[volumes.length - 1] ?? 0;
  const volumeRatio = volSma > 0 ? lastVol / volSma : 1;

  // Buy pressure proxy from recent 10 candles' close position within high-low range
  const recent = candles.slice(-10);
  let buyRatioSum = 0;
  for (const c of recent) {
    const range = c.high - c.low;
    buyRatioSum += range > 0 ? (c.close - c.low) / range : 0.5;
  }
  const buyPressurePct = recent.length > 0 ? (buyRatioSum / recent.length) * 100 : 50;

  const roc5 =
    closes.length > 5 && closes[closes.length - 6] > 0
      ? ((lastPrice - closes[closes.length - 6]) / closes[closes.length - 6]) * 100
      : 0;
  const roc14 =
    closes.length > 14 && closes[closes.length - 15] > 0
      ? ((lastPrice - closes[closes.length - 15]) / closes[closes.length - 15]) * 100
      : 0;

  const sr = findSupportResistance(candles, 40);

  let trend: 'Yüksəliş' | 'Eniş' | 'Yan' = 'Yan';
  if (ema20 > ema50 * 1.0015 && lastPrice > ema20 && adxData.adx >= 18) {
    trend = 'Yüksəliş';
  } else if (ema20 < ema50 * 0.9985 && lastPrice < ema20 && adxData.adx >= 18) {
    trend = 'Eniş';
  }

  return {
    rsi14,
    macdLine,
    macdSignal,
    macdHist,
    ema20,
    ema50,
    sma20,
    atr14,
    bbUpper: bb.upper,
    bbMiddle: bb.middle,
    bbLower: bb.lower,
    adx14: adxData.adx,
    plusDi: adxData.plusDi,
    minusDi: adxData.minusDi,
    volumeRatio,
    buyPressurePct,
    roc5,
    roc14,
    support: sr.support,
    resistance: sr.resistance,
    trend,
  };
}

export function evaluateTechnicalStrategy(
  candles: Candle[],
  timeframe: Timeframe
): TechnicalEvaluation {
  if (candles.length < 55) {
    return {
      direction: 'HOLD',
      timeframe,
      indicators: computeIndicators(candles),
      reasons: ['Yetərli tarixi şam məlumatı yoxdur (minimum 55 şam tələb olunur).'],
      bullScore: 0,
      bearScore: 0,
      riskLevel: 'Orta',
    };
  }

  const ind = computeIndicators(candles);
  const closes = candles.map((c) => c.close);
  const price = closes[closes.length - 1];
  const macd = calculateMACD(closes, 12, 26, 9);
  const prevHist = macd.histogram[macd.histogram.length - 2] ?? ind.macdHist;

  let bullScore = 0;
  let bearScore = 0;
  const bullReasons: string[] = [];
  const bearReasons: string[] = [];

  // 1. EMA Trend alignment
  if (ind.ema20 > ind.ema50 && price > ind.ema20) {
    bullScore += 2;
    bullReasons.push(`EMA20 (${ind.ema20.toPrecision(5)}) > EMA50 (${ind.ema50.toPrecision(5)}) yüksəliş trendini təsdiqləyir.`);
  } else if (ind.ema20 < ind.ema50 && price < ind.ema20) {
    bearScore += 2;
    bearReasons.push(`EMA20 (${ind.ema20.toPrecision(5)}) < EMA50 (${ind.ema50.toPrecision(5)}) eniş trendini göstərir.`);
  }

  // 2. RSI momentum zone
  if (ind.rsi14 >= 32 && ind.rsi14 <= 58 && ind.roc5 > 0) {
    bullScore += 1.5;
    bullReasons.push(`RSI(14) = ${ind.rsi14.toFixed(1)} neytral/yüksəliş zonasındadır, həddindən artıq alış yoxdur.`);
  } else if (ind.rsi14 < 30) {
    bullScore += 1.5;
    bullReasons.push(`RSI(14) = ${ind.rsi14.toFixed(1)} həddindən artıq satış zonasından dönüş ehtimalı göstərir.`);
  } else if (ind.rsi14 >= 42 && ind.rsi14 <= 68 && ind.roc5 < 0) {
    bearScore += 1.5;
    bearReasons.push(`RSI(14) = ${ind.rsi14.toFixed(1)} zəifləyən momentumla eniş təzyiqini göstərir.`);
  } else if (ind.rsi14 > 72) {
    bearScore += 1.5;
    bearReasons.push(`RSI(14) = ${ind.rsi14.toFixed(1)} həddindən artıq alış zonasındadır.`);
  }

  // 3. MACD momentum & histogram turn
  if (ind.macdLine > ind.macdSignal && ind.macdHist > 0 && ind.macdHist >= prevHist) {
    bullScore += 2;
    bullReasons.push('MACD siqnal xəttinin üzərindədir və histogram güclənir.');
  } else if (ind.macdLine < ind.macdSignal && ind.macdHist < 0 && ind.macdHist <= prevHist) {
    bearScore += 2;
    bearReasons.push('MACD siqnal xəttinin altındadır və mənfi histogram dərinləşir.');
  }

  // 4. ADX Trend Strength
  if (ind.adx14 >= 22) {
    if (ind.plusDi > ind.minusDi) {
      bullScore += 1.5;
      bullReasons.push(`ADX = ${ind.adx14.toFixed(1)} güclü alıcı trend (+DI > -DI) göstərir.`);
    } else if (ind.minusDi > ind.plusDi) {
      bearScore += 1.5;
      bearReasons.push(`ADX = ${ind.adx14.toFixed(1)} güclü satıcı trend (-DI > +DI) göstərir.`);
    }
  }

  // 5. Volume & Buy/Sell Pressure confirmation
  if (ind.volumeRatio >= 1.15) {
    if (ind.buyPressurePct >= 55) {
      bullScore += 1.5;
      bullReasons.push(`Həcm 20-şam ortalamasından ${ind.volumeRatio.toFixed(2)}x yüksəkdir (alış təzyiqi ${ind.buyPressurePct.toFixed(0)}%).`);
    } else if (ind.buyPressurePct <= 45) {
      bearScore += 1.5;
      bearReasons.push(`Həcm 20-şam ortalamasından ${ind.volumeRatio.toFixed(2)}x yüksəkdir (satış təzyiqi ${(100 - ind.buyPressurePct).toFixed(0)}%).`);
    }
  }

  // 6. Bollinger Band position
  if (price > ind.bbMiddle && price < ind.bbUpper * 0.995) {
    bullScore += 1;
    bullReasons.push('Qiymət Bollinger orta xəttinin üzərində sabit hərəkət edir.');
  } else if (price < ind.bbMiddle && price > ind.bbLower * 1.005) {
    bearScore += 1;
    bearReasons.push('Qiymət Bollinger orta xəttinin altında təzyiq altındadır.');
  }

  const atrPct = price > 0 ? (ind.atr14 / price) * 100 : 1;
  const riskLevel: RiskLevel = atrPct > 2.5 ? 'Yüksək' : atrPct > 1.2 ? 'Orta' : 'Aşağı';

  if (bullScore >= 5.5 && bullScore - bearScore >= 2.5) {
    return {
      direction: 'LONG',
      timeframe,
      indicators: ind,
      reasons: bullReasons,
      bullScore,
      bearScore,
      riskLevel,
    };
  }

  if (bearScore >= 5.5 && bearScore - bullScore >= 2.5) {
    return {
      direction: 'SHORT',
      timeframe,
      indicators: ind,
      reasons: bearReasons,
      bullScore,
      bearScore,
      riskLevel,
    };
  }

  return {
    direction: 'HOLD',
    timeframe,
    indicators: ind,
    reasons: [
      `Aydın trend üstünlüyü yoxdur (Alış balı: ${bullScore.toFixed(1)}, Satış balı: ${bearScore.toFixed(1)}). Gözləmə (HOLD) tövsiyə olunur.`,
    ],
    bullScore,
    bearScore,
    riskLevel,
  };
}
