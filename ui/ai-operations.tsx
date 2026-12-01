import React, { useEffect, useState } from 'react';
import { Check, Cpu, ExternalLink, KeyRound, RefreshCw, ShieldAlert, Sparkles, Wifi } from 'lucide-react';
import { api, Badge, Card, date, Field, fmt, Table } from './shared';
import type { Translate } from './market-utils';
import { ActionButton, type ButtonStatus, PasswordField, SpotlightCard } from './components/effects';

export type Provider = { name: string; label: string; paidBlocked: boolean; pricing?: string };
type Catalog = {
  state: string;
  models: { id: string; prompt: number | null; completion: number | null; context: number | null }[];
  at?: number;
  ms?: number;
  http?: number;
  freeTier?: boolean | null;
  limit?: number | null;
  remaining?: number | null;
};
type Totals = {
  model: string;
  provider: string;
  requests: number;
  success: number;
  errors: number;
  latency: number;
  input: number | null;
  output: number | null;
  knownCost: number | null;
  unknownCost: number;
  lastSuccessAt?: number | null;
};
type Metrics = {
  models: Totals[];
  recent: { provider: string; model: string; role: string; at: number; ms: number; status: string; input: number | null; output: number | null; cost: number | null }[];
};

function ProviderBrandMark({ id }: { id: string }) {
  const color =
    id === 'gemini'
      ? '#3B82F6'
      : id === 'openai'
      ? '#10B981'
      : id === 'deepseek'
      ? '#60A5FA'
      : id === 'mistral'
      ? '#F59E0B'
      : id === 'nvidia'
      ? '#84CC16'
      : id === 'openrouter'
      ? '#64748B'
      : '#94A3B8';

  return (
    <span
      className="w-10 h-10 rounded-xl grid place-items-center border border-[var(--border)] bg-[var(--surface-2)] shrink-0"
      style={{ color }}
      aria-hidden="true"
    >
      {id === 'gemini' ? (
        <Sparkles size={19} />
      ) : id === 'openai' ? (
        <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="1.8">
          <circle cx="12" cy="12" r="8" />
          <path d="M12 4v16M4.9 8l14.2 8M19.1 8L4.9 16" />
        </svg>
      ) : id === 'nvidia' ? (
        <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="1.8">
          <path d="M3 12c3.5-5 8-7 13-5.5C19 7.5 21 10 21 12s-2 4.5-5 5.5C11 19 6.5 17 3 12z" />
          <circle cx="13" cy="12" r="2.2" />
        </svg>
      ) : (
        <Cpu size={19} />
      )}
    </span>
  );
}

