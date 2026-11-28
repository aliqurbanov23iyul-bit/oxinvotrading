import type { Candle, MarketCoin, Timeframe } from '../shared/types';
import { db, getSettings, writeSystemLog } from './db';

const BINANCE_REST_BASE = 'https://data-api.binance.vision';
const BINANCE_WS_URL = 'wss://data-stream.binance.vision:443/ws/!miniTicker@arr';
const MAX_PRICE_AGE_MS = 180_000;

const STABLE_EXCLUDES = new Set([
  'USDCUSDT',
  'FDUSDUSDT',
  'TUSDUSDT',
  'BUSDUSDT',
  'USDPUSDT',
  'DAIUSDT',
  'EURUSDT',
  'AEURUSDT',
  'USD1USDT',
]);

const COIN_NAMES: Record<string, string> = {
  BTC: 'Bitcoin',
  ETH: 'Ethereum',
  BNB: 'BNB',
  SOL: 'Solana',
  XRP: 'Ripple',
  ADA: 'Cardano',
  DOGE: 'Dogecoin',
  AVAX: 'Avalanche',
  TRX: 'TRON',
  DOT: 'Polkadot',
  LINK: 'Chainlink',
  TON: 'Toncoin',
  MATIC: 'Polygon',
  POL: 'Polygon',
  LTC: 'Litecoin',
  BCH: 'Bitcoin Cash',
  UNI: 'Uniswap',
  ATOM: 'Cosmos',
  NEAR: 'NEAR Protocol',
  APT: 'Aptos',
  ARB: 'Arbitrum',
  OP: 'Optimism',
  SUI: 'Sui',
  INJ: 'Injective',
  FIL: 'Filecoin',
  AAVE: 'Aave',
  ETC: 'Ethereum Classic',
  XLM: 'Stellar',
  HBAR: 'Hedera',
  ICP: 'Internet Computer',
  VET: 'VeChain',
  ALGO: 'Algorand',
  FTM: 'Fantom',
  RUNE: 'THORChain',
  PEPE: 'Pepe',
  SHIB: 'Shiba Inu',
  WIF: 'dogwifhat',
  RENDER: 'Render',
  FET: 'Artificial Superintelligence',
  TAO: 'Bittensor',
  SEI: 'Sei',
  TIA: 'Celestia',
  STX: 'Stacks',
  IMX: 'Immutable',
};

export interface BinanceStatus {
  restStatus: 'online' | 'degraded' | 'offline';
  wsStatus: 'online' | 'degraded' | 'offline';
  lastRestSuccessAt: string | null;
  lastWsMessageAt: string | null;
  lastError: string | null;
  trackedCount: number;
}

class BinanceService {
  private ws: WebSocket | null = null;
  private wsReconnectTimer: NodeJS.Timeout | null = null;
  private wsBackoffMs = 2000;
  private running = false;
  private cooldownUntil = 0;
  private wsHeartbeat: NodeJS.Timeout | null = null;
  private lastRestCallMs = 0;

  public livePrices = new Map<string, { price: number; change24h: number; volume24h: number; high24h: number; low24h: number; updatedAtMs: number }>();

  public status: BinanceStatus = {
    restStatus: 'offline',
    wsStatus: 'offline',
    lastRestSuccessAt: null,
    lastWsMessageAt: null,
    lastError: null,
    trackedCount: 0,
  };

  private onPriceTickCallbacks: Array<(symbol: string, price: number) => void> = [];

  public onPriceTick(cb: (symbol: string, price: number) => void) {
    this.onPriceTickCallbacks.push(cb);
  }

  public getFreshPrice(symbol: string) {
    const tick = this.livePrices.get(symbol);
    return tick && Date.now() - tick.updatedAtMs <= MAX_PRICE_AGE_MS ? tick : undefined;
  }

