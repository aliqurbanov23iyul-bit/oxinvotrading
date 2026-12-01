import React from 'react';
import { Activity, AlertTriangle, CheckCircle2, PauseCircle, TrendingDown, TrendingUp } from 'lucide-react';

let csrf = '';
export function clearSessionAuth(){csrf='';}
export class ApiError extends Error {
  constructor(message: string, public status: number) {
    super(message);
  }
}

export async function api(path: string, method = 'GET', data?: unknown) {
  const headers: Record<string, string> = {};
  if (method !== 'GET') {
    headers['Content-Type'] = 'application/json';
    headers['X-CSRF-Token'] = csrf;
    headers['X-Requested-With'] = 'OXINVO';
  }
  const r = await fetch('/api' + path, {
    method,
    credentials: 'same-origin',
    headers,
    body: data === undefined ? undefined : JSON.stringify(data)
  });
  const payload = await r.json().catch(() => ({ error: 'Invalid response' }));
  if (!r.ok) {
    if (r.status === 401 && !path.startsWith('/auth/login')) clearSessionAuth();
    throw new ApiError(payload.error || 'HTTP ' + r.status, r.status);
  }
  if (typeof payload.csrf === 'string') csrf = payload.csrf;
  return payload;
}

export const frames = ['1m', '5m', '15m', '30m', '1h', '4h', '1d'];
export const fmt = (n: any, digits = 2) => (typeof n === 'number' && Number.isFinite(n) ? n.toLocaleString(undefined, { maximumFractionDigits: digits }) : '—');
export const price = (n: any) => fmt(n, 8);
export const date = (n: number) => (n ? new Date(n).toLocaleString() : '—');
export const color = (n: number) => (n < 0 ? 'text-[var(--crimson)]' : 'text-[var(--emerald)]');

export function Card({
  title,
  subtitle,
  children,
  action = null,
  className = ''
}: {
  title?: React.ReactNode;
  subtitle?: React.ReactNode;
  children: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={`ox-glass rounded-2xl p-5 min-w-0 transition-colors duration-200 ${className}`}>
      {(title || action) && (
        <header className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div className="min-w-0">
            {title && <h2 className="text-[0.95rem] font-semibold tracking-tight text-[var(--text)]">{title}</h2>}
            {subtitle && <p className="text-xs text-[var(--muted)] mt-0.5">{subtitle}</p>}
          </div>
          {action && <div className="flex items-center gap-2 shrink-0">{action}</div>}
        </header>
      )}
      {children}
    </section>
  );
}

export function Field({ label, hint, children }: { label: React.ReactNode; hint?: string; children: React.ReactNode }) {
  return (
    <label className="grid gap-1.5 min-w-0 text-left">
      <span className="text-xs font-medium text-[var(--muted)] flex items-center justify-between gap-2">
        <span>{label}</span>
        {hint && <span className="text-[11px] opacity-75">{hint}</span>}
      </span>
      {children}
    </label>
  );
}

export function Table({
  columns,
  rows,
  empty = '—'
}: {
  columns: React.ReactNode[];
  rows: React.ReactNode[][];
  empty?: React.ReactNode;
}) {
  return (
    <div className="overflow-x-auto -mx-1 px-1">
      <table className="w-full border-collapse text-left whitespace-nowrap tabular-nums text-[13px]">
        <thead>
          <tr className="border-b border-[var(--border)]">
            {columns.map((c, i) => (
              <th key={i} className="py-2.5 px-3 text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-[var(--border)]">
          {rows.length ? (
            rows.map((r, i) => (
              <tr key={i} className="hover:bg-[var(--accent-soft)] transition-colors">
                {r.map((v, j) => (
                  <td key={j} className="py-2.5 px-3 align-middle text-[var(--text)]">
                    {v ?? '—'}
                  </td>
                ))}
              </tr>
            ))
          ) : (
            <tr>
              <td colSpan={columns.length} className="py-8 text-center text-sm text-[var(--muted)]">
                {empty}
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

export function Stat({
  label,
  value,
  sub = '',
  tone = ''
}: {
  label: React.ReactNode;
  value: React.ReactNode;
  sub?: React.ReactNode;
  tone?: string;
}) {
  return (
    <article className="ox-glass rounded-2xl p-4 min-w-0 flex flex-col justify-between gap-1.5 hover:border-[var(--border-strong)] transition-colors">
      <span className="text-xs font-medium text-[var(--muted)] truncate">{label}</span>
      <strong className={`font-mono tabular-nums text-xl sm:text-2xl font-semibold tracking-tight ${tone || 'text-[var(--text)]'}`}>
        {value}
      </strong>
      {sub ? <small className="text-[11px] text-[var(--muted)] font-mono tabular-nums truncate">{sub}</small> : null}
    </article>
  );
}

export function Badge({ value }: { value: string }) {
  const v = value || '—';
  const isPositive = ['online', 'Onlayn', 'ok', 'LONG', 'Aktiv', 'Active', 'Enabled', 'ready', 'Model loaded', 'verified', 'TP1 Hit', 'TP2 Hit', 'TP3 Hit'].includes(v);
  const isNegative = ['offline', 'OFFLINE', 'unavailable', 'SHORT', 'Stop Loss Hit', 'error', 'failed', 'Failed', 'Preparation failed', 'rate_limit', 'auth', 'timeout'].includes(v);
  const isPaused = ['paused', 'Paused', 'Pauzada', 'WAIT', 'waiting', 'unconfigured', 'Cooling down'].includes(v);

  let cls = 'text-[var(--muted)] border-[var(--border)] bg-[var(--surface-2)]';
  let Icon = Activity;
  if (isPositive) {
    cls = 'text-[var(--emerald)] border-[var(--emerald)]/30 bg-[var(--emerald)]/10';
    Icon = v === 'LONG' ? TrendingUp : CheckCircle2;
  } else if (isNegative) {
    cls = 'text-[var(--crimson)] border-[var(--crimson)]/30 bg-[var(--crimson)]/10';
    Icon = v === 'SHORT' ? TrendingDown : AlertTriangle;
  } else if (isPaused) {
    cls = 'text-[var(--amber)] border-[var(--amber)]/30 bg-[var(--amber)]/10';
    Icon = PauseCircle;
  }

  return (
    <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-[11px] font-semibold tracking-wide whitespace-nowrap w-max ${cls}`}>
      <Icon size={12} aria-hidden="true" />
      <span>{v}</span>
    </span>
  );
}

const LazyChart = React.lazy(() => import('./chart'));
export function Chart(props: React.ComponentProps<typeof LazyChart>) {
  return (
    <React.Suspense fallback={<div className="trading-chart rounded-xl bg-[var(--surface-2)] animate-pulse" />}>
      <LazyChart {...props} />
    </React.Suspense>
  );
}