export function AiOperations({
  providers,
  configuredModels,
  keys,
  save,
  busy,
  onError,
  t
}: {
  providers: Provider[];
  configuredModels: { provider: string; model: string; enabled: number }[];
  keys: Record<string, boolean>;
  save: (data: unknown) => void;
  busy: boolean;
  onError: (e: unknown) => void;
  t: Translate;
}) {
  const [catalog, setCatalog] = useState<Record<string, Catalog>>({});
  const [metrics, setMetrics] = useState<Metrics | null>(null);
  const [checking, setChecking] = useState('');
  const [probeStatus, setProbeStatus] = useState<Record<string, ButtonStatus>>({});
  const [picked, setPicked] = useState('');
  const [keyInput, setKeyInput] = useState('');
  const [selectedProvider, setSelectedProvider] = useState('openrouter');
  const local = location.origin === 'http://127.0.0.1:3000';

  const refresh = async () => {
    const [c, m] = await Promise.all([api('/ai/catalog'), api('/ai/metrics')]);
    setCatalog(c);
    setMetrics(m);
  };

  useEffect(() => {
    void refresh().catch(onError);
  }, []);

  const usd = (n: number | null) => (n === null ? '—' : '$' + fmt(n, 8));
  const empty = t('No recorded model requests', 'Model sorğusu qeydə alınmayıb');
  const active = catalog[picked];

  async function probe(provider: string) {
    setChecking(provider);
    setProbeStatus(s => ({ ...s, [provider]: 'loading' }));
    try {
      const result = await api('/ai/probe', 'POST', { provider });
      setCatalog(old => ({ ...old, [provider]: result }));
      setPicked(provider);
      setProbeStatus(s => ({ ...s, [provider]: result.state === 'verified' ? 'success' : 'error' }));
      setTimeout(() => setProbeStatus(s => ({ ...s, [provider]: 'idle' })), 2500);
    } catch (e) {
      onError(e);
      setProbeStatus(s => ({ ...s, [provider]: 'error' }));
      setTimeout(() => setProbeStatus(s => ({ ...s, [provider]: 'idle' })), 2500);
    } finally {
      setChecking('');
    }
  }

  // Display showcase cards including Gemini & Qwen alongside backend providers
  const showcaseCards = [
    ...providers.map(p => ({
      id: p.name,
      backendName: p.name,
      label: p.label,
      paidBlocked: p.paidBlocked,
      pricing: p.pricing,
      subtitle:
        p.name === 'openrouter'
          ? t('Zero-price routes & free models', 'Sıfır qiymətli və pulsuz modellər')
          : p.name === 'ollama'
          ? t('Local Ollama & Qwen runtime', 'Lokal Ollama və Qwen mühərriki')
          : t('Catalog verification ready', 'Kataloq yoxlaması dəstəklənir')
    }))
  ];

  return (
    <div className="grid gap-5">
      {/* Provider Card Grid */}
      <Card
        title={t('AI Provider Ecosystem', 'AI Provayder Ekosistemi')}
        subtitle={t(
          'Catalog checks verify read-only API access. Billing-restricted providers do not execute completions without explicit approval.',
          'Kataloq yoxlamaları yalnız oxu sorğusu ilə bağlantını təsdiqləyir. Ödəniş icazəsi tələb edən provayderlər analiz yaratmır.'
        )}
      >
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
          {showcaseCards.map(card => {
            const status = card.backendName ? catalog[card.backendName] : undefined;
            const configured = card.backendName ? Boolean(keys[card.backendName] || card.backendName === 'ollama') : false;
            const btnState = (card.backendName && probeStatus[card.backendName]) || 'idle';
            const attempts = metrics?.models.filter(model => model.provider === card.id) ?? [];
            const latest = metrics?.recent.find(event => event.provider === card.id);
            const activeModels = configuredModels.filter(model => model.provider === card.id && model.enabled).map(model => model.model);
            const latestSuccess = Math.max(0, ...attempts.map(model => model.lastSuccessAt ?? 0));

            return (
              <SpotlightCard key={card.id} className="p-4 flex flex-col justify-between gap-3.5">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <ProviderBrandMark id={card.id} />
                    <div className="min-w-0">
                      <h3 className="font-semibold text-sm text-[var(--text)] truncate">{card.label}</h3>
                      <p className="text-xs text-[var(--muted)] truncate">{card.subtitle}</p>
                    </div>
                  </div>
                  <Badge
                    value={
                      status?.state === 'verified'
                        ? 'verified'
                        : status?.state === 'failed'
                        ? 'failed'
                        : configured
                        ? 'Configured'
                        : 'unconfigured'
                    }
                  />
                </div>

                <div className="grid gap-1 text-xs text-[var(--muted)]">
                  <span>{activeModels.length ? activeModels.join(' · ') : t('No active model', 'Aktiv model yoxdur')}</span>
                  <span>{latestSuccess ? t('Last success', 'Son uğur') + ' · ' + date(latestSuccess) : t('No successful inference recorded', 'Uğurlu analiz qeydə alınmayıb')}</span>
                  {latest && <span>{t('Last inference', 'Son analiz') + ' · ' + latest.status + ' · ' + fmt(latest.ms, 0) + ' ms'}</span>}
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--border)] text-xs text-[var(--muted)]">
                  <span>
                    {status?.ms !== undefined ? t('Catalog', 'Kataloq') + ` · ${status.ms} ms` : card.paidBlocked ? t('Approval required', 'Təsdiq tələb olunur') : t('Free / Local', 'Pulsuz / Lokal')}
                  </span>

                  <div className="flex items-center gap-2">
                    {card.pricing && (
                      <a
                        href={card.pricing}
                        target="_blank"
                        rel="noreferrer"
                        className="p-1.5 rounded-lg border border-[var(--border)] hover:border-[var(--cyan)]/60 text-[var(--muted)] hover:text-[var(--cyan)]"
                        aria-label={`${card.label} pricing`}
                      >
                        <ExternalLink size={13} />
                      </a>
                    )}
                    {card.backendName ? (
                      <ActionButton
                        variant="secondary"
                        status={btnState}
                        disabled={Boolean(checking) || (!keys[card.backendName] && card.backendName !== 'ollama')}
                        onClick={() => void probe(card.backendName!)}
                        className="!min-h-[32px] !py-1 !px-3 text-xs"
                      >
                        <Wifi size={13} />
                        <span>{checking === card.backendName ? t('Testing…', 'Yoxlanır…') : t('Test Connection', 'Bağlantını yoxla')}</span>
                      </ActionButton>
                    ) : (
                      <span className="text-[11px] font-mono text-[var(--muted)]">{t('OpenRouter route', 'OpenRouter marşrutu')}</span>
                    )}
                  </div>
                </div>
              </SpotlightCard>
            );
          })}
        </div>

        {/* Catalog Switcher & Model Table */}
        {Object.keys(catalog).length > 0 && (
          <div className="mt-5 pt-5 border-t border-[var(--border)] grid gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {providers
                .filter(p => catalog[p.name])
                .map(p => (
                  <button
                    type="button"
                    key={p.name}
                    aria-pressed={picked === p.name}
                    onClick={() => setPicked(p.name)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                      picked === p.name
                        ? 'bg-[var(--accent)] text-white border-transparent'
                        : 'bg-[var(--surface-2)] text-[var(--muted)] border-[var(--border)] hover:text-[var(--text)]'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
            </div>
            {active && (
              <>
                <div className="flex flex-wrap items-center gap-3 text-xs text-[var(--muted)] font-mono">
                  <span>
                    {t('Available models', 'Əlçatan modellər')}: <strong className="text-[var(--text)]">{active.models.length}</strong>
                  </span>
                  {active.at && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>{date(active.at)}</span>
                    </>
                  )}
                  {active.limit !== null && active.limit !== undefined && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>Limit {usd(active.limit)}</span>
                    </>
                  )}
                  {active.remaining !== null && active.remaining !== undefined && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>Remaining {usd(active.remaining)}</span>
                    </>
                  )}
                </div>
                <Table
                  columns={[t('Model', 'Model'), t('Context', 'Kontekst'), t('Input / token', 'Giriş / token'), t('Output / token', 'Çıxış / token')]}
                  rows={active.models.map(m => [m.id, m.context ?? '—', usd(m.prompt), usd(m.completion)])}
                />
              </>
            )}
          </div>
        )}
      </Card>

      {/* API Key Management (Strictly Local Windows Host Enforced) */}
      {local ? (
        <Card title={t('Encrypted API Credentials (Local Host)', 'Şifrələnmiş API Açarları (Lokal Host)')} action={<KeyRound size={18} className="text-[var(--cyan)]" />}>
          <form
            className="grid sm:grid-cols-3 gap-4 items-end"
            onSubmit={e => {
              e.preventDefault();
              const remove = (e.nativeEvent as SubmitEvent).submitter?.getAttribute('value') === 'remove';
              const trimmed = keyInput.trim();
              if (!remove && trimmed.length < 12) return;
              save({ provider: selectedProvider, key: remove ? null : trimmed });
              setKeyInput('');
            }}
          >
            <Field label={t('Provider', 'Provayder')}>
              <select name="provider" value={selectedProvider} onChange={e => setSelectedProvider(e.target.value)} className="ox-input">
                {providers
                  .filter(p => p.name !== 'ollama')
                  .map(p => (
                    <option key={p.name} value={p.name}>
                      {p.label}
                    </option>
                  ))}
              </select>
            </Field>
            <PasswordField label={t('API Key', 'API açarı')} name="key" autoComplete="off" maxLength={400} value={keyInput} onChange={setKeyInput} />
            <div className="flex flex-wrap gap-2">
              <ActionButton type="submit" variant="primary" disabled={busy}>
                <Check size={15} />
                <span>{t('Save encrypted key', 'Şifrəli saxla')}</span>
              </ActionButton>
              <ActionButton type="submit" value="remove" variant="danger" disabled={busy} onClick={() => {}}>
                {t('Remove', 'Sil')}
              </ActionButton>
            </div>
          </form>
        </Card>
      ) : (
        <Card
          title={t('API Key Security Policy', 'API Açarı Təhlükəsizlik Qaydası')}
          action={<ShieldAlert size={18} className="text-[var(--amber)]" />}
        >
          <div className="flex flex-wrap items-center justify-between gap-4">
            <p className="text-sm text-[var(--muted)] max-w-2xl">
              {t(
                'API keys can only be saved or rotated directly on the local host (http://127.0.0.1:3000) and are encrypted with AES-256-GCM. Remote origins display verification status only.',
                'API açarları təhlükəsizlik məqsədilə yalnız lokal host üzərindən (http://127.0.0.1:3000) AES-256-GCM ilə şifrələnib saxlanılır. Kənar ünvanlarda yalnız status göstərilir.'
              )}
            </p>
            <a
              href="http://127.0.0.1:3000/#ai-management"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-[var(--border)] hover:border-[var(--cyan)]/60 text-xs font-semibold whitespace-nowrap"
            >
              <span>{t('Open local host settings', 'Lokal host parametrlərini aç')}</span>
              <ExternalLink size={13} />
            </a>
          </div>
        </Card>
      )}

      {/* AI Performance & Usage */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card
          title={t('AI Performance (30 Days)', 'AI Performansı (30 Gün)')}
          subtitle={t('Measures model text delivery reliability, not trading returns.', 'Ticarət gəlirini deyil, model cavablarının etibarlılığını ölçür.')}
          action={
            <button
              type="button"
              onClick={() => void refresh().catch(onError)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--border)] hover:border-[var(--cyan)]/60 text-xs font-semibold"
            >
              <RefreshCw size={13} /> {t('Refresh', 'Yenilə')}
            </button>
          }
        >
          <Table
            empty={empty}
            columns={[t('Model', 'Model'), t('Requests', 'Sorğular'), t('Success', 'Uğurlu'), t('Errors', 'Xətalar'), t('Avg Latency', 'Orta Vaxt')]}
            rows={(metrics?.models ?? []).map(m => [m.provider + ' · ' + m.model, m.requests, m.success, m.errors, m.latency + ' ms'])}
          />
        </Card>

        <Card title={t('Token & Cost Telemetry', 'Token və Xərc Telemetriyası')}>
          <Table
            empty={empty}
            columns={[t('Model', 'Model'), t('Input', 'Giriş'), t('Output', 'Çıxış'), t('Cost', 'Xərc')]}
            rows={(metrics?.models ?? []).map(m => [m.provider + ' · ' + m.model, m.input ?? '—', m.output ?? '—', usd(m.knownCost)])}
          />
          {(metrics?.recent ?? []).length > 0 && (
            <div className="mt-4 pt-4 border-t border-[var(--border)]">
              <Table
                empty={empty}
                columns={[t('Time', 'Vaxt'), t('Role', 'Rol'), t('Status', 'Status'), t('Duration', 'Müddət')]}
                rows={(metrics?.recent ?? []).map(m => [date(m.at), m.role, <Badge value={m.status} />, m.ms + ' ms'])}
              />
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
