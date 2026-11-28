import React, { useEffect, useState } from 'react';
import { Save, ShieldAlert } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { useToast } from '../components/ToastProvider';
import type { RiskLevel, SystemSettings, Timeframe } from '../../shared/types';

export function SettingsView() {
  const { notify } = useToast();
  const [settings, setSettings] = useState<SystemSettings | null>(null);
  const [watchlistText, setWatchlistText] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    apiFetch<{ settings: SystemSettings }>('/api/settings')
      .then((res) => {
        setSettings(res.settings);
        setWatchlistText(res.settings.watchlist.join(', '));
      })
      .catch((err) => notify(err instanceof Error ? err.message : 'Ayarlar yüklənmədi.', 'error'));
  }, [notify]);

  if (!settings) {
    return <div className="h-64 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 animate-pulse" />;
  }

  const toggleTimeframe = (tf: Timeframe) => {
    const exists = settings.activeTimeframes.includes(tf);
    const next = exists
      ? settings.activeTimeframes.filter((t) => t !== tf)
      : [...settings.activeTimeframes, tf];
    if (next.length > 0) setSettings({ ...settings, activeTimeframes: next });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const watchlist = watchlistText
        .split(',')
        .map((s) => s.trim().toUpperCase())
        .filter(Boolean);
      const res = await apiFetch<{ settings: SystemSettings }>('/api/settings', {
        method: 'PUT',
        body: JSON.stringify({ ...settings, watchlist }),
      });
      setSettings(res.settings);
      notify('Sistem ayarları yadda saxlanıldı.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Ayarlar saxlanmadı.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSave} className="space-y-6">
      {/* Emergency Stop Banner */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <ShieldAlert className={`w-5 h-5 mt-0.5 ${settings.emergencyStop ? 'text-rose-600' : 'text-slate-400'}`} />
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Emergency Stop Rejimi</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Aktiv olduqda yeni siqnalların yaradılması və yeni virtual əməliyyatların açılması tam dayandırılır.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setSettings({ ...settings, emergencyStop: !settings.emergencyStop })}
          className={`rounded-xl px-4 py-2 text-xs font-semibold cursor-pointer ${
            settings.emergencyStop
              ? 'bg-rose-600 text-white'
              : 'border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
          }`}
        >
          {settings.emergencyStop ? 'Emergency Stop: AKTİV' : 'Emergency Stop: Deaktiv'}
        </button>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Market & Intervals */}
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-4">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Bazar &amp; İnterval Ayarları</h3>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              İzlənəcək Coin Sayı (10 – 100)
            </label>
            <input
              type="number"
              min={10}
              max={100}
              value={settings.coinCount}
              onChange={(e) => setSettings({ ...settings, coinCount: Number(e.target.value) })}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs font-mono"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Coin Watchlist (vergüllə ayırın)
            </label>
            <input
              type="text"
              value={watchlistText}
              onChange={(e) => setWatchlistText(e.target.value)}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs font-mono"
            />
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs text-slate-500 mb-1">Skan (san)</label>
              <input
                type="number"
                min={15}
                value={settings.scannerIntervalSec}
                onChange={(e) => setSettings({ ...settings, scannerIntervalSec: Number(e.target.value) })}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-2 text-xs font-mono"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Analiz (san)</label>
              <input
                type="number"
                min={60}
                value={settings.analysisIntervalSec}
                onChange={(e) => setSettings({ ...settings, analysisIntervalSec: Number(e.target.value) })}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-2 text-xs font-mono"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Xəbər (san)</label>
              <input
                type="number"
                min={120}
                value={settings.newsIntervalSec}
                onChange={(e) => setSettings({ ...settings, newsIntervalSec: Number(e.target.value) })}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-2 text-xs font-mono"
              />
            </div>
          </div>

          <div>
            <div className="text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">Aktiv Timeframe-lər</div>
            <div className="flex flex-wrap gap-2">
              {(['1m', '5m', '15m', '1h', '4h'] as Timeframe[]).map((tf) => {
                const active = settings.activeTimeframes.includes(tf);
                return (
                  <button
                    key={tf}
                    type="button"
                    onClick={() => toggleTimeframe(tf)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-mono uppercase cursor-pointer ${
                      active
                        ? 'bg-sky-600 text-white'
                        : 'border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {tf}
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* Risk, AI & Notifications */}
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-4">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Risk, AI &amp; Bildiriş Ayarları</h3>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-slate-500 mb-1">AI Provayder</label>
              <select
                value={settings.aiProvider}
                onChange={(e) => setSettings({ ...settings, aiProvider: e.target.value as SystemSettings['aiProvider'] })}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs"
              >
                <option value="none">Yalnız Texniki Analiz</option>
                <option value="gemini">Google Gemini</option>
                <option value="ollama">Ollama Local AI</option>
              </select>
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Risk Səviyyəsi</label>
              <select
                value={settings.riskLevel}
                onChange={(e) => setSettings({ ...settings, riskLevel: e.target.value as RiskLevel })}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs"
              >
                <option value="Aşağı">Aşağı</option>
                <option value="Orta">Orta</option>
                <option value="Yüksək">Yüksək</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-slate-500 mb-1">Minimum Risk/Reward</label>
              <input
                type="number"
                step="0.1"
                min={1}
                value={settings.minRiskReward}
                onChange={(e) => setSettings({ ...settings, minRiskReward: Number(e.target.value) })}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs font-mono"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Maks. Açıq Əməliyyat</label>
              <input
                type="number"
                min={1}
                value={settings.maxOpenTrades}
                onChange={(e) => setSettings({ ...settings, maxOpenTrades: Number(e.target.value) })}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs font-mono"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Əməliyyat Başına Kapital (USDT)</label>
              <input
                type="number"
                min={5}
                value={settings.capitalPerTradeUsdt}
                onChange={(e) => setSettings({ ...settings, capitalPerTradeUsdt: Number(e.target.value) })}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs font-mono"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Maks. Günlük Zərər (USDT)</label>
              <input
                type="number"
                min={1}
                value={settings.maxDailyLossUsdt}
                onChange={(e) => setSettings({ ...settings, maxDailyLossUsdt: Number(e.target.value) })}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs font-mono"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 pt-1">
            <div>
              <label className="block text-xs text-slate-500 mb-1">Günlük Hesabat Vaxtı</label>
              <input
                type="time"
                value={settings.dailyReportTime}
                onChange={(e) => setSettings({ ...settings, dailyReportTime: e.target.value })}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs font-mono"
              />
            </div>
            <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 mt-5 cursor-pointer">
              <input
                type="checkbox"
                checked={settings.paperTradingEnabled}
                onChange={(e) => setSettings({ ...settings, paperTradingEnabled: e.target.checked })}
                className="h-4 w-4 rounded text-sky-600"
              />
              <span>Avtomatik Paper Trading aktiv</span>
            </label>
          </div>

          <div className="flex flex-wrap gap-4 pt-1 text-xs">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={settings.telegramNotifySignals}
                onChange={(e) => setSettings({ ...settings, telegramNotifySignals: e.target.checked })}
                className="h-4 w-4 rounded text-sky-600"
              />
              <span>Telegram Siqnalları</span>
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={settings.telegramNotifyTpSl}
                onChange={(e) => setSettings({ ...settings, telegramNotifyTpSl: e.target.checked })}
                className="h-4 w-4 rounded text-sky-600"
              />
              <span>TP/SL Bildirişləri</span>
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={settings.telegramNotifyDaily}
                onChange={(e) => setSettings({ ...settings, telegramNotifyDaily: e.target.checked })}
                className="h-4 w-4 rounded text-sky-600"
              />
              <span>Günlük Hesabat</span>
            </label>
          </div>
        </section>
      </div>

      <div className="flex justify-end">
        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 rounded-xl bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white px-5 py-2.5 text-xs font-semibold cursor-pointer shadow-sm"
        >
          <Save className="w-4 h-4" />
          <span>{saving ? 'Saxlanılır...' : 'Ayarları Yadda Saxla'}</span>
        </button>
      </div>
    </form>
  );
}
