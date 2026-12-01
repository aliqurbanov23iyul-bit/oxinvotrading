import React, { useEffect, useState } from 'react';
import { motion, useScroll, useTransform } from 'framer-motion';
import {
  Activity,
  Aperture,
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  BrainCircuit,
  CandlestickChart,
  CheckCircle2,
  Cpu,
  Globe2,
  LockKeyhole,
  Moon,
  Newspaper,
  Radio,
  Send,
  ShieldCheck,
  Sun,
  TrendingUp
} from 'lucide-react';
import { CoinIcon, Spark } from '../market-desk';
import { baseOf, type Translate } from '../market-utils';
import { ActionButton, InteractiveGridBg, PriceFlash, ScrollProgressBar, SpotlightCard, TextReveal, TracingBeam } from './effects';

type PublicQuote = { symbol: string; price: number; change: number; volume: number; time: number };

export function LandingPage({
  t,
  lang,
  theme,
  onToggleTheme,
  onToggleLang,
  authenticated,
  online,
  publicAcademy = false,
  learnSection = 'getting-started',
  academyTabs = [],
  academyContent = null
}: {
  t: Translate;
  lang: string;
  theme: string;
  onToggleTheme: () => void;
  onToggleLang: () => void;
  authenticated: boolean;
  online: boolean | null;
  publicAcademy?: boolean;
  learnSection?: string;
  academyTabs?: readonly (readonly [string, string, string])[];
  academyContent?: React.ReactNode;
}) {
  const [quotes, setQuotes] = useState<PublicQuote[]>([]);
  const [liveFeed, setLiveFeed] = useState(false);
  const { scrollY } = useScroll();
  const navElevation = useTransform(scrollY, [0, 50], [0, 1]);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    return navElevation.on('change', v => setScrolled(v > 0.3));
  }, [navElevation]);

  useEffect(() => {
    let active = true;
    const load = () => {
      fetch('/api/public/markets', { cache: 'no-store' })
        .then(r => (r.ok ? r.json() : null))
        .then(data => {
          if (active) {
            const rows=Array.isArray(data?.rows)?data.rows.filter((q:PublicQuote)=>Number.isFinite(q.price)&&Number.isFinite(q.change)&&Number.isFinite(q.volume)):[];
            setQuotes(rows);setLiveFeed(rows.length>0);
          }
        })
        .catch(() => {if(active){setQuotes([]);setLiveFeed(false);}});
    };
    load();
    const id = setInterval(load, 15000);
    return () => {
      active = false;
      clearInterval(id);
    };
  }, []);

  const features = [
    {
      span: 'md:col-span-2',
      icon: BrainCircuit,
      title: t('Multi-AI Intelligence', 'Çox-Modelli AI İntellekti'),
      desc: t(
        'Orchestrate OpenRouter free routes, local Ollama models, and verified provider catalogs under strict deterministic guardrails.',
        'OpenRouter, lokal Ollama modelləri və təsdiqlənmiş provayder kataloqlarını deterministik risk nəzarəti altında idarə et.'
      )
    },
    {
      span: 'md:col-span-1',
      icon: Cpu,
      title: t('AI Council', 'AI Şurası'),
      desc: t(
        'Eight specialist roles — Technical, News, Strategy, Bull, Bear, Critic, Risk, and Director — evaluate every setup before a signal is verified.',
        'Səkkiz ixtisaslaşmış rol — Texniki, Xəbər, Strategiya, Yüksəliş, Eniş, Tənqidçi, Risk və Baş Direktor — hər ssenarini yoxlayır.'
      )
    },
    {
      span: 'md:col-span-1',
      icon: Radio,
      title: t('Market Scanner', 'Bazar Skaneri'),
      desc: t(
        'Multi-timeframe scanning across active Binance USDT spot markets with automatic cooldown protection.',
        'Aktiv Binance USDT spot bazarlarında çox-intervalla skan və avtomatik gecikmə qoruması.'
      )
    },
    {
      span: 'md:col-span-1',
      icon: CandlestickChart,
      title: t('Technical Analysis', 'Texniki Analiz'),
      desc: t(
        'Closed-candle EMA, RSI, ADX, MACD, ATR, VWAP, and market structure validation with zero future-bar leakage.',
        'Bağlanmış şamlar üzərində EMA, RSI, ADX, MACD, ATR, VWAP və bazar strukturu yoxlaması.'
      )
    },
    {
      span: 'md:col-span-1',
      icon: Newspaper,
      title: t('News Intelligence', 'Xəbər Analitikası'),
      desc: t(
        'Real-time CoinDesk, Cointelegraph, and Decrypt feeds classified by asset category and headline sentiment.',
        'CoinDesk, Cointelegraph və Decrypt lentlərindən aktiv kateqoriyası və əhval üzrə real vaxt təsnifatı.'
      )
    },
    {
      span: 'md:col-span-1',
      icon: TrendingUp,
      title: t('Trading Signals', 'Ticarət Siqnalları'),
      desc: t(
        'Direction-aware LONG, SHORT, and WAIT outputs with explicit invalidation, entry zones, stop loss, and tiered targets.',
        'Etibarsızlaşdırma, giriş zonası, stop loss və mərhələli hədəflərlə LONG, SHORT və WAIT siqnalları.'
      )
    },
    {
      span: 'md:col-span-1',
      icon: ShieldCheck,
      title: t('Risk Management', 'Risk İdarəetməsi'),
      desc: t(
        'Deterministic risk gate enforces positive stop distance, minimum reward-to-risk ratios, and strict position sizing.',
        'Deterministik risk qapısı müsbət stop məsafəsini, minimum R/R nisbətini və mövqe həcmini yoxlayır.'
      )
    },
    {
      span: 'md:col-span-1',
      icon: BookOpen,
      title: t('Crypto Academy', 'Kripto Akademiyası'),
      desc: t(
        'Step-by-step interactive curriculum covering Spot, Futures, leverage, liquidation, and order execution from zero.',
        'Spot, Futures, kredit çiyni, likvidasiya və sifariş icrasını sıfırdan öyrədən interaktiv tədris proqramı.'
      )
    },
    {
      span: 'md:col-span-3',
      icon: Send,
      title: t('Telegram Integration & System Control', 'Telegram İnteqrasiyası və Sistem İdarəetməsi'),
      desc: t(
        'Allowlist-protected Telegram bot commands, interactive signal cards, and resilient local SQLite persistence with automated backups.',
        'İcazə siyahısı ilə qorunan Telegram əmrləri, interaktiv siqnal kartları və avtomatik ehtiyat nüsxəli SQLite bazası.'
      )
    }
  ];

  const pipelineSteps = [
    {
      num: '01',
      title: t('Binance Market & RSS Ingestion', 'Binance Bazarı və Xəbər Axını'),
      desc: t('Closed OHLCV candles, 24h tickers, derivatives funding, and verified crypto news streams.', 'Bağlanmış şam məlumatları, 24s qiymət dəyişməsi, törəmə bazar göstəriciləri və xəbər lentləri.')
    },
    {
      num: '02',
      title: t('Deterministic Indicator Engine', 'Deterministik İndikator Mühərriki'),
      desc: t('Multi-timeframe trend alignment, volatility bounds, and transparent scoring evidence.', 'Çox-intervalla trend uyğunluğu, volatillik hədləri və şəffaf qiymətləndirmə sübutları.')
    },
    {
      num: '03',
      title: t('AI Council Multi-Agent Debate', 'AI Şurası Çox-Agentli Müzakirəsi'),
      desc: t('Specialist analysts inspect technicals, news, bull/bear cases, critique, and risk before Director synthesis.', 'Mütəxəssis agentlər texniki göstəriciləri, xəbərləri, əks ssenariləri və riski müzakirə edir.')
    },
    {
      num: '04',
      title: t('Verified Signal & Risk Gate', 'Təsdiqlənmiş Siqnal və Risk Qapısı'),
      desc: t('Strict mathematical verification blocks stale candles, inverted stops, or weak risk-reward setups.', 'Riyazi yoxlama köhnə məlumatları, yanlış stop səviyyələrini və zəif R/R ssenarilərini bloklayır.')
    }
  ];

  const heroQuotes = quotes.slice(0, 4);

  return (
    <div className="relative min-h-screen text-[var(--text)]">
      <InteractiveGridBg />
      <ScrollProgressBar />

      {/* Top Navigation — Strict 3-Zone Top Bar Contract */}
      <header
        className={`sticky top-0 z-40 transition-colors duration-200 ${
          scrolled
            ? 'bg-[var(--bg)]/95 backdrop-blur-md border-b border-[var(--border)]'
            : 'bg-transparent border-b border-transparent'
        }`}
      >
        <div className="max-w-7xl mx-auto px-5 sm:px-8 h-16 flex items-center justify-between gap-8">
          <a href="#" className="inline-flex items-center gap-2.5 font-display text-lg font-bold tracking-[0.16em] whitespace-nowrap shrink-0">
            <Aperture size={20} className="text-[var(--accent-ink)]" />
            <span>OXINVO</span>
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[var(--muted)]" aria-label={t('Primary navigation', 'Əsas naviqasiya')}>
            <a href="#platform" className="hover:text-[var(--text)] transition-colors whitespace-nowrap shrink-0">
              {t('Platform', 'Platforma')}
            </a>
            <a href="#markets" className="hover:text-[var(--text)] transition-colors whitespace-nowrap shrink-0">
              {t('Markets', 'Bazarlar')}
            </a>
            <a href="#intelligence" className="hover:text-[var(--text)] transition-colors whitespace-nowrap shrink-0">
              {t('AI Intelligence', 'AI İntellekt')}
            </a>
            <a href="#learn-getting-started" className="hover:text-[var(--text)] transition-colors whitespace-nowrap shrink-0">
              {t('Academy', 'Akademiya')}
            </a>
            <a href="#about" className="hover:text-[var(--text)] transition-colors whitespace-nowrap shrink-0">
              {t('About', 'Haqqında')}
            </a>
          </nav>

          <div className="shrink-0">
            <a
              href={authenticated ? '#dashboard' : '#signin'}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 transition-colors"
            >
              <LockKeyhole size={14} />
              <span>{authenticated ? t('Dashboard', 'Panel') : t('Access Dashboard', 'Panelə daxil ol')}</span>
            </a>
          </div>
        </div>
      </header>

      <main className="relative z-10">
        {publicAcademy ? (
          <section className="max-w-6xl mx-auto px-5 sm:px-8 py-12 grid gap-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-widest text-[var(--accent-ink)] mb-1">OXINVO</p>
                <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight">
                  {t('OXINVO Crypto Academy', 'OXINVO Kripto Akademiyası')}
                </h1>
              </div>
              <a href="#" className="text-xs font-semibold text-[var(--muted)] hover:text-[var(--text)]">
                ← {t('Back to home', 'Ana səhifəyə qayıt')}
              </a>
            </div>
            <div className="flex flex-wrap gap-2">
              {academyTabs.map(([id, en, az]) => (
                <a
                  key={id}
                  href={`#learn-${id}`}
                  aria-current={learnSection === id ? 'page' : undefined}
                  className={`px-3.5 py-2 rounded-xl border text-xs font-semibold transition-colors ${
                    learnSection === id
                      ? 'bg-[var(--accent)] text-white border-[var(--accent)]'
                      : 'bg-[var(--surface-solid)] border-[var(--border)] text-[var(--muted)] hover:text-[var(--text)]'
                  }`}
                >
                  {t(en, az)}
                </a>
              ))}
            </div>
            {academyContent}
          </section>
        ) : (
        <>
        {/* Hero Section */}
        <section className="max-w-7xl mx-auto px-5 sm:px-8 pt-12 pb-16 lg:pt-20 lg:pb-24 grid lg:grid-cols-12 items-center gap-10">
          <div className="lg:col-span-7 grid gap-6">
            <div className="flex flex-wrap items-center gap-2.5 text-xs font-medium text-[var(--muted)]">
              <span>
                {online === true ? t('System online', 'Sistem onlayn') : online === false ? t('System offline', 'Sistem oflayn') : t('Connecting…', 'Yoxlanır…')}
              </span>
              <span aria-hidden="true">·</span>
              <span>Binance Spot</span>
              <span aria-hidden="true">·</span>
              <span>Multi-AI Council</span>
            </div>

            <h1 className="font-display text-[clamp(2.25rem,4.3vw,3.75rem)] font-extrabold tracking-tight leading-[1.06] text-[var(--text)]">
              <TextReveal text={t('The Intelligence Behind Every Trade.', 'Hər Ticarət Qərarının Arxasındakı İntellekt.')} />
            </h1>

            <p className="text-base sm:text-lg text-[var(--muted)] max-w-2xl leading-relaxed">
              {t(
                'Real-time Binance market telemetry, deterministic technical validation, multi-agent AI Council analysis, and structured crypto education in one disciplined workspace.',
                'Real vaxt Binance bazar telemetriyası, deterministik texniki yoxlama, çox-agentli AI Şurası analizi və interaktiv kripto akademiyası vahid iş sahəsində.'
              )}
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <a href={authenticated ? '#dashboard' : '#signin'}>
                <ActionButton variant="primary">
                  <span>{t('Access Dashboard', 'Panelə daxil ol')}</span>
                  <ArrowRight size={16} />
                </ActionButton>
              </a>
              <a href="#platform">
                <ActionButton variant="secondary">
                  <span>{t('Explore Platform', 'Platformanı kəşf et')}</span>
                </ActionButton>
              </a>

              <div className="flex items-center gap-1.5 ml-0 sm:ml-1">
                <button
                  type="button"
                  onClick={onToggleTheme}
                  aria-label={t('Toggle theme', 'Mövzunu dəyiş')}
                  className="p-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface-solid)] hover:border-[var(--border-strong)] text-[var(--muted)] hover:text-[var(--text)] transition-colors cursor-pointer"
                >
                  {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
                </button>
                <button
                  type="button"
                  onClick={onToggleLang}
                  aria-label={t('Switch language', 'Dili dəyiş')}
                  className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface-solid)] hover:border-[var(--border-strong)] text-xs font-semibold text-[var(--muted)] hover:text-[var(--text)] transition-colors cursor-pointer"
                >
                  <Globe2 size={15} />
                  <span>{lang === 'az' ? 'AZ / EN' : 'EN / AZ'}</span>
                </button>
              </div>
            </div>
          </div>

          {/* Right: Clean Institutional Market & Risk Gate Card */}
          <div className="lg:col-span-5">
            <div className="ox-glass rounded-2xl p-5 sm:p-6 grid gap-4">
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-[var(--border)]">
                <div>
                  <div className="text-xs font-semibold uppercase tracking-wider text-[var(--accent-ink)]">
                    {liveFeed ? t('Live Binance Feed', 'Canlı Binance Axını') : t('Market Snapshot', 'Bazar İcmalı')}
                  </div>
                  <div className="text-xs text-[var(--muted)] mt-0.5">
                    {t('Deterministic risk-gated telemetry', 'Deterministik risk qapılı telemetriya')}
                  </div>
                </div>
                <span className="font-mono text-[11px] text-[var(--muted)]">USDT Spot</span>
              </div>

              <div className="divide-y divide-[var(--border)]">
                {heroQuotes.map(q => {
                  const pos = q.change >= 0;
                  return (
                    <a
                      key={q.symbol}
                      href={authenticated ? `#market?symbol=${q.symbol}` : '#signin'}
                      className="py-3 first:pt-1 last:pb-1 flex items-center justify-between gap-3 group"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <CoinIcon symbol={q.symbol} size={28} />
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-[var(--text)] group-hover:text-[var(--accent-ink)] transition-colors">
                            {baseOf(q.symbol)} / USDT
                          </div>
                          <div className="text-[11px] font-mono text-[var(--muted)]">
                            Vol {Intl.NumberFormat(undefined, { notation: 'compact', maximumFractionDigits: 1 }).format(q.volume)}
                          </div>
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="font-mono text-sm font-semibold tabular-nums text-[var(--text)]">
                          <PriceFlash value={q.price} decimals={4} />
                        </div>
                        <div className={`font-mono text-xs font-medium inline-flex items-center gap-0.5 ${pos ? 'text-[var(--emerald)]' : 'text-[var(--crimson)]'}`}>
                          {pos ? <ArrowUpRight size={12} /> : <ArrowDownRight size={12} />}
                          {pos ? '+' : ''}
                          {Number(q.change).toFixed(2)}%
                        </div>
                      </div>
                    </a>
                  );
                })}
              </div>

              <div className="pt-3 border-t border-[var(--border)] grid grid-cols-2 gap-2 text-xs text-[var(--muted)]">
                <div className="flex items-center gap-1.5">
                  <CheckCircle2 size={14} className="text-[var(--emerald)] shrink-0" />
                  <span>{t('Closed-candle math', 'Bağlanmış şam riyaziyyatı')}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <CheckCircle2 size={14} className="text-[var(--emerald)] shrink-0" />
                  <span>{t('8-agent verification', '8-agentli yoxlama')}</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Live Market Horizontal Marquee */}
        <section id="markets" className="border-y border-[var(--border)] bg-[var(--surface-solid)]/80 py-5 overflow-hidden">
          <div className="max-w-7xl mx-auto px-5 sm:px-8 mb-3 flex items-center justify-between text-xs text-[var(--muted)]">
            <span className="font-semibold uppercase tracking-wider">
              {liveFeed ? t('Live Binance Spot Feed', 'Canlı Binance Spot Bazarı') : t('Market feed unavailable', 'Canlı bazar lenti əlçatan deyil')}
            </span>
            <a href={authenticated ? '#live' : '#signin'} className="text-[var(--accent-ink)] hover:underline whitespace-nowrap">
              {t('Open market pairs', 'Bazar cütlərini aç')} ↗
            </a>
          </div>
          <div className="ox-marquee-wrap overflow-hidden">
            <div className="ox-marquee-track gap-3.5 px-4">
              {[...quotes, ...quotes].map((q, idx) => {
                const pos = q.change >= 0;
                return (
                  <a
                    key={`${q.symbol}-${idx}`}
                    href={authenticated ? `#market?symbol=${q.symbol}` : '#signin'}
                    className="ox-glass rounded-xl px-4 py-3 min-w-[230px] flex items-center justify-between gap-4 hover:border-[var(--border-strong)] transition-colors"
                  >
                    <div className="flex items-center gap-2.5">
                      <CoinIcon symbol={q.symbol} size={28} />
                      <div>
                        <div className="font-semibold text-sm">{baseOf(q.symbol)}</div>
                        <div className="font-mono text-xs text-[var(--muted)] tabular-nums">
                          <PriceFlash value={q.price} decimals={4} />
                        </div>
                      </div>
                    </div>
                    <div className="text-right grid gap-1 justify-items-end">
                      <span className={`inline-flex items-center gap-0.5 font-mono text-xs font-semibold ${pos ? 'text-[var(--emerald)]' : 'text-[var(--crimson)]'}`}>
                        {pos ? <ArrowUpRight size={13} /> : <ArrowDownRight size={13} />}
                        {pos ? '+' : ''}
                        {Number(q.change).toFixed(2)}%
                      </span>
                      {authenticated ? (
                        <Spark symbol={q.symbol} change={q.change} t={t} />
                      ) : (
                        <span className="font-mono text-[11px] text-[var(--muted)]">
                          Vol {Intl.NumberFormat(undefined, { notation: 'compact', maximumFractionDigits: 1 }).format(q.volume)}
                        </span>
                      )}
                    </div>
                  </a>
                );
              })}
            </div>
          </div>
        </section>

        {/* Platform Features Bento Grid */}
        <section id="platform" className="max-w-7xl mx-auto px-5 sm:px-8 py-20">
          <div className="max-w-2xl mb-10">
            <p className="text-xs font-semibold uppercase tracking-widest text-[var(--accent-ink)] mb-2">
              {t('Platform Architecture', 'Platforma Arxitekturası')}
            </p>
            <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight">
              {t('Built for transparent market intelligence.', 'Şəffaf bazar analitikası üçün qurulub.')}
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {features.map(f => {
              const Icon = f.icon;
              return (
                <SpotlightCard key={f.title} beam className={`p-6 ${f.span}`}>
                  <div className="flex flex-col justify-between gap-4 h-full">
                    <div className="w-10 h-10 rounded-xl bg-[var(--accent-soft)] border border-[var(--border)] grid place-items-center text-[var(--accent-ink)]">
                      <Icon size={19} />
                    </div>
                    <div>
                      <h3 className="font-display text-lg font-semibold mb-1.5">{f.title}</h3>
                      <p className="text-sm text-[var(--muted)] leading-relaxed">{f.desc}</p>
                    </div>
                  </div>
                </SpotlightCard>
              );
            })}
          </div>
        </section>

        {/* How OXINVO Works */}
        <section id="intelligence" className="max-w-7xl mx-auto px-5 sm:px-8 py-16">
          <div className="ox-glass rounded-2xl p-6 sm:p-10">
            <div className="max-w-2xl mb-10">
              <p className="text-xs font-semibold uppercase tracking-widest text-[var(--accent-ink)] mb-2">
                {t('Execution Pipeline', 'Analiz Axını')}
              </p>
              <h2 className="font-display text-2xl sm:text-4xl font-bold tracking-tight">
                {t('How OXINVO verifies every signal', 'OXINVO hər siqnalı necə yoxlayır')}
              </h2>
            </div>

            <div className="hidden lg:block mb-10">
              <svg viewBox="0 0 1000 120" className="w-full h-24" role="img" aria-label={t('Signal verification pipeline diagram', 'Siqnal yoxlama axını diaqramı')}>
                <path d="M 110 56 L 890 56" stroke="var(--border-strong)" strokeWidth="2" fill="none" />
                {[
                  { x: 110, label: 'Binance + News', accent: false },
                  { x: 370, label: 'Indicators', accent: true },
                  { x: 630, label: 'AI Council', accent: true },
                  { x: 890, label: 'Risk Gate', accent: false }
                ].map((node, i) => (
                  <g key={node.label} transform={`translate(${node.x}, 56)`}>
                    <circle
                      r="20"
                      fill="var(--surface-solid)"
                      stroke={i === 3 ? 'var(--emerald)' : node.accent ? 'var(--accent)' : 'var(--border-strong)'}
                      strokeWidth="2"
                    />
                    <circle
                      r="5"
                      fill={i === 3 ? 'var(--emerald)' : node.accent ? 'var(--accent)' : 'var(--muted)'}
                    />
                    <text y="40" textAnchor="middle" fill="var(--text)" fontSize="12" fontWeight="600" fontFamily="var(--font-sans)">
                      {node.label}
                    </text>
                  </g>
                ))}
              </svg>
            </div>

            <TracingBeam>
              <div className="grid sm:grid-cols-2 gap-5">
                {pipelineSteps.map(step => (
                  <div key={step.num} className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/70 p-5">
                    <span className="font-mono text-xs font-bold text-[var(--accent-ink)]">{step.num}</span>
                    <h3 className="font-display text-lg font-semibold mt-1 mb-2">{step.title}</h3>
                    <p className="text-sm text-[var(--muted)] leading-relaxed">{step.desc}</p>
                  </div>
                ))}
              </div>
            </TracingBeam>
          </div>
        </section>

        {/* About & Academy Callout */}
        <section id="about" className="max-w-7xl mx-auto px-5 sm:px-8 py-16">
          <div className="grid md:grid-cols-2 gap-6 items-stretch">
            <SpotlightCard className="p-8 flex flex-col justify-between gap-6">
              <div>
                <Activity size={22} className="text-[var(--emerald)] mb-4" />
                <h2 className="font-display text-2xl font-bold mb-2">
                  {t('Deterministic verification over speculation', 'Ehtimal yox, deterministik yoxlama')}
                </h2>
                <p className="text-sm text-[var(--muted)] leading-relaxed">
                  {t(
                    'Every price level, stop loss, and target is mathematically derived from closed Binance candles. AI agents analyze context and risks without fabricating prices.',
                    'Hər giriş qiyməti, stop loss və hədəf yalnız bağlanmış Binance şamlarından riyazi yolla hesablanır. AI agentləri qiymət uydurmadan kontekst və riskləri təhlil edir.'
                  )}
                </p>
              </div>
              <a href="#learn-getting-started" className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--accent-ink)] hover:underline">
                <BookOpen size={16} />
                <span>{t('Start OXINVO Academy', 'OXINVO Akademiyaya başla')}</span>
                <ArrowRight size={15} />
              </a>
            </SpotlightCard>

            <SpotlightCard className="p-8 flex flex-col justify-between gap-6">
              <div>
                <ShieldCheck size={22} className="text-[var(--accent-ink)] mb-4" />
                <h2 className="font-display text-2xl font-bold mb-2">
                  {t('Zero real-fund custody, isolated simulator', 'Real vəsait riski yoxdur, izolə edilmiş simulyator')}
                </h2>
                <p className="text-sm text-[var(--muted)] leading-relaxed">
                  {t(
                    'OXINVO never connects real exchange execution keys. Practice risk-reward discipline in the optional Paper Trading simulator and validate strategies via historical backtests.',
                    'OXINVO real birja əməliyyat açarlarına qoşulmur. İstəyə bağlı Paper Trading simulyatorunda və tarixi sınaqlarda strategiyaları risksiz məşq et.'
                  )}
                </p>
              </div>
              <a href={authenticated ? '#dashboard' : '#signin'} className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--accent-ink)] hover:underline">
                <LockKeyhole size={16} />
                <span>{authenticated ? t('Open Dashboard', 'Paneli Aç') : t('Sign in to Workspace', 'İş Sahəsinə Daxil Ol')}</span>
                <ArrowRight size={15} />
              </a>
            </SpotlightCard>
          </div>
        </section>
        </>
        )}
      </main>

      {/* Quiet Footer */}
      <footer className="relative z-10 border-t border-[var(--border)] bg-[var(--surface-solid)]">
        <div className="max-w-7xl mx-auto px-5 sm:px-8 py-8 flex flex-wrap items-center justify-between gap-6 text-xs text-[var(--muted)]">
          <div className="flex items-center gap-3">
            <Aperture size={17} className="text-[var(--accent-ink)]" />
            <span className="font-display font-bold tracking-[0.16em] text-[var(--text)]">OXINVO</span>
            <span aria-hidden="true">·</span>
            <span>{t('AI Trading Intelligence & Market Education', 'AI Ticarət İntellekti və Bazar Təlimi')}</span>
          </div>
          <div className="flex flex-wrap items-center gap-5">
            <a href="#learn-getting-started" className="hover:text-[var(--text)] transition-colors">
              {t('Academy', 'Akademiya')}
            </a>
            <a href="#platform" className="hover:text-[var(--text)] transition-colors">
              {t('Platform', 'Platforma')}
            </a>
            <a href={authenticated ? '#dashboard' : '#signin'} className="hover:text-[var(--text)] transition-colors">
              {t('Workspace', 'Panel')}
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
