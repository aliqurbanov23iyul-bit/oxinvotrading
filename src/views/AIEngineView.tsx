import { useCallback, useEffect, useState } from 'react';
import { Cpu, PlugZap, GraduationCap, RefreshCw } from 'lucide-react';
import { apiFetch, formatDateTime } from '../lib/api';
import { useToast } from '../components/ToastProvider';
import type { AIModuleStatus } from '../../shared/types';

interface AIEnginePayload {
  modules: AIModuleStatus[];
  decisions: Array<{
    id: number;
    symbol: string;
    timeframe: string;
    provider: string;
    model: string;
    decision: string;
    reasoning: string;
    created_at: string;
  }>;
}

export function AIEngineView() {
  const { notify } = useToast();
  const [data, setData] = useState<AIEnginePayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [testingId, setTestingId] = useState<string | null>(null);
  const [trainingId, setTrainingId] = useState<string | null>(null);
  const [trainSymbol, setTrainSymbol] = useState('BTCUSDT');

  const loadAI = useCallback(async () => {
    try {
      const res = await apiFetch<AIEnginePayload>('/api/ai');
      setData(res);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'AI Engine məlumatları yüklənmədi.', 'error');
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    loadAI();
  }, [loadAI]);

  const handleTest = async (id: string) => {
    setTestingId(id);
    try {
      const res = await apiFetch<{ ok: boolean; status: string; message: string }>(`/api/ai/test/${id}`, {
        method: 'POST',
      });
      notify(res.message, res.ok ? 'success' : 'error');
      await loadAI();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Test xətası.', 'error');
    } finally {
      setTestingId(null);
    }
  };

  const handleTrain = async (modelType: string) => {
    setTrainingId(modelType);
    try {
      const res = await apiFetch<{ ok: boolean; message: string }>('/api/ai/train', {
        method: 'POST',
        body: JSON.stringify({ modelType, symbol: trainSymbol }),
      });
      notify(res.message, res.ok ? 'success' : 'error');
      await loadAI();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Model təlimi alınmadı.', 'error');
    } finally {
      setTrainingId(null);
    }
  };

  if (loading && !data) {
    return <div className="h-60 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 animate-pulse" />;
  }
  if (!data) return null;

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Modular AI &amp; Machine Learning Mühərriki</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Təlim edilməmiş ML modelləri proqnoz vermir. Xarici AI açarları olmadan da texniki analiz müstəqil işləyir.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <label htmlFor="train-symbol" className="text-xs text-slate-500">ML Təlim Cütlüyü:</label>
          <input
            id="train-symbol"
            type="text"
            value={trainSymbol}
            onChange={(e) => setTrainSymbol(e.target.value.toUpperCase())}
            className="w-28 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-1.5 text-xs font-mono"
          />
          <button
            type="button"
            onClick={loadAI}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Yenilə</span>
          </button>
        </div>
      </div>

      {/* Module Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {data.modules.map((mod) => (
          <div
            key={mod.id}
            className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs flex flex-col justify-between gap-4"
          >
            <div className="space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-[11px] font-medium text-sky-600 dark:text-sky-400">
                    {mod.category === 'ML' ? 'Machine Learning' : 'AI Provayder'}
                  </div>
                  <h3 className="text-base font-semibold text-slate-900 dark:text-white mt-0.5">{mod.name}</h3>
                </div>
                <span
                  className={`text-xs font-semibold ${
                    mod.status === 'Active'
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : mod.status === 'Not Configured' || mod.status === 'Untrained'
                        ? 'text-amber-600 dark:text-amber-400'
                        : 'text-slate-500'
                  }`}
                >
                  {mod.status}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-y-2 text-xs border-t border-slate-100 dark:border-slate-800 pt-3">
                <div className="text-slate-500">Aktivlik:</div>
                <div className="text-right font-medium">{mod.enabled ? 'Aktiv' : 'Deaktiv'}</div>
                <div className="text-slate-500">Model adı:</div>
                <div className="text-right font-mono text-[11px] truncate">{mod.modelName}</div>
                <div className="text-slate-500">Son analiz:</div>
                <div className="text-right font-mono tabular-nums text-[11px]">
                  {mod.lastAnalysisAt ? formatDateTime(mod.lastAnalysisAt) : '—'}
                </div>
                <div className="text-slate-500">Analiz / Nümunə:</div>
                <div className="text-right font-mono tabular-nums">{mod.analysisCount}</div>
                <div className="text-slate-500">Xəta sayı:</div>
                <div className="text-right font-mono tabular-nums">{mod.errorCount}</div>
              </div>

              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">{mod.detail}</p>
            </div>

            <div className="flex items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                disabled={testingId === mod.id}
                onClick={() => handleTest(mod.id)}
                className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 px-3 py-2 text-xs font-medium cursor-pointer"
              >
                <PlugZap className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                <span>{testingId === mod.id ? 'Yoxlanır...' : 'Test Connection'}</span>
              </button>
              {mod.category === 'ML' && (
                <button
                  type="button"
                  disabled={trainingId === mod.id}
                  onClick={() => handleTrain(mod.id)}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white px-3 py-2 text-xs font-medium cursor-pointer"
                >
                  <GraduationCap className="w-3.5 h-3.5" />
                  <span>{trainingId === mod.id ? 'Təlim edilir...' : 'Təlim et'}</span>
                </button>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Recent AI Decisions */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs">
        <div className="flex items-center gap-2 mb-3">
          <Cpu className="w-4 h-4 text-sky-600 dark:text-sky-400" />
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Son AI Analiz Qeydləri</h3>
        </div>
        {data.decisions.length === 0 ? (
          <div className="py-6 text-center text-sm text-slate-500 dark:text-slate-400">
            Hələ AI provayderi ilə qeydə alınmış analiz yoxdur. Ayarlardan aktiv provayder seçdikdə və siqnal şərti yarandıqda burada görünəcək.
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {data.decisions.map((d) => (
              <div key={d.id} className="py-2.5 text-xs flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="font-semibold">{d.symbol}</span> ({d.timeframe}) · {d.provider}/{d.model} ·{' '}
                  <span className="text-slate-600 dark:text-slate-300">{d.reasoning}</span>
                </div>
                <span className="font-mono text-slate-400">{formatDateTime(d.created_at)}</span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
