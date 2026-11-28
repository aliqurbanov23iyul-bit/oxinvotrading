export type Timeframe = '1m' | '5m' | '15m' | '1h' | '4h';

export type SignalDirection = 'LONG' | 'SHORT';
export type DecisionAction = 'LONG' | 'SHORT' | 'HOLD' | 'REJECTED';

export type SignalStatus =
  | 'Pending'
  | 'Active'
  | 'TP1 Hit'
  | 'TP2 Hit'
  | 'TP3 Hit'
  | 'Stop Loss Hit'
  | 'Expired'
  | 'Cancelled'
  | 'Rejected';

export type RiskLevel = 'Aşağı' | 'Orta' | 'Yüksək';

export type PaperMode = 'spot' | 'futures';

export interface Candle {
  openTime: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  closeTime: number;
}

export interface TechnicalIndicators {
  rsi14: number;
  macdLine: number;
  macdSignal: number;
  macdHist: number;
  ema20: number;
  ema50: number;
  sma20: number;
  atr14: number;
  bbUpper: number;
  bbMiddle: number;
  bbLower: number;
  adx14: number;
  plusDi: number;
  minusDi: number;
  volumeRatio: number;
  buyPressurePct: number;
  roc5: number;
  roc14: number;
  support: number;
  resistance: number;
  trend: 'Yüksəliş' | 'Eniş' | 'Yan';
}

export interface TechnicalEvaluation {
  direction: DecisionAction;
  timeframe: Timeframe;
  indicators: TechnicalIndicators;
  reasons: string[];
  bullScore: number;
  bearScore: number;
  riskLevel: RiskLevel;
}

export interface MarketCoin {
  symbol: string;
  baseAsset: string;
  name: string;
  price: number;
  change24h: number;
  volume24h: number;
  high24h: number;
  low24h: number;
  volatility: number;
  trend: 'Yüksəliş' | 'Eniş' | 'Yan' | string;
  rsi14: number | null;
  macdLine: number | null;
  macdSignal: number | null;
  macdHist: number | null;
  ema20: number | null;
  ema50: number | null;
  atr14: number | null;
  bbUpper: number | null;
  bbLower: number | null;
  adx14: number | null;
  supportLevel: number | null;
  resistanceLevel: number | null;
  timeframe: Timeframe;
  analyzedAt: string | null;
  source: string;
}

export interface SignalRecord {
  id: number;
  signalUid: string;
  symbol: string;
  direction: SignalDirection;
  entryPrice: number;
  entryLow: number;
  entryHigh: number;
  tp1: number;
  tp2: number;
  tp3: number;
  sl: number;
  riskReward: number;
  timeframe: Timeframe;
  riskLevel: RiskLevel;
  reason: string;
  status: SignalStatus;
  exitPrice: number | null;
  pnlPct: number | null;
  expiresAt: string;
  createdAt: string;
  updatedAt: string;
  closedAt: string | null;
}

export interface PaperAccount {
  mode: PaperMode;
  initialBalance: number;
  currentBalance: number;
  lockedMargin: number;
  realizedPnl: number;
  totalTrades: number;
  winningTrades: number;
  losingTrades: number;
  peakBalance: number;
  maxDrawdownPct: number;
  leverageEnabled: boolean;
  updatedAt: string;
}

export interface PaperTrade {
  id: number;
  signalUid: string | null;
  mode: PaperMode;
  symbol: string;
  direction: SignalDirection;
  entryPrice: number;
  exitPrice: number | null;
  quantity: number;
  notionalUsdt: number;
  feeUsdt: number;
  slippageUsdt: number;
  tp1: number;
  tp2: number;
  tp3: number;
  sl: number;
  tp1Hit: number;
  tp2Hit: number;
  status: 'OPEN' | 'CLOSED';
  pnlUsdt: number;
  pnlPct: number;
  openedAt: string;
  closedAt: string | null;
  closeReason: string | null;
}

export interface NewsItem {
  id: number;
  externalId: string;
  title: string;
  source: string;
  url: string;
  publishedAt: string;
  analyzedAt: string;
  sentiment: 'Müsbət' | 'Mənfi' | 'Neytral';
  sentimentScore: number;
  category: string;
  summary: string;
}

export interface TelegramAllowEntry {
  id: number;
  telegramId: string;
  label: string;
  username: string | null;
  isActive: boolean;
  isConnected: boolean;
  lastSeenAt: string | null;
  createdAt: string;
}

export interface TelegramMessageLog {
  id: number;
  telegramId: string;
  direction: 'IN' | 'OUT';
  messageType: string;
  content: string;
  status: string;
  error: string | null;
  createdAt: string;
}

export interface SystemLogEntry {
  id: number;
  level: 'INFO' | 'WARN' | 'ERROR';
  module: string;
  message: string;
  createdAt: string;
}

export interface ModuleHealth {
  key: string;
  name: string;
  status: 'online' | 'degraded' | 'offline' | 'not_configured';
  detail: string;
  lastHeartbeat: string | null;
  lastError: string | null;
}

export interface SystemSettings {
  coinCount: number;
  watchlist: string[];
  scannerIntervalSec: number;
  analysisIntervalSec: number;
  newsIntervalSec: number;
  activeStrategies: string[];
  activeTimeframes: Timeframe[];
  aiProvider: 'none' | 'gemini' | 'ollama';
  riskLevel: RiskLevel;
  minRiskReward: number;
  maxOpenTrades: number;
  capitalPerTradeUsdt: number;
  maxDailyLossUsdt: number;
  telegramNotifySignals: boolean;
  telegramNotifyTpSl: boolean;
  telegramNotifyDaily: boolean;
  paperTradingEnabled: boolean;
  dailyReportTime: string;
  emergencyStop: boolean;
}

export interface AIModuleStatus {
  id: string;
  name: string;
  category: 'ML' | 'LLM';
  enabled: boolean;
  status: 'Active' | 'Idle' | 'Not Configured' | 'Untrained' | 'Offline' | 'Error';
  modelName: string;
  lastAnalysisAt: string | null;
  analysisCount: number;
  errorCount: number;
  detail: string;
  trainedVersion?: string | null;
  accuracy?: number | null;
}

export interface BacktestRequest {
  symbol: string;
  timeframe: Timeframe;
  strategy: string;
  startDate: string;
  endDate: string;
  initialCapital: number;
  feePct: number;
  slippagePct: number;
}

export interface BacktestTrade {
  direction: SignalDirection;
  entryTime: string;
  exitTime: string;
  entryPrice: number;
  exitPrice: number;
  pnlUsdt: number;
  pnlPct: number;
  reason: string;
}

export interface BacktestResult {
  symbol: string;
  timeframe: Timeframe;
  strategy: string;
  candleCount: number;
  initialCapital: number;
  finalCapital: number;
  netPnlUsdt: number;
  netPnlPct: number;
  totalTrades: number;
  winningTrades: number;
  losingTrades: number;
  winRatePct: number;
  profitFactor: number;
  maxDrawdownPct: number;
  trades: BacktestTrade[];
  equityCurve: { time: string; equity: number }[];
}
