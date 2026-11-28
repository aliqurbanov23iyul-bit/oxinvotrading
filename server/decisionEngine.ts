import type {
  DecisionAction,
  RiskLevel,
  SignalDirection,
  SignalRecord,
  SystemSettings,
  TechnicalEvaluation,
} from '../shared/types';

export interface DecisionInput {
  symbol: string;
  price: number;
  marketUpdatedAtMs: number;
  nowMs: number;
  technical: TechnicalEvaluation;
  newsSentimentScore: number; // -1 to +1
  orderBookImbalance: number; // -1 to +1 (positive = bid heavy)
  mlPrediction?: { direction: 'LONG' | 'SHORT' | 'NEUTRAL'; isTrained: boolean } | null;
  aiNote?: string | null;
  activeSignals: SignalRecord[];
  openPaperTradesCount: number;
  dailyPnlUsdt: number;
  settings: SystemSettings;
}

export interface DecisionOutput {
  action: DecisionAction;
  direction?: SignalDirection;
  entryPrice?: number;
  entryLow?: number;
  entryHigh?: number;
  tp1?: number;
  tp2?: number;
  tp3?: number;
  sl?: number;
  riskReward?: number;
  riskLevel: RiskLevel;
  reasons: string[];
  expiresAt?: string;
}

export function roundPrice(price: number): number {
  if (price >= 1000) return Number(price.toFixed(2));
  if (price >= 10) return Number(price.toFixed(3));
  if (price >= 1) return Number(price.toFixed(4));
  return Number(price.toFixed(6));
}

