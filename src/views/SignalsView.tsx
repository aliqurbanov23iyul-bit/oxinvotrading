import { useCallback, useEffect, useState } from 'react';
import { Download, Search, XCircle } from 'lucide-react';
import { apiFetch, formatDateTime, formatPrice, getAuthToken } from '../lib/api';
import { useToast } from '../components/ToastProvider';
import type { SignalRecord } from '../../shared/types';

const STATUS_OPTIONS = [
  'ALL',
  'Pending',
  'Active',
  'TP1 Hit',
  'TP2 Hit',
  'TP3 Hit',
  'Stop Loss Hit',
  'Expired',
  'Cancelled',
  'Rejected',
];

export function SignalsView() {
  const { notify } = useToast();
  const [signals, setSignals] = useState<SignalRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('ALL');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  const loadSignals = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.set('search', search.trim());
      if (status !== 'ALL') params.set('status', status);
      if (fromDate) params.set('from', `${fromDate}T00:00:00.000Z`);
      if (toDate) params.set('to', `${toDate}T23:59:59.999Z`);
      const res = await apiFetch<{ signals: SignalRecord[] }>(`/api/signals?${params.toString()}`);
      setSignals(res.signals);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Siqnallar yüklənmədi.', 'error');
    } finally {
      setLoading(false);
    }
  }, [search, status, fromDate, toDate, notify]);

  useEffect(() => {
    loadSignals();
  }, [loadSignals]);

  const handleCancel = async (uid: string) => {
    try {
      await apiFetch(`/api/signals/${encodeURIComponent(uid)}/cancel`, { method: 'POST' });
      notify(`Siqnal ləğv edildi: ${uid}`, 'info');
      await loadSignals();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Ləğv edilmədi.', 'error');
    }
  };

  const handleExportCsv = async () => {
    try {
      const token = getAuthToken();
      const res = await fetch('/api/signals/export/csv', {
        credentials: 'include',
        headers: {
          'X-Requested-With': 'OXINVO',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
      });
      if (!res.ok) throw new Error('CSV ixracı alınmadı.');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `oxinvo-signals-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      notify('CSV faylı yükləndi.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'CSV ixrac xətası.', 'error');
    }
  };

  return (
    <div className="space-y-5">
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 shadow-xs">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="flex flex-wrap items-end gap-3 flex-1">
            <div className="min-w-[200px] flex-1 max-w-xs">
              <label htmlFor="sig-search" className="block text-xs text-slate-500 mb-1">Axtarış</label>
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="sig-search"
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Coin, Signal ID və ya səbəb..."
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 pl-8 pr-3 py-2 text-xs"
                />
              </div>
            </div>

            <div>
              <label htmlFor="sig-status" className="block text-xs text-slate-500 mb-1">Status</label>
              <select
                id="sig-status"
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs"
              >
                {STATUS_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt === 'ALL' ? 'Bütün statuslar' : opt}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="sig-from" className="block text-xs text-slate-500 mb-1">Başlanğıc tarixi</label>
              <input
                id="sig-from"
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-2 text-xs font-mono"
              />
            </div>

            <div>
              <label htmlFor="sig-to" className="block text-xs text-slate-500 mb-1">Son tarix</label>
              <input
                id="sig-to"
                type="date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-2 text-xs font-mono"
              />
            </div>
          </div>

          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white px-4 py-2 text-xs font-medium cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>CSV Export</span>
          </button>
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
            Siqnal Tarixçəsi ({signals.length})
          </h2>
          <span className="text-xs text-slate-400">Uğursuz siqnallar daxil olmaqla bütün tarixçə saxlanılır</span>
        </div>

        {loading && signals.length === 0 ? (
          <div className="h-48 rounded-xl bg-slate-100 dark:bg-slate-800 animate-pulse" />
        ) : signals.length === 0 ? (
          <div className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">
            Seçilmiş filtrlərə uyğun siqnal tapılmadı.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 pr-3 font-medium">Signal ID</th>
                  <th className="py-2.5 px-3 font-medium">Coin / TF</th>
                  <th className="py-2.5 px-3 font-medium">İstiqamət</th>
                  <th className="py-2.5 px-3 font-medium text-right">Giriş</th>
                  <th className="py-2.5 px-3 font-medium text-right">Çıxış</th>
                  <th className="py-2.5 px-3 font-medium text-right">TP1 / TP2 / TP3</th>
                  <th className="py-2.5 px-3 font-medium text-right">SL</th>
                  <th className="py-2.5 px-3 font-medium text-right">Nəticə %</th>
                  <th className="py-2.5 px-3 font-medium">Status</th>
                  <th className="py-2.5 px-3 font-medium">Analiz Səbəbi</th>
                  <th className="py-2.5 px-3 font-medium text-right">Yaradılıb</th>
                  <th className="py-2.5 pl-3 font-medium text-right">Əməliyyat</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {signals.map((s) => (
                  <tr key={s.signalUid} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 align-top">
                    <td className="py-3 pr-3 font-mono text-[11px] text-slate-500 whitespace-nowrap">{s.signalUid}</td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <span className="font-semibold text-slate-900 dark:text-white">{s.symbol}</span>
                      <span className="text-slate-400 mx-1" aria-hidden="true">·</span>
                      <span className="text-slate-500 uppercase font-mono">{s.timeframe}</span>
                    </td>
                    <td
                      className={`py-3 px-3 font-semibold ${
                        s.direction === 'LONG'
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {s.direction}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums">{formatPrice(s.entryPrice)}</td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums">
                      {s.exitPrice !== null ? formatPrice(s.exitPrice) : '—'}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-[11px] text-slate-500 whitespace-nowrap">
                      {formatPrice(s.tp1)} / {formatPrice(s.tp2)} / {formatPrice(s.tp3)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-rose-600 dark:text-rose-400">
                      {formatPrice(s.sl)}
                    </td>
                    <td
                      className={`py-3 px-3 text-right font-mono tabular-nums font-medium ${
                        (s.pnlPct ?? 0) >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {s.pnlPct !== null ? `${s.pnlPct >= 0 ? '+' : ''}${s.pnlPct}%` : '—'}
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap font-medium">{s.status}</td>
                    <td className="py-3 px-3 max-w-xs text-slate-600 dark:text-slate-300 leading-snug">{s.reason}</td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-[11px] text-slate-400 whitespace-nowrap">
                      {formatDateTime(s.createdAt)}
                    </td>
                    <td className="py-3 pl-3 text-right">
                      {(s.status === 'Active' || s.status === 'Pending') && (
                        <button
                          type="button"
                          onClick={() => handleCancel(s.signalUid)}
                          aria-label={`${s.signalUid} ləğv et`}
                          className="p-1 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950 cursor-pointer"
                        >
                          <XCircle className="w-4 h-4" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
