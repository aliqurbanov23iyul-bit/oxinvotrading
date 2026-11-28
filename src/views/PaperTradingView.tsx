import React, { useCallback, useEffect, useState } from 'react';
import { RotateCcw, PlusCircle, XCircle, Wallet } from 'lucide-react';
import { apiFetch, formatDateTime, formatPrice } from '../lib/api';
import { useToast } from '../components/ToastProvider';
import type { PaperAccount, PaperMode, PaperTrade } from '../../shared/types';

interface PaperSummaryPayload {
  account: PaperAccount;
  openTrades: PaperTrade[];
  closedTrades: PaperTrade[];
  metrics: {
    grossProfit: number;
    grossLoss: number;
    netProfit: number;
    winRatePct: number;
    profitFactor: number;
  };
  dailyPnl: number;
  weeklyPnl: number;
  equityCurve: Array<{ balance: number; equity: number; recordedAt: string }>;
  binanceDemoStatus: { configured: boolean; status: string; detail: string };
}

function EquityCurveChart({ points }: { points: Array<{ balance: number; recordedAt: string }> }) {
  if (points.length < 2) {
    return (
      <div className="h-44 flex items-center justify-center text-xs text-slate-400 border border-dashed border-slate-200 dark:border-slate-800 rounded-xl">
        Equity əyrisi əməliyyatlar bağlandıqca formalaşacaq (hazırda {points[0]?.balance.toFixed(2) || '30.00'} USDT).
      </div>
    );
  }
  const values = points.map((p) => p.balance);
  const minVal = Math.min(...values) * 0.98;
  const maxVal = Math.max(...values) * 1.02;
  const range = Math.max(0.01, maxVal - minVal);
  const w = 640;
  const h = 160;
  const coords = values.map((v, i) => {
    const x = (i / (values.length - 1)) * (w - 24) + 12;
    const y = h - 16 - ((v - minVal) / range) * (h - 32);
    return `${x},${y}`;
  });

  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-44 overflow-visible" role="img" aria-label="Equity Curve qrafiki">
      <polyline
        fill="none"
        stroke="currentColor"
        className="text-sky-500"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={coords.join(' ')}
      />
      {coords.map((pt, idx) => {
        const [cx, cy] = pt.split(',');
        return <circle key={idx} cx={cx} cy={cy} r="3" className="fill-sky-600 dark:fill-sky-400" />;
      })}
    </svg>
  );
}

