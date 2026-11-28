import { useCallback, useEffect, useState } from 'react';
import { Database, HardDriveDownload, RefreshCw, RotateCcw } from 'lucide-react';
import { apiFetch, formatDateTime, formatUptime } from '../lib/api';
import { useToast } from '../components/ToastProvider';
import type { ModuleHealth, SystemLogEntry } from '../../shared/types';

interface SystemPayload {
  modules: ModuleHealth[];
  telemetry: {
    cpuUsagePct: number | null;
    ramUsedMb: number;
    ramTotalMb: number;
    ramUsagePct: number;
    processRssMb: number;
    uptimeSec: number;
  };
  backups: Array<{ filename: string; sizeBytes: number; createdAt: string }>;
  logs: SystemLogEntry[];
}

export function SystemLogsView() {
  const { notify } = useToast();
  const [data, setData] = useState<SystemPayload | null>(null);
  const [level, setLevel] = useState('ALL');
  const [fromDate, setFromDate] = useState('');
  const [busyBackup, setBusyBackup] = useState(false);

  const loadSystem = useCallback(async () => {
    try {
      const params = new URLSearchParams({ level });
      if (fromDate) params.set('from', `${fromDate}T00:00:00.000Z`);
      const res = await apiFetch<SystemPayload>(`/api/system?${params.toString()}`);
      setData(res);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Sistem məlumatları yüklənmədi.', 'error');
    }
  }, [level, fromDate, notify]);

  useEffect(() => {
    loadSystem();
  }, [loadSystem]);

  const handleBackup = async () => {
    setBusyBackup(true);
    try {
      const res = await apiFetch<{ backup: { filename: string } }>('/api/database/backup', { method: 'POST' });
      notify(`Ehtiyat nüsxə yaradıldı: ${res.backup.filename}`, 'success');
      await loadSystem();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Ehtiyat nüsxə alınmadı.', 'error');
    } finally {
      setBusyBackup(false);
    }
  };

  const handleRestore = async (filename: string) => {
    try {
      await apiFetch('/api/database/restore', {
        method: 'POST',
        body: JSON.stringify({ filename }),
      });
      notify(`Verilənlər bazası bərpa edildi: ${filename}`, 'success');
      await loadSystem();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Bərpa xətası.', 'error');
    }
  };

  if (!data) {
    return <div className="h-64 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 animate-pulse" />;
  }

  return (
    <div className="space-y-6">
      {/* Telemetry Strip */}
      <section className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-xs">
          <div className="text-xs text-slate-500">CPU İstifadəsi</div>
          <div className="mt-1 text-xl font-bold font-mono tabular-nums">{data.telemetry.cpuUsagePct === null ? '—' : data.telemetry.cpuUsagePct + '%'}</div>
        </div>
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-xs">
          <div className="text-xs text-slate-500">RAM İstifadəsi</div>
          <div className="mt-1 text-xl font-bold font-mono tabular-nums">
            {data.telemetry.ramUsagePct}% ({data.telemetry.processRssMb} MB)
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-xs">
          <div className="text-xs text-slate-500">Sistem Uptime</div>
          <div className="mt-1 text-xl font-bold font-mono tabular-nums">{formatUptime(data.telemetry.uptimeSec)}</div>
        </div>
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-xs flex items-center justify-between">
          <div>
            <div className="text-xs text-slate-500">SQLite Nüsxələmə</div>
            <div className="mt-1 text-sm font-semibold">{data.backups.length} nüsxə</div>
          </div>
          <button
            type="button"
            disabled={busyBackup}
            onClick={handleBackup}
            className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white px-3 py-2 text-xs font-medium cursor-pointer"
          >
            <HardDriveDownload className="w-3.5 h-3.5" />
            <span>Backup</span>
          </button>
        </div>
      </section>

      {/* Module Health Matrix + Backup List */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <section className="lg:col-span-2 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Modul Sağlamlığı</h2>
            <button
              type="button"
              onClick={loadSystem}
              className="inline-flex items-center gap-1 text-xs text-sky-600 hover:underline cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Yenilə</span>
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                  <th className="py-2 pr-3 font-medium">Modul</th>
                  <th className="py-2 px-3 font-medium">Status</th>
                  <th className="py-2 px-3 font-medium">Məlumat</th>
                  <th className="py-2 pl-3 font-medium text-right">Son Heartbeat</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {data.modules.map((m) => (
                  <tr key={m.key}>
                    <td className="py-2.5 pr-3 font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                      {m.name}
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <span
                        className={`font-semibold ${
                          m.status === 'online'
                            ? 'text-emerald-600'
                            : m.status === 'degraded' || m.status === 'not_configured'
                              ? 'text-amber-600'
                              : 'text-rose-600'
                        }`}
                      >
                        {m.status}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-slate-500 max-w-xs truncate">
                      {m.lastError ? `${m.detail} (${m.lastError})` : m.detail}
                    </td>
                    <td className="py-2.5 pl-3 text-right font-mono tabular-nums text-[11px] text-slate-400 whitespace-nowrap">
                      {formatDateTime(m.lastHeartbeat)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-3 flex items-center gap-2">
            <Database className="w-4 h-4 text-sky-600" />
            <span>Database Ehtiyat Nüsxələri</span>
          </h3>
          {data.backups.length === 0 ? (
            <div className="py-6 text-xs text-slate-500 text-center">Hələ ehtiyat nüsxə yaradılmayıb.</div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {data.backups.map((b) => (
                <div key={b.filename} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <div className="font-mono text-[11px] truncate">{b.filename}</div>
                    <div className="text-[11px] text-slate-400">{(b.sizeBytes / 1024).toFixed(1)} KB</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRestore(b.filename)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-[11px] font-medium hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer shrink-0"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Bərpa et</span>
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Filterable System Logs */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Sistem Logları ({data.logs.length})</h3>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={level}
              onChange={(e) => setLevel(e.target.value)}
              aria-label="Log səviyyəsi"
              className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-1.5 text-xs"
            >
              <option value="ALL">Bütün səviyyələr</option>
              <option value="INFO">INFO</option>
              <option value="WARN">WARN</option>
              <option value="ERROR">ERROR</option>
            </select>
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              aria-label="Tarixdən etibarən"
              className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-1.5 text-xs font-mono"
            />
          </div>
        </div>

        <div className="overflow-x-auto max-h-96 overflow-y-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                <th className="py-2 pr-3 font-medium">Tarix</th>
                <th className="py-2 px-3 font-medium">Səviyyə</th>
                <th className="py-2 px-3 font-medium">Modul</th>
                <th className="py-2 pl-3 font-medium">Mesaj</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {data.logs.map((l) => (
                <tr key={l.id}>
                  <td className="py-2 pr-3 font-mono tabular-nums text-[11px] text-slate-400 whitespace-nowrap">
                    {formatDateTime(l.createdAt)}
                  </td>
                  <td
                    className={`py-2 px-3 font-mono font-semibold ${
                      l.level === 'ERROR'
                        ? 'text-rose-600'
                        : l.level === 'WARN'
                          ? 'text-amber-600'
                          : 'text-sky-600'
                    }`}
                  >
                    {l.level}
                  </td>
                  <td className="py-2 px-3 font-medium whitespace-nowrap">{l.module}</td>
                  <td className="py-2 pl-3 text-slate-600 dark:text-slate-300">{l.message}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
