import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Database,
  History,
  KeyRound,
  Play,
  RotateCcw,
  Search,
  ShieldCheck,
  Sliders,
  Trash2,
  Wallet
} from 'lucide-react';
import { api, Badge, Card, Chart, color, date, Field, fmt, price, Stat, Table } from './shared';
import type { Translate } from './market-utils';
import { ActionButton, type ButtonStatus, CustomCheckbox, CustomSwitch, NumberTicker, PasswordField, SpotlightCard } from './components/effects';

function Metrics({ data, t }: { data: any; t: Translate }) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
      <Stat label={t('Net PnL', 'Xalis PnL')} value={`${fmt(data.net, 4)} USDT`} tone={color(data.net)} />
      <Stat label={t('Win rate', 'Uğur faizi')} value={`${fmt(data.winRate)}%`} sub={`${data.wins} / ${data.total}`} />
      <Stat label={t('Profit factor', 'Mənfəət əmsalı')} value={fmt(data.profitFactor)} />
      <Stat label={t('Maximum drawdown', 'Maksimum geriləmə')} value={`${fmt(data.maxDrawdown)}%`} />
    </div>
  );
}

function Trades({ rows, t, none, symbol }: { rows: any[]; t: Translate; none: string; symbol?: string }) {
  return (
    <Table
      columns={[t('Pair', 'Cüt'), t('Side', 'İstiqamət'), t('Entry', 'Giriş'), t('Exit', 'Çıxış'), 'PnL', t('Result', 'Nəticə'), t('Closed', 'Bağlanıb')]}
      empty={none}
      rows={(rows || []).map(r => [
        <a key={String(r.closed) + r.symbol} href={`#market?symbol=${r.symbol || symbol}`} className="font-semibold hover:text-[var(--cyan)] transition-colors">
          {r.symbol || symbol}
        </a>,
        <Badge value={r.direction} />,
        price(r.entry),
        price(r.exit),
        <span className={`font-mono font-semibold ${color(r.pnl)}`}>{fmt(r.pnl, 4)}</span>,
        r.reason,
        date(r.closed)
      ])}
    />
  );
}

