import React, { useEffect, useState } from 'react';
import {
  Activity,
  ArrowUpRight,
  BrainCircuit,
  CandlestickChart,
  Download,
  ExternalLink,
  Flame,
  Gauge,
  Newspaper,
  Radio,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  Terminal,
  TrendingDown,
  TrendingUp
} from 'lucide-react';
import { api, ApiError, Badge, Card, Chart, color, date, Field, fmt, frames, price, Stat, Table } from './shared';
import { baseOf, type Translate } from './market-utils';
import { BacktestPage, PaperPage, SettingsPage } from './workflow';
import { CoinIcon, PairPicker, usePairs } from './market-desk';
import { ActionButton, type ButtonStatus, NumberTicker, PriceFlash, SpotlightCard } from './components/effects';

const endpoints: Record<string, string> = {
  dashboard: '/dashboard',
  scanner: '/market/scanner',
  analysis: '/analyses',
  signals: '/signals',
  paper: '/paper',
  backtest: '/backtests',
  news: '/news',
  telegram: '/telegram',
  portfolio: '/paper',
  history: '/paper',
  logs: '/system/logs',
  settings: '/settings'
};

const statuses = ['Pending', 'Active', 'TP1 Hit', 'TP2 Hit', 'TP3 Hit', 'Stop Loss Hit', 'Expired', 'Cancelled'];

const csvValue = (v: unknown) => '"' + String(v ?? '').replace(/^[=+\-@\t\r]/, "'$&").replaceAll('"', '""') + '"';