export function PaperTradingView() {
  const { notify } = useToast();
  const [mode, setMode] = useState<PaperMode>('spot');
  const [data, setData] = useState<PaperSummaryPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [balanceInput, setBalanceInput] = useState('30');
  const [tradeSym, setTradeSym] = useState('BTCUSDT');
  const [tradeDir, setTradeDir] = useState<'LONG' | 'SHORT'>('LONG');
  const [tradeAmount, setTradeAmount] = useState('10');

  const loadPaper = useCallback(async () => {
    try {
      const res = await apiFetch<PaperSummaryPayload>(`/api/paper?mode=${mode}`);
      setData(res);
      setBalanceInput(String(res.account.currentBalance));
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Paper Trading məlumatı yüklənmədi.', 'error');
    } finally {
      setLoading(false);
    }
  }, [mode, notify]);

  useEffect(() => {
    loadPaper();
  }, [loadPaper]);

  const handleUpdateBalance = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/paper/balance', {
        method: 'POST',
        body: JSON.stringify({ mode, balance: Number(balanceInput) }),
      });
      notify('Virtual balans yeniləndi.', 'success');
      await loadPaper();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Balans dəyişdirilmədi.', 'error');
    }
  };

  const handleReset = async () => {
    try {
      await apiFetch('/api/paper/reset', {
        method: 'POST',
        body: JSON.stringify({ mode }),
      });
      notify(`${mode.toUpperCase()} hesabı 30 USDT olaraq sıfırlandı.`, 'info');
      await loadPaper();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Sıfırlama xətası.', 'error');
    }
  };

  const handleOpenTrade = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/paper/open', {
        method: 'POST',
        body: JSON.stringify({
          mode,
          symbol: tradeSym.toUpperCase(),
          direction: mode === 'spot' ? 'LONG' : tradeDir,
          notionalUsdt: Number(tradeAmount),
        }),
      });
      notify('Virtual əməliyyat açıldı.', 'success');
      await loadPaper();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Əməliyyat açılmadı.', 'error');
    }
  };

  const handleCloseTrade = async (id: number) => {
    try {
      await apiFetch(`/api/paper/close/${id}`, { method: 'POST' });
      notify('Virtual əməliyyat bağlandı.', 'info');
      await loadPaper();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Bağlama xətası.', 'error');
    }
  };

  if (loading && !data) {
    return <div className="h-64 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 animate-pulse" />;
  }
  if (!data) return null;

  const acc = data.account;
  const freeCapital = Math.max(0, acc.currentBalance - acc.lockedMargin);

  return (
    <div className="space-y-6">
      {/* Mode Switch & Binance Demo Adapter Banner */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-slate-800">
          <button
            type="button"
            onClick={() => setMode('spot')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap ${
              mode === 'spot'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Spot Simulyasiyası
          </button>
          <button
            type="button"
            onClick={() => setMode('futures')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap ${
              mode === 'futures'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Futures Simulyasiyası
          </button>
        </div>

        <div className="text-xs text-slate-500 dark:text-slate-400">
          Leverage: <strong>Deaktiv</strong> · Binance Demo API: <strong>{data.binanceDemoStatus.status}</strong> · Real pul yoxdur
        </div>
      </div>

      {/* KPI Metrics Grid */}
      <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-xs">
          <div className="text-xs text-slate-500">Başlanğıc Balans</div>
          <div className="mt-1 text-lg font-bold font-mono tabular-nums whitespace-nowrap">{acc.initialBalance.toFixed(2)} USDT</div>
        </div>
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-xs">
          <div className="text-xs text-slate-500">Cari Balans</div>
          <div className="mt-1 text-lg font-bold font-mono tabular-nums text-sky-600 dark:text-sky-400 whitespace-nowrap">
            {acc.currentBalance.toFixed(2)} USDT
          </div>
          <div className="mt-0.5 text-[11px] font-mono tabular-nums text-slate-400">
            Sərbəst: {freeCapital.toFixed(2)} USDT
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-xs">
          <div className="text-xs text-slate-500">Xalis Qazanc</div>
          <div
            className={`mt-1 text-lg font-bold font-mono tabular-nums ${
              data.metrics.netProfit >= 0 ? 'text-emerald-600' : 'text-rose-600'
            }`}
          >
            {data.metrics.netProfit >= 0 ? '+' : ''}
            {data.metrics.netProfit.toFixed(2)} USDT
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-xs">
          <div className="text-xs text-slate-500">Win Rate</div>
          <div className="mt-1 text-lg font-bold font-mono tabular-nums">{data.metrics.winRatePct}%</div>
        </div>
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-xs">
          <div className="text-xs text-slate-500">Profit Factor</div>
          <div className="mt-1 text-lg font-bold font-mono tabular-nums">{data.metrics.profitFactor}</div>
        </div>
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-xs">
          <div className="text-xs text-slate-500">Max Drawdown</div>
          <div className="mt-1 text-lg font-bold font-mono tabular-nums text-rose-600">
            {acc.maxDrawdownPct.toFixed(2)}%
          </div>
        </div>
      </section>

      {/* Secondary Stats + Balance Controls + Open Trade Form */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Equity Curve */}
        <section className="lg:col-span-2 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Equity Curve</h2>
            <div className="text-xs text-slate-500 flex flex-wrap items-center gap-x-3 gap-y-1 font-mono tabular-nums">
              <span>Ümumi Qazanc: +{data.metrics.grossProfit.toFixed(2)}</span>
              <span>Ümumi Zərər: -{data.metrics.grossLoss.toFixed(2)}</span>
              <span>Günlük: {data.dailyPnl >= 0 ? '+' : ''}{data.dailyPnl.toFixed(2)}</span>
              <span>Həftəlik: {data.weeklyPnl >= 0 ? '+' : ''}{data.weeklyPnl.toFixed(2)}</span>
            </div>
          </div>
          <EquityCurveChart points={data.equityCurve} />
        </section>

        {/* Balance & Trade Simulator Controls */}
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-5 min-w-0">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-2 flex items-center gap-1.5">
              <Wallet className="w-4 h-4 text-sky-600 shrink-0" />
              <span>Virtual Balansı İdarə Et</span>
            </h3>
            <form onSubmit={handleUpdateBalance} className="flex flex-wrap sm:flex-nowrap items-center gap-2">
              <input
                type="number"
                min={5}
                step="0.5"
                value={balanceInput}
                onChange={(e) => setBalanceInput(e.target.value)}
                aria-label="Virtual balans məbləği"
                className="flex-1 min-w-0 w-20 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs font-mono"
              />
              <button
                type="submit"
                className="rounded-xl bg-sky-600 hover:bg-sky-700 text-white px-3 py-2 text-xs font-medium cursor-pointer whitespace-nowrap shrink-0"
              >
                Yenilə
              </button>
              <button
                type="button"
                onClick={handleReset}
                title="30 USDT olaraq sıfırla"
                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap shrink-0"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Sıfırla</span>
              </button>
            </form>
          </div>

          <div className="border-t border-slate-100 dark:border-slate-800 pt-4">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-2">Manual Test Əməliyyatı Aç</h3>
            <form onSubmit={handleOpenTrade} className="space-y-2.5">
              <div className="grid grid-cols-3 gap-2">
                <input
                  type="text"
                  value={tradeSym}
                  onChange={(e) => setTradeSym(e.target.value.toUpperCase())}
                  placeholder="BTCUSDT"
                  aria-label="Coin"
                  className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-2 text-xs font-mono"
                />
                <select
                  value={mode === 'spot' ? 'LONG' : tradeDir}
                  disabled={mode === 'spot'}
                  onChange={(e) => setTradeDir(e.target.value as 'LONG' | 'SHORT')}
                  aria-label="İstiqamət"
                  className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-2 text-xs"
                >
                  <option value="LONG">LONG</option>
                  {mode === 'futures' && <option value="SHORT">SHORT</option>}
                </select>
                <input
                  type="number"
                  min={5}
                  step="1"
                  value={tradeAmount}
                  onChange={(e) => setTradeAmount(e.target.value)}
                  aria-label="Məbləğ USDT"
                  className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-2 text-xs font-mono"
                />
              </div>
              <button
                type="submit"
                className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 text-xs font-medium cursor-pointer"
              >
                <PlusCircle className="w-3.5 h-3.5" />
                <span>Virtual Əməliyyat Aç (Min 5 USDT)</span>
              </button>
            </form>
          </div>
        </section>
      </div>

      {/* Open Trades */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-3">
          Açıq Virtual Əməliyyatlar ({data.openTrades.length})
        </h3>
        {data.openTrades.length === 0 ? (
          <div className="py-6 text-center text-sm text-slate-500">Hazırda açıq virtual əməliyyat yoxdur.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                  <th className="py-2 pr-3 font-medium">Coin</th>
                  <th className="py-2 px-3 font-medium">İstiqamət</th>
                  <th className="py-2 px-3 font-medium text-right">Məbləğ</th>
                  <th className="py-2 px-3 font-medium text-right">Giriş</th>
                  <th className="py-2 px-3 font-medium text-right">TP1 / TP2 / SL</th>
                  <th className="py-2 px-3 font-medium text-right">Komissiya</th>
                  <th className="py-2 pl-3 font-medium text-right">Bağla</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {data.openTrades.map((t) => (
                  <tr key={t.id}>
                    <td className="py-2.5 pr-3 font-semibold">{t.symbol}</td>
                    <td className={`py-2.5 px-3 font-semibold ${t.direction === 'LONG' ? 'text-emerald-600' : 'text-rose-600'}`}>
                      {t.direction}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">{t.notionalUsdt.toFixed(2)} USDT</td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">{formatPrice(t.entryPrice)}</td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[11px] text-slate-500">
                      {formatPrice(t.tp1)} / {formatPrice(t.tp2)} / {formatPrice(t.sl)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-400">
                      {t.feeUsdt.toFixed(4)}
                    </td>
                    <td className="py-2.5 pl-3 text-right">
                      <button
                        type="button"
                        onClick={() => handleCloseTrade(t.id)}
                        className="inline-flex items-center gap-1 rounded-lg border border-rose-200 dark:border-rose-800 text-rose-600 px-2.5 py-1 text-[11px] font-medium hover:bg-rose-50 cursor-pointer"
                      >
                        <XCircle className="w-3 h-3" />
                        <span>Bağla</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Closed Trades */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-3">
          Bağlanmış Əməliyyatlar ({data.closedTrades.length})
        </h3>
        {data.closedTrades.length === 0 ? (
          <div className="py-6 text-center text-sm text-slate-500">Hələ bağlanmış əməliyyat yoxdur.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                  <th className="py-2 pr-3 font-medium">Coin</th>
                  <th className="py-2 px-3 font-medium">İstiqamət</th>
                  <th className="py-2 px-3 font-medium text-right">Giriş</th>
                  <th className="py-2 px-3 font-medium text-right">Çıxış</th>
                  <th className="py-2 px-3 font-medium text-right">PnL (USDT)</th>
                  <th className="py-2 px-3 font-medium">Səbəb</th>
                  <th className="py-2 pl-3 font-medium text-right">Bağlanma</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {data.closedTrades.map((t) => (
                  <tr key={t.id}>
                    <td className="py-2.5 pr-3 font-semibold">{t.symbol}</td>
                    <td className="py-2.5 px-3">{t.direction}</td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">{formatPrice(t.entryPrice)}</td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">{formatPrice(t.exitPrice)}</td>
                    <td
                      className={`py-2.5 px-3 text-right font-mono tabular-nums font-semibold ${
                        t.pnlUsdt >= 0 ? 'text-emerald-600' : 'text-rose-600'
                      }`}
                    >
                      {t.pnlUsdt >= 0 ? '+' : ''}
                      {t.pnlUsdt.toFixed(3)} ({t.pnlPct.toFixed(2)}%)
                    </td>
                    <td className="py-2.5 px-3 text-slate-500">{t.closeReason}</td>
                    <td className="py-2.5 pl-3 text-right font-mono text-slate-400 whitespace-nowrap">
                      {formatDateTime(t.closedAt)}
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
