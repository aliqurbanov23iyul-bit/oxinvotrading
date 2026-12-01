import React, { useEffect, useId, useRef, useState } from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  BarChart3,
  ChevronDown,
  ChartNoAxesCombined,
  LayoutGrid,
  List,
  Search,
  Sparkles,
  Star,
  TrendingDown,
  TrendingUp
} from 'lucide-react';
import { api, ApiError, Badge, Card, Chart, frames, price, fmt, date, color } from './shared';
import { baseOf, displayName, type Translate } from './market-utils';
import { ActionButton, PriceFlash, SpotlightCard } from './components/effects';

export { baseOf };

export function CoinIcon({ symbol, size = 32 }: { symbol: string; size?: number }) {
  const base = baseOf(symbol);
  const [source, setSource] = useState(0);
  const sources = [
    `https://bin.bnbstatic.com/static/assets/logos/${base}.png`,
    `https://cdn.jsdelivr.net/npm/cryptocurrency-icons@0.18.1/svg/color/${base.toLowerCase()}.svg`
  ];
  return (
    <span
      className="inline-grid place-items-center shrink-0 rounded-full bg-[var(--surface-2)] border border-[var(--border)] text-[var(--cyan)] font-mono text-[10px] font-bold overflow-hidden"
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      {source < sources.length ? (
        <img
          src={sources[source]}
          alt=""
          loading="lazy"
          referrerPolicy="no-referrer"
          className="w-full h-full object-contain p-0.5"
          onError={() => setSource(v => v + 1)}
        />
      ) : (
        base.slice(0, 2)
      )}
    </span>
  );
}

