import React, { useCallback, useEffect, useState } from 'react';
import { Send, Trash2, UserPlus, Power, RefreshCw } from 'lucide-react';
import { apiFetch, formatDateTime } from '../lib/api';
import { useToast } from '../components/ToastProvider';
import type { TelegramAllowEntry, TelegramMessageLog } from '../../shared/types';

interface TelegramData {
  status: {
    configured: boolean;
    connected: boolean;
    polling: boolean;
    botName: string | null;
    botUsername: string | null;
    lastPollAt: string | null;
    lastError: string | null;
  };
  allowlist: TelegramAllowEntry[];
  messages: TelegramMessageLog[];
}

export function TelegramView() {
  const { notify } = useToast();
  const [data, setData] = useState<TelegramData | null>(null);
  const [loading, setLoading] = useState(true);
  const [newId, setNewId] = useState('');
  const [newLabel, setNewLabel] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadTelegram = useCallback(async () => {
    try {
      const res = await apiFetch<TelegramData>('/api/telegram');
      setData(res);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Telegram məlumatları yüklənmədi.', 'error');
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    loadTelegram();
  }, [loadTelegram]);

  const handleAddId = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newId.trim()) return;
    setSubmitting(true);
    try {
      await apiFetch('/api/telegram/allowlist', {
        method: 'POST',
        body: JSON.stringify({ telegramId: newId.trim(), label: newLabel.trim() }),
      });
      setNewId('');
      setNewLabel('');
      notify('Telegram ID icazə siyahısına əlavə edildi.', 'success');
      await loadTelegram();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Telegram ID əlavə edilmədi.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggle = async (entry: TelegramAllowEntry) => {
    try {
      await apiFetch(`/api/telegram/allowlist/${encodeURIComponent(entry.telegramId)}`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: !entry.isActive }),
      });
      notify(entry.isActive ? 'İstifadəçi deaktiv edildi.' : 'İstifadəçi aktivləşdirildi.', 'info');
      await loadTelegram();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Status dəyişdirilmədi.', 'error');
    }
  };

  const handleDelete = async (telegramId: string) => {
    try {
      await apiFetch(`/api/telegram/allowlist/${encodeURIComponent(telegramId)}`, {
        method: 'DELETE',
      });
      notify('Telegram ID silindi.', 'info');
      await loadTelegram();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Silinmə xətası.', 'error');
    }
  };

  const handleTest = async (telegramId?: string) => {
    try {
      await apiFetch('/api/telegram/test', {
        method: 'POST',
        body: JSON.stringify({ telegramId }),
      });
      notify('Test mesajı göndərildi.', 'success');
      await loadTelegram();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Test mesajı göndərilmədi.', 'error');
    }
  };

  if (loading && !data) {
    return <div className="h-48 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 animate-pulse" />;
  }
  if (!data) return null;

  return (
    <div className="space-y-6">
      {/* Bot Status Card */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">Telegram Bot Bağlantısı</h2>
            <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
              <span>Bot adı: <strong className="text-slate-800 dark:text-slate-200">{data.status.botName || 'Quraşdırılmayıb'}</strong></span>
              <span aria-hidden="true">·</span>
              <span>Username: <strong className="text-slate-800 dark:text-slate-200">{data.status.botUsername ? `@${data.status.botUsername}` : '—'}</strong></span>
              <span aria-hidden="true">·</span>
              <span>
                Status:{' '}
                <strong
                  className={
                    !data.status.configured
                      ? 'text-amber-600 dark:text-amber-400'
                      : data.status.connected
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-rose-600 dark:text-rose-400'
                  }
                >
                  {!data.status.configured
                    ? 'Not Configured (TELEGRAM_BOT_TOKEN tələb olunur)'
                    : data.status.connected
                      ? 'Qoşulub (Long Polling aktiv)'
                      : 'Bağlantı kəsilib'}
                </strong>
              </span>
            </div>
            {data.status.lastError && (
              <div className="text-xs text-rose-600 dark:text-rose-400 mt-1">{data.status.lastError}</div>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={loadTelegram}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Yenilə</span>
            </button>
            <button
              type="button"
              onClick={() => handleTest()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white px-4 py-2 text-xs font-medium cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Test mesajı göndər</span>
            </button>
          </div>
        </div>
      </section>

      {/* Add Telegram ID + Allowlist */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-1">Yeni Telegram ID Əlavə Et</h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
            Bot yalnız bu siyahıdakı aktiv istifadəçilərə şəxsi söhbətdə cavab verir.
          </p>
          <form onSubmit={handleAddId} className="space-y-3">
            <div>
              <label htmlFor="tg-id-input" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Telegram İstifadəçi ID (Rəqəmsal)
              </label>
              <input
                id="tg-id-input"
                type="text"
                value={newId}
                onChange={(e) => setNewId(e.target.value)}
                placeholder="Məs: 123456789"
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500/40"
              />
            </div>
            <div>
              <label htmlFor="tg-label-input" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Qeyd / Ad
              </label>
              <input
                id="tg-label-input"
                type="text"
                value={newLabel}
                onChange={(e) => setNewLabel(e.target.value)}
                placeholder="Məs: Şəxsi hesabım"
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500/40"
              />
            </div>
            <button
              type="submit"
              disabled={submitting}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white px-4 py-2.5 text-xs font-medium cursor-pointer"
            >
              <UserPlus className="w-4 h-4" />
              <span>İcazə Siyahısına Əlavə Et</span>
            </button>
          </form>
        </section>

        <section className="lg:col-span-2 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-4">
            İcazəli Telegram Hesabları ({data.allowlist.length})
          </h3>
          {data.allowlist.length === 0 ? (
            <div className="py-8 text-center text-sm text-slate-500 dark:text-slate-400">
              Hələ icazəli Telegram ID əlavə edilməyib. Sol tərəfdən şəxsi Telegram ID-nizi daxil edin.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                    <th className="py-2 pr-3 font-medium">Telegram ID</th>
                    <th className="py-2 px-3 font-medium">Ad / Qeyd</th>
                    <th className="py-2 px-3 font-medium">/start Bağlantısı</th>
                    <th className="py-2 px-3 font-medium">Status</th>
                    <th className="py-2 pl-3 font-medium text-right">Əməliyyatlar</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                  {data.allowlist.map((item) => (
                    <tr key={item.telegramId}>
                      <td className="py-2.5 pr-3 font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100">
                        {item.telegramId}
                      </td>
                      <td className="py-2.5 px-3 text-slate-700 dark:text-slate-300">
                        {item.label}
                        {item.username ? ` (@${item.username})` : ''}
                      </td>
                      <td className="py-2.5 px-3">
                        <span
                          className={
                            item.isConnected
                              ? 'text-emerald-600 dark:text-emerald-400 font-medium'
                              : 'text-slate-400'
                          }
                        >
                          {item.isConnected ? 'Qoşulub' : '/start gözlənilir'}
                        </span>
                      </td>
                      <td className="py-2.5 px-3">
                        <span
                          className={
                            item.isActive ? 'text-sky-600 dark:text-sky-400 font-medium' : 'text-slate-400'
                          }
                        >
                          {item.isActive ? 'Aktiv' : 'Deaktiv'}
                        </span>
                      </td>
                      <td className="py-2.5 pl-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleTest(item.telegramId)}
                            aria-label={`${item.telegramId} test mesajı`}
                            className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-sky-600 dark:text-sky-400 hover:bg-sky-50 dark:hover:bg-sky-950 cursor-pointer"
                          >
                            <Send className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleToggle(item)}
                            aria-label={`${item.telegramId} aktiv/deaktiv et`}
                            className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                          >
                            <Power className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(item.telegramId)}
                            aria-label={`${item.telegramId} sil`}
                            className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      {/* Message History */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-4">Göndərilən və Qəbul Edilən Mesaj Tarixçəsi</h3>
        {data.messages.length === 0 ? (
          <div className="py-6 text-center text-sm text-slate-500 dark:text-slate-400">Hələ mesaj qeydi yoxdur.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                  <th className="py-2 pr-3 font-medium">Tarix</th>
                  <th className="py-2 px-3 font-medium">İstiqamət</th>
                  <th className="py-2 px-3 font-medium">Telegram ID</th>
                  <th className="py-2 px-3 font-medium">Növ</th>
                  <th className="py-2 px-3 font-medium">Məzmun</th>
                  <th className="py-2 pl-3 font-medium text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {data.messages.map((m) => (
                  <tr key={m.id}>
                    <td className="py-2 pr-3 font-mono tabular-nums text-slate-400 whitespace-nowrap">
                      {formatDateTime(m.createdAt)}
                    </td>
                    <td className="py-2 px-3 font-medium">{m.direction === 'OUT' ? 'Göndərilən' : 'Gələn'}</td>
                    <td className="py-2 px-3 font-mono tabular-nums">{m.telegramId}</td>
                    <td className="py-2 px-3 text-slate-500">{m.messageType}</td>
                    <td className="py-2 px-3 max-w-md truncate text-slate-700 dark:text-slate-300">{m.content}</td>
                    <td
                      className={`py-2 pl-3 text-right font-medium ${
                        m.status === 'FAILED' || m.status === 'BLOCKED'
                          ? 'text-rose-600 dark:text-rose-400'
                          : 'text-emerald-600 dark:text-emerald-400'
                      }`}
                    >
                      {m.status}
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