export function PaperPage({
  data,
  page,
  t,
  none,
  symbol,
  symbolField,
  act,
  busy,
  reload,
  btn
}: {
  data: any;
  page: string;
  t: Translate;
  none: string;
  symbol: string;
  symbolField: React.ReactNode;
  act: (fn: () => Promise<void>) => Promise<void>;
  busy: boolean;
  reload: () => Promise<void>;
  btn: (text: string, fn: () => Promise<void>, variant?: 'primary' | 'secondary' | 'danger') => React.ReactNode;
}) {
  const [openStatus, setOpenStatus] = useState<ButtonStatus>('idle');
  const isPaper = page === 'paper';

  if (page === 'history') {
    return (
      <Card title={t('Completed virtual trades', 'Tamamlanmış virtual əməliyyatlar')} subtitle={t('Closed paper trading ledger', 'Bağlanmış virtual əməliyyatların jurnalı')}>
        <Trades rows={data.trades} t={t} none={none} symbol={symbol} />
      </Card>
    );
  }

  return (
    <div className="grid gap-5">
      {(isPaper || page === 'portfolio') && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          <Stat label={t('Available balance', 'Sərbəst balans')} value={<><NumberTicker value={Number(data.balance)} decimals={4} /> USDT</>} />
          <Stat label={t('Equity', 'Kapital')} value={<><NumberTicker value={Number(data.equity)} decimals={4} /> USDT</>} />
          <Stat label={t('Daily PnL', 'Günlük PnL')} value={`${fmt(data.dailyPnl, 4)} USDT`} tone={color(data.dailyPnl)} />
          <Stat label={t('Virtual leverage', 'Virtual kredit çiyni')} value="1×" sub={t('Optional risk simulator', 'İstəyə bağlı risk simulyatoru')} />
        </div>
      )}

      {(page === 'portfolio' || (!isPaper && page !== 'portfolio')) && <Metrics data={data} t={t} />}

      <SpotlightCard className="p-5">
        <div className="flex items-center justify-between gap-3 mb-3">
          <div>
            <h2 className="text-base font-semibold tracking-tight">{t('Equity history', 'Kapital tarixçəsi')}</h2>
            <p className="text-xs text-[var(--muted)]">{t('Virtual portfolio progression over time', 'Virtual portfelin zaman üzrə dinamikası')}</p>
          </div>
          <Wallet size={18} className="text-[var(--cyan)]" />
        </div>
        <Chart rows={data.equityCurve || []} />
      </SpotlightCard>

      {isPaper && data.canChooseStartingBalance && (
        <Card title={t('Starting balance','Başlanğıc balansı')}>
          <form className="flex flex-wrap items-end gap-3" onSubmit={e=>{e.preventDefault();const amount=Number(new FormData(e.currentTarget).get('balance'));void act(async()=>{await api('/paper/start','POST',{balance:amount});await reload();});}}>
            <Field label={t('Virtual USDT','Virtual USDT')}><input name="balance" type="number" min="1" max="1000000" step="0.01" required /></Field>
            <ActionButton type="submit" variant="primary" disabled={busy}>{t('Start simulator','Simulyatoru başlat')}</ActionButton>
          </form>
        </Card>
      )}

      {isPaper && !data.canChooseStartingBalance && (
        <>
          <Card
            title={t('Open a virtual position', 'Virtual mövqe aç')}
            subtitle={t('Simulated execution with real market quotes and deterministic stop/target validation.', 'Real bazar qiymətləri və deterministik stop/hədəf yoxlaması ilə simulyasiya icrası.')}
          >
            <form
              className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end"
              onSubmit={e => {
                e.preventDefault();
                const f = new FormData(e.currentTarget);
                setOpenStatus('loading');
                void act(async () => {
                  try {
                    await api('/paper', 'POST', {
                      symbol,
                      direction: f.get('direction'),
                      stop: Number(f.get('stop')),
                      target: Number(f.get('target'))
                    });
                    await reload();
                    setOpenStatus('success');
                    setTimeout(() => setOpenStatus('idle'), 2000);
                  } catch (err) {
                    setOpenStatus('error');
                    setTimeout(() => setOpenStatus('idle'), 2000);
                    throw err;
                  }
                });
              }}
            >
              {symbolField}
              <Field label={t('Side', 'İstiqamət')}>
                <select name="direction" className="ox-input">
                  <option>LONG</option>
                  <option>SHORT</option>
                </select>
              </Field>
              <Field label="Stop Loss">
                <input name="stop" type="number" step="any" min="0" required className="ox-input font-mono" placeholder="0.00" />
              </Field>
              <Field label="Take Profit">
                <input name="target" type="number" step="any" min="0" required className="ox-input font-mono" placeholder="0.00" />
              </Field>
              <ActionButton type="submit" status={openStatus} disabled={busy} className="w-full">
                {t('Open position', 'Mövqe aç')}
              </ActionButton>
            </form>
          </Card>

          <Card title={t('Open positions', 'Açıq mövqelər')}>
            <Table
              columns={[t('Pair', 'Cüt'), t('Side', 'İstiqamət'), t('Entry', 'Giriş'), t('Mark', 'Cari qiymət'), 'SL / TP', t('Unrealized PnL', 'Reallaşmamış PnL'), '']}
              empty={none}
              rows={(data.open || []).map((r: any) => [
                <a key={r.id} href={`#market?symbol=${r.symbol}`} className="font-semibold hover:text-[var(--cyan)]">
                  {r.symbol}
                </a>,
                <Badge value={r.direction} />,
                price(r.entry),
                price(r.mark),
                <span className="font-mono text-xs">{`${price(r.stop)} / ${price(r.target)}`}</span>,
                <span className={`font-mono font-semibold ${color(r.unrealized)}`}>{fmt(r.unrealized, 4)}</span>,
                btn(t('Close', 'Bağla'), async () => {
                  await api(`/paper/${r.id}/close`, 'POST');
                  await reload();
                }, 'secondary')
              ])}
            />
          </Card>
        </>
      )}

      <Card title={t('Trade history', 'Əməliyyat tarixçəsi')}>
        <Trades rows={data.trades} t={t} none={none} symbol={symbol} />
      </Card>


    </div>
  );
}