export function PairPicker({
  symbol,
  change,
  pairs,
  t
}: {
  symbol: string;
  change: (s: string) => void;
  pairs: string[];
  t: Translate;
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, [open]);

  const matches = pairs.filter(s => (s + ' ' + displayName(s)).toLowerCase().includes(search.toLowerCase())).slice(0, 80);

  return (
    <div
      className="relative min-w-[200px]"
      ref={root}
      onKeyDown={e => {
        if (e.key === 'Escape') {
          setOpen(false);
          root.current?.querySelector('button')?.focus();
        }
      }}
    >
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        aria-label={t('Select trading pair', 'Ticarət cütünü seç')}
        onClick={() => {
          setOpen(!open);
          setSearch('');
        }}
        className="w-full flex items-center gap-2.5 px-3 py-2 min-h-[42px] rounded-xl border border-[var(--border)] bg-[var(--surface-2)] hover:border-[var(--cyan)]/60 transition-colors text-left"
      >
        <CoinIcon key={symbol} symbol={symbol} size={28} />
        <span className="grid min-w-0 flex-1">
          <b className="text-sm font-semibold text-[var(--text)] truncate">{baseOf(symbol)} / USDT</b>
          <small className="text-[11px] text-[var(--muted)] truncate">{displayName(symbol)}</small>
        </span>
        <ChevronDown size={15} className={`text-[var(--muted)] transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div
          id={id}
          className="absolute top-[calc(100%+6px)] left-0 z-30 w-[min(320px,82vw)] p-2.5 rounded-2xl border border-[var(--border-strong)] bg-[var(--surface-solid)] shadow-2xl"
        >
          <input
            autoFocus
            value={search}
            placeholder={t('Search coins…', 'Koin axtar…')}
            aria-label={t('Search coins', 'Koin axtar')}
            onChange={e => setSearch(e.target.value)}
            className="ox-input mb-2"
          />
          <div className="max-h-72 overflow-y-auto grid gap-1">
            {matches.map(pair => (
              <button
                type="button"
                key={pair}
                aria-pressed={symbol === pair}
                onClick={() => {
                  change(pair);
                  setOpen(false);
                  root.current?.querySelector('button')?.focus();
                }}
                className={`flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-left transition-colors ${
                  symbol === pair
                    ? 'bg-[var(--accent-soft)] text-[var(--text)] border border-[var(--accent)]/35'
                    : 'hover:bg-[var(--surface-2)] border border-transparent'
                }`}
              >
                <CoinIcon symbol={pair} size={26} />
                <span className="grid min-w-0">
                  <b className="text-xs font-semibold">{baseOf(pair)}</b>
                  <small className="text-[11px] text-[var(--muted)] truncate">{displayName(pair)}</small>
                </span>
              </button>
            ))}
            {!matches.length && <p className="text-xs text-[var(--muted)] p-3 text-center">{t('No matching active pairs', 'Uyğun aktiv cüt tapılmadı')}</p>}
          </div>
        </div>
      )}
    </div>
  );
}

export function usePairs() {
  const [pairs, setPairs] = useState<string[]>([]);
  useEffect(() => {
    let active = true;
    api('/market/pairs')
      .then(value => {
        if (active && Array.isArray(value)) setPairs(value);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);
  return pairs;
}

const curves = new Map<string, { at: number; values: number[] }>();

export function Spark({ symbol, change, t }: { symbol: string; change: number; t: Translate }) {
  const element = useRef<HTMLSpanElement>(null);
  const [on, setOn] = useState(false);
  const [values, setValues] = useState<number[]>([]);

  useEffect(() => {
    const observer = new IntersectionObserver(
      entries => {
        if (entries.some(entry => entry.isIntersecting)) {
          setOn(true);
          observer.disconnect();
        }
      },
      { rootMargin: '20px' }
    );
    if (element.current) observer.observe(element.current);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!on) return;
    let active = true;
    const fetchCurve = () => {
      const old = curves.get(symbol);
      if (old && Date.now() - old.at < 120000) {
        setValues(old.values);
        return;
      }
      api('/market/spark?' + new URLSearchParams({ symbol }))
        .then(result => {
          if (Array.isArray(result) && result.every(Number.isFinite)) {
            curves.set(symbol, { at: Date.now(), values: result });
            if (active) setValues(result);
          }
        })
        .catch(() => {});
    };
    const initial = setTimeout(fetchCurve, Math.floor(Math.random() * 650));
    const refresh = setInterval(fetchCurve, 120000);
    return () => {
      active = false;
      clearTimeout(initial);
      clearInterval(refresh);
    };
  }, [symbol, on]);

  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min;
  const points = values.map((v, i) => [1 + (i * 104) / Math.max(1, values.length - 1), range ? 27 - ((v - min) * 23) / range : 14].join(',')).join(' ');

  return (
    <span ref={element} className={`inline-flex items-center w-[106px] h-[30px] ${change < 0 ? 'text-[var(--crimson)]' : 'text-[var(--emerald)]'}`}>
      {values.length >= 2 ? (
        <svg viewBox="0 0 107 30" role="img" className="w-full h-full" aria-label={t('Last 24 hourly closes', 'Son 24 saatın bağlanış qiymətləri')}>
          <polyline points={points} fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinejoin="round" strokeLinecap="round" />
        </svg>
      ) : (
        <span className="text-xs text-[var(--muted)]">—</span>
      )}
    </span>
  );
}

function useWatchlist() {
  const [items, setItems] = useState<string[]>(() => {
    try {
      const v = JSON.parse(localStorage.getItem('ox-watchlist') || '[]');
      return Array.isArray(v) ? v.filter(s => typeof s === 'string') : [];
    } catch {
      return [];
    }
  });
  const toggle = (s: string) =>
    setItems(old => {
      const next = old.includes(s) ? old.filter(x => x !== s) : [...old.slice(-59), s];
      localStorage.setItem('ox-watchlist', JSON.stringify(next));
      return next;
    });
  return { items, toggle };
}

const formatPct = (n: number) => (Number.isFinite(n) ? (n >= 0 ? '+' : '') + fmt(n) + '%' : '—');
const compact = (n: number) => (Number.isFinite(n) ? Intl.NumberFormat(undefined, { notation: 'compact', maximumFractionDigits: 2 }).format(n) : '—');

type Quote = { symbol: string; price: number; change: number; volume: number; time: number };

export function LiveDesk({ watch, t, expire }: { watch: boolean; t: Translate; expire: () => void }) {
  const [rows, setRows] = useState<Quote[] | null>(null);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState<'featured' | 'change' | 'volume'>('featured');
  const [viewMode, setViewMode] = useState<'table' | 'heatmap'>('table');
  const { items, toggle } = useWatchlist();

  useEffect(() => {
    let active = true;
    let busy = false;
    const load = async () => {
      if (busy || document.hidden) return;
      busy = true;
      try {
        const query = watch ? '?' + new URLSearchParams({ watch: items.join(',') }) : '';
        const data = await api('/market/overview' + query);
        if (active) {
          setRows(data.rows);
          setError('');
        }
      } catch (e) {
        if (active) {
          if (e instanceof ApiError && e.status === 401) expire();
          else setError((e as Error).message);
        }
      } finally {
        busy = false;
      }
    };
    void load();
    const id = setInterval(load, 15000);
    return () => {
      active = false;
      clearInterval(id);
    };
  }, [watch, watch ? items.join(',') : '']);

  const shown = [...(rows ?? [])].filter(
    q => (!watch || items.includes(q.symbol)) && (q.symbol + ' ' + displayName(q.symbol)).toLowerCase().includes(search.toLowerCase())
  );
  if (sort !== 'featured') {
    shown.sort((a, b) => (Number.isFinite(b[sort]) ? b[sort] : -Infinity) - (Number.isFinite(a[sort]) ? a[sort] : -Infinity));
  }
  const updated = Math.max(0, ...shown.map(q => q.time || 0));

  return (
    <div className="grid gap-4">
      <div className="ox-glass rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[240px]">
          <label className="relative flex items-center flex-1 min-w-[200px] max-w-sm">
            <Search size={16} className="absolute left-3.5 text-[var(--muted)] pointer-events-none" />
            <input
              value={search}
              onChange={e => setSearch(e.target.value)}
              aria-label={t('Search markets', 'Bazarları axtar')}
              placeholder={t('Coin name or symbol…', 'Koin adı və ya simvolu…')}
              className="ox-input pl-10"
            />
          </label>
          <select
            value={sort}
            onChange={e => setSort(e.target.value as 'featured' | 'change' | 'volume')}
            aria-label={t('Sort markets', 'Bazarları sırala')}
            className="ox-input w-auto min-w-[170px]"
          >
            <option value="featured">{t('Featured markets', 'Seçilmiş bazarlar')}</option>
            <option value="change">{t('Top 24h gainers', '24s üzrə artım')}</option>
            <option value="volume">{t('Highest volume', 'Ən yüksək həcm')}</option>
          </select>
        </div>

        <div className="flex items-center gap-2.5">
          <div className="inline-flex p-1 rounded-xl bg-[var(--surface-2)] border border-[var(--border)]">
            <button
              type="button"
              onClick={() => setViewMode('table')}
              aria-pressed={viewMode === 'table'}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                viewMode === 'table' ? 'bg-[var(--accent)] text-white' : 'text-[var(--muted)] hover:text-[var(--text)]'
              }`}
            >
              <List size={14} /> {t('Table', 'Cədvəl')}
            </button>
            <button
              type="button"
              onClick={() => setViewMode('heatmap')}
              aria-pressed={viewMode === 'heatmap'}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                viewMode === 'heatmap' ? 'bg-[var(--accent)] text-white' : 'text-[var(--muted)] hover:text-[var(--text)]'
              }`}
            >
              <LayoutGrid size={14} /> {t('Heatmap', 'İstilik xəritəsi')}
            </button>
          </div>
          <span className="text-xs font-mono text-[var(--muted)] whitespace-nowrap hidden sm:inline">
            {updated ? `${t('Updated', 'Yenilənib')} ${date(updated)}` : 'Binance Spot'}
          </span>
        </div>
      </div>

      {error && (
        <p className="rounded-xl border border-[var(--crimson)]/35 bg-[var(--crimson)]/10 text-[var(--crimson)] px-4 py-3 text-sm" role="alert">
          {error}
          {rows ? t(' · Showing last received values', ' · Son alınmış dəyərlər göstərilir') : ''}
        </p>
      )}

      {!rows && !error && <div className="h-64 rounded-2xl bg-[var(--surface)] border border-[var(--border)] animate-pulse" role="status" aria-label={t('Loading markets', 'Bazarlar yüklənir')} />}

      {rows && viewMode === 'heatmap' && (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6 gap-3">
          {shown.map(q => {
            const pos = q.change >= 0;
            const intensity = Math.min(0.28, 0.06 + Math.abs(q.change || 0) * 0.025);
            return (
              <a
                key={q.symbol}
                href={'#market?symbol=' + q.symbol}
                className="group relative rounded-2xl p-4 border border-[var(--border)] hover:border-[var(--cyan)]/60 transition-all hover:-translate-y-0.5 flex flex-col justify-between gap-3"
                style={{
                  backgroundColor: pos ? `rgba(16, 185, 129, ${intensity})` : `rgba(244, 63, 94, ${intensity})`
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <CoinIcon symbol={q.symbol} size={28} />
                  <span className={`inline-flex items-center gap-0.5 font-mono text-xs font-semibold ${pos ? 'text-[var(--emerald)]' : 'text-[var(--crimson)]'}`}>
                    {pos ? <ArrowUpRight size={13} /> : <ArrowDownRight size={13} />}
                    {formatPct(q.change)}
                  </span>
                </div>
                <div>
                  <div className="font-semibold text-sm text-[var(--text)]">{baseOf(q.symbol)}</div>
                  <div className="font-mono text-xs text-[var(--muted)] tabular-nums">{price(q.price)}</div>
                </div>
              </a>
            );
          })}
        </div>
      )}

      {rows && viewMode === 'table' && (
        <Card
          title={watch ? t('Saved in this browser', 'Bu brauzerdə saxlanılanlar') : t('Binance USDT markets', 'Binance USDT bazarları')}
          action={<span className="text-xs font-mono text-[var(--muted)]">{shown.length} {t('pairs', 'cüt')}</span>}
        >
          <div className="overflow-x-auto -mx-1 px-1">
            <table className="w-full border-collapse text-left whitespace-nowrap tabular-nums text-[13px]">
              <thead>
                <tr className="border-b border-[var(--border)] text-[11px] uppercase tracking-wider text-[var(--muted)]">
                  <th className="py-2.5 px-2 w-10" aria-label={t('Watchlist', 'İzləmə siyahısı')} />
                  <th className="py-2.5 px-3">{t('Asset', 'Aktiv')}</th>
                  <th className="py-2.5 px-3 text-right">{t('Price', 'Qiymət')}</th>
                  <th className="py-2.5 px-3 text-right">24h</th>
                  <th className="py-2.5 px-3 text-right">{t('24h volume', '24s həcm')}</th>
                  <th className="py-2.5 px-3">{t('Last 24h', 'Son 24s')}</th>
                  <th className="py-2.5 px-3 text-right" />
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {shown.map(q => {
                  const watched = items.includes(q.symbol);
                  const pos = q.change >= 0;
                  return (
                    <tr key={q.symbol} className="hover:bg-[var(--accent-soft)]/50 transition-colors">
                      <td className="py-2.5 px-2">
                        <button
                          type="button"
                          onClick={() => toggle(q.symbol)}
                          aria-pressed={watched}
                          aria-label={t('Watch ', 'İzlə ') + baseOf(q.symbol)}
                          className={`p-1.5 rounded-lg transition-colors ${watched ? 'text-[var(--amber)]' : 'text-[var(--muted)] hover:text-[var(--text)]'}`}
                        >
                          <Star size={16} fill={watched ? 'currentColor' : 'none'} />
                        </button>
                      </td>
                      <td className="py-2.5 px-3">
                        <a href={'#market?symbol=' + q.symbol} className="flex items-center gap-2.5 group">
                          <CoinIcon symbol={q.symbol} size={30} />
                          <span className="grid">
                            <b className="font-semibold text-[var(--text)] group-hover:text-[var(--cyan)] transition-colors">{baseOf(q.symbol)}</b>
                            <small className="text-[11px] text-[var(--muted)]">{displayName(q.symbol)}</small>
                          </span>
                        </a>
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        <PriceFlash value={q.price} />
                        {Number.isFinite(q.price) && <span className="text-[11px] text-[var(--muted)] ml-1">USDT</span>}
                      </td>
                      <td className={`py-2.5 px-3 text-right font-mono font-medium ${Number.isFinite(q.change) ? color(q.change) : 'text-[var(--muted)]'}`}>
                        <span className="inline-flex items-center justify-end gap-1">
                          {Number.isFinite(q.change) && (pos ? <ArrowUpRight size={13} /> : <ArrowDownRight size={13} />)}
                          {formatPct(q.change)}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-[var(--muted)]">{compact(q.volume)}</td>
                      <td className="py-2.5 px-3">
                        <Spark symbol={q.symbol} change={q.change} t={t} />
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        <a
                          href={'#market?symbol=' + q.symbol}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--border)] hover:border-[var(--cyan)]/60 hover:text-[var(--cyan)] text-xs font-medium transition-colors"
                        >
                          <ChartNoAxesCombined size={14} />
                          {t('Analyze', 'Analiz et')}
                        </a>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {!shown.length && (
              <div className="p-8 text-center grid gap-3">
                <p className="text-sm text-[var(--muted)]">
                  {watch
                    ? t('No tracked coins match. Add a star from Live Market.', 'Uyğun favorit yoxdur. Canlı bazardan ulduzla əlavə et.')
                    : t('No matching markets', 'Uyğun bazar yoxdur')}
                </p>
                {watch && (
                  <a href="#live" className="text-sm text-[var(--cyan)] hover:underline">
                    {t('Open Live Market', 'Canlı bazarı aç')} ↗
                  </a>
                )}
              </div>
            )}
          </div>
        </Card>
      )}
    </div>
  );
}

export function MarketDetail({ initial, t, expire }: { initial: string; t: Translate; expire: () => void }) {
  const [symbol, setSymbol] = useState(initial);
  const [frame, setFrame] = useState('15m');
  const [market, setMarket] = useState<any>(null);
  const [news, setNews] = useState<any[]>([]);
  const [error, setError] = useState('');
  const [analysis, setAnalysis] = useState<any>(null);
  const [running, setRunning] = useState(false);
  const [btnStatus, setBtnStatus] = useState<'idle' | 'loading' | 'success' | 'error'>('idle');
  const pairs = usePairs();
  const { items, toggle } = useWatchlist();

  useEffect(() => setSymbol(initial), [initial]);

  useEffect(() => {
    let active = true;
    api('/news')
      .then(v => {
        if (active) setNews(v.articles || []);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    setMarket(null);
    setAnalysis(null);
    setError('');
    setRunning(false);
    setBtnStatus('idle');
    let active = true;
    let busy = false;
    const load = async () => {
      if (busy) return;
      busy = true;
      try {
        const v = await api('/market/chart?' + new URLSearchParams({ symbol, timeframe: frame }));
        if (active) {
          setMarket(v);
          setError('');
        }
      } catch (e) {
        if (active) {
          if (e instanceof ApiError && e.status === 401) expire();
          else setError((e as Error).message);
        }
      } finally {
        busy = false;
      }
    };
    void load();
    const id = setInterval(load, 16000);
    return () => {
      active = false;
      clearInterval(id);
    };
  }, [symbol, frame]);

  const selection = useRef('');
  selection.current = symbol + frame;

  async function analyze() {
    const key = symbol + frame;
    setRunning(true);
    setBtnStatus('loading');
    try {
      const value = await api('/analyses', 'POST', { symbol, timeframe: frame });
      if (selection.current === key) {
        setAnalysis(value);
        setBtnStatus('success');
        setTimeout(() => setBtnStatus('idle'), 2200);
      }
    } catch (e) {
      if (selection.current === key) {
        setError((e as Error).message);
        setBtnStatus('error');
        setTimeout(() => setBtnStatus('idle'), 2200);
      }
    } finally {
      if (selection.current === key) setRunning(false);
    }
  }

  const name = displayName(symbol);
  const base = baseOf(symbol);
  const related = news
    .filter(
      n =>
        n.category === name ||
        n.title.toUpperCase().split(/[^A-Z0-9]+/).includes(base) ||
        (name !== base && n.title.toLowerCase().includes(name.toLowerCase()))
    )
    .slice(0, 5);

  const recentCandles = (market?.candles ?? []).slice(-40, -1);
  const supportLevel = recentCandles.length ? Math.min(...recentCandles.map((r: any) => r.low)) : null;
  const resistanceLevel = recentCandles.length ? Math.max(...recentCandles.map((r: any) => r.high)) : null;

  return (
    <div className="grid gap-4">
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <PairPicker symbol={symbol} change={setSymbol} pairs={pairs} t={t} />
            <div className="inline-flex flex-wrap p-1 rounded-xl bg-[var(--surface-2)] border border-[var(--border)]" role="group" aria-label={t('Timeframe', 'Zaman intervalı')}>
              {frames.map(f => (
                <button
                  key={f}
                  type="button"
                  aria-pressed={frame === f}
                  onClick={() => setFrame(f)}
                  className={`px-2.5 py-1.5 rounded-lg font-mono text-xs font-medium transition-colors whitespace-nowrap ${
                    frame === f ? 'bg-[var(--accent)] text-white shadow-sm' : 'text-[var(--muted)] hover:text-[var(--text)]'
                  }`}
                >
                  {f}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => toggle(symbol)}
              aria-pressed={items.includes(symbol)}
              aria-label={t('Toggle watchlist', 'Favoritə əlavə et və ya çıxar')}
              className={`p-2.5 rounded-xl border border-[var(--border)] hover:border-[var(--amber)]/60 transition-colors ${
                items.includes(symbol) ? 'text-[var(--amber)] bg-[var(--amber)]/10' : 'text-[var(--muted)]'
              }`}
            >
              <Star size={17} fill={items.includes(symbol) ? 'currentColor' : 'none'} />
            </button>
            <a
              href="#live"
              className="px-3.5 py-2 rounded-xl border border-[var(--border)] hover:border-[var(--cyan)]/60 text-xs font-semibold whitespace-nowrap transition-colors"
            >
              {t('All markets', 'Bütün bazarlar')} ↗
            </a>
          </div>
        </div>
      </Card>

      {error && (
        <p className="rounded-xl border border-[var(--crimson)]/35 bg-[var(--crimson)]/10 text-[var(--crimson)] px-4 py-3 text-sm" role="alert">
          {error}
        </p>
      )}
      {!market && !error && <div className="h-[420px] rounded-2xl bg-[var(--surface)] border border-[var(--border)] animate-pulse" role="status" aria-label={t('Loading chart', 'Qrafik yüklənir')} />}

      {market && (
        <SpotlightCard className="p-5">
          <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
            <div className="flex items-center gap-3">
              <CoinIcon symbol={symbol} size={40} />
              <div>
                <h2 className="text-lg font-bold tracking-tight">{name} / USDT</h2>
                <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--muted)] font-mono">
                  <span className={color(market.quote?.change)}>24h {formatPct(market.quote?.change)}</span>
                  <span aria-hidden="true">·</span>
                  <span>{t('Volume', 'Həcm')} {compact(market.quote?.volume)} USDT</span>
                  <span aria-hidden="true">·</span>
                  <span>{date(market.quote?.time)}</span>
                </div>
              </div>
            </div>

            <div className="text-right">
              <div className="text-2xl font-mono font-bold tabular-nums">
                <PriceFlash value={market.quote?.price} /> <span className="text-sm text-[var(--muted)]">USDT</span>
              </div>
              {supportLevel && resistanceLevel && (
                <div className="text-[11px] font-mono text-[var(--muted)] mt-0.5">
                  S: <span className="text-[var(--emerald)]">{price(supportLevel)}</span> · R: <span className="text-[var(--amber)]">{price(resistanceLevel)}</span>
                </div>
              )}
            </div>
          </div>

          {market.candles.length ? (
            <Chart key={symbol + frame} rows={market.candles} candles signals={market.signals} />
          ) : (
            <p className="text-sm text-[var(--muted)] py-8 text-center">{t('No closed candles available', 'Bağlanmış şamlar əlçatan deyil')}</p>
          )}
        </SpotlightCard>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <Card
          className="lg:col-span-7"
          title={t('Technical & AI Analysis', 'Texniki və AI analizi')}
          action={
            <ActionButton status={btnStatus} disabled={running || !market} onClick={() => void analyze()}>
              <Sparkles size={15} />
              {running ? t('Analyzing…', 'Analiz gedir…') : t('Analyze', 'Analiz et')}
            </ActionButton>
          }
        >
          {analysis ? (
            <div className="grid gap-4">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[var(--border)]">
                <div className="flex items-center gap-3">
                  <Badge value={analysis.direction} />
                  <span className="font-mono text-lg font-bold">{analysis.score}/100</span>
                </div>
                <span className="text-xs font-mono text-[var(--muted)]">{date(analysis.dataAt)}</span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                {['rsi', 'adx', 'atr', 'macd', 'volumeRatio'].map(k => (
                  <div key={k} className="rounded-xl bg-[var(--surface-2)] border border-[var(--border)] p-2.5">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--muted)]">{k}</div>
                    <div className="font-mono text-sm font-semibold mt-0.5 tabular-nums">{fmt(analysis.values?.[k], 4)}</div>
                  </div>
                ))}
              </div>

              <div className="grid sm:grid-cols-3 gap-2.5 text-xs font-mono">
                <div className="rounded-xl bg-[var(--surface-2)] border border-[var(--border)] p-3">
                  <span className="text-[var(--muted)] block mb-1">{t('Entry', 'Giriş')}</span>
                  <strong className="text-sm text-[var(--cyan)]">{price(analysis.entry)}</strong>
                </div>
                <div className="rounded-xl bg-[var(--surface-2)] border border-[var(--border)] p-3">
                  <span className="text-[var(--muted)] block mb-1">Stop Loss</span>
                  <strong className="text-sm text-[var(--crimson)]">{price(analysis.stop)}</strong>
                </div>
                <div className="rounded-xl bg-[var(--surface-2)] border border-[var(--border)] p-3">
                  <span className="text-[var(--muted)] block mb-1">{t('Targets', 'Hədəflər')}</span>
                  <strong className="text-sm text-[var(--emerald)]">{analysis.targets?.map(price).join(' / ') || '—'}</strong>
                </div>
              </div>

              <ul className="grid gap-1.5 text-sm text-[var(--muted)] list-disc pl-5">
                {(analysis.reasons ?? []).map((line: string) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>

              {analysis.providerNote && (
                <p className="text-sm text-[var(--text)] rounded-xl bg-[var(--accent-soft)] border border-[var(--accent)]/25 p-3">
                  {analysis.providerNote}
                </p>
              )}
            </div>
          ) : (
            <div className="py-8 text-center grid gap-2">
              <BarChart3 size={28} className="mx-auto text-[var(--cyan)] opacity-75" />
              <p className="text-sm text-[var(--muted)] max-w-md mx-auto">
                {t(
                  'Use closed Binance candles to verify trend structure, momentum indicators and deterministic risk levels.',
                  'Trend strukturunu, impuls indikatorlarını və deterministik risk səviyyələrini bağlanmış Binance şamları ilə yoxla.'
                )}
              </p>
            </div>
          )}
        </Card>

        <Card className="lg:col-span-5" title={t('Related headlines', 'Əlaqəli xəbərlər')}>
          {related.length ? (
            <div className="divide-y divide-[var(--border)]">
              {related.map(row => (
                <article key={row.url} className="py-3 first:pt-0 last:pb-0 grid gap-1">
                  <a href={row.url} target="_blank" rel="noreferrer" className="text-sm font-medium hover:text-[var(--cyan)] transition-colors">
                    {row.title} ↗
                  </a>
                  <div className="flex items-center gap-2 text-xs text-[var(--muted)]">
                    <span>{row.source}</span>
                    <span aria-hidden="true">·</span>
                    <span>{date(row.at)}</span>
                    <span aria-hidden="true">·</span>
                    <span className={`inline-flex items-center gap-1 font-medium ${row.sentiment > 0 ? 'text-[var(--emerald)]' : row.sentiment < 0 ? 'text-[var(--crimson)]' : ''}`}>
                      {row.sentiment > 0 ? <TrendingUp size={12} /> : row.sentiment < 0 ? <TrendingDown size={12} /> : null}
                      {row.sentiment > 0 ? 'Bullish' : row.sentiment < 0 ? 'Bearish' : 'Neutral'}
                    </span>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <p className="text-sm text-[var(--muted)] py-6 text-center">{t('No matching headlines available.', 'Uyğun xəbər başlığı yoxdur.')}</p>
          )}
        </Card>
      </div>
    </div>
  );
}