function downloadCsv(rows: any[]) {
  const keys = ['id', 'symbol', 'direction', 'status', 'entry', 'stop', 'targets', 'score', 'timeframe', 'risk', 'at', 'expires', 'finalResult'];
  const content = [keys.join(','), ...rows.map(r => keys.map(k => csvValue(r[k])).join(','))].join('\n');
  const url = URL.createObjectURL(new Blob([content], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = 'oxinvo-signals.csv';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function SentimentGauge({ value, t }: { value: number | null; t: Translate }) {
  const score = typeof value === 'number' && Number.isFinite(value) ? Math.max(0, Math.min(100, value)) : null;
  const label =
    score === null
      ? t('Unavailable', 'Əlçatmaz')
      : score >= 56
      ? t('Greed / Bullish', 'Tamah / Yüksəliş')
      : score >= 45
      ? t('Neutral', 'Neytral')
      : t('Fear / Cautious', 'Qorxu / Ehtiyatlı');
  const strokeColor = score === null ? 'var(--muted)' : score >= 60 ? 'var(--emerald)' : score >= 40 ? 'var(--amber)' : 'var(--crimson)';
  const dash = score === null ? 0 : (score / 100) * 141.37;

  return (
    <div className="flex items-center gap-4">
      <svg viewBox="0 0 110 64" className="w-28 h-16 shrink-0" aria-hidden="true">
        <path d="M 10 55 A 45 45 0 0 1 100 55" fill="none" stroke="var(--border)" strokeWidth="9" strokeLinecap="round" />
        <path
          d="M 10 55 A 45 45 0 0 1 100 55"
          fill="none"
          stroke={strokeColor}
          strokeWidth="9"
          strokeLinecap="round"
          strokeDasharray={`${dash} 142`}
        />
        <text x="55" y="51" textAnchor="middle" fill="var(--text)" className="font-mono text-base font-bold">
          {score ?? '—'}
        </text>
      </svg>
      <div className="min-w-0">
        <div className="text-xs font-medium text-[var(--muted)]">{t('Fear & Greed Index', 'Qorxu və Tamah İndeksi')}</div>
        <div className="text-sm font-semibold text-[var(--text)] mt-0.5 truncate">{label}</div>
      </div>
    </div>
  );
}

export function Pages({
  page,
  t,
  online,
  savePrefs,
  toast,
  expire
}: {
  page: string;
  t: Translate;
  settings?: any;
  online: boolean | null;
  savePrefs: (s: any) => void;
  toast: (m: string) => void;
  expire: () => void;
}) {
  const [data, setData] = useState<any>(null);
  const [result, setResult] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [symbol, setSymbol] = useState('BTCUSDT');
  const [frame, setFrame] = useState('15m');
  const pairs = usePairs();
  const [filter, setFilter] = useState({ search: '', status: '', since: '', until: '' });
  const [newsFilter, setNewsFilter] = useState({ query: '', category: 'ALL' });
  const [logFilter, setLogFilter] = useState({ query: '', level: 'ALL' });
  const [analyzeStatus, setAnalyzeStatus] = useState<ButtonStatus>('idle');

  const none = t('No records yet', 'Hələ qeyd yoxdur');
  const path = endpoints[page];

  const failure = (e: any) => {
    if (e instanceof ApiError && e.status === 401) expire();
    else setError(e.message || String(e));
  };

  const reload = async () => setData(await api(path));

  const act = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError('');
    try {
      await fn();
    } catch (e) {
      failure(e);
    } finally {
      setBusy(false);
    }
  };

  const btn = (text: string, fn: () => Promise<void>, variant: 'primary' | 'secondary' | 'danger' = 'secondary') => (
    <ActionButton variant={variant} disabled={busy} onClick={() => void act(fn)}>
      {text}
    </ActionButton>
  );

  useEffect(() => {
    let active = true;
    let working = false;
    const run = async () => {
      if (working) return;
      working = true;
      try {
        const value = await api(path);
        if (active) {
          setData(value);
          setError('');
        }
      } catch (e) {
        if (active) failure(e);
      } finally {
        if (active) setLoading(false);
        working = false;
      }
    };
    setData(null);
    setLoading(true);
    void run();
    const timer = ['analysis', 'backtest', 'settings'].includes(page) ? null : setInterval(run, 12000);
    return () => {
      active = false;
      if (timer) clearInterval(timer);
    };
  }, [path]);

  const symbolField = <PairPicker symbol={symbol} change={setSymbol} pairs={pairs} t={t} />;
  const frameField = (
    <Field label={t('Timeframe', 'Zaman intervalı')}>
      <select value={frame} onChange={e => setFrame(e.target.value)} className="ox-input font-mono">
        {frames.map(f => (
          <option key={f}>{f}</option>
        ))}
      </select>
    </Field>
  );

  const runQuickAnalyze = async (e: React.FormEvent) => {
    e.preventDefault();
    setAnalyzeStatus('loading');
    await act(async () => {
      try {
        const res = await api('/analyses', 'POST', { symbol, timeframe: frame });
        setResult(res);
        if (page === 'analysis') await reload();
        setAnalyzeStatus('success');
        setTimeout(() => setAnalyzeStatus('idle'), 2000);
      } catch (err) {
        setAnalyzeStatus('error');
        setTimeout(() => setAnalyzeStatus('idle'), 2000);
        throw err;
      }
    });
  };

  const summaryTable = (rows: any[]) => (
    <Table
      columns={[t('Pair', 'Cüt'), t('Direction', 'İstiqamət'), t('Score', 'Bal'), t('Trend', 'Trend'), t('Volatility', 'Volatillik'), t('Date', 'Tarix')]}
      empty={none}
      rows={(rows || []).map(r => [
        page === 'analysis' ? (
          <button type="button" onClick={() => setResult(r)} className="font-semibold text-[var(--cyan)] hover:underline cursor-pointer">
            {r.symbol}
          </button>
        ) : (
          <a href={`#market?symbol=${r.symbol}`} className="font-semibold hover:text-[var(--cyan)] transition-colors">
            {r.symbol}
          </a>
        ),
        <Badge value={r.direction} />,
        <span className="font-mono font-semibold">{r.score}</span>,
        r.values?.trend ?? '—',
        fmt(r.values?.volatility),
        date(r.at)
      ])}
    />
  );

  function renderBody() {
    if (page === 'analysis') {
      return (
        <div className="grid gap-5">
          <Card title={t('Technical analysis workbench', 'Texniki analiz iş masası')} subtitle={t('Run deterministic indicator analysis on closed Binance candles.', 'Bağlanmış Binance şamları üzərində deterministik indikator analizi başlat.')}>
            <form className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end" onSubmit={runQuickAnalyze}>
              {symbolField}
              {frameField}
              <ActionButton type="submit" status={analyzeStatus} disabled={busy}>
                <Sparkles size={15} /> {t('Analyze market', 'Bazarı analiz et')}
              </ActionButton>
            </form>
          </Card>

          {result && (
            <SpotlightCard beam className="p-6 grid gap-5">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[var(--border)]">
                <div>
                  <h2 className="text-xl font-bold tracking-tight font-display">
                    {result.symbol} <span className="text-[var(--cyan)] font-mono text-base">· {result.timeframe}</span>
                  </h2>
                  <p className="text-xs text-[var(--muted)] font-mono mt-0.5">
                    {t('Analyzed', 'Analiz vaxtı')} {date(result.at)} · {t('Last market data', 'Son bazar məlumatı')} {date(result.quoteAt ?? result.dataAt)}
                  </p>
                </div>
                <Badge value={result.direction} />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <Stat label={t('Analysis score', 'Analiz balı')} value={`${result.score} / 100`} />
                <Stat label={t('Entry zone', 'Giriş zonası')} value={result.entryZone?.map(price).join(' – ') || '—'} />
                <Stat label="Stop Loss" value={price(result.stop)} tone="text-[var(--crimson)]" />
                <Stat label="Take Profit" value={result.targets?.map(price).join(' / ') || '—'} tone="text-[var(--emerald)]" />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="rounded-xl bg-[var(--emerald)]/[0.06] border border-[var(--emerald)]/25 p-4">
                  <strong className="text-xs uppercase tracking-wider text-[var(--emerald)] block mb-2">
                    {t('Supporting evidence', 'Lehinə sübutlar')}
                  </strong>
                  <ul className="grid gap-1.5 text-sm text-[var(--text)] list-disc pl-5">
                    {(result.evidence?.filter((x: any) => x.state === 'support').map((x: any) => x.text) ?? result.reasons ?? []).map((text: string) => (
                      <li key={text}>{text}</li>
                    ))}
                  </ul>
                </div>

                <div className="rounded-xl bg-[var(--crimson)]/[0.06] border border-[var(--crimson)]/25 p-4">
                  <strong className="text-xs uppercase tracking-wider text-[var(--crimson)] block mb-2">
                    {t('Risks and opposing evidence', 'Risklər və əleyhinə sübutlar')}
                  </strong>
                  <ul className="grid gap-1.5 text-sm text-[var(--text)] list-disc pl-5">
                    {(result.evidence ?? []).filter((x: any) => x.state !== 'support').length ? (
                      (result.evidence ?? []).filter((x: any) => x.state !== 'support').map((x: any) => <li key={x.id}>{x.text}</li>)
                    ) : (
                      <li className="text-[var(--muted)]">{t('No opposing indicators flagged.', 'Əks indikator aşkarlanmayıb.')}</li>
                    )}
                  </ul>
                </div>
              </div>

              {result.providerNote && (
                <div className="rounded-xl bg-[var(--accent-soft)] border border-[var(--accent)]/25 p-4 text-sm text-[var(--text)]">
                  {result.providerNote}
                </div>
              )}

              <div className="flex flex-wrap gap-2 text-xs font-mono text-[var(--muted)]">
                <span className="px-2.5 py-1 rounded-lg bg-[var(--surface-2)] border border-[var(--border)]">
                  {t('Risk', 'Risk')}: {result.risk || '—'}
                </span>
                <span className="px-2.5 py-1 rounded-lg bg-[var(--surface-2)] border border-[var(--border)]">
                  R/R: {result.rr || '—'}
                </span>
                <span className="px-2.5 py-1 rounded-lg bg-[var(--surface-2)] border border-[var(--border)]">
                  {result.fresh ? t('Fresh', 'Aktual') : t('Stale', 'Köhnə')}
                </span>
                {(result.trends || []).map((row: any) => (
                  <span key={row.timeframe + row.closedAt} className="px-2.5 py-1 rounded-lg bg-[var(--surface-2)] border border-[var(--border)]">
                    {row.timeframe} · {row.trend || '—'}
                  </span>
                ))}
              </div>
            </SpotlightCard>
          )}

          {data && <Card title={t('Recent analyses', 'Son analizlər')}>{summaryTable(data)}</Card>}
        </div>
      );
    }

    if (!data) return null;

    if (page === 'dashboard') {
      const { system, quotes, signals, analyses, notifications, logs } = data;
      const activeSignals = (signals || []).filter((x: any) => statuses.slice(0, 4).includes(x.status)).length;
      const wins = (signals || []).filter((x: any) => x.status === 'TP3 Hit' || x.finalResult?.startsWith('TP')).length;
      const losses = (signals || []).filter((x: any) => x.status === 'Stop Loss Hit').length;
      const fearVal = system.fear && Date.now() - system.fear.at < 172800000 ? system.fear.value : null;

      return (
        <div className="grid gap-5">
          {/* Top KPI Row */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            <Stat
              label={t('Active signals', 'Aktiv siqnallar')}
              value={<NumberTicker value={activeSignals} decimals={0} />}
              sub={`${(signals || []).filter((x: any) => x.at > Date.now() - 86400000).length} / 24h`}
              tone="text-[var(--cyan)]"
            />
            <Stat
              label={t('Signal win rate', 'Siqnal uğur faizi')}
              value={wins + losses ? `${fmt((wins / (wins + losses)) * 100)}%` : '—'}
              sub={`${wins} W / ${losses} L`}
              tone="text-[var(--emerald)]"
            />
            <Stat
              label={t('Last update', 'Son yenilənmə')}
              value={system.now ? date(system.now) : '—'}
            />
            <Stat
              label={t('Scanner progress', 'Skaner gedişatı')}
              value={`${system.scanner?.progress ?? 0} / ${system.scanner?.total ?? '—'}`}
              sub={`${t('Status', 'Status')}: ${system.scanner?.status || '—'}`}
            />
          </div>

          {/* Bento Row 2: Quick Analyze + Sentiment & Movers */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
            <SpotlightCard beam className="xl:col-span-7 p-5 grid gap-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-bold tracking-tight flex items-center gap-2">
                    <CandlestickChart size={18} className="text-[var(--violet)]" />
                    {t('Market activity', 'Bazar aktivliyi')}
                  </h2>
                  <p className="text-xs text-[var(--muted)]">{t('Latest recorded scanner observations', 'Skanerin son qeydləri')}</p>
                </div>
                <a href="#scanner" className="text-xs font-semibold text-[var(--cyan)] hover:underline inline-flex items-center gap-1">
                  {t('Open scanner', 'Skaneri aç')} <ArrowUpRight size={14} />
                </a>
              </div>
              <Table columns={['Pair','Price','Updated']} rows={(quotes??[]).filter((q:any)=>q.status==='fulfilled').map((q:any)=>[q.value.symbol,price(q.value.price),date(q.value.time)])} />
            </SpotlightCard>

            <div className="xl:col-span-5 grid gap-4">
              <SpotlightCard className="p-5 grid gap-3.5">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-bold tracking-tight flex items-center gap-2">
                    <BrainCircuit size={18} className="text-[var(--cyan)]" />
                    {t('Quick Market Intelligence', 'Sürətli Bazar İntellekti')}
                  </h2>
                  <a href="#council" className="text-xs font-semibold text-[var(--violet)] hover:underline">
                    {t('AI Council', 'AI Şurası')} ↗
                  </a>
                </div>
                <form className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 items-end" onSubmit={runQuickAnalyze}>
                  <div className="sm:col-span-2">{symbolField}</div>
                  {frameField}
                  <ActionButton type="submit" status={analyzeStatus} disabled={busy} className="sm:col-span-3 w-full">
                    <Sparkles size={15} /> {t('Run Instant Analysis', 'Anlıq Analiz Başlat')}
                  </ActionButton>
                </form>
                {result && (
                  <div className="rounded-xl bg-[var(--surface-2)] border border-[var(--border)] p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2">
                      <strong className="font-mono">{result.symbol}</strong>
                      <Badge value={result.direction} />
                    </div>
                    <span className="font-mono text-[var(--cyan)] font-semibold">{t('Score', 'Bal')}: {result.score}/100</span>
                    <a href={`#market?symbol=${result.symbol}`} className="text-[var(--cyan)] hover:underline">
                      {t('Full chart', 'Tam qrafik')} →
                    </a>
                  </div>
                )}
              </SpotlightCard>

              <SpotlightCard className="p-5 flex flex-wrap items-center justify-between gap-4">
                <SentimentGauge value={fearVal} t={t} />
                <div className="flex gap-2">
                  {(quotes || []).map((q: any, i: number) => {
                    const sym = q.value?.symbol || (i ? 'ETHUSDT' : 'BTCUSDT');
                    return (
                      <a
                        key={sym}
                        href={`#market?symbol=${sym}`}
                        className="rounded-xl bg-[var(--surface-2)] border border-[var(--border)] hover:border-[var(--cyan)]/60 px-3 py-2 transition-colors min-w-[125px]"
                      >
                        <div className="flex items-center gap-1.5 text-xs font-semibold">
                          <CoinIcon symbol={sym} size={18} />
                          <span>{baseOf(sym)}</span>
                        </div>
                        <div className="font-mono text-sm font-bold mt-1">
                          <PriceFlash value={q.value?.price} decimals={2} />
                        </div>
                        <div className={`font-mono text-[11px] ${color(q.value?.change)}`}>
                          {q.value ? `${q.value.change >= 0 ? '+' : ''}${fmt(q.value.change)}%` : '—'}
                        </div>
                      </a>
                    );
                  })}
                </div>
              </SpotlightCard>
            </div>
          </div>

          {/* Bento Row 3: System Health + Latest Signals + Activity */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <Card className="lg:col-span-5" title={t('System health matrix', 'Sistem sağlamlıq matrisi')} subtitle={`${t('Heartbeat', 'Yenilənmə')}: ${date(system.now)}`}>
              <Table
                columns={[t('Service', 'Xidmət'), t('Status', 'Status')]}
                rows={[
                  ['Backend API', online ? 'online' : 'offline'],
                  ['SQLite Vault', system.database],
                  ['Binance REST', system.market?.rest],
                  ['Binance Socket', system.market?.socket],
                  ['Telegram Bot', system.telegram?.status],
                  ['AI Engine', system.analysis],
                  ['News Feed', `${Object.values(system.news ?? {}).filter(v => v === 'online').length} / ${Object.keys(system.news ?? {}).length}`],
                  ['Market Scanner', system.scanner?.status]
                ].map(([k, v]) => [
                  <span className="font-medium">{String(k)}</span>,
                  <Badge value={String(v || '—')} />
                ])}
              />
            </Card>

            <Card
              className="lg:col-span-7"
              title={t('Latest analyses & signal flow', 'Son analizlər və siqnal axını')}
              action={
                <a href="#signals" className="text-xs font-semibold text-[var(--cyan)] hover:underline">
                  {t('All signals', 'Bütün siqnallar')} ↗
                </a>
              }
            >
              {summaryTable(analyses)}
            </Card>
          </div>

          <Card title={t('Recent telemetry events', 'Son telemetriya hadisələri')}>
            <Table
              columns={[t('Event', 'Hadisə'), t('Status', 'Status'), t('Date', 'Tarix')]}
              empty={none}
              rows={[...(notifications || []), ...(logs || [])]
                .sort((a: any, b: any) => b.at - a.at)
                .slice(0, 10)
                .map((r: any) => [r.event || r.message, <Badge value={r.status || r.level || 'info'} />, date(r.at)])}
            />
          </Card>
        </div>
      );
    }

    if (page === 'scanner') {
      const pct = data.scanner?.total ? Math.round(((data.scanner?.progress || 0) / data.scanner.total) * 100) : 0;
      return (
        <div className="grid gap-5">
          <Card
            title={t('Market scanner', 'Bazar skaneri')}
            subtitle={t('Continuously monitors 39+ Binance USDT pairs for structural opportunities.', '39+ Binance USDT cütünü struktur imkanları üzrə fasiləsiz izləyir.')}
            action={btn(t('Scan now', 'İndi skan et'), async () => {
              await api('/market/scan', 'POST');
              await reload();
            }, 'primary')}
          >
            <div className="grid gap-3 mb-4">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
                <div className="flex items-center gap-2.5">
                  <Badge value={data.scanner?.status} />
                  <span className="text-[var(--muted)]">
                    {data.scanner?.progress ?? 0} / {data.scanner?.total ?? 39} {t('pairs scanned', 'cüt skan edildi')}
                  </span>
                </div>
                <span className="text-[var(--muted)]">{date(data.scanner?.last)}</span>
              </div>
              <div className="h-2 rounded-full bg-[var(--surface-2)] overflow-hidden border border-[var(--border)]">
                <div
                  className="h-full bg-[var(--accent)] transition-all duration-300"
                  style={{ width: `${pct}%` }}
                />
              </div>
              {data.scanner?.error && <p className="text-sm text-[var(--crimson)]">{data.scanner.error}</p>}
            </div>

            <Table
              columns={[t('Pair', 'Cüt'), t('Price', 'Qiymət'), '24h', t('Volume', 'Həcm'), t('Date', 'Tarix')]}
              empty={none}
              rows={(data.snapshots || []).map((r: any) => [
                <a key={r.symbol} href={`#market?symbol=${r.symbol}`} className="flex items-center gap-2 font-semibold hover:text-[var(--cyan)]">
                  <CoinIcon symbol={r.symbol} size={22} />
                  <span>{r.symbol}</span>
                </a>,
                price(r.price),
                <span className={`font-mono font-medium ${color(r.change)}`}>{fmt(r.change)}%</span>,
                fmt(r.volume),
                date(r.at)
              ])}
            />
          </Card>
        </div>
      );
    }

    if (page === 'signals') {
      const rows = (data || []).filter(
        (r: any) =>
          (!filter.status || filter.status === r.status) &&
          (!filter.search || (r.symbol + ' ' + r.direction).includes(filter.search.toUpperCase())) &&
          (!filter.since || r.at >= Date.parse(filter.since)) &&
          (!filter.until || r.at < Date.parse(filter.until) + 86400000)
      );
      return (
        <Card
          title={t('Signal history & ledger', 'Siqnal tarixçəsi və reyestri')}
          subtitle={t('Filter generated trade setups by pair, status, and date or export CSV.', 'Yaradılmış ticarət siqnallarını cüt, status və tarixə görə süz və ya CSV ixrac et.')}
          action={
            <ActionButton variant="secondary" onClick={() => downloadCsv(rows)}>
              <Download size={14} /> CSV
            </ActionButton>
          }
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
            <label className="relative flex items-center">
              <Search size={15} className="absolute left-3 text-[var(--muted)] pointer-events-none" />
              <input
                aria-label={t('Search', 'Axtar')}
                placeholder={t('Pair or side…', 'Cüt və ya istiqamət…')}
                value={filter.search}
                onChange={e => setFilter({ ...filter, search: e.target.value })}
                className="ox-input pl-9"
              />
            </label>
            <select aria-label="Status" value={filter.status} onChange={e => setFilter({ ...filter, status: e.target.value })} className="ox-input">
              <option value="">{t('All statuses', 'Bütün statuslar')}</option>
              {statuses.map(s => (
                <option key={s}>{s}</option>
              ))}
            </select>
            <input aria-label={t('From', 'Başlanğıc')} type="date" value={filter.since} onChange={e => setFilter({ ...filter, since: e.target.value })} className="ox-input font-mono" />
            <input aria-label={t('To', 'Son')} type="date" value={filter.until} onChange={e => setFilter({ ...filter, until: e.target.value })} className="ox-input font-mono" />
          </div>

          <Table
            columns={[t('Pair', 'Cüt'), t('Direction', 'İstiqamət'), t('Status', 'Status'), t('Entry', 'Giriş'), 'SL', 'TP', t('Score', 'Bal'), t('Date', 'Tarix'), '']}
            empty={none}
            rows={rows.map((r: any) => [
              <a key={r.id} href={`#market?symbol=${r.symbol}`} className="font-semibold hover:text-[var(--cyan)]">
                {r.symbol}
              </a>,
              <Badge value={r.direction} />,
              <Badge value={r.status} />,
              price(r.entry),
              price(r.stop),
              r.targets?.map(price).join(' / '),
              <span className="font-mono font-semibold">{r.score}</span>,
              date(r.at),
              statuses.slice(0, 4).includes(r.status)
                ? btn(t('Cancel', 'Ləğv et'), async () => {
                    await api(`/signals/${r.id}/cancel`, 'POST');
                    await reload();
                  }, 'danger')
                : null
            ])}
          />
        </Card>
      );
    }

    if (['paper', 'portfolio', 'history'].includes(page)) {
      return <PaperPage data={data} page={page} t={t} none={none} symbol={symbol} symbolField={symbolField} act={act} busy={busy} reload={reload} btn={btn} />;
    }

    if (page === 'backtest') {
      return (
        <BacktestPage
          data={data}
          result={result}
          setResult={setResult}
          t={t}
          none={none}
          symbol={symbol}
          frame={frame}
          symbolField={symbolField}
          frameField={frameField}
          act={act}
          busy={busy}
          reload={reload}
          btn={btn}
        />
      );
    }

    if (page === 'news') {
      const articles: any[] = data.articles || [];
      const categories = ['ALL', ...Array.from(new Set(articles.map(a => a.category).filter(Boolean)))];
      const filtered = articles.filter(
        a =>
          (newsFilter.category === 'ALL' || a.category === newsFilter.category) &&
          (!newsFilter.query || (a.title + ' ' + a.source + ' ' + a.category).toLowerCase().includes(newsFilter.query.toLowerCase()))
      );
      const featured = filtered[0];

      return (
        <div className="grid gap-5">
          <div className="ox-glass rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {Object.entries(data.sources || {}).map(([k, v]) => (
                <span key={k} className="inline-flex items-center gap-1.5 text-xs font-mono text-[var(--muted)] px-2.5 py-1 rounded-lg bg-[var(--surface-2)] border border-[var(--border)]">
                  <Radio size={11} className="text-[var(--emerald)]" />
                  {k}: {String(v)}
                </span>
              ))}
            </div>
            <ActionButton variant="secondary" disabled={busy} onClick={() => void act(async () => setData(await api('/news/refresh', 'POST')))}>
              <RefreshCw size={14} /> {t('Refresh feeds', 'Xəbərləri yenilə')}
            </ActionButton>
          </div>

          {featured && (
            <SpotlightCard beam className="p-6">
              <div className="flex flex-wrap items-center gap-2.5 text-xs font-mono text-[var(--muted)] mb-2">
                <span className="inline-flex items-center gap-1 text-[var(--cyan)] font-semibold">
                  <Flame size={13} /> {t('FEATURED HEADLINE', 'ƏSAS XƏBƏR')}
                </span>
                <span>·</span>
                <span>{featured.source}</span>
                <span>·</span>
                <span>{featured.category}</span>
                <span>·</span>
                <span>{date(featured.at)}</span>
              </div>
              <a href={featured.url} target="_blank" rel="noreferrer" className="text-xl sm:text-2xl font-bold font-display hover:text-[var(--cyan)] transition-colors inline-flex items-start gap-2">
                <span>{featured.title}</span>
                <ExternalLink size={18} className="shrink-0 mt-1" />
              </a>
            </SpotlightCard>
          )}

          <Card title={t('News intelligence feed', 'Xəbər intellekti lenti')}>
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <div className="flex flex-wrap gap-1.5">
                {categories.map(cat => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setNewsFilter(f => ({ ...f, category: cat }))}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                      newsFilter.category === cat
                        ? 'bg-[var(--accent)] text-white border-transparent'
                        : 'bg-[var(--surface-2)] border-[var(--border)] text-[var(--muted)] hover:text-[var(--text)]'
                    }`}
                  >
                    {cat === 'ALL' ? t('All categories', 'Bütün kateqoriyalar') : cat}
                  </button>
                ))}
              </div>
              <label className="relative flex items-center min-w-[210px]">
                <Search size={15} className="absolute left-3 text-[var(--muted)] pointer-events-none" />
                <input
                  value={newsFilter.query}
                  onChange={e => setNewsFilter(f => ({ ...f, query: e.target.value }))}
                  placeholder={t('Filter headlines…', 'Başlıqları süz…')}
                  aria-label={t('Filter headlines', 'Başlıqları süz')}
                  className="ox-input pl-9"
                />
              </label>
            </div>

            <Table
              columns={[t('Headline', 'Başlıq'), t('Source', 'Mənbə'), t('Category', 'Kateqoriya'), t('Sentiment', 'Əhval'), t('Date', 'Tarix')]}
              empty={none}
              rows={filtered.map(r => [
                <a key={r.url + r.title} href={r.url} target="_blank" rel="noreferrer" className="hover:text-[var(--cyan)] transition-colors font-medium">
                  {r.title} ↗
                </a>,
                r.source,
                r.category,
                <span className={`inline-flex items-center gap-1 font-semibold text-xs ${r.sentiment > 0 ? 'text-[var(--emerald)]' : r.sentiment < 0 ? 'text-[var(--crimson)]' : 'text-[var(--muted)]'}`}>
                  {r.sentiment > 0 ? <TrendingUp size={13} /> : r.sentiment < 0 ? <TrendingDown size={13} /> : <Gauge size={13} />}
                  {r.sentiment > 0 ? 'Bullish' : r.sentiment < 0 ? 'Bearish' : 'Neutral'}
                </span>,
                date(r.at)
              ])}
            />
          </Card>
        </div>
      );
    }

    if (page === 'telegram') {
      return (
        <div className="grid gap-5">
          <Card
            title={t('Telegram command bridge', 'Telegram əmr körpüsü')}
            subtitle={t('Control signal delivery, remote bot queries, and chat allowlist status.', 'Siqnal göndərişini, uzaq bot sorğularını və icazə siyahısı statusunu idarə et.')}
            action={
              <div className="flex flex-wrap gap-2">
                {btn(t('Verify token', 'Tokeni yoxla'), async () => {
                  const bot = await api('/telegram/test', 'POST');
                  toast('@' + bot.username);
                }, 'secondary')}
                {btn(t('Send test message', 'Sınaq mesajı göndər'), async () => {
                  await api('/telegram/send-test', 'POST');
                  toast(t('Telegram accepted the message', 'Telegram mesajı qəbul etdi'));
                }, 'primary')}
              </div>
            }
          >
            <div className="grid gap-4">
              <div className="flex flex-wrap items-center gap-3">
                <Badge value={data.state?.status} />
                <span className="text-xs font-mono text-[var(--muted)]">{data.state?.error || date(data.state?.last)}</span>
              </div>
              <div className="text-sm text-[var(--muted)]">
                <strong className="text-[var(--text)]">{t('Authorized Chat IDs', 'İcazəli Chat ID-ləri')}:</strong>{' '}
                {(data.allowed || []).join(', ') || t('Allowlist is empty', 'İcazə siyahısı boşdur')}
              </div>
              <div className="flex flex-wrap gap-2">
                {(data.commands || []).map((cmd: string) => (
                  <span key={cmd} className="px-2.5 py-1 rounded-lg bg-[var(--surface-2)] border border-[var(--border)] font-mono text-xs text-[var(--cyan)]">
                    /{cmd}
                  </span>
                ))}
              </div>
            </div>
          </Card>

          <Card title={t('Delivery history', 'Göndəriş tarixçəsi')} action={<Send size={16} className="text-[var(--cyan)]" />}>
            <Table
              columns={[t('Event', 'Hadisə'), t('Status', 'Status'), t('Date', 'Tarix')]}
              empty={none}
              rows={(data.notifications || []).map((r: any) => [r.event, <Badge value={r.status} />, date(r.at)])}
            />
          </Card>
        </div>
      );
    }

    if (page === 'logs') {
      const filteredLogs = (data || []).filter(
        (r: any) =>
          (logFilter.level === 'ALL' || r.level === logFilter.level) &&
          (!logFilter.query || (r.message + ' ' + r.level).toLowerCase().includes(logFilter.query.toLowerCase()))
      );
      return (
        <Card
          title={t('System event stream', 'Sistem hadisələri axını')}
          subtitle={t('Backend execution traces, scanner ticks, and security audit entries.', 'Backend icra izləri, skaner addımları və təhlükəsizlik qeydləri.')}
          action={<Terminal size={17} className="text-[var(--cyan)]" />}
        >
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div className="flex flex-wrap gap-1.5">
              {['ALL', 'info', 'warn', 'error'].map(lvl => (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => setLogFilter(f => ({ ...f, level: lvl }))}
                  className={`px-3 py-1.5 rounded-lg text-xs font-mono font-medium border transition-colors ${
                    logFilter.level === lvl
                      ? 'bg-[var(--accent)] text-white border-transparent'
                      : 'bg-[var(--surface-2)] border-[var(--border)] text-[var(--muted)] hover:text-[var(--text)]'
                  }`}
                >
                  {lvl.toUpperCase()}
                </button>
              ))}
            </div>
            <label className="relative flex items-center min-w-[220px]">
              <Search size={15} className="absolute left-3 text-[var(--muted)] pointer-events-none" />
              <input
                value={logFilter.query}
                onChange={e => setLogFilter(f => ({ ...f, query: e.target.value }))}
                placeholder={t('Search logs…', 'Jurnalda axtar…')}
                aria-label={t('Search logs', 'Jurnalda axtar')}
                className="ox-input pl-9"
              />
            </label>
          </div>
          <Table
            columns={[t('Level', 'Səviyyə'), t('Event', 'Hadisə'), t('Date', 'Tarix')]}
            empty={none}
            rows={filteredLogs.map((r: any) => [<Badge value={r.level} />, r.message, date(r.at)])}
          />
        </Card>
      );
    }

    if (page === 'settings') {
      return <SettingsPage data={data} setData={setData} act={act} busy={busy} t={t} toast={toast} savePrefs={savePrefs} expire={expire} btn={btn} />;
    }

    return null;
  }

  return (
    <div className="grid gap-5">
      {error && (
        <p className="rounded-xl border border-[var(--crimson)]/35 bg-[var(--crimson)]/10 text-[var(--crimson)] px-4 py-3 text-sm" role="alert">
          {error}
        </p>
      )}
      {loading && <div className="h-56 rounded-2xl bg-[var(--surface)] border border-[var(--border)] animate-pulse" role="status" aria-label={t('Loading', 'Yüklənir')} />}
      {renderBody()}
    </div>
  );
}