export function BacktestPage({
  data,
  result,
  setResult,
  t,
  none,
  symbol,
  frame,
  symbolField,
  frameField,
  act,
  busy,
  reload,
  btn
}: {
  data: any[];
  result: any;
  setResult: (r: any) => void;
  t: Translate;
  none: string;
  symbol: string;
  frame: string;
  symbolField: React.ReactNode;
  frameField: React.ReactNode;
  act: (fn: () => Promise<void>) => Promise<void>;
  busy: boolean;
  reload: () => Promise<void>;
  btn: (text: string, fn: () => Promise<void>, variant?: 'primary' | 'secondary' | 'danger') => React.ReactNode;
}) {
  const iso = (n: number) => new Date(n).toISOString().slice(0, 10);
  const [status, setStatus] = useState<ButtonStatus>('idle');

  return (
    <div className="grid gap-5">
      <Card
        title={t('Run a backtest', 'Tarixi sınağı başlat')}
        subtitle={t('Validate strategy thresholds against historical closed Binance candles.', 'Strategiya hədlərini tarixi bağlanmış Binance şamları üzərində yoxla.')}
      >
        <form
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end"
          onSubmit={e => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            setStatus('loading');
            void act(async () => {
              try {
                const res = await api('/backtests', 'POST', {
                  symbol,
                  timeframe: frame,
                  start: Date.parse(String(f.get('start'))),
                  end: Date.parse(String(f.get('end'))) + 86400000,
                  strategy: f.get('strategy'),
                  balance: Number(f.get('balance')),
                  risk: Number(f.get('risk')) / 100,
                  fee: Number(f.get('fee')) / 100,
                  slippage: Number(f.get('slippage')) / 100
                });
                setResult(res);
                await reload();
                setStatus('success');
                setTimeout(() => setStatus('idle'), 2000);
              } catch (err) {
                setStatus('error');
                setTimeout(() => setStatus('idle'), 2000);
                throw err;
              }
            });
          }}
        >
          {symbolField}
          {frameField}
          <Field label={t('From', 'Başlanğıc')}>
            <input name="start" type="date" defaultValue={iso(Date.now() - 7 * 86400000)} required className="ox-input font-mono" />
          </Field>
          <Field label={t('To', 'Son')}>
            <input name="end" type="date" defaultValue={iso(Date.now())} required className="ox-input font-mono" />
          </Field>
          <Field label={t('Strategy', 'Strategiya')}>
            <select name="strategy" className="ox-input">
              <option value="standard">{t('Standard', 'Standart')}</option>
              <option value="strict">{t('Strict', 'Sərt')}</option>
            </select>
          </Field>
          {[
            ['balance', t('Starting capital (USDT)', 'İlkin kapital (USDT)'), '1000'],
            ['risk', 'Risk %', '1'],
            ['fee', t('Fee %', 'Komissiya %'), '0.1'],
            ['slippage', t('Slippage %', 'Qiymət sürüşməsi %'), '0.05']
          ].map(([k, l, v]) => (
            <Field label={l} key={k}>
              <input name={k} type="number" min="0" step="any" defaultValue={v} required className="ox-input font-mono" />
            </Field>
          ))}
          <ActionButton type="submit" status={status} disabled={busy} className="w-full">
            <Play size={14} /> {t('Run test', 'Sınağı başlat')}
          </ActionButton>
        </form>
        <p className="text-xs text-[var(--muted)] mt-3">
          {t('Historical simulation results do not guarantee future market performance.', 'Tarixi simulyasiya nəticələri gələcək bazar performansına zəmanət vermir.')}
        </p>
      </Card>

      {result && (
        <>
          <Metrics data={result} t={t} />
          <SpotlightCard className="p-5">
            <h2 className="text-base font-semibold mb-3">{t('Equity curve', 'Kapital qrafiki')}</h2>
            <Chart rows={result.equityCurve || []} />
          </SpotlightCard>
          <Card title={t('Simulated trades', 'Simulyasiya əməliyyatları')}>
            <Trades rows={result.trades} t={t} none={none} symbol={result.parameters?.symbol} />
          </Card>
        </>
      )}

      <Card title={t('Saved results', 'Saxlanmış nəticələr')} action={<History size={16} className="text-[var(--muted)]" />}>
        <Table
          columns={[t('Pair', 'Cüt'), t('Trades', 'Əməliyyatlar'), 'PnL', t('Date', 'Tarix')]}
          empty={none}
          rows={(data || []).map(r => [
            btn(r.parameters?.symbol || 'BTCUSDT', async () => setResult(await api(`/backtests/${r.id}`)), 'secondary'),
            r.total,
            <span className={`font-mono font-semibold ${color(r.net)}`}>{fmt(r.net, 4)}</span>,
            date(r.at)
          ])}
        />
      </Card>
    </div>
  );
}

