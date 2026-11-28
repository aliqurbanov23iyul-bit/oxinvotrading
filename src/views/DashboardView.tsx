import { useCallback, useEffect, useState } from 'react';
import {
  Play,
  Square,
  Activity,
  PauseCircle,
  Zap,
  Send,
  ShieldAlert,
  RefreshCw,
} from 'lucide-react';
import { apiFetch, formatDateTime, formatPrice, formatUptime } from '../lib/api';
import { useToast } from '../components/ToastProvider';
import type { ModuleHealth, SignalRecord } from '../../shared/types';

interface DashboardData {
  botRunning: boolean;
  analysisRunning: boolean;
  emergencyStop: boolean;
  trackedCoins: number;
  lastAnalysisAt: string | null;
  stats: {
    todaySignals: number;
    todayAnalyses: number;
    activeSignals: number;
    wonSignals: number;
    lostSignals: number;
    virtualBalanceUsdt: number;
    spotBalanceUsdt: number;
    futuresBalanceUsdt: number;
    dailyPnlUsdt: number;
  };
  telemetry: {
    cpuUsagePct: number | null;
    ramUsedMb: number;
    ramTotalMb: number;
    ramUsagePct: number;
    processRssMb: number;
    uptimeSec: number;
  };
  modules: ModuleHealth[];
  recentSignals: SignalRecord[];
  recentActivities: Array<{
    id: number;
    level: string;
    module: string;
    message: string;
    createdAt: string;
  }>;
}

