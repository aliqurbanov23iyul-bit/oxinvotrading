import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  BrainCircuit,
  Check,
  CheckCircle2,
  Copy,
  Cpu,
  Flame,
  MessageSquare,
  Newspaper,
  PauseCircle,
  PlayCircle,
  RefreshCw,
  Scale,
  Send,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  TrendingDown,
  TrendingUp,
  Zap
} from 'lucide-react';
import { api, ApiError, Badge, Card, date, Field, frames, price } from './shared';
import type { Translate } from './market-utils';
import { PairPicker, usePairs } from './market-desk';
import { AiOperations, type Provider } from './ai-operations';
import { ActionButton, type ButtonStatus, CustomCheckbox, SpotlightCard } from './components/effects';

type Note = { role: string; label: string; source: string; model: string | null; text: string };
type Report = {
  id: number;
  requested?: string;
  decision?: { reason: string; rr?: number; paperSize?: number };
  symbol: string;
  timeframe: string;
  mode: string;
  created: number;
  market: any;
  conclusion: Note;
  notes: Note[];
  news: { title: string; source: string; at: number }[];
};
type Model = { id: number; provider: string; model: string; enabled: number; priority: number; daily_limit: number; used: number; warm: string | null; cooldown: number };
type Config = { models: Model[]; roles: Record<string, string>; assignments: Record<string, number>; keys: Record<string, boolean>; providers: Provider[] };
type Message = { role: 'user' | 'assistant'; content: string; model?: string; symbol?: string; timeframe?: string };
type Props = { page: string; expire: () => void; t: Translate };

/* -------------------------------------------------------------------------- */
/* AI Council Orbit Node Metadata                                             */
/* -------------------------------------------------------------------------- */
const AGENT_META: Record<string, { color: string; icon: React.ComponentType<{ size?: number }>; angle: number }> = {
  technical: { color: '#3B82F6', icon: Activity, angle: -90 },
  news: { color: '#0EA5E9', icon: Newspaper, angle: -38 },
  strategy: { color: '#60A5FA', icon: BrainCircuit, angle: 14 },
  bull: { color: '#10B981', icon: TrendingUp, angle: 66 },
  bear: { color: '#EF4444', icon: TrendingDown, angle: 118 },
  critic: { color: '#F59E0B', icon: Flame, angle: 170 },
  risk: { color: '#64748B', icon: ShieldCheck, angle: 222 }
};

function ModelForm({ model, submit, busy, t }: { model?: Model; submit: (data: unknown) => void; busy: boolean; t: Translate }) {
  const [provider, setProvider] = useState(model?.provider ?? 'openrouter');
  const [enabled, setEnabled] = useState(model ? Boolean(model.enabled) : true);

  return (
    <form
      className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end pt-3 pb-4 border-b border-[var(--border)] last:border-b-0"
      onSubmit={e => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        submit({
          ...(model ? { id: model.id } : {}),
          provider,
          model: data.get('model'),
          priority: Number(data.get('priority')),
          limit: Number(data.get('limit')),
          enabled
        });
      }}
    >
      <Field label={t('Provider', 'Provayder')}>
        <select value={provider} onChange={e => setProvider(e.target.value)} className="ox-input">
          <option value="openrouter">OpenRouter</option>
          <option value="ollama">Ollama (Qwen / Local)</option>
        </select>
      </Field>
      <Field label="Model" hint={provider === 'openrouter' ? ':free' : undefined}>
        <input
          name="model"
          key={provider}
          defaultValue={model?.provider === provider ? model.model : provider === 'openrouter' ? 'openrouter/free' : ''}
          maxLength={150}
          required
          className="ox-input font-mono text-xs"
        />
      </Field>
      <Field label={t('Priority', 'Prioritet')}>
        <input name="priority" type="number" min="1" max="100" defaultValue={model?.priority ?? 10} required className="ox-input font-mono" />
      </Field>
      <Field label={t('Daily limit', 'Gündəlik limit')} hint={model ? `${model.used} used` : undefined}>
        <input name="limit" type="number" min="1" max="1000" defaultValue={model?.daily_limit ?? 20} required className="ox-input font-mono" />
      </Field>
      <div className="pb-2">
        <CustomCheckbox checked={enabled} onChange={setEnabled} label={t('Active', 'Aktiv')} />
      </div>
      <ActionButton type="submit" variant={model ? 'secondary' : 'primary'} disabled={busy} className="w-full">
        {model ? t('Save', 'Yadda saxla') : t('Add model', 'Model əlavə et')}
      </ActionButton>
    </form>
  );
}