export function evaluateDecision(input: DecisionInput): DecisionOutput {
  const {
    symbol,
    price,
    marketUpdatedAtMs,
    nowMs,
    technical,
    newsSentimentScore,
    orderBookImbalance,
    mlPrediction,
    aiNote,
    activeSignals,
    openPaperTradesCount,
    dailyPnlUsdt,
    settings,
  } = input;

  // 1. Emergency Stop check
  if (settings.emergencyStop) {
    return {
      action: 'REJECTED',
      riskLevel: technical.riskLevel,
      reasons: ['Emergency Stop aktivdir — yeni siqnalların yaradılması dayandırılıb.'],
    };
  }

  // 2. Market freshness check (reject stale data > 3 minutes)
  if (nowMs - marketUpdatedAtMs > 3 * 60 * 1000 || price <= 0) {
    return {
      action: 'REJECTED',
      riskLevel: technical.riskLevel,
      reasons: ['Bazar məlumatı köhnəlmiş və ya etibarsızdır (3 dəqiqədən köhnə).'],
    };
  }

  // 3. Technical evaluation gate
  if (technical.direction === 'HOLD' || technical.direction === 'REJECTED') {
    return {
      action: 'HOLD',
      riskLevel: technical.riskLevel,
      reasons: technical.reasons,
    };
  }

  const direction: SignalDirection = technical.direction;

  // 4. Duplicate signal guard
  const duplicate = activeSignals.find(
    (s) => s.symbol === symbol && (s.status === 'Active' || s.status === 'Pending')
  );
  if (duplicate) {
    return {
      action: 'REJECTED',
      riskLevel: technical.riskLevel,
      reasons: [`${symbol} üçün artıq aktiv siqnal mövcuddur (${duplicate.signalUid}).`],
    };
  }

  // 5. Daily loss limit & max open trades check
  if (dailyPnlUsdt <= -Math.abs(settings.maxDailyLossUsdt)) {
    return {
      action: 'REJECTED',
      riskLevel: 'Yüksək',
      reasons: [`Günlük maksimum virtual zərər limiti (-${settings.maxDailyLossUsdt} USDT) aşılıb.`],
    };
  }

  if (openPaperTradesCount >= settings.maxOpenTrades) {
    return {
      action: 'REJECTED',
      riskLevel: technical.riskLevel,
      reasons: [`Maksimum açıq əməliyyat sayına (${settings.maxOpenTrades}) çatılıb.`],
    };
  }

  // 6. Risk filter: High risk rejected if user configured strict Low risk
  if (settings.riskLevel === 'Aşağı' && technical.riskLevel === 'Yüksək') {
    return {
      action: 'REJECTED',
      riskLevel: technical.riskLevel,
      reasons: ['Volatillik yüksəkdir, seçilmiş Aşağı risk profilinə uyğun deyil.'],
    };
  }

  // 7. Combine news sentiment & order book imbalance check
  const reasons = [...technical.reasons];
  if (direction === 'LONG' && newsSentimentScore <= -0.5) {
    return {
      action: 'REJECTED',
      riskLevel: 'Yüksək',
      reasons: ['Xəbər sentimenti kəskin mənfi olduğu üçün LONG siqnalı rədd edildi.'],
    };
  }
  if (direction === 'SHORT' && newsSentimentScore >= 0.5) {
    return {
      action: 'REJECTED',
      riskLevel: 'Yüksək',
      reasons: ['Xəbər sentimenti kəskin müsbət olduğu üçün SHORT siqnalı rədd edildi.'],
    };
  }

  if (direction === 'LONG' && orderBookImbalance > 0.12) {
    reasons.push(`Order Book alış dəstəyi müsbətdir (+${(orderBookImbalance * 100).toFixed(0)}%).`);
  } else if (direction === 'SHORT' && orderBookImbalance < -0.12) {
    reasons.push(`Order Book satış təzyiqi üstündür (${(orderBookImbalance * 100).toFixed(0)}%).`);
  }

  // Optional trained ML confirmation note (never used if untrained)
  if (mlPrediction && mlPrediction.isTrained) {
    if (mlPrediction.direction !== 'NEUTRAL' && mlPrediction.direction !== direction) {
      return {
        action: 'HOLD',
        riskLevel: technical.riskLevel,
        reasons: [`ML modeli (${mlPrediction.direction}) texniki istiqamətlə (${direction}) ziddiyyət təşkil edir.`],
      };
    }
    if (mlPrediction.direction === direction) {
      reasons.push(`Təlim edilmiş ML modeli ${direction} istiqamətini dəstəkləyir.`);
    }
  }

  if (aiNote) {
    reasons.push(aiNote);
  }

  // 8. Calculate Entry, TP1/TP2/TP3, SL using ATR
  const atr = Math.max(technical.indicators.atr14, price * 0.004);
  const slDist = atr * 1.5;
  const entryLow = roundPrice(price * 0.9985);
  const entryHigh = roundPrice(price * 1.0015);
  const entryPrice = roundPrice(price);

  let sl: number;
  let tp1: number;
  let tp2: number;
  let tp3: number;

  if (direction === 'LONG') {
    sl = roundPrice(price - slDist);
    tp1 = roundPrice(price + slDist * 1.2);
    tp2 = roundPrice(price + slDist * 2.0);
    tp3 = roundPrice(price + slDist * 3.0);
  } else {
    sl = roundPrice(price + slDist);
    tp1 = roundPrice(price - slDist * 1.2);
    tp2 = roundPrice(price - slDist * 2.0);
    tp3 = roundPrice(price - slDist * 3.0);
  }

  const risk = Math.abs(entryPrice - sl);
  const reward = Math.abs(tp2 - entryPrice);
  const riskReward = risk > 0 ? Number((reward / risk).toFixed(2)) : 0;

  if (riskReward < settings.minRiskReward) {
    return {
      action: 'REJECTED',
      riskLevel: technical.riskLevel,
      reasons: [`Risk/Reward nisbəti (${riskReward}) minimum tələbdən (${settings.minRiskReward}) aşağıdır.`],
    };
  }

  const validityMsMap: Record<string, number> = {
    '1m': 30 * 60 * 1000,
    '5m': 2 * 60 * 60 * 1000,
    '15m': 6 * 60 * 60 * 1000,
    '1h': 18 * 60 * 60 * 1000,
    '4h': 48 * 60 * 60 * 1000,
  };
  const expiresAt = new Date(nowMs + (validityMsMap[technical.timeframe] ?? 4 * 60 * 60 * 1000)).toISOString();

  return {
    action: direction,
    direction,
    entryPrice,
    entryLow,
    entryHigh,
    tp1,
    tp2,
    tp3,
    sl,
    riskReward,
    riskLevel: technical.riskLevel,
    reasons,
    expiresAt,
  };
}
