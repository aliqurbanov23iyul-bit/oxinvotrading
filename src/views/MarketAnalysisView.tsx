import React, { useCallback, useEffect, useState } from 'react';
import { RefreshCw, Search, Zap, Newspaper, FlaskConical, ExternalLink } from 'lucide-react';
import { apiFetch, formatDateTime, formatPrice, formatVolume } from '../lib/api';
import { useToast } from '../components/ToastProvider';
import type { BacktestResult, MarketCoin, NewsItem, Timeframe } from '../../shared/types';

interface MarketPayload {
  coins: MarketCoin[];
  binanceStatus: {
    restStatus: string;
    wsStatus: string;
    lastRestSuccessAt: string | null;
    lastWsMessageAt: string | null;
    lastError: string | null;
    trackedCount: number;
  };
  news: NewsItem[];
  newsStatus: {
    economicEvents: { title: string; startsAt: string; source: string }[];
    economicCalendarStatus: 'offline' | 'online';
    status: string;
    lastScanAt: string | null;
    lastError: string | null;
    fearGreed: { value: number; classification: string; updatedAt: string } | null;
  };
}

export function MarketAnalysisView() {
  const { notify } = useToast();
  const [tab, setTab] = useState<'scanner' | 'news' | 'backtest'>('scanner');
  const [data, setData] = useState<MarketPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [timeframe, setTimeframe] = useState<Timeframe>('15m');
  const [scanning, setScanning] = useState(false);
  const [analyzingSym, setAnalyzingSym] = useState<string | null>(null);

  // Backtesting state
  const [btSymbol, setBtSymbol] = useState('BTCUSDT');
  const [btTimeframe, setBtTimeframe] = useState<Timeframe>('15m');
  const [btStart, setBtStart] = useState('2026-10-01');
  const [btEnd, setBtEnd] = useState('2026-11-28');
  const [btCapital, setBtCapital] = useState(30);
  const [btFee, setBtFee] = useState(0.1);
  const [btSlippage, setBtSlippage] = useState(0.05);
  const [btRunning, setBtRunning] = useState(false);
  const [btResult, setBtResult] = useState<BacktestResult | null>(null);

  const loadMarket = useCallback(async () => {
    try {
      const res = await apiFetch<MarketPayload>('/api/market');
      setData(res);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Bazar məlumatı yüklənmədi.', 'error');
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    loadMarket();
    const timer = setInterval(loadMarket, 15000);
    return () => clearInterval(timer);
  }, [loadMarket]);

  const handleScanMarket = async () => {
    setScanning(true);
    try {
      await apiFetch('/api/market/scan', { method: 'POST' });
      notify('Binance bazar skanı yeniləndi.', 'success');
      await loadMarket();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Binance API əlçatan deyil.', 'error');
    } finally {
      setScanning(false);
    }
  };

  const handleAnalyzeCoin = async (symbol: string) => {
    setAnalyzingSym(symbol);
    try {
      const res = await apiFetch<{
        result: { action: string; reasons: string[]; signal?: { signalUid: string } };
      }>('/api/market/analyze-coin', {
        method: 'POST',
        body: JSON.stringify({ symbol, timeframe }),
      });
      const r = res.result;
      notify(
        r.signal
          ? `${symbol} (${timeframe}): ${r.action} siqnalı yaradıldı (${r.signal.signalUid})`
          : `${symbol} (${timeframe}): ${r.action} — ${r.reasons[0] || ''}`,
        r.signal ? 'success' : 'info'
      );
      await loadMarket();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Analiz xətası.', 'error');
    } finally {
      setAnalyzingSym(null);
    }
  };

  const handleScanNews = async () => {
    setScanning(true);
    try {
      await apiFetch('/api/news/scan', { method: 'POST' });
      notify('Xəbər və sentiment skanı tamamlandı.', 'success');
      await loadMarket();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Xəbər skanı alınmadı.', 'error');
    } finally {
      setScanning(false);
    }
  };

  const handleRunBacktest = async (e: React.FormEvent) => {
    e.preventDefault();
    setBtRunning(true);
    try {
      const res = await apiFetch<{ result: BacktestResult }>('/api/backtest', {
        method: 'POST',
        body: JSON.stringify({
          symbol: btSymbol,
          timeframe: btTimeframe,
          strategy: 'multi_indicator_v1',
          startDate: btStart,
          endDate: btEnd,
          initialCapital: Number(btCapital),
          feePct: Number(btFee),
          slippagePct: Number(btSlippage),
        }),
      });
      setBtResult(res.result);
      notify('Backtest tamamlandı.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Backtest icra edilmədi.', 'error');
    } finally {
      setBtRunning(false);
    }
  };

  const filteredCoins = (data?.coins || []).filter(
    (c) =>
      c.symbol.toLowerCase().includes(search.toLowerCase()) ||
      c.name.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="space-y-5">
      {/* Sub-navigation tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-slate-800/80">
          <button
            type="button"
            onClick={() => setTab('scanner')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
              tab === 'scanner'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
            }`}
          >
            Bazar Skaneri & İndikatorlar
          </button>
          <button
            type="button"
            onClick={() => setTab('news')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
              tab === 'news'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
            }`}
          >
            Xəbərlər & Sentiment
          </button>
          <button
            type="button"
            onClick={() => setTab('backtest')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
              tab === 'backtest'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
            }`}
          >
            Backtesting
          </button>
        </div>

        {data && (
          <div className="text-xs text-slate-500 dark:text-slate-400">
            Binance WS: <strong className="text-slate-700 dark:text-slate-200">{data.binanceStatus.wsStatus}</strong>
            <span className="mx-2" aria-hidden="true">·</span>
            İzlənən: <strong className="font-mono">{data.coins.length}</strong> cütlük
          </div>
        )}
      </div>

      {/* Tab 1: Market Scanner */}
      {tab === 'scanner' && (
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5 flex-1">
              <div className="relative min-w-[220px] flex-1 max-w-xs">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Coin axtar (BTC, ETH, SOL...)"
                  aria-label="Coin axtar"
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 pl-9 pr-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500/40"
                />
              </div>

              <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800">
                {(['1m', '5m', '15m', '1h', '4h'] as Timeframe[]).map((tf) => (
                  <button
                    key={tf}
                    type="button"
                    onClick={() => setTimeframe(tf)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-mono uppercase cursor-pointer ${
                      timeframe === tf
                        ? 'bg-sky-600 text-white'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                    }`}
                  >
                    {tf}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              disabled={scanning}
              onClick={handleScanMarket}
              className="inline-flex items-center gap-2 rounded-xl bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white px-4 py-2 text-xs font-medium cursor-pointer whitespace-nowrap"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${scanning ? 'animate-spin' : ''}`} />
              <span>{scanning ? 'Skan edilir...' : 'Bazar Məlumatlarını Yenilə'}</span>
            </button>
          </div>

          {loading && !data ? (
            <div className="h-64 rounded-xl bg-slate-100 dark:bg-slate-800 animate-pulse" />
          ) : filteredCoins.length === 0 ? (
            <div className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">
              {data?.binanceStatus.lastError
                ? `Binance Public API xətası: ${data.binanceStatus.lastError}`
                : 'Bazar məlumatı tapılmadı. Yeniləmə düyməsini sıxın.'}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                    <th className="py-2.5 pr-3 font-medium">Coin</th>
                    <th className="py-2.5 px-3 font-medium text-right">Qiymət (USDT)</th>
                    <th className="py-2.5 px-3 font-medium text-right">24s Dəyişim</th>
                    <th className="py-2.5 px-3 font-medium text-right">Həcm</th>
                    <th className="py-2.5 px-3 font-medium">Trend</th>
                    <th className="py-2.5 px-3 font-medium text-right">Volatillik</th>
                    <th className="py-2.5 px-3 font-medium text-right">RSI</th>
                    <th className="py-2.5 px-3 font-medium text-right">MACD</th>
                    <th className="py-2.5 px-3 font-medium text-right">EMA20</th>
                    <th className="py-2.5 px-3 font-medium text-right">ATR</th>
                    <th className="py-2.5 px-3 font-medium text-right">Son Analiz</th>
                    <th className="py-2.5 pl-3 font-medium text-right">Əməliyyat</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                  {filteredCoins.map((c) => (
                    <tr key={c.symbol} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="py-2.5 pr-3 whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          <span className="w-6 h-6 rounded-lg bg-sky-50 dark:bg-sky-950 text-sky-700 dark:text-sky-300 font-bold text-[10px] flex items-center justify-center shrink-0">
                            {c.baseAsset.slice(0, 3)}
                          </span>
                          <div>
                            <div className="font-semibold text-slate-900 dark:text-white">{c.symbol}</div>
                            <div className="text-[11px] text-slate-400">{c.name}</div>
                          </div>
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100">
                        {formatPrice(c.price)}
                      </td>
                      <td
                        className={`py-2.5 px-3 text-right font-mono tabular-nums font-medium ${
                          c.change24h >= 0
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        {c.change24h >= 0 ? '+' : ''}
                        {c.change24h.toFixed(2)}%
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                        {formatVolume(c.volume24h)}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <span
                          className={
                            c.trend === 'Yüksəliş'
                              ? 'text-emerald-600 dark:text-emerald-400 font-medium'
                              : c.trend === 'Eniş'
                                ? 'text-rose-600 dark:text-rose-400 font-medium'
                                : 'text-slate-500'
                          }
                        >
                          {c.trend}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-500">
                        {c.volatility.toFixed(2)}%
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                        {c.rsi14 !== null ? c.rsi14.toFixed(1) : '—'}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                        {c.macdHist !== null ? c.macdHist.toFixed(4) : '—'}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                        {c.ema20 !== null ? formatPrice(c.ema20) : '—'}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                        {c.atr14 !== null ? formatPrice(c.atr14) : '—'}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-400 whitespace-nowrap">
                        {c.analyzedAt ? new Date(c.analyzedAt).toLocaleTimeString('az-AZ') : '—'}
                      </td>
                      <td className="py-2.5 pl-3 text-right">
                        <button
                          type="button"
                          disabled={analyzingSym === c.symbol}
                          onClick={() => handleAnalyzeCoin(c.symbol)}
                          className="inline-flex items-center gap-1 rounded-lg border border-sky-200 dark:border-sky-800 bg-sky-50 dark:bg-sky-950/50 hover:bg-sky-100 text-sky-700 dark:text-sky-300 px-2.5 py-1 text-[11px] font-medium cursor-pointer whitespace-nowrap"
                        >
                          <Zap className="w-3 h-3" />
                          <span>{analyzingSym === c.symbol ? '...' : 'Analiz et'}</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* News and the BLS release calendar share the same tab. */}
      {tab === 'news' && (
        <>
          <section className="mb-4 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-900">
            <h2 className="mb-2 text-sm font-semibold">İqtisadi təqvim</h2>
            {data?.newsStatus.economicCalendarStatus !== 'online' ? (
              <p className="text-xs text-slate-500">BLS təqvimi əlçatan deyil.</p>
            ) : data.newsStatus.economicEvents.length ? (
              <ul className="space-y-2 text-xs text-slate-500">
                {data.newsStatus.economicEvents.map((event) => (
                  <li key={event.title + event.startsAt}>{formatDateTime(event.startsAt)} · {event.title} · {event.source}</li>
                ))}
              </ul>
            ) : <p className="text-xs text-slate-500">Növbəti 30 gün üçün hadisə yoxdur.</p>}
          </section>
        <div className="space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs">
              <div className="text-xs text-slate-500 dark:text-slate-400">Fear &amp; Greed İndeksi</div>
              <div className="mt-2 text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                {data?.newsStatus.fearGreed ? `${data.newsStatus.fearGreed.value} / 100` : 'Əlçatan deyil'}
              </div>
              <div className="mt-1 text-xs text-slate-500">
                {data?.newsStatus.fearGreed?.classification || 'Məlumat mənbəyi gözlənilir'}
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs">
              <div className="text-xs text-slate-500 dark:text-slate-400">Xəbər Skaneri Statusu</div>
              <div className="mt-2 text-lg font-semibold text-slate-900 dark:text-white">
                {data?.newsStatus.status === 'online'
                  ? 'Aktiv (RSS / API)'
                  : data?.newsStatus.status === 'degraded'
                    ? 'Qismən Aktiv'
                    : 'Bağlantı Yoxdur'}
              </div>
              <div className="mt-1 text-xs text-slate-400 truncate">
                {data?.newsStatus.lastError || `Son yoxlama: ${formatDateTime(data?.newsStatus.lastScanAt)}`}
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs flex items-center justify-between">
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400">Real Mənbələr</div>
                <div className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                  CoinDesk, Cointelegraph RSS, Alternative.me
                </div>
              </div>
              <button
                type="button"
                disabled={scanning}
                onClick={handleScanNews}
                className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white px-3.5 py-2 text-xs font-medium cursor-pointer whitespace-nowrap"
              >
                <Newspaper className="w-3.5 h-3.5" />
                <span>Xəbərləri Yenilə</span>
              </button>
            </div>
          </div>

          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-4">
              Toplanmış Real Bazar Xəbərləri ({data?.news.length || 0})
            </h3>
            {!data || data.news.length === 0 ? (
              <div className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">
                Real xəbər mənbəyindən məlumat əldə edilməyib (saxta xəbər yaradılmır). Bağlantını yoxlayıb &ldquo;Xəbərləri Yenilə&rdquo; düyməsini sıxın.
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {data.news.map((item) => (
                  <div key={item.id} className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="space-y-1 min-w-0">
                      <a
                        href={item.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-900 dark:text-slate-100 hover:text-sky-600 dark:hover:text-sky-400"
                      >
                        <span>{item.title}</span>
                        <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                      </a>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                        <span>{item.source}</span>
                        <span aria-hidden="true">·</span>
                        <span>{item.category}</span>
                        <span aria-hidden="true">·</span>
                        <span>Dərc: {formatDateTime(item.publishedAt)}</span>
                        <span aria-hidden="true">·</span>
                        <span>Analiz: {formatDateTime(item.analyzedAt)}</span>
                      </div>
                    </div>
                    <div className="shrink-0 text-xs font-semibold">
                      <span
                        className={
                          item.sentiment === 'Müsbət'
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : item.sentiment === 'Mənfi'
                              ? 'text-rose-600 dark:text-rose-400'
                              : 'text-slate-500'
                        }
                      >
                        {item.sentiment} ({item.sentimentScore >= 0 ? '+' : ''}
                        {item.sentimentScore})
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
        </>
      )}

      {/* Tab 3: Backtesting */}
      {tab === 'backtest' && (
        <div className="space-y-5">
          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-1">
              Tarixi Strategiya Testi (Look-Ahead Bias Qorumalı)
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
              Yalnız şam bağlandıqdan sonra növbəti şamın açılışında icra edilən causal walk-forward simulyasiya.
            </p>
            <form onSubmit={handleRunBacktest} className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3 items-end">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Coin</label>
                <input
                  type="text"
                  value={btSymbol}
                  onChange={(e) => setBtSymbol(e.target.value.toUpperCase())}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Timeframe</label>
                <select
                  value={btTimeframe}
                  onChange={(e) => setBtTimeframe(e.target.value as Timeframe)}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs"
                >
                  <option value="1m">1M</option>
                  <option value="5m">5M</option>
                  <option value="15m">15M</option>
                  <option value="1h">1H</option>
                  <option value="4h">4H</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Başlanğıc</label>
                <input
                  type="date"
                  value={btStart}
                  onChange={(e) => setBtStart(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-2 text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Son</label>
                <input
                  type="date"
                  value={btEnd}
                  onChange={(e) => setBtEnd(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-2 text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Kapital (USDT)</label>
                <input
                  type="number"
                  min={10}
                  step="1"
                  value={btCapital}
                  onChange={(e) => setBtCapital(Number(e.target.value))}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Komissiya % / Slippage %</label>
                <div className="flex gap-1.5">
                  <input
                    type="number"
                    step="0.01"
                    value={btFee}
                    onChange={(e) => setBtFee(Number(e.target.value))}
                    className="w-1/2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2 py-2 text-xs font-mono"
                  />
                  <input
                    type="number"
                    step="0.01"
                    value={btSlippage}
                    onChange={(e) => setBtSlippage(Number(e.target.value))}
                    className="w-1/2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2 py-2 text-xs font-mono"
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={btRunning}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white px-4 py-2 text-xs font-medium cursor-pointer whitespace-nowrap"
              >
                <FlaskConical className="w-3.5 h-3.5" />
                <span>{btRunning ? 'Test edilir...' : 'Backtest Başlat'}</span>
              </button>
            </form>
          </section>

          {btResult && (
            <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
                <div>
                  <div className="text-xs text-slate-500">Son Kapital</div>
                  <div className="text-lg font-bold font-mono tabular-nums">${btResult.finalCapital}</div>
                </div>
                <div>
                  <div className="text-xs text-slate-500">Xalis PnL</div>
                  <div
                    className={`text-lg font-bold font-mono tabular-nums ${
                      btResult.netPnlUsdt >= 0 ? 'text-emerald-600' : 'text-rose-600'
                    }`}
                  >
                    {btResult.netPnlUsdt >= 0 ? '+' : ''}
                    {btResult.netPnlUsdt} USDT ({btResult.netPnlPct}%)
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-500">Əməliyyat Sayı</div>
                  <div className="text-lg font-bold font-mono tabular-nums">{btResult.totalTrades}</div>
                </div>
                <div>
                  <div className="text-xs text-slate-500">Win Rate</div>
                  <div className="text-lg font-bold font-mono tabular-nums">{btResult.winRatePct}%</div>
                </div>
                <div>
                  <div className="text-xs text-slate-500">Profit Factor</div>
                  <div className="text-lg font-bold font-mono tabular-nums">{btResult.profitFactor}</div>
                </div>
                <div>
                  <div className="text-xs text-slate-500">Max Drawdown</div>
                  <div className="text-lg font-bold font-mono tabular-nums text-rose-600">{btResult.maxDrawdownPct}%</div>
                </div>
              </div>

              {btResult.trades.length > 0 && (
                <div className="overflow-x-auto pt-2">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                        <th className="py-2 pr-3 font-medium">İstiqamət</th>
                        <th className="py-2 px-3 font-medium">Giriş</th>
                        <th className="py-2 px-3 font-medium">Çıxış</th>
                        <th className="py-2 px-3 font-medium text-right">PnL (USDT)</th>
                        <th className="py-2 pl-3 font-medium">Səbəb</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {btResult.trades.map((t, idx) => (
                        <tr key={idx}>
                          <td className="py-2 pr-3 font-semibold">{t.direction}</td>
                          <td className="py-2 px-3 font-mono tabular-nums">{t.entryPrice}</td>
                          <td className="py-2 px-3 font-mono tabular-nums">{t.exitPrice}</td>
                          <td
                            className={`py-2 px-3 text-right font-mono tabular-nums font-medium ${
                              t.pnlUsdt >= 0 ? 'text-emerald-600' : 'text-rose-600'
                            }`}
                          >
                            {t.pnlUsdt >= 0 ? '+' : ''}
                            {t.pnlUsdt} ({t.pnlPct}%)
                          </td>
                          <td className="py-2 pl-3 text-slate-500 truncate max-w-xs">{t.reason}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}
        </div>
      )}
    </div>
  );
}