/* -------------------------------------------------------------------------- */
/* Visual AI Council Neural Network + Report Inspector                        */
/* -------------------------------------------------------------------------- */
function CouncilNeuralGraph({
  report,
  running,
  progress,
  selectedRole,
  onSelectRole,
  t
}: {
  report: Report | null;
  running: boolean;
  progress: Record<string,string>;
  selectedRole: string;
  onSelectRole: (role: string) => void;
  t: Translate;
}) {
  const roles = ['technical', 'news', 'strategy', 'bull', 'bear', 'critic', 'risk'];
  const activeRoles = roles.filter(role=>progress[role]==='running');
  const noteMap = new Map((report?.notes ?? []).map(n => [n.role, n]));
  const directorNote = report?.conclusion;

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
      {/* Left: Interactive Orbital Neural Graph */}
      <SpotlightCard className="xl:col-span-7 p-5 flex flex-col justify-between min-h-[420px]">
        <div className="flex items-center justify-between gap-3 mb-2">
          <div>
            <h3 className="font-display text-base font-bold">{t('AI Council Neural Topology', 'AI Şurası Neyron Topologiyası')}</h3>
            <p className="text-xs text-[var(--muted)]">
              {running
                ? t('Agents evaluating closed candles, news & deterministic limits…', 'Agentlər şamları, xəbərləri və risk hədlərini qiymətləndirir…')
                : report
                ? `${report.symbol} · ${report.timeframe} · ${report.mode}`
                : t('Select an analysis mode and run the council to inspect agent reasoning.', 'Analiz rejimini seçib AI Şurasını işə salın.')}
            </p>
          </div>
          {report && <Badge value={report.market?.direction ?? 'WAIT'} />}
        </div>

        <div className="relative w-full max-w-[400px] aspect-square mx-auto my-1 flex items-center justify-center">
          {/* SVG Energy Connections */}
          <svg viewBox="0 0 400 400" className="absolute inset-0 w-full h-full pointer-events-none" aria-hidden="true">
            <circle cx="200" cy="200" r="142" fill="none" stroke="var(--border)" strokeDasharray="4 6" />
            <circle cx="200" cy="200" r="90" fill="none" stroke="var(--border)" />
            {roles.map(role => {
              const meta = AGENT_META[role];
              const rad = (meta.angle * Math.PI) / 180;
              const nx = 200 + Math.cos(rad) * 142;
              const ny = 200 + Math.sin(rad) * 142;
              const isActive = activeRoles.includes(role) || noteMap.has(role);
              return (
                <g key={role}>
                  <line
                    x1="200"
                    y1="200"
                    x2={nx}
                    y2={ny}
                    stroke={isActive ? meta.color : 'rgba(148,163,184,0.16)'}
                    strokeWidth={isActive ? '1.6' : '1'}
                    className={running && isActive ? 'ox-beam-line' : ''}
                    strokeOpacity={isActive ? 0.65 : 0.35}
                  />
                </g>
              );
            })}
          </svg>

          {/* Center AI Director Node */}
          <button
            type="button"
            onClick={() => onSelectRole('director')}
            className={`relative z-20 w-24 h-24 rounded-full flex flex-col items-center justify-center gap-1 border-2 transition-colors cursor-pointer ${
              selectedRole === 'director'
                ? 'border-[var(--accent)] bg-[var(--surface-solid)] ring-4 ring-[var(--accent-soft)]'
                : 'border-[var(--border-strong)] bg-[var(--surface-solid)] hover:border-[var(--accent)]'
            }`}
          >
            <BrainCircuit size={22} className="text-[var(--accent-ink)]" />
            <span className="text-[11px] font-bold tracking-wide">DIRECTOR</span>
            {directorNote && (
              <span className="text-[9px] font-mono text-[var(--emerald)] flex items-center gap-0.5">
                <CheckCircle2 size={10} /> {directorNote.model ? 'AI' : 'Rules'}
              </span>
            )}
          </button>

          {/* 7 Orbiting Specialist Nodes */}
          {roles.map(role => {
            const meta = AGENT_META[role];
            const Icon = meta.icon;
            const rad = (meta.angle * Math.PI) / 180;
            const left = 50 + Math.cos(rad) * 35.5;
            const top = 50 + Math.sin(rad) * 35.5;
            const note = noteMap.get(role);
            const active = activeRoles.includes(role) || Boolean(note) || ['done','local'].includes(progress[role]);
            const isSelected = selectedRole === role;

            return (
              <motion.button
                key={role}
                type="button"
                onClick={() => onSelectRole(role)}
                whileTap={{ scale: 0.97 }}
                style={{ left: `${left}%`, top: `${top}%`, borderColor: isSelected ? meta.color : active ? `${meta.color}55` : 'var(--border)' }}
                className={`absolute -translate-x-1/2 -translate-y-1/2 z-20 w-[72px] h-[72px] sm:w-20 sm:h-20 rounded-2xl border bg-[var(--surface-solid)] flex flex-col items-center justify-center gap-1 px-1 transition-colors cursor-pointer ${
                  !active ? 'opacity-45' : 'shadow-sm'
                } ${running && progress[role]==='running' ? 'ring-2 ring-[var(--accent-soft)]' : ''}`}
              >
                <span style={{ color: meta.color }}>
                  <Icon size={17} />
                </span>
                <span className="text-[10px] font-semibold capitalize truncate max-w-full">{role}</span>
                {note ? (
                  <span className="text-[9px] font-mono text-[var(--emerald)] inline-flex items-center gap-0.5">
                    <Check size={9} /> {note.source === 'local' ? 'Local' : 'AI'}
                  </span>
                ) : running && progress[role]==='running' ? (
                  <span className="text-[9px] font-mono text-[var(--cyan)]">Active…</span>
                ) : (
                  <span className="text-[9px] text-[var(--muted)]">{active ? t('Ready', 'Hazır') : t('Idle', 'Passiv')}</span>
                )}
              </motion.button>
            );
          })}
        </div>
      </SpotlightCard>

      {/* Right: Selected Agent Detail + Deterministic Verdict */}
      <div className="xl:col-span-5 grid gap-4 content-start">
        <Card
          title={
            selectedRole === 'director'
              ? t('AI Director Synthesis', 'Baş Direktor Yekunu')
              : `${selectedRole.toUpperCase()} · ${t('Agent Perspective', 'Agent Baxışı')}`
          }
          action={
            report?.market?.direction && (
              <Badge value={report.market.direction} />
            )
          }
        >
          {(() => {
            const note = selectedRole === 'director' ? directorNote : noteMap.get(selectedRole);
            if (!note) {
              return (
                <p className="text-sm text-[var(--muted)] py-4">
                  {t(
                    'Click any active node in the neural ring or run a SMART / COUNCIL analysis to inspect that specialist’s reasoning.',
                    'Mütəxəssis rəyini görmək üçün dairədəki aktiv agentə klikləyin və ya SMART / COUNCIL analizi başladın.'
                  )}
                </p>
              );
            }
            return (
              <div className="grid gap-3">
                <div className="flex items-center justify-between text-xs text-[var(--muted)] font-mono">
                  <span>{note.label}</span>
                  <span>{note.model ?? t('Local deterministic rules', 'Lokal deterministik qaydalar')}</span>
                </div>
                <p className="text-sm text-[var(--text)] leading-relaxed whitespace-pre-wrap">{note.text}</p>
              </div>
            );
          })()}
        </Card>

        {report && (
          <Card title={t('Deterministic Risk Gate', 'Deterministik Risk Qapısı')} action={<ShieldCheck size={18} className="text-[var(--emerald)]" />}>
            <div className="grid gap-3">
              <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-[var(--muted)]">
                <span>{t('Score', 'Bal')}: <strong className="text-[var(--text)]">{report.market.score ?? '—'}/100</strong></span>
                <span aria-hidden="true">·</span>
                <span>{report.decision?.reason}</span>
                {report.decision?.rr !== undefined && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>R/R {report.decision.rr.toFixed(2)}</span>
                  </>
                )}
              </div>

              {report.market.direction !== 'WAIT' && (
                <div className="grid grid-cols-3 gap-2 text-xs font-mono">
                  <div className="rounded-xl bg-[var(--surface-2)] border border-[var(--border)] p-2.5">
                    <span className="text-[var(--muted)] block">{t('Entry', 'Giriş')}</span>
                    <strong className="text-[var(--cyan)]">
                      {Array.isArray(report.market.entryZone) ? report.market.entryZone.map(price).join('–') : price(report.market.entry)}
                    </strong>
                  </div>
                  <div className="rounded-xl bg-[var(--surface-2)] border border-[var(--border)] p-2.5">
                    <span className="text-[var(--muted)] block">Stop</span>
                    <strong className="text-[var(--crimson)]">{price(report.market.stop)}</strong>
                  </div>
                  <div className="rounded-xl bg-[var(--surface-2)] border border-[var(--border)] p-2.5">
                    <span className="text-[var(--muted)] block">{t('Targets', 'Hədəflər')}</span>
                    <strong className="text-[var(--emerald)]">
                      {Array.isArray(report.market.targets) ? report.market.targets.map(price).join(' / ') : '—'}
                    </strong>
                  </div>
                </div>
              )}

              {(report.market.reasons ?? []).length > 0 && (
                <ul className="grid gap-1 text-xs text-[var(--muted)] list-disc pl-4">
                  {report.market.reasons.map((item: string, i: number) => (
                    <li key={i}>{item}</li>
                  ))}
                </ul>
              )}
            </div>
          </Card>
        )}
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Main AIHub Router Component                                                */
/* -------------------------------------------------------------------------- */
export function AIHub({ page, expire, t }: Props) {
  const [symbol, setSymbol] = useState('BTCUSDT');
  const [timeframe, setTimeframe] = useState('15m');
  const [mode, setMode] = useState('COUNCIL');
  const [history, setHistory] = useState<Report[]>([]);
  const [report, setReport] = useState<Report | null>(null);
  const [selectedRole, setSelectedRole] = useState('director');
  const [config, setConfig] = useState<Config | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [question, setQuestion] = useState('');
  const [source, setSource] = useState('');
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [progress,setProgress]=useState<Record<string,string>>({});
  useEffect(()=>{
    if(page!=='council'||!busy){setProgress({});return;}
    let active=true;
    const poll=()=>void api('/ai/progress').then(value=>{
      if(active&&value?.running&&value.symbol===symbol&&value.timeframe===timeframe)setProgress(value.roles??{});
    }).catch(()=>{});
    poll();
    const timer=setInterval(poll,700);
    return ()=>{active=false;clearInterval(timer);};
  },[page,busy,symbol,timeframe]);
  const [runStatus, setRunStatus] = useState<ButtonStatus>('idle');
  const [error, setError] = useState('');
  const [scanning, setScanning] = useState<boolean | null>(null);
  const [status, setStatus] = useState<Record<string, any> | null>(null);
  const [confirmToggle, setConfirmToggle] = useState(false);

  const fail = (e: unknown) => {
    if (e instanceof ApiError && e.status === 401) expire();
    else setError(e instanceof Error ? e.message : t('Request failed.', 'Sorğu alınmadı.'));
  };

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setRunStatus('loading');
    setError('');
    try {
      await action();
      setRunStatus('success');
      setTimeout(() => setRunStatus('idle'), 2000);
    } catch (e) {
      fail(e);
      setRunStatus('error');
      setTimeout(() => setRunStatus('idle'), 2000);
    } finally {
      setBusy(false);
    }
  }

  async function refreshSystem() {
    const [s, p] = await Promise.all([api('/system/status'), api('/settings')]);
    setStatus(s);
    setScanning(p.enabled);
  }

  useEffect(() => {
    setError('');
    if (page === 'ai-management') void api('/ai/config').then(setConfig).catch(fail);
    if (page === 'council') void api('/ai/reports').then(setHistory).catch(fail);
    if (page === 'system') void refreshSystem().catch(fail);
  }, [page]);

  useEffect(() => {
    if (page !== 'ai-management' || !config?.models.some(model => model.warm === 'warming')) return;
    const timer = setInterval(() => void api('/ai/config').then(setConfig).catch(fail), 3000);
    return () => clearInterval(timer);
  }, [page, config]);

  const pairs = usePairs();
  const selection = (
    <div className="flex flex-wrap items-end gap-3">
      <PairPicker symbol={symbol} change={setSymbol} pairs={pairs} t={t} />
      <Field label={t('Timeframe', 'Zaman intervalı')}>
        <select value={timeframe} onChange={e => setTimeframe(e.target.value)} className="ox-input min-w-[110px]">
          {frames.map(frame => (
            <option key={frame}>{frame}</option>
          ))}
        </select>
      </Field>
    </div>
  );

  const errorBanner = error ? (
    <p role="alert" className="rounded-xl border border-[var(--crimson)]/35 bg-[var(--crimson)]/10 text-[var(--crimson)] px-4 py-3 text-sm">
      {error}
    </p>
  ) : null;

  /* ---------------- 1. AI MANAGEMENT ---------------- */
  if (page === 'ai-management') {
    const save = (kind: string, data: unknown) => void run(async () => setConfig(await api('/ai/' + kind, 'PUT', data)));
    return (
      <div className="grid gap-5">
        {errorBanner}
        {!config && <div className="h-44 rounded-2xl bg-[var(--surface)] border border-[var(--border)] animate-pulse" role="status" />}
        {config && (
          <>
            <Card
              title={t('Models & Fallback Priorities', 'Modellər və Prioritet Sırası')}
              subtitle={t('Models execute in ascending priority order. Daily request limits reset at 00:00 UTC.', 'Model seçimi artan prioritet sırası ilə aparılır. Gündəlik limitlər 00:00 UTC-də sıfırlanır.')}
            >
              <div className="grid gap-2">
                {config.models.map(model => (
                  <div key={model.id} className="pt-2">
                    <div className="flex flex-wrap items-center gap-2 mb-1">
                      <Badge
                        value={
                          !model.enabled
                            ? t('Disabled', 'Söndürülüb')
                            : model.cooldown > Date.now()
                            ? t('Cooling down', 'Gözləmədə')
                            : model.used >= model.daily_limit
                            ? t('Limit reached', 'Limit dolub')
                            : model.provider === 'openrouter' && !config.keys.openrouter
                            ? t('Missing key', 'Açar yoxdur')
                            : t('Enabled', 'Aktiv')
                        }
                      />
                      {model.provider === 'ollama' && Boolean(model.enabled) && (
                        <ActionButton
                          variant="secondary"
                          disabled={busy || config.models.some(item => item.warm === 'warming')}
                          onClick={() => void run(async () => setConfig(await api('/ai/warm', 'POST', { id: model.id })))}
                          className="!min-h-[28px] !py-1 !px-2.5 text-xs"
                        >
                          {t('Prepare local model', 'Lokal modeli hazırla')}
                        </ActionButton>
                      )}
                      {model.warm && (
                        <Badge
                          value={
                            model.warm === 'warming'
                              ? t('Loading', 'Yüklənir')
                              : model.warm === 'ready'
                              ? t('Model loaded', 'Model yükləndi')
                              : t('Preparation failed', 'Yükləmə alınmadı')
                          }
                        />
                      )}
                    </div>
                    <ModelForm model={model} submit={data => save('model', data)} busy={busy} t={t} />
                  </div>
                ))}
                <div className="pt-3">
                  <p className="text-xs font-semibold uppercase tracking-wider text-[var(--cyan)] mb-1">{t('Add new model route', 'Yeni model marşrutu əlavə et')}</p>
                  <ModelForm submit={data => save('model', data)} busy={busy} t={t} />
                </div>
              </div>
            </Card>

            <AiOperations providers={config.providers ?? []} configuredModels={config.models} keys={config.keys} save={data => save('key', data)} busy={busy} onError={fail} t={t} />

            <Card title={t('Role Assignments', 'Agent Təyinatları')} subtitle={t('Pin specific models to specialist AI Council roles or leave on Priority Order.', 'Hər mütəxəssis roluna konkret model təyin et və ya avtomatik prioritet sırasını saxla.')}>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {Object.entries(config.roles).map(([role, label]) => (
                  <Field key={role} label={label}>
                    <select
                      disabled={busy}
                      value={config.assignments[role] ?? ''}
                      onChange={e => save('assignment', { role, id: Number(e.target.value) || null })}
                      className="ox-input"
                    >
                      <option value="">{t('Priority order', 'Prioritet sırası')}</option>
                      {config.models.map(model => (
                        <option key={model.id} value={model.id} disabled={!model.enabled}>
                          {model.model}
                        </option>
                      ))}
                    </select>
                  </Field>
                ))}
              </div>
            </Card>
          </>
        )}
      </div>
    );
  }

  /* ---------------- 2. SYSTEM CONTROL CENTER ---------------- */
  if (page === 'system') {
    const services = status
      ? [
          { name: 'Backend API', st: 'online', detail: `PID ${status.pid ?? '—'}` },
          { name: 'SQLite Database', st: status.database === 'ok' ? 'online' : status.database || 'unknown', detail: 'WAL persistence' },
          { name: 'Binance REST', st: status.market?.rest ?? 'waiting', detail: status.market?.error || t('Spot OHLCV & Tickers', 'Spot şamlar və qiymətlər') },
          { name: 'Binance WebSocket', st: status.market?.socket ?? 'waiting', detail: t('Real-time miniTicker stream', 'Real vaxt qiymət axını') },
          { name: 'Telegram Bot', st: status.telegram?.status ?? 'unconfigured', detail: status.telegram?.error || t('Allowlist command listener', 'İcazəli əmr dinləyicisi') },
          { name: 'News Engine', st: Object.values(status.news ?? {}).some(v => v === 'online') ? 'online' : 'waiting', detail: `${Object.values(status.news ?? {}).filter(v => v === 'online').length}/${Object.keys(status.news ?? {}).length || 3} RSS feeds` },
          { name: 'AI Engine', st: 'online', detail: status.analysis ?? 'OXINVO AI' }
        ]
      : [];

    return (
      <div className="grid gap-5">
        {errorBanner}
        <Card
          title={t('Market Scanner & Execution Control', 'Bazar Skaneri və İş İdarəetməsi')}
          action={
            <ActionButton variant="secondary" disabled={busy} onClick={() => void run(refreshSystem)}>
              <RefreshCw size={15} /> {t('Refresh', 'Yenilə')}
            </ActionButton>
          }
        >
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <span
                className={`w-2.5 h-2.5 rounded-full ${
                  scanning === true
                    ? 'bg-[var(--emerald)]'
                    : scanning === false
                    ? 'bg-[var(--muted)]'
                    : 'bg-[var(--amber)]'
                }`}
              />
              <div>
                <div className="font-semibold text-sm">
                  {scanning === null ? t('Checking scanner…', 'Skaner yoxlanır…') : scanning ? t('Background Scanner Active', 'Arxa Plan Skaneri Aktivdir') : t('Background Scanner Paused', 'Arxa Plan Skaneri Pauzadadır')}
                </div>
                <p className="text-xs text-[var(--muted)]">
                  {t(
                    'Pause or resume market scanning via secure API. Host START / STOP / RESTART process commands operate via Windows Control Center.',
                    'Bazar skanını təhlükəsiz API ilə dayandır və ya bərpa et. Proses START / STOP / RESTART əmrləri Windows Control Center-dən icra olunur.'
                  )}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              <ActionButton
                variant={scanning ? 'danger' : 'primary'}
                status={runStatus}
                disabled={busy || scanning === null}
                onClick={() => setConfirmToggle(true)}
              >
                {scanning ? <PauseCircle size={16} /> : <PlayCircle size={16} />}
                <span>{scanning ? 'PAUSE' : 'RESUME'}</span>
              </ActionButton>
            </div>
          </div>
        </Card>

        {status && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {services.map(svc => (
              <SpotlightCard key={svc.name} className="p-4 flex flex-col justify-between gap-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-sm">{svc.name}</span>
                  <Badge value={svc.st} />
                </div>
                <div className="text-xs text-[var(--muted)] font-mono truncate">{svc.detail}</div>
              </SpotlightCard>
            ))}
          </div>
        )}

        <Card title={t('System Quick Links', 'Sistem Keçidləri')}>
          <div className="flex flex-wrap gap-2.5">
            {[
              ['dashboard', t('Dashboard', 'İdarəetmə paneli')],
              ['logs', t('System Logs', 'Sistem jurnalı')],
              ['settings', t('Settings', 'Ayarlar')],
              ['telegram', 'Telegram'],
              ['news', t('News Intelligence', 'Xəbər analitikası')]
            ].map(([id, label]) => (
              <a
                key={id}
                href={'#' + id}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[var(--border)] hover:border-[var(--cyan)]/60 text-xs font-semibold transition-colors"
              >
                <span>{label}</span>
                <ArrowUpRight size={14} />
              </a>
            ))}
          </div>
        </Card>

        {confirmToggle && (
          <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm grid place-items-center p-4" role="dialog" aria-modal="true">
            <div className="ox-glass rounded-2xl p-6 max-w-md w-full grid gap-4 border border-[var(--border-strong)]">
              <div className="flex items-center gap-3">
                <AlertTriangle size={22} className="text-[var(--amber)]" />
                <h3 className="font-display text-lg font-bold">
                  {scanning ? t('Pause Market Scanner?', 'Bazar Skaneri Dayandırılsın?') : t('Resume Market Scanner?', 'Bazar Skaneri Bərpa Edilsin?')}
                </h3>
              </div>
              <p className="text-sm text-[var(--muted)]">
                {scanning
                  ? t('Periodic multi-timeframe scanning and automated Telegram signal alerts will pause until resumed.', 'Dövri bazar skanı və avtomatik Telegram siqnal bildirişləri bərpa edilənə qədər dayanacaq.')
                  : t('OXINVO will resume scanning configured USDT pairs on your interval.', 'OXINVO konfiqurasiya edilmiş USDT cütlərini yenidən skan etməyə başlayacaq.')}
              </p>
              <div className="flex justify-end gap-2.5">
                <ActionButton variant="secondary" onClick={() => setConfirmToggle(false)}>
                  {t('Cancel', 'Ləğv et')}
                </ActionButton>
                <ActionButton
                  variant={scanning ? 'danger' : 'primary'}
                  disabled={busy}
                  onClick={() =>
                    void run(async () => {
                      const result = await api('/system/scanner', 'PUT', { enabled: !scanning });
                      setScanning(result.enabled);
                      setConfirmToggle(false);
                      await refreshSystem();
                    })
                  }
                >
                  {scanning ? t('Confirm Pause', 'Dayandır') : t('Confirm Resume', 'Bərpa et')}
                </ActionButton>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  /* ---------------- 3. AI CHAT ---------------- */
  if (page === 'ai-chat') {
    const suggestions = [
      t('What is the current trend and key risk for this pair?', 'Bu cüt üçün cari trend və əsas risklər nədir?'),
      t('Summarize recent news sentiment and volatility.', 'Son xəbər əhvalını və volatilliyi xülasə et.'),
      t('Is higher timeframe confirming the local setup?', 'Yuxarı zaman intervalı cari ssenarini təsdiqləyirmi?')
    ];

    const sendChat = (promptText: string) => {
      const trimmed = promptText.trim();
      if (!trimmed || busy) return;
      const next: Message[] = [...messages.slice(-6), { role: 'user', content: trimmed }];
      void run(async () => {
        const note: Note = await api('/ai/chat', 'POST', { symbol, timeframe, messages: next });
        setMessages([...next, { role: 'assistant', content: note.text, model: note.model ?? t('Local market summary', 'Lokal bazar xülasəsi'), symbol, timeframe }]);
        setQuestion('');
        setSource(note.model ?? t('Local market summary', 'Lokal bazar xülasəsi'));
      });
    };

    return (
      <div className="grid gap-4">
        {errorBanner}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* Chat Context Sidebar */}
          <Card className="lg:col-span-4" title={t('Context & Prompts', 'Kontekst və Suallar')} action={<MessageSquare size={17} className="text-[var(--cyan)]" />}>
            <div className="grid gap-4">
              {selection}
              <div className="grid gap-2">
                <span className="text-xs font-semibold text-[var(--muted)]">{t('Suggested questions', 'Tövsiyə olunan suallar')}</span>
                {suggestions.map(s => (
                  <button
                    key={s}
                    type="button"
                    disabled={busy}
                    onClick={() => sendChat(s)}
                    className="text-left text-xs p-3 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] hover:border-[var(--cyan)]/60 hover:text-[var(--text)] text-[var(--muted)] transition-colors"
                  >
                    {s}
                  </button>
                ))}
              </div>
              {source && (
                <div className="text-xs font-mono text-[var(--muted)] pt-2 border-t border-[var(--border)]">
                  {t('Last source', 'Son mənbə')}: <span className="text-[var(--cyan)]">{source}</span>
                </div>
              )}
            </div>
          </Card>

          {/* Conversation Viewport */}
          <Card className="lg:col-span-8" title={t('OXINVO AI Assistant', 'OXINVO AI Köməkçisi')} action={<Cpu size={18} className="text-[var(--violet)]" />}>
            <div className="grid gap-4">
              <div className="min-h-[340px] max-h-[54vh] overflow-y-auto pr-1 grid gap-3 content-start" role="log" aria-live="polite">
                {messages.length === 0 && (
                  <div className="py-14 text-center grid gap-2">
                    <Sparkles size={26} className="mx-auto text-[var(--violet)] opacity-80" />
                    <p className="text-sm text-[var(--muted)] max-w-md mx-auto">
                      {t(
                        'Ask about trend alignment, support/resistance, news sentiment, or risk parameters for the selected Binance pair.',
                        'Seçilmiş Binance cütü üzrə trend uyğunluğu, dəstək/müqavimət, xəbər əhvalı və ya risk parametrləri haqqında sual ver.'
                      )}
                    </p>
                  </div>
                )}

                {messages.map((msg, i) => (
                  <div
                    key={i}
                    className={`rounded-2xl p-4 border max-w-[92%] ${
                      msg.role === 'user'
                        ? 'ml-auto bg-[var(--accent-soft)] border-[var(--accent)]/30'
                        : 'mr-auto bg-[var(--surface-2)] border-[var(--border)]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-4 mb-1.5 text-xs">
                      <span className="font-semibold text-[var(--cyan)]">
                        {msg.role === 'user' ? t('You', 'Sən') : `OXINVO · ${msg.symbol ?? symbol} ${msg.timeframe ?? timeframe}`}
                      </span>
                      {msg.role === 'assistant' && (
                        <button
                          type="button"
                          onClick={() => {
                            void navigator.clipboard?.writeText(msg.content);
                            setCopiedIdx(i);
                            setTimeout(() => setCopiedIdx(null), 1500);
                          }}
                          className="inline-flex items-center gap-1 text-[11px] text-[var(--muted)] hover:text-[var(--text)]"
                          aria-label={t('Copy response', 'Cavabı kopyala')}
                        >
                          {copiedIdx === i ? <Check size={12} className="text-[var(--emerald)]" /> : <Copy size={12} />}
                          <span>{copiedIdx === i ? t('Copied', 'Kopyalandı') : t('Copy', 'Kopyala')}</span>
                        </button>
                      )}
                    </div>
                    <p className="text-sm text-[var(--text)] leading-relaxed whitespace-pre-wrap">{msg.content}</p>
                    {msg.model && <div className="mt-2 text-[11px] font-mono text-[var(--muted)]">{msg.model}</div>}
                  </div>
                ))}
              </div>

              <form
                onSubmit={e => {
                  e.preventDefault();
                  sendChat(question);
                }}
                className="grid gap-3 pt-3 border-t border-[var(--border)]"
              >
                <textarea
                  maxLength={1600}
                  value={question}
                  onChange={e => setQuestion(e.target.value)}
                  placeholder={t('Ask about market structure, risk, or headlines…', 'Bazar strukturu, risk və ya xəbərlər barədə sual yaz…')}
                  required
                  className="ox-input min-h-[84px] resize-y"
                />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <ActionButton type="button" variant="ghost" disabled={busy || messages.length === 0} onClick={() => { setMessages([]); setSource(''); }}>
                    <Trash2 size={14} /> {t('Clear chat', 'Söhbəti təmizlə')}
                  </ActionButton>
                  <ActionButton type="submit" variant="primary" status={runStatus} disabled={busy || !question.trim()}>
                    <Send size={15} /> {busy ? t('Thinking…', 'Cavab hazırlanır…') : t('Send', 'Göndər')}
                  </ActionButton>
                </div>
              </form>
            </div>
          </Card>
        </div>
      </div>
    );
  }

  /* ---------------- 4. AI COUNCIL ---------------- */
  const modes = [
    ['FAST', t('Single Director', 'Bir Model'), Zap],
    ['SMART', t('2-Stage Review', 'Müstəqil Yoxlama'), Scale],
    ['COUNCIL', t('8-Role Debate', 'Səkkiz Rol'), BrainCircuit],
    ['AUTO', t('Budget Adaptive', 'Limitə Uyğun'), Sparkles]
  ] as const;

  return (
    <div className="grid gap-5">
      {errorBanner}

      <Card
        title={t('Launch AI Council Session', 'AI Şurası Sessiyasını Başlat')}
        subtitle={t('Select market pair, timeframe, and multi-agent debate depth.', 'Bazar cütünü, zaman intervalını və çox-agentli müzakirə dərinliyini seçin.')}
        action={<BrainCircuit size={20} className="text-[var(--cyan)]" />}
      >
        <form
          className="grid gap-4"
          onSubmit={e => {
            e.preventDefault();
            void run(async () => {
              const result: Report = await api('/ai/reports', 'POST', { symbol, timeframe, mode });
              setReport(result);
              setSelectedRole('director');
              setHistory(old => [result, ...old].slice(0, 20));
            });
          }}
        >
          <div className="flex flex-wrap items-end justify-between gap-4">
            {selection}
            <ActionButton type="submit" variant="primary" status={runStatus} disabled={busy}>
              <Sparkles size={15} />
              <span>{busy ? t('Running Council…', 'Şura analiz edir…') : t('Run AI Council', 'AI Şurasını İşə Sal')}</span>
            </ActionButton>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3" role="group" aria-label={t('Analysis mode', 'Analiz rejimi')}>
            {modes.map(([value, label, Icon]) => {
              const active = mode === value;
              return (
                <button
                  type="button"
                  key={value}
                  aria-pressed={active}
                  onClick={() => setMode(value)}
                  className={`p-3.5 rounded-2xl border text-left transition-colors cursor-pointer grid gap-1 ${
                    active
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                      : 'border-[var(--border)] bg-[var(--surface-2)] hover:border-[var(--border-strong)]'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <strong className="font-display text-sm tracking-wide">{value}</strong>
                    <Icon size={15} className={active ? 'text-[var(--accent-ink)]' : 'text-[var(--muted)]'} />
                  </div>
                  <small className="text-xs text-[var(--muted)]">{label}</small>
                </button>
              );
            })}
          </div>
        </form>
      </Card>

      <CouncilNeuralGraph
        report={report}
        running={busy}
        progress={progress}
        selectedRole={selectedRole}
        onSelectRole={setSelectedRole}
        t={t}
      />

      {history.length > 0 && (
        <Card title={t('Recent Council Reports', 'Son AI Şurası Hesabatları')}>
          <div className="flex flex-wrap gap-2">
            {history.map(item => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setReport(item);
                  setSelectedRole('director');
                }}
                className={`px-3.5 py-2 rounded-xl border text-xs font-mono transition-colors ${
                  report?.id === item.id
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text)]'
                    : 'border-[var(--border)] bg-[var(--surface-2)] text-[var(--muted)] hover:text-[var(--text)]'
                }`}
              >
                {item.symbol} · {item.timeframe} · {item.mode} · {date(item.created)}
              </button>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}