  private async fetchWithBackoff(pathWithQuery: string, retries = 2): Promise<unknown> {
    let lastError = new Error('Binance Public API unavailable');
    for (let attempt = 0; attempt <= retries; attempt++) {
      if (Date.now() < this.cooldownUntil) break;
      const slot = Math.max(Date.now(), this.lastRestCallMs + 150);
      this.lastRestCallMs = slot;
      if (slot > Date.now()) await new Promise((resolve) => setTimeout(resolve, slot - Date.now()));
      if (Date.now() < this.cooldownUntil) break;
      try {
        const response = await fetch(BINANCE_REST_BASE + pathWithQuery, { signal: AbortSignal.timeout(8000) });
        if (response.status === 429 || response.status === 418) {
          this.cooldownUntil = Date.now() + 1000 * Math.max(60, Number(response.headers.get('retry-after')) || 0);
          throw new Error('Binance Public API rate limit: HTTP ' + response.status);
        }
        if (!response.ok) throw new Error('Binance Public API HTTP ' + response.status);
        const data: unknown = await response.json();
        this.status.restStatus = 'online';
        this.status.lastRestSuccessAt = new Date().toISOString();
        return data;
      } catch (error) {
        lastError = error instanceof Error ? error : new Error(String(error));
        if (Date.now() < this.cooldownUntil) break;
        if (attempt < retries) await new Promise((resolve) => setTimeout(resolve, 700 * 2 ** attempt));
      }
    }
    this.status.restStatus = 'offline';
    this.status.lastError = lastError.message;
    throw lastError;
  }

  public startWebSocket() {
    if (this.running) return;
    this.running = true;
    this.connectWebSocket();
  }