function StatusLabel({ status }: { status: ModuleHealth['status'] }) {
  const map: Record<ModuleHealth['status'], { text: string; cls: string; dot: string }> = {
    online: { text: 'Aktiv', cls: 'text-emerald-700 dark:text-emerald-400', dot: 'bg-emerald-500' },
    degraded: { text: 'Qismən', cls: 'text-amber-700 dark:text-amber-400', dot: 'bg-amber-500' },
    offline: { text: 'Dayanıb', cls: 'text-rose-700 dark:text-rose-400', dot: 'bg-rose-500' },
    not_configured: { text: 'Quraşdırılmayıb', cls: 'text-slate-500 dark:text-slate-400', dot: 'bg-slate-400' },
  };
  const cfg = map[status] || map.offline;
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-medium ${cfg.cls}`}>
      <span className={`w-1.5 h-1.5 rounded-full ${cfg.dot}`} aria-hidden="true" />
      <span>{cfg.text}</span>
    </span>
  );
}

export function DashboardView() {
  const { notify } = useToast();
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyAction, setBusyAction] = useState<string | null>(null);

  const loadDashboard = useCallback(async () => {
    try {
      const res = await apiFetch<DashboardData>('/api/dashboard');
      setData(res);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Ana panel yüklənmədi.', 'error');
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    loadDashboard();
    const timer = setInterval(loadDashboard, 10000);
    return () => clearInterval(timer);
  }, [loadDashboard]);

  const runAction = async (key: string, url: string, body?: Record<string, unknown>, successMsg?: string) => {
    setBusyAction(key);
    try {
      await apiFetch(url, {
        method: 'POST',
        body: body ? JSON.stringify(body) : undefined,
      });
      if (successMsg) notify(successMsg, 'success');
      await loadDashboard();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Əməliyyat icra olunmadı.', 'error');
    } finally {
      setBusyAction(null);
    }
  };

  if (loading && !data) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
          {Array.from({ length: 12 }).map((_, i) => (
            <div
              key={i}
              className="h-24 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 animate-pulse p-4"
            />
          ))}
        </div>
        <div className="h-20 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 animate-pulse" />
      </div>
    );
  }

  if (!data) return null;

  const statCards = [
    {
      label: 'Bot statusu',
      value: data.botRunning ? 'Aktiv' : 'Dayandırılıb',
      sub: data.emergencyStop ? 'Emergency Stop aktiv' : '24/7 Avtomatik',
      tone: data.botRunning && !data.emergencyStop ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400',
    },
    {
      label: 'Backend statusu',
      value: 'Onlayn',
      sub: `CPU ${data.telemetry.cpuUsagePct === null ? '—' : data.telemetry.cpuUsagePct + '%'} · RAM ${data.telemetry.processRssMb}MB`,
      tone: 'text-emerald-600 dark:text-emerald-400',
    },
    {
      label: 'İzlənən coin sayı',
      value: String(data.trackedCoins),
      sub: 'Binance USDT cütlükləri',
      tone: 'text-slate-900 dark:text-white',
    },
    {
      label: 'Bugünkü analiz sayı',
      value: String(data.stats.todayAnalyses),
      sub: data.analysisRunning ? 'Avtomatik analiz aktiv' : 'Analiz dayandırılıb',
      tone: 'text-slate-900 dark:text-white',
    },
    {
      label: 'Bugünkü siqnal sayı',
      value: String(data.stats.todaySignals),
      sub: 'Yalnız təsdiqlənmiş siqnallar',
      tone: 'text-sky-600 dark:text-sky-400',
    },
    {
      label: 'Aktiv siqnallar',
      value: String(data.stats.activeSignals),
      sub: 'TP/SL izlənilir',
      tone: 'text-sky-600 dark:text-sky-400',
    },
    {
      label: 'Uğurlu siqnallar',
      value: String(data.stats.wonSignals),
      sub: 'TP1 / TP2 / TP3 çatılan',
      tone: 'text-emerald-600 dark:text-emerald-400',
    },
    {
      label: 'Uğursuz siqnallar',
      value: String(data.stats.lostSignals),
      sub: 'Stop Loss çatılan',
      tone: 'text-rose-600 dark:text-rose-400',
    },
    {
      label: 'Virtual balans',
      value: `${data.stats.spotBalanceUsdt.toFixed(2)} USDT`,
      sub: `Futures: ${data.stats.futuresBalanceUsdt.toFixed(2)} USDT`,
      tone: 'text-slate-900 dark:text-white',
    },
    {
      label: 'Günlük virtual PnL',
      value: `${data.stats.dailyPnlUsdt >= 0 ? '+' : ''}${data.stats.dailyPnlUsdt.toFixed(2)} USDT`,
      sub: 'Son 24 saatlıq nəticə',
      tone: data.stats.dailyPnlUsdt >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400',
    },
    {
      label: 'Son analiz vaxtı',
      value: data.lastAnalysisAt ? new Date(data.lastAnalysisAt).toLocaleTimeString('az-AZ') : 'Hələ yoxdur',
      sub: data.lastAnalysisAt ? new Date(data.lastAnalysisAt).toLocaleDateString('az-AZ') : 'Analiz gözlənilir',
      tone: 'text-slate-900 dark:text-white',
    },
    {
      label: 'İşləmə müddəti',
      value: formatUptime(data.telemetry.uptimeSec),
      sub: 'Fasiləsiz lokal server',
      tone: 'text-slate-900 dark:text-white',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Control Toolbar */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Sistem İdarəetməsi</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Bütün əməliyyatlar real backend proseslərinə birbaşa bağlıdır.
            </p>
          </div>
          <button
            type="button"
            onClick={loadDashboard}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Yenilə</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={busyAction !== null || data.botRunning}
            onClick={() => runAction('bot-start', '/api/control/bot/start', undefined, 'Bot işə salındı.')}
            className="inline-flex items-center gap-2 rounded-xl bg-sky-600 hover:bg-sky-700 disabled:opacity-45 text-white px-4 py-2 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
          >
            <Play className="w-3.5 h-3.5" />
            <span>Botu başlat</span>
          </button>

          <button
            type="button"
            disabled={busyAction !== null || !data.botRunning}
            onClick={() => runAction('bot-stop', '/api/control/bot/stop', undefined, 'Bot dayandırıldı.')}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-45 text-slate-800 dark:text-slate-200 px-4 py-2 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
          >
            <Square className="w-3.5 h-3.5" />
            <span>Botu dayandır</span>
          </button>

          <button
            type="button"
            disabled={busyAction !== null || data.analysisRunning}
            onClick={() => runAction('an-start', '/api/control/analysis/start', undefined, 'Avtomatik analiz başladıldı.')}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-45 text-slate-700 dark:text-slate-200 px-4 py-2 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
          >
            <Activity className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
            <span>Analizi başlat</span>
          </button>

          <button
            type="button"
            disabled={busyAction !== null || !data.analysisRunning}
            onClick={() => runAction('an-stop', '/api/control/analysis/stop', undefined, 'Avtomatik analiz dayandırıldı.')}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-45 text-slate-700 dark:text-slate-200 px-4 py-2 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
          >
            <PauseCircle className="w-3.5 h-3.5 text-slate-500" />
            <span>Analizi dayandır</span>
          </button>

          <button
            type="button"
            disabled={busyAction !== null}
            onClick={() =>
              runAction('analyze-now', '/api/control/analyze-now', { timeframe: '15m' }, 'Bazar analizi icra edildi.')
            }
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white px-4 py-2 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
          >
            <Zap className="w-3.5 h-3.5" />
            <span>{busyAction === 'analyze-now' ? 'Analiz edilir...' : 'İndi analiz et'}</span>
          </button>

          <button
            type="button"
            disabled={busyAction !== null}
            onClick={() => runAction('tg-test', '/api/telegram/test', {}, 'Test mesajı Telegram-a göndərildi.')}
            className="inline-flex items-center gap-2 rounded-xl border border-sky-200 dark:border-sky-800 bg-sky-50 dark:bg-sky-950/50 hover:bg-sky-100 dark:hover:bg-sky-900/60 text-sky-700 dark:text-sky-300 px-4 py-2 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
          >
            <Send className="w-3.5 h-3.5" />
            <span>Test mesajı göndər</span>
          </button>

          <button
            type="button"
            disabled={busyAction !== null}
            onClick={() =>
              runAction(
                'emergency',
                '/api/control/emergency-stop',
                { enable: !data.emergencyStop },
                data.emergencyStop ? 'Emergency Stop söndürüldü.' : 'Emergency Stop aktivləşdirildi!'
              )
            }
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ml-auto ${
              data.emergencyStop
                ? 'bg-amber-600 hover:bg-amber-700 text-white'
                : 'bg-rose-600 hover:bg-rose-700 text-white'
            }`}
          >
            <ShieldAlert className="w-3.5 h-3.5" />
            <span>{data.emergencyStop ? 'Emergency Stop Söndür' : 'Emergency Stop'}</span>
          </button>
        </div>
      </section>

      {/* 12 KPI Cards */}
      <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
        {statCards.map((card) => (
          <div
            key={card.label}
            className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-xs"
          >
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">{card.label}</div>
            <div className={`mt-1.5 text-xl font-bold font-mono tabular-nums tracking-tight ${card.tone}`}>
              {card.value}
            </div>
            <div className="mt-1 text-xs text-slate-400 dark:text-slate-500 truncate">{card.sub}</div>
          </div>
        ))}
      </section>

      {/* Recent Signals + Module Statuses */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        {/* Recent Signals */}
        <section className="xl:col-span-2 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Son Siqnallar</h2>
            <span className="text-xs text-slate-400 dark:text-slate-500">Son 8 qeyd</span>
          </div>

          {data.recentSignals.length === 0 ? (
            <div className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">
              Hələ siqnal yaradılmayıb. Sistem uyğun fürsət tapdıqda və ya &ldquo;İndi analiz et&rdquo; basıldıqda burada görünəcək.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                    <th className="py-2.5 pr-3 font-medium">Coin</th>
                    <th className="py-2.5 px-3 font-medium">İstiqamət</th>
                    <th className="py-2.5 px-3 font-medium text-right">Giriş</th>
                    <th className="py-2.5 px-3 font-medium text-right">TP2 / SL</th>
                    <th className="py-2.5 px-3 font-medium">Status</th>
                    <th className="py-2.5 pl-3 font-medium text-right">Tarix</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                  {data.recentSignals.map((sig) => (
                    <tr key={sig.signalUid} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="py-2.5 pr-3 font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                        {sig.symbol}
                      </td>
                      <td
                        className={`py-2.5 px-3 font-semibold ${
                          sig.direction === 'LONG'
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        {sig.direction}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                        {formatPrice(sig.entryPrice)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-500 dark:text-slate-400">
                        {formatPrice(sig.tp2)} / {formatPrice(sig.sl)}
                      </td>
                      <td className="py-2.5 px-3 text-slate-700 dark:text-slate-300 whitespace-nowrap">{sig.status}</td>
                      <td className="py-2.5 pl-3 text-right font-mono tabular-nums text-slate-400 whitespace-nowrap">
                        {new Date(sig.createdAt).toLocaleTimeString('az-AZ')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Connection Statuses */}
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white mb-4">Bağlantı Statusları</h2>
          <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
            {data.modules.map((m) => (
              <div key={m.key} className="py-2.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-xs font-medium text-slate-800 dark:text-slate-200 truncate">{m.name}</div>
                  <div className="text-[11px] text-slate-400 dark:text-slate-500 truncate">{m.detail}</div>
                </div>
                <div className="shrink-0">
                  <StatusLabel status={m.status} />
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Recent System Activities */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-white mb-3">Son Sistem Fəaliyyətləri</h2>
        {data.recentActivities.length === 0 ? (
          <div className="text-sm text-slate-500 dark:text-slate-400 py-4">Hələ sistem qeydi yoxdur.</div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800/70">
            {data.recentActivities.map((act) => (
              <div key={act.id} className="py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className={`font-mono font-semibold ${
                      act.level === 'ERROR'
                        ? 'text-rose-600 dark:text-rose-400'
                        : act.level === 'WARN'
                          ? 'text-amber-600 dark:text-amber-400'
                          : 'text-sky-600 dark:text-sky-400'
                    }`}
                  >
                    {act.level}
                  </span>
                  <span className="text-slate-400">·</span>
                  <span className="font-medium text-slate-700 dark:text-slate-300">{act.module}</span>
                  <span className="text-slate-400">·</span>
                  <span className="text-slate-600 dark:text-slate-400 truncate">{act.message}</span>
                </div>
                <span className="font-mono tabular-nums text-[11px] text-slate-400">
                  {formatDateTime(act.createdAt)}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