export function SettingsPage({
  data,
  setData,
  act,
  busy,
  t,
  toast,
  savePrefs,
  expire,
  btn
}: {
  data: any;
  setData: React.Dispatch<React.SetStateAction<any>>;
  act: (fn: () => Promise<void>) => Promise<void>;
  busy: boolean;
  t: Translate;
  toast: (m: string) => void;
  savePrefs: (s: any) => void;
  expire: () => void;
  btn: (text: string, fn: () => Promise<void>, variant?: 'primary' | 'secondary' | 'danger') => React.ReactNode;
}) {
  const [diagnostics, setDiagnostics] = useState<any>(null);
  const [saveStatus, setSaveStatus] = useState<ButtonStatus>('idle');
  const [pwdStatus, setPwdStatus] = useState<ButtonStatus>('idle');
  const [search, setSearch] = useState('');

  const change = (k: string, v: any) => setData((previous: any) => ({ ...previous, [k]: v }));

  const q = search.trim().toLowerCase();
  const showSection = (keywords: string) => !q || keywords.toLowerCase().includes(q);

  const numericFields = useMemo(
    () => [
      ['interval', t('Scan interval (s)', 'Skan intervalı (san.)'), 1],
      ['minimum', t('Minimum score', 'Minimum bal'), 1],
      ['risk', 'Risk %', 100],
      ['dailyLoss', t('Daily loss cap (USDT)', 'Günlük zərər limiti (USDT)'), 1],
      ['fee', t('Fee %', 'Komissiya %'), 100],
      ['slippage', t('Slippage %', 'Qiymət sürüşməsi %'), 100]
    ] as const,
    [t]
  );

  return (
    <div className="grid gap-5">
      {/* Settings search filter */}
      <div className="ox-glass rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-3">
        <label className="relative flex items-center flex-1 min-w-[220px] max-w-md">
          <Search size={16} className="absolute left-3.5 text-[var(--muted)] pointer-events-none" />
          <input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder={t('Filter settings (theme, risk, telegram, password…)', 'Ayarları süz (mövzu, risk, telegram, şifrə…)')}
            aria-label={t('Filter settings', 'Ayarları süz')}
            className="ox-input pl-10"
          />
        </label>
        <ActionButton
          status={saveStatus}
          disabled={busy}
          onClick={() => {
            setSaveStatus('loading');
            void act(async () => {
              try {
                const s = await api('/settings', 'PUT', data);
                setData({ ...s, availableNews: data.availableNews });
                savePrefs(s);
                toast(t('Settings saved', 'Ayarlar saxlandı'));
                setSaveStatus('success');
                setTimeout(() => setSaveStatus('idle'), 2000);
              } catch (err) {
                setSaveStatus('error');
                setTimeout(() => setSaveStatus('idle'), 2000);
                throw err;
              }
            });
          }}
        >
          <Sliders size={15} /> {t('Save changes', 'Dəyişiklikləri saxla')}
        </ActionButton>
      </div>

      {showSection('theme language auto scan ai engine risk interval score daily loss fee slippage pairs timeframes telegram news notifications') && (
        <Card
          title={t('Terminal preferences & risk controls', 'Terminal ayarları və risk nəzarəti')}
          subtitle={t('Control theme, language, scanner cadence, news feeds and risk guardrails.', 'Mövzu, dil, skaner intervalı, xəbər mənbələri və risk limitlərini idarə et.')}
        >
          <div className="grid gap-6">
            {showSection('theme language auto scan ai engine') && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-end">
                <Field label={t('Theme', 'Mövzu')}>
                  <select value={data.theme} onChange={e => change('theme', e.target.value)} className="ox-input">
                    <option value="dark">{t('Dark (Obsidian)', 'Tünd (Obsidian)')}</option>
                    <option value="light">{t('Light', 'Açıq')}</option>
                  </select>
                </Field>
                <Field label={t('Language', 'Dil')}>
                  <select value={data.language} onChange={e => change('language', e.target.value)} className="ox-input">
                    <option value="az">Azərbaycanca</option>
                    <option value="en">English</option>
                  </select>
                </Field>
                <Field label={t('AI engine', 'AI mühərriki')}>
                  <select value={data.provider} onChange={e => change('provider', e.target.value)} className="ox-input">
                    <option value="local">{t('Local rules', 'Lokal qaydalar')}</option>
                    <option value="ollama">Ollama</option>
                  </select>
                </Field>
                <div className="pb-2">
                  <CustomSwitch
                    checked={Boolean(data.enabled)}
                    onChange={next => change('enabled', next)}
                    label={t('Auto market scanner', 'Avtomatik bazar skaneri')}
                  />
                </div>
              </div>
            )}

            {showSection('interval score risk daily loss fee slippage') && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 pt-4 border-t border-[var(--border)]">
                {numericFields.map(([k, label, factor]) => (
                  <Field label={label} key={k}>
                    <input
                      type="number"
                      step="any"
                      value={Number(((data[k] || 0) * factor).toFixed(8))}
                      onChange={e => change(k, Number(e.target.value) / factor)}
                      className="ox-input font-mono"
                    />
                  </Field>
                ))}
              </div>
            )}

            {showSection('pairs symbols timeframes telegram ids') && (
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 pt-4 border-t border-[var(--border)]">
                {(
                  [
                    ['symbols', t('USDT pairs', 'USDT cütləri')],
                    ['timeframes', t('Timeframes', 'Zaman intervalları')],
                    ['telegramIds', t('Allowed Telegram IDs', 'İcazəli Telegram ID-ləri')]
                  ] as const
                ).map(([k, label]) => (
                  <Field
                    label={label}
                    key={k}
                    hint={k === 'telegramIds' && data.telegramIdsManaged ? t('Managed by env', 'Env tərəfindən idarə olunur') : undefined}
                  >
                    <input
                      readOnly={k === 'telegramIds' && data.telegramIdsManaged}
                      defaultValue={(data[k] || []).join(', ')}
                      onChange={e =>
                        change(
                          k,
                          e.target.value
                            .split(',')
                            .map(x => x.trim())
                            .filter(Boolean)
                        )
                      }
                      className="ox-input font-mono text-xs"
                    />
                  </Field>
                ))}
              </div>
            )}

            {showSection('news sources notifications') && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-4 border-t border-[var(--border)]">
                <div>
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--muted)] mb-3">
                    {t('News sources', 'Xəbər mənbələri')}
                  </h3>
                  <div className="flex flex-wrap gap-4">
                    {(data.availableNews || []).map((n: string) => (
                      <CustomCheckbox
                        key={n}
                        checked={Boolean(data.newsSources?.includes(n))}
                        onChange={checked =>
                          change(
                            'newsSources',
                            checked
                              ? [...(data.newsSources || []), n]
                              : (data.newsSources || []).filter((s: string) => s !== n)
                          )
                        }
                        label={n}
                      />
                    ))}
                  </div>
                </div>

                <div>
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--muted)] mb-3">
                    {t('Alert channels', 'Bildiriş kanalları')}
                  </h3>
                  <div className="flex flex-wrap gap-4">
                    {Object.entries(data.notifications || {}).map(([k, v]) => (
                      <CustomSwitch
                        key={k}
                        checked={Boolean(v)}
                        onChange={checked => change('notifications', { ...data.notifications, [k]: checked })}
                        label={<span className="capitalize">{k}</span>}
                      />
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        </Card>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {showSection('password security admin auth') && (
          <Card
            title={t('Administrator password', 'Administrator şifrəsi')}
            subtitle={t('Update backend login credentials (minimum 12 characters).', 'Backend giriş şifrəsini yenilə (minimum 12 simvol).')}
            action={<KeyRound size={17} className="text-[var(--violet)]" />}
          >
            <form
              className="grid gap-3.5"
              onSubmit={e => {
                e.preventDefault();
                const f = new FormData(e.currentTarget);
                setPwdStatus('loading');
                void act(async () => {
                  try {
                    await api('/auth/password', 'POST', { oldPassword: f.get('old'), newPassword: f.get('next') });
                    setPwdStatus('success');
                    expire();
                  } catch (err) {
                    setPwdStatus('error');
                    setTimeout(() => setPwdStatus('idle'), 2000);
                    throw err;
                  }
                });
              }}
            >
              <PasswordField label={t('Current password', 'Cari şifrə')} name="old" autoComplete="current-password" required />
              <PasswordField label={t('New password', 'Yeni şifrə')} name="next" autoComplete="new-password" minLength={12} required />
              <ActionButton type="submit" status={pwdStatus} disabled={busy} className="justify-self-start">
                <ShieldCheck size={15} /> {t('Update password', 'Şifrəni yenilə')}
              </ActionButton>
            </form>
          </Card>
        )}

        {showSection('maintenance backup diagnostics database sqlite') && (
          <Card
            title={t('Maintenance & Diagnostics', 'Texniki xidmət və Diaqnostika')}
            subtitle={t('Trigger SQLite backup snapshots or inspect live service telemetry.', 'SQLite ehtiyat nüsxəsi yarat və ya canlı servis telemetriyasını yoxla.')}
            action={<Database size={17} className="text-[var(--cyan)]" />}
          >
            <div className="flex flex-wrap gap-2.5 mb-4">
              {btn(t('Database backup', 'Baza ehtiyat nüsxəsi'), async () => {
                const res = await api('/system/backup', 'POST');
                toast(res.name);
              }, 'secondary')}
              {btn(t('Run diagnostics', 'Diaqnostikanı işə sal'), async () => {
                setDiagnostics(await api('/system/status'));
              }, 'secondary')}
            </div>
            {diagnostics && (
              <pre className="rounded-xl bg-[var(--surface-2)] border border-[var(--border)] p-3.5 text-[11px] font-mono text-[var(--muted)] overflow-x-auto max-h-60">
                {JSON.stringify(diagnostics, null, 2)}
              </pre>
            )}
          </Card>
        )}
      </div>
    </div>
  );
}