  public stopWebSocket() {
    this.running = false;
    if (this.wsHeartbeat) clearTimeout(this.wsHeartbeat);
    if (this.wsReconnectTimer) {
      clearTimeout(this.wsReconnectTimer);
      this.wsReconnectTimer = null;
    }
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        // ignore
      }
      this.ws = null;
    }
    this.status.wsStatus = 'offline';
  }

  private connectWebSocket() {
    if (!this.running) return;
    try {
      const ws = new WebSocket(BINANCE_WS_URL);
      this.ws = ws;
      const refreshHeartbeat = () => {
        if (this.wsHeartbeat) clearTimeout(this.wsHeartbeat);
        this.wsHeartbeat = setTimeout(() => ws.close(), 30_000);
      };
      refreshHeartbeat();

      ws.addEventListener('open', () => {
        this.wsBackoffMs = 2000;
        this.status.wsStatus = 'online';
        this.status.lastError = null;
        writeSystemLog('INFO', 'WebSocket', 'Binance canlı WebSocket bağlantısı quruldu.');
      });

      ws.addEventListener('message', (event) => {
        try {
          const payload = JSON.parse(String(event.data)) as Array<{
            E: number;
            s: string;
            c: string;
            o: string;
            h: string;
            l: string;
            q: string;
          }>;
          if (this.ws !== ws || !this.running || !Array.isArray(payload)) return;
          refreshHeartbeat();
          const nowMs = Date.now();
          this.status.lastWsMessageAt = new Date(nowMs).toISOString();
          this.status.wsStatus = 'online';

          for (const ticker of payload) {
            if (!ticker.s || !ticker.s.endsWith('USDT')) continue;
            const price = Number(ticker.c);
            const open = Number(ticker.o);
            const high24h = Number(ticker.h);
            const low24h = Number(ticker.l);
            const volume24h = Number(ticker.q);
            if (!Number.isFinite(price) || price <= 0 || !Number.isFinite(ticker.E) ||
                Math.abs(nowMs - ticker.E) > MAX_PRICE_AGE_MS) continue;
            const change24h = open > 0 ? ((price - open) / open) * 100 : 0;

            if (this.livePrices.has(ticker.s)) {
              this.livePrices.set(ticker.s, {
                price,
                change24h,
                volume24h,
                high24h,
                low24h,
                updatedAtMs: ticker.E,
              });
              for (const cb of this.onPriceTickCallbacks) {
                cb(ticker.s, price);
              }
            }
          }
        } catch {
          // ignore malformed ticker frame
        }
      });

      ws.addEventListener('close', () => {
        if (this.ws !== ws) return;
        if (this.wsHeartbeat) clearTimeout(this.wsHeartbeat);
        this.status.wsStatus = 'degraded';
        if (this.running) {
          this.scheduleWsReconnect();
        }
      });

      ws.addEventListener('error', () => {
        this.status.wsStatus = 'offline';
        this.status.lastError = 'Binance WebSocket bağlantı xətası';
      });
    } catch (err) {
      this.status.wsStatus = 'offline';
      this.status.lastError = err instanceof Error ? err.message : String(err);
      this.scheduleWsReconnect();
    }
  }

  private scheduleWsReconnect() {
    if (!this.running || this.wsReconnectTimer) return;
    const wait = this.wsBackoffMs;
    this.wsBackoffMs = Math.min(this.wsBackoffMs * 2, 60000);
    this.wsReconnectTimer = setTimeout(() => {
      this.wsReconnectTimer = null;
      this.connectWebSocket();
    }, wait);
  }

  public async scanTopPairs(): Promise<MarketCoin[]> {
    const settings = getSettings();
    const limit = settings.coinCount;
    const watchlistSet = new Set(settings.watchlist.map((s) => s.toUpperCase().trim()));

    const data = (await this.fetchWithBackoff('/api/v3/ticker/24hr')) as Array<{
      symbol: string;
      lastPrice: string;
      priceChangePercent: string;
      quoteVolume: string;
      highPrice: string;
      lowPrice: string;
      closeTime: number;
    }>;

    const filtered = data
      .filter((item) => {
        if (!item.symbol.endsWith('USDT') || STABLE_EXCLUDES.has(item.symbol)) return false;
        if (!Number.isFinite(item.closeTime) || Math.abs(Date.now() - item.closeTime) > MAX_PRICE_AGE_MS) return false;
        const price = Number(item.lastPrice);
        const vol = Number(item.quoteVolume);
        return Number.isFinite(price) && price > 0 && Number.isFinite(vol) && vol > 1_000_000;
      })
      .sort((a, b) => {
        const aWatch = watchlistSet.has(a.symbol) ? 1 : 0;
        const bWatch = watchlistSet.has(b.symbol) ? 1 : 0;
        if (aWatch !== bWatch) return bWatch - aWatch;
        return Number(b.quoteVolume) - Number(a.quoteVolume);
      })
      .slice(0, limit);

    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();

    const upsertStmt = db.prepare(`
      INSERT INTO market_snapshots (
        symbol, base_asset, name, price, change_24h, volume_24h, high_24h, low_24h, volatility, trend, source
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'binance')
      ON CONFLICT(symbol) DO UPDATE SET
        price = excluded.price,
        change_24h = excluded.change_24h,
        volume_24h = excluded.volume_24h,
        high_24h = excluded.high_24h,
        low_24h = excluded.low_24h,
        volatility = excluded.volatility
    `);

    db.exec('BEGIN;');
    try {
      for (const item of filtered) {
        const baseAsset = item.symbol.replace(/USDT$/, '');
        const name = COIN_NAMES[baseAsset] || baseAsset;
        const price = Number(item.lastPrice);
        const change24h = Number(item.priceChangePercent);
        const volume24h = Number(item.quoteVolume);
        const high24h = Number(item.highPrice);
        const low24h = Number(item.lowPrice);
        const volatility = low24h > 0 ? Number((((high24h - low24h) / low24h) * 100).toFixed(2)) : 0;
        const trend = change24h > 1.5 ? 'Yüksəliş' : change24h < -1.5 ? 'Eniş' : 'Yan';

        this.livePrices.set(item.symbol, {
          price,
          change24h,
          volume24h,
          high24h,
          low24h,
          updatedAtMs: item.closeTime,
        });

        upsertStmt.run(item.symbol, baseAsset, name, price, change24h, volume24h, high24h, low24h, volatility, trend);
      }
      db.exec('COMMIT;');
    } catch (err) {
      db.exec('ROLLBACK;');
      throw err;
    }

    for (const item of filtered) {
      const tick = this.getFreshPrice(item.symbol);
      if (tick) for (const callback of this.onPriceTickCallbacks) callback(item.symbol, tick.price);
    }
    this.status.trackedCount = filtered.length;
    this.status.lastRestSuccessAt = nowIso;
    return this.getCachedMarketCoins();
  }

  public getCachedMarketCoins(): MarketCoin[] {
    const rows = db
      .prepare(`SELECT * FROM market_snapshots ORDER BY volume_24h DESC LIMIT 120`)
      .all() as Array<Record<string, unknown>>;
    return rows.map((r) => {
      const sym = String(r.symbol);
      const live = this.getFreshPrice(sym);
      return {
        symbol: sym,
        baseAsset: String(r.base_asset),
        name: String(r.name),
        price: live ? live.price : Number(r.price),
        change24h: live ? live.change24h : Number(r.change_24h),
        volume24h: live ? live.volume24h : Number(r.volume_24h),
        high24h: live ? live.high24h : Number(r.high_24h),
        low24h: live ? live.low24h : Number(r.low_24h),
        volatility: Number(r.volatility),
        trend: String(r.trend),
        rsi14: r.rsi_14 === null ? null : Number(r.rsi_14),
        macdLine: r.macd_line === null ? null : Number(r.macd_line),
        macdSignal: r.macd_signal === null ? null : Number(r.macd_signal),
        macdHist: r.macd_hist === null ? null : Number(r.macd_hist),
        ema20: r.ema_20 === null ? null : Number(r.ema_20),
        ema50: r.ema_50 === null ? null : Number(r.ema_50),
        atr14: r.atr_14 === null ? null : Number(r.atr_14),
        bbUpper: r.bb_upper === null ? null : Number(r.bb_upper),
        bbLower: r.bb_lower === null ? null : Number(r.bb_lower),
        adx14: r.adx_14 === null ? null : Number(r.adx_14),
        supportLevel: r.support_level === null ? null : Number(r.support_level),
        resistanceLevel: r.resistance_level === null ? null : Number(r.resistance_level),
        timeframe: (String(r.timeframe || '15m') as Timeframe),
        analyzedAt: r.analyzed_at ? String(r.analyzed_at) : null,
        source: String(r.source || 'binance'),
      };
    });
  }

  public async fetchKlines(
    symbol: string,
    interval: Timeframe,
    limit = 150,
    startTime?: number,
    endTime?: number
  ): Promise<Candle[]> {
    const params = new URLSearchParams({
      symbol: symbol.toUpperCase(),
      interval,
      limit: String(Math.min(1000, Math.max(20, limit))),
    });
    if (startTime) params.set('startTime', String(startTime));
    if (endTime) params.set('endTime', String(endTime));

    const raw = (await this.fetchWithBackoff(`/api/v3/klines?${params.toString()}`)) as Array<
      [number, string, string, string, string, string, number]
    >;

    return raw.map((k) => ({
      openTime: Number(k[0]),
      open: Number(k[1]),
      high: Number(k[2]),
      low: Number(k[3]),
      close: Number(k[4]),
      volume: Number(k[5]),
      closeTime: Number(k[6]),
    }));
  }

  public async fetchOrderBookImbalance(symbol: string): Promise<{
    imbalance: number | null;
    bidLiquidityUsdt: number | null;
    askLiquidityUsdt: number | null;
  }> {
    try {
      const raw = (await this.fetchWithBackoff(`/api/v3/depth?symbol=${encodeURIComponent(symbol)}&limit=20`)) as {
        bids: [string, string][];
        asks: [string, string][];
      };
      const bidLiquidityUsdt = raw.bids.reduce((sum, [p, q]) => sum + Number(p) * Number(q), 0);
      const askLiquidityUsdt = raw.asks.reduce((sum, [p, q]) => sum + Number(p) * Number(q), 0);
      const total = bidLiquidityUsdt + askLiquidityUsdt;
      const imbalance = total > 0 ? (bidLiquidityUsdt - askLiquidityUsdt) / total : 0;
      return { imbalance, bidLiquidityUsdt, askLiquidityUsdt };
    } catch {
      return { imbalance: null, bidLiquidityUsdt: null, askLiquidityUsdt: null };
    }
  }
}

export const binanceService = new BinanceService();
