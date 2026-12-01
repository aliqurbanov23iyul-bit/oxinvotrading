import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  CircleHelp,
  Compass,
  GraduationCap,
  Search,
  ShieldAlert,
  TrendingDown,
  TrendingUp
} from 'lucide-react';
import { Card, Field, fmt } from './shared';
import { calculateRiskReward, type Translate } from './market-utils';
import { CustomCheckbox, SpotlightCard } from './components/effects';

type Text = [string, string];

const official = {
  start: 'https://www.binance.com/en/support/faq/detail/c780097f75dd450a82d17f1e84153276',
  deposit: 'https://www.binance.com/en/support/faq/detail/115003764971',
  spot: 'https://www.binance.com/en/support/faq/detail/12cba755d6334ad98ced0b66ddde66ec',
  futures: 'https://www.binance.com/en/support/faq/detail/7ba80e1b406f40a0a140a84b3a10c387'
};

type Lesson = {
  id: string;
  title: Text;
  summary: Text;
  diagram?: 'pairs' | 'longshort' | 'liquidation';
  steps: Text[];
  source?: string;
};

const lessons: Record<string, Lesson[]> = {
  crypto: [
    {
      id: 'crypto-basics',
      title: ['1. What is Cryptocurrency & Blockchain?', '1. Kriptovalyuta və Blokçeyn Nədir?'],
      summary: [
        'Digital assets secured by cryptography and recorded on distributed ledgers.',
        'Kriptoqrafiya ilə qorunan və paylanmış reyestrdə qeydə alınan rəqəmsal aktivlər.'
      ],
      diagram: 'pairs',
      steps: [
        [
          'A blockchain is an append-only ledger verified across independent nodes rather than a single central database.',
          'Blokçeyn vahid mərkəzi baza əvəzinə müstəqil qovşaqlar tərəfindən təsdiqlənən dəyişməz əməliyyat reyestridir.'
        ],
        [
          'Bitcoin (BTC) and Ethereum (ETH) trade on exchanges in pairs such as BTC/USDT.',
          'Bitcoin (BTC) və Ethereum (ETH) birjalarda BTC/USDT kimi ticarət cütləri şəklində alınıb-satılır.'
        ],
        [
          'USDT is a stablecoin designed to track the US dollar; market prices reflect quote liquidity and supply/demand.',
          'USDT ABŞ dollarını izləmək üçün yaradılmış stabilkoindir; bazar qiyməti likvidlik və tələb-təklifi əks etdirir.'
        ]
      ]
    }
  ],
  binance: [
    {
      id: 'binance-account',
      title: ['2. Binance Account & Security (KYC + 2FA)', '2. Binance Hesabı, KYC və Təhlükəsizlik'],
      summary: [
        'Account registration, mandatory identity verification, and two-factor protection.',
        'Hesab qeydiyyatı, məcburi şəxsiyyət təsdiqi (KYC) və iki mərhələli qoruma.'
      ],
      source: official.start,
      steps: [
        [
          'Open only the official Binance website or verified mobile app. Register with an email or phone number protected by a unique password.',
          'Yalnız rəsmi Binance saytını və ya təsdiqlənmiş mobil tətbiqi aç. Unikal şifrə ilə e-poçt və ya telefonla qeydiyyatdan keç.'
        ],
        [
          'Complete KYC identity verification with your government ID and live facial check to unlock deposits and trading.',
          'Depozit və ticarət funksiyalarını açmaq üçün şəxsiyyət sənədi və üz təsdiqi ilə KYC mərhələsini tamamla.'
        ],
        [
          'Enable App-based Two-Factor Authentication (Authenticator 2FA) and an anti-phishing code before funding your account.',
          'Hesaba vəsait yükləməzdən əvvəl Authenticator 2FA və anti-fişinq kodunu aktivləşdir.'
        ]
      ]
    },
    {
      id: 'binance-deposit',
      title: ['3. Deposits, USDT & Network Selection', '3. Depozit, USDT və Şəbəkə Seçimi'],
      summary: [
        'Moving funds safely on matching blockchain networks without address mismatches.',
        'Yanlış şəbəkə xətası olmadan vəsaitin düzgün blokçeyn şəbəkəsi ilə köçürülməsi.'
      ],
      source: official.deposit,
      steps: [
        [
          'In Binance, navigate to Deposit → Deposit Crypto and select the exact coin (for example USDT).',
          'Binance-də Depozit → Kripto Depoziti bölməsinə keç və dəqiq aktivi (məsələn USDT) seç.'
        ],
        [
          'Verify that sender and receiver use the exact same network (e.g. TRC20, ERC20, or Arbitrum) and double-check any required Memo/Tag.',
          'Göndərən və qəbul edən tərəfin eyni şəbəkədən (məsələn TRC20, ERC20, Arbitrum) istifadə etdiyini və Memo/Tag tələbini yoxla.'
        ],
        [
          'Wait for network confirmations and check your Spot Wallet balance before placing any order.',
          'Sifariş verməzdən əvvəl şəbəkə təsdiqlərini gözlə və Spot cüzdan balansını yoxla.'
        ]
      ]
    }
  ],
  trading: [
    {
      id: 'spot-futures',
      title: ['4. Spot vs Futures & LONG vs SHORT', '4. Spot vs Futures, LONG və SHORT'],
      summary: [
        'Owning underlying assets vs trading directional derivative contracts.',
        'Birbaşa aktivə sahib olmaq ilə istiqamətli törəmə müqavilələri arasındakı fərq.'
      ],
      diagram: 'longshort',
      source: official.futures,
      steps: [
        [
          'Spot trading exchanges one asset directly for another with no forced liquidation risk.',
          'Spot ticarət bir aktivi digəri ilə birbaşa dəyişir və məcburi likvidasiya riski daşımır.'
        ],
        [
          'Futures uses contracts tracking an index price. LONG profits if price rises; SHORT profits if price falls.',
          'Futures əsas aktivin qiymətini izləyən müqavilələrdən istifadə edir. Qiymət qalxdıqda LONG, düşdükdə SHORT qazanc gətirir.'
        ],
        [
          'Both LONG and SHORT lose money if price moves against your entry; never trade futures without predefined invalidation.',
          'Qiymət girişinin əksinə hərəkət etdikdə həm LONG, həm də SHORT zərər gətirir; stop səviyyəsi olmadan müqavilə açma.'
        ]
      ]
    },
    {
      id: 'orders-sl-tp',
      title: ['5. Market vs Limit Orders, Stop Loss & Take Profit', '5. Market vs Limit Sifarişlər, Stop Loss və Take Profit'],
      summary: [
        'Execution mechanics, slippage, and automated exit rules.',
        'Sifarişin icra mexanikası, qiymət sürüşməsi və avtomatik çıxış qaydaları.'
      ],
      source: official.spot,
      steps: [
        [
          'A Market Order fills immediately against the order book at current prices (subject to spread and slippage).',
          'Market sifarişi sifariş kitabçasındakı cari qiymətlə dərhal icra olunur (spred və sürüşməyə məruz qalır).'
        ],
        [
          'A Limit Order specifies the exact price you accept and waits on the order book until filled or cancelled.',
          'Limit sifarişi qəbul etdiyin dəqiq qiyməti təyin edir və icra olunana və ya ləğv edilənə qədər kitabçada gözləyir.'
        ],
        [
          'Stop Loss caps downside if your trade thesis breaks; Take Profit secures gains at predetermined target levels.',
          'Stop Loss ssenari pozulduqda zərəri məhdudlaşdırır; Take Profit isə planlaşdırılmış hədəflərdə mənfəəti bağlayır.'
        ]
      ]
    },
    {
      id: 'reading-oxinvo',
      title: ['6. Reading AI Signals & OXINVO Rules', '6. AI Siqnallarını Oxumaq və OXINVO Qaydaları'],
      summary: [
        'How to interpret AI Council scorecards, deterministic risk gates, and counter-evidence.',
        'AI Şurası ballarını, deterministik risk qapılarını və əks-sübutları necə şərh etməli.'
      ],
      steps: [
        [
          'Check Direction (LONG/SHORT/WAIT), Timeframe, Score (0–100), and Expiration timestamp before acting.',
          'Addım atmazdan əvvəl İstiqaməti (LONG/SHORT/WAIT), Zaman intervalını, Balı (0–100) və Bitmə vaxtını yoxla.'
        ],
        [
          'Inspect both Supporting Evidence and Critic/Risk Manager warnings — OXINVO blocks setups with poor Risk/Reward.',
          'Həm lehinə sübutları, həm də Tənqidçi/Risk Meneceri xəbərdarlıqlarını oxu — OXINVO aşağı Risk/Mükafatlı siqnalları bloklayır.'
        ],
        [
          'Always remember OXINVO never places real exchange orders automatically; validate ideas in Paper Trading first.',
          'Unutma ki, OXINVO birjada avtomatik real əməliyyat açmır; fikirləri əvvəlcə Virtual Ticarət (Paper Trading) bölməsində sınaqdan keçir.'
        ]
      ]
    }
  ],
  risk: [
    {
      id: 'leverage-liquidation',
      title: ['7. Leverage, Liquidation & Risk Management', '7. Kredit Çiyni (Leverage), Likvidasiya və Risk İdarəetməsi'],
      summary: [
        'Capital preservation rules, position sizing, and understanding liquidation thresholds.',
        'Kapitalın qorunması qaydaları, mövqe ölçüsü və likvidasiya məsafəsinin hesablanması.'
      ],
      diagram: 'liquidation',
      source: official.futures,
      steps: [
        [
          'Higher leverage shrinks the price distance required for an exchange to liquidate your collateral.',
          'Yüksək kredit çiyni (leverage) birjanın təminatını məcburi bağlayacağı (likvidasiya) qiymət məsafəsini kəskin azaldır.'
        ],
        [
          'Professional risk rule: risk only 1% to 2% of total capital per trade based on Entry-to-Stop distance.',
          'Peşəkar risk qaydası: Giriş və Stop arasındakı məsafəyə görə ümumi kapitalın yalnız 1%-2%-ni riskə at.'
        ],
        [
          'Never move a Stop Loss further away during a losing trade, and track your daily drawdown limit in Settings.',
          'Zərərdə olan əməliyyatda Stop Loss səviyyəsini geri çəkmə və Ayarlar bölməsində günlük zərər limitini izlə.'
        ]
      ]
    }
  ]
};

const terms: [string, Text][] = [
  ['USDT', ['A stablecoin designed to track the US dollar.', 'ABŞ dollarını izləmək üçün yaradılmış stabilkoin.']],
  ['KYC', ['Know Your Customer identity verification required by regulated exchanges.', 'Birjalar tərəfindən tələb olunan şəxsiyyət təsdiqi prosesi.']],
  ['Entry Price', ['The exact price level at which a position is opened.', 'Mövqenin açıldığı dəqiq qiymət səviyyəsi.']],
  ['Stop Loss (SL)', ['A predefined exit trigger meant to cap downside loss.', 'Zərəri məhdudlaşdırmaq üçün öncədən təyin olunan çıxış səviyyəsi.']],
  ['Take Profit (TP)', ['An automated target order securing profit when price reaches an objective.', 'Qiymət hədəfə çatdıqda mənfəəti avtomatik bağlayan sifariş.']],
  ['Leverage', ['Borrowed buying power multiplying exposure and liquidation risk.', 'Mövqe həcmini və likvidasiya riskini artıran kredit çiyni.']],
  ['Liquidation', ['Forced exchange closure when collateral drops below maintenance margin.', 'Təminat tələb olunan minimumdan aşağı düşdükdə mövqenin məcburi bağlanması.']],
  ['Risk / Reward (R/R)', ['Ratio comparing potential gain to maximum defined stop loss.', 'Potensial mənfəətin müəyyən edilmiş maksimum zərərə nisbəti.']],
  ['Spread', ['Gap between the highest bid and lowest ask in the order book.', 'Sifariş kitabçasındakı ən yüksək alış və ən aşağı satış qiyməti fərqi.']],
  ['Slippage', ['Difference between expected order price and actual fill price.', 'Gözlənən sifariş qiyməti ilə faktiki icra qiyməti arasındakı fərq.']],
  ['Funding Rate', ['Periodic fee exchanged between LONG and SHORT perpetual traders.', 'Perpetual fyuçerslərdə LONG və SHORT tərəflər arasında ödənilən dövri haqq.']],
  ['Max Drawdown', ['Largest peak-to-trough decline observed in an equity curve.', 'Kapital əyrisində müşahidə olunan ən böyük zirvə-dibi düşüşü.']]
];

function VisualDiagram({ type, t }: { type: 'pairs' | 'longshort' | 'liquidation'; t: Translate }) {
  if (type === 'longshort') {
    return (
      <div className="grid sm:grid-cols-2 gap-3 my-2">
        <div className="rounded-xl bg-[var(--emerald)]/[0.07] border border-[var(--emerald)]/30 p-3.5 flex items-center gap-3">
          <TrendingUp size={22} className="text-[var(--emerald)] shrink-0" />
          <div className="text-xs">
            <strong className="text-[var(--emerald)] block">LONG ({t('Upward Thesis', 'Yüksəliş Ssenarisi')})</strong>
            <span className="text-[var(--muted)]">{t('Target > Entry > Stop Loss', 'Hədəf > Giriş > Stop Loss')}</span>
          </div>
        </div>
        <div className="rounded-xl bg-[var(--crimson)]/[0.07] border border-[var(--crimson)]/30 p-3.5 flex items-center gap-3">
          <TrendingDown size={22} className="text-[var(--crimson)] shrink-0" />
          <div className="text-xs">
            <strong className="text-[var(--crimson)] block">SHORT ({t('Downward Thesis', 'Eniş Ssenarisi')})</strong>
            <span className="text-[var(--muted)]">{t('Stop Loss > Entry > Target', 'Stop Loss > Giriş > Hədəf')}</span>
          </div>
        </div>
      </div>
    );
  }
  if (type === 'liquidation') {
    return (
      <div className="rounded-xl bg-[var(--surface-2)] border border-[var(--border)] p-3.5 my-2 grid gap-2 text-xs">
        <div className="flex justify-between font-mono text-[var(--muted)]">
          <span>1× Spot (0% Liq)</span>
          <span>5× (~19% Move)</span>
          <span className="text-[var(--crimson)]">20× (~4.5% Liq!)</span>
        </div>
        <div className="h-2.5 rounded-full overflow-hidden bg-[var(--bg)] flex">
          <div className="w-1/2 bg-[var(--emerald)]" />
          <div className="w-1/4 bg-[var(--amber)]" />
          <div className="w-1/4 bg-[var(--crimson)]" />
        </div>
      </div>
    );
  }
  return (
    <div className="rounded-xl bg-[var(--surface-2)] border border-[var(--border)] p-3.5 my-2 flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
      <span className="text-[var(--cyan)] font-bold">BTC (Base Asset)</span>
      <span className="text-[var(--muted)]">/</span>
      <span className="text-[var(--emerald)] font-bold">USDT (Quote Stablecoin)</span>
      <span className="text-[var(--muted)]">→ {t('Price = USDT per 1 BTC', 'Qiymət = 1 BTC üçün USDT')}</span>
    </div>
  );
}

function Simulator({ t }: { t: Translate }) {
  const [entry, setEntry] = useState('100');
  const [stop, setStop] = useState('95');
  const [target, setTarget] = useState('112');
  const [leverage, setLeverage] = useState('1');
  const [side, setSide] = useState<'LONG' | 'SHORT'>('LONG');

  const e = Number(entry);
  const s = Number(stop);
  const p = Number(target);
  const lev = Math.max(1, Math.min(50, Number(leverage) || 1));
  const rr = calculateRiskReward(e, s, p, side);
  const approxLiq = e > 0 ? (side === 'LONG' ? e * (1 - 0.95 / lev) : e * (1 + 0.95 / lev)) : 0;

  return (
    <SpotlightCard beam className="p-6 grid gap-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold tracking-tight">{t('Interactive Risk / Reward & Leverage Simulator', 'İnteraktiv Risk / Mükafat və Kredit Çiyni Simulyatoru')}</h2>
          <p className="text-xs text-[var(--muted)] mt-0.5">
            {t('Educational calculator only — does not submit any orders.', 'Yalnız təlim kalkulyatorudur — heç bir real və ya virtual sifariş göndərmir.')}
          </p>
        </div>
        <ShieldAlert size={20} className="text-[var(--cyan)] shrink-0" />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <Field label={t('Entry', 'Giriş')}>
          <input type="number" min="0" step="any" value={entry} onChange={ev => setEntry(ev.target.value)} className="ox-input font-mono" />
        </Field>
        <Field label="Stop Loss">
          <input type="number" min="0" step="any" value={stop} onChange={ev => setStop(ev.target.value)} className="ox-input font-mono" />
        </Field>
        <Field label="Take Profit">
          <input type="number" min="0" step="any" value={target} onChange={ev => setTarget(ev.target.value)} className="ox-input font-mono" />
        </Field>
        <Field label={t('Side', 'İstiqamət')}>
          <select value={side} onChange={ev => setSide(ev.target.value as 'LONG' | 'SHORT')} className="ox-input">
            <option value="LONG">LONG</option>
            <option value="SHORT">SHORT</option>
          </select>
        </Field>
        <Field label={t('Leverage', 'Kredit çiyni')}>
          <select value={leverage} onChange={ev => setLeverage(ev.target.value)} className="ox-input font-mono">
            {['1', '2', '3', '5', '10', '20'].map(v => (
              <option key={v} value={v}>
                {v}×
              </option>
            ))}
          </select>
        </Field>
      </div>

      {rr.valid ? (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm font-mono">
          <div className="rounded-xl bg-[var(--surface-2)] border border-[var(--border)] p-3.5">
            <span className="text-xs text-[var(--muted)] block">{t('Risk per unit', 'Vahid üzrə risk')}</span>
            <strong className="text-base text-[var(--crimson)]">{fmt(rr.riskPerUnit, 4)} USDT</strong>
          </div>
          <div className="rounded-xl bg-[var(--surface-2)] border border-[var(--border)] p-3.5">
            <span className="text-xs text-[var(--muted)] block">{t('Risk / Reward Ratio', 'Risk / Mükafat Nisbəti')}</span>
            <strong className="text-base text-[var(--emerald)]">1 : {fmt(rr.ratio, 2)}</strong>
          </div>
          <div className="rounded-xl bg-[var(--surface-2)] border border-[var(--border)] p-3.5">
            <span className="text-xs text-[var(--muted)] block">{t('Est. Futures Liquidation', 'Təxmini Likvidasiya')}</span>
            <strong className="text-base text-[var(--amber)]">{lev === 1 ? t('None (1×)', 'Yoxdur (1×)') : `${fmt(approxLiq, 4)} USDT`}</strong>
          </div>
        </div>
      ) : (
        <p role="status" className="text-xs text-[var(--amber)] font-medium">
          {t('Place Stop Loss and Take Profit on opposite sides of Entry for the selected direction.', 'Seçilmiş istiqamət üçün Stop Loss və Take Profit-i Girişin əks tərəflərinə yerləşdir.')}
        </p>
      )}
    </SpotlightCard>
  );
}

export function Academy({ page, t, publicView = false }: { page: string; t: Translate; publicView?: boolean }) {
  const [checks, setChecks] = useState<string[]>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('ox-academy-progress') || '[]');
      return Array.isArray(saved) ? saved : [];
    } catch {
      return [];
    }
  });
  const [termQuery, setTermQuery] = useState('');

  const toggleCheck = (key: string) => {
    setChecks(old => {
      const next = old.includes(key) ? old.filter(x => x !== key) : [...old, key];
      localStorage.setItem('ox-academy-progress', JSON.stringify(next));
      return next;
    });
  };

  const link = (target: string) => (publicView ? '#signin' : `#${target}`);
  const allStepCount = useMemo(() => Object.values(lessons).flat().reduce((acc, ch) => acc + ch.steps.length, 0), []);
  const progressPct = allStepCount ? Math.round((checks.length / allStepCount) * 100) : 0;

  if (page === 'glossary') {
    const filteredTerms = terms.filter(
      ([term, exp]) => !termQuery || term.toLowerCase().includes(termQuery.toLowerCase()) || exp[0].toLowerCase().includes(termQuery.toLowerCase()) || exp[1].toLowerCase().includes(termQuery.toLowerCase())
    );
    return (
      <Card
        title={t('Crypto & Trading Glossary', 'Kripto və Ticarət Terminləri Lüğəti')}
        subtitle={t('Search essential market, order, and risk vocabulary.', 'Əsas bazar, sifariş və risk terminlərini axtar.')}
      >
        <label className="relative flex items-center max-w-md mb-4">
          <Search size={15} className="absolute left-3.5 text-[var(--muted)] pointer-events-none" />
          <input
            value={termQuery}
            onChange={e => setTermQuery(e.target.value)}
            placeholder={t('Search terms (USDT, Liquidation, Slippage…)', 'Termin axtar (USDT, Likvidasiya, Sürüşmə…)')}
            aria-label={t('Search glossary', 'Lüğətdə axtar')}
            className="ox-input pl-10"
          />
        </label>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {filteredTerms.map(([term, explanation]) => (
            <details key={term} open className="rounded-xl bg-[var(--surface-2)] border border-[var(--border)] p-4">
              <summary className="font-semibold text-sm text-[var(--text)] cursor-pointer flex items-center justify-between gap-2">
                <span>{term}</span>
                <CircleHelp size={15} className="text-[var(--cyan)] shrink-0" />
              </summary>
              <p className="text-xs text-[var(--muted)] mt-2 leading-relaxed">{t(...explanation)}</p>
            </details>
          ))}
        </div>
      </Card>
    );
  }

  if (page === 'getting-started') {
    return (
      <div className="grid gap-5">
        <SpotlightCard beam className="p-6 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-4 max-w-2xl">
            <span className="p-3 rounded-2xl bg-[var(--accent-soft)] border border-[var(--accent)]/25 text-[var(--accent-ink)] shrink-0">
              <GraduationCap size={26} />
            </span>
            <div>
              <h2 className="text-xl font-bold font-display">{t('OXINVO Command Center Onboarding', 'OXINVO İdarəetmə Mərkəzi Başlanğıcı')}</h2>
              <p className="text-sm text-[var(--muted)] mt-1 leading-relaxed">
                {t(
                  'Move step by step from live Binance market inspection and AI Council consensus to optional simulated practice. Real deposits and exchange orders remain strictly inside Binance.',
                  'Canlı Binance bazar təhlilindən və AI Şurası konsensusundan istəyə bağlı virtual məşqə qədər addım-addım irəlilə. Real depozit və birja sifarişləri yalnız Binance-də icra olunur.'
                )}
              </p>
            </div>
          </div>
          <div className="min-w-[180px]">
            <div className="flex justify-between text-xs font-mono text-[var(--muted)] mb-1">
              <span>{t('Academy progress', 'Akademiya irəliləyişi')}</span>
              <span>{progressPct}%</span>
            </div>
            <div className="h-2 rounded-full bg-[var(--surface-2)] border border-[var(--border)] overflow-hidden">
              <div className="h-full bg-[var(--accent)] transition-all duration-300" style={{ width: `${progressPct}%` }} />
            </div>
          </div>
        </SpotlightCard>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[
            ['live', t('01 · Live Markets & Heatmap', '01 · Canlı Bazarlar və İstilik Xəritəsi'), t('Inspect 39+ Binance USDT pairs, sparklines, and market momentum.', '39+ Binance USDT cütünü, mini qrafikləri və bazar impulsunu izlə.')],
            ['council', t('02 · Multi-Agent AI Council', '02 · Çox-Agentli AI Şurası'), t('Run FAST, SMART, or full 8-agent COUNCIL reviews with deterministic Risk Gate checks.', 'Deterministik Risk Qapısı ilə FAST, SMART və ya tam 8-agentli Şura təhlili apar.')],
            ['learn-trading', t('03 · Orders & Risk Foundations', '03 · Sifarişlər və Risk Əsasları'), t('Master Spot vs Futures, Stop Loss, Take Profit, Leverage, and Liquidation math.', 'Spot vs Futures, Stop Loss, Take Profit, Kredit Çiyni və Likvidasiya riyaziyyatını öyrən.')],
            ['system', t('04 · Scanner & System Control', '04 · Skaner və Sistem İdarəetməsi'), t('Control automated market scanning and monitor live backend service health.', 'Avtomatik bazar skanını idarə et və canlı backend servislərinin vəziyyətini izlə.')]
          ].map(([path, title, desc]) => (
            <Card key={path} title={title} action={<Compass size={17} className="text-[var(--cyan)]" />}>
              <p className="text-sm text-[var(--muted)] leading-relaxed mb-4">{desc}</p>
              <a href={path.startsWith('learn-') ? `#${path}` : link(path)} className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--cyan)] hover:underline">
                {publicView && !path.startsWith('learn-') ? t('Open workspace', 'Paneli aç') : t('Open section', 'Bölməni aç')} <ArrowRight size={15} />
              </a>
            </Card>
          ))}
        </div>
      </div>
    );
  }

  const selected = lessons[page] ?? lessons.crypto;

  return (
    <div className="grid gap-5">
      <div className="ox-glass rounded-2xl p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-2.5 text-sm font-semibold">
          <CheckCircle2 size={18} className="text-[var(--emerald)]" />
          <span>{t('Interactive Curriculum Progress', 'İnteraktiv Tədris İrəliləyişi')}</span>
        </div>
        <div className="flex items-center gap-3 flex-1 max-w-sm">
          <div className="h-2.5 flex-1 rounded-full bg-[var(--surface-2)] border border-[var(--border)] overflow-hidden">
            <div className="h-full bg-[var(--accent)] transition-all duration-300" style={{ width: `${progressPct}%` }} />
          </div>
          <span className="font-mono text-xs font-semibold text-[var(--cyan)]">{checks.length}/{allStepCount}</span>
        </div>
      </div>

      {selected.map(chapter => (
        <Card key={chapter.id} title={t(...chapter.title)} subtitle={t(...chapter.summary)} action={<BookOpen size={18} className="text-[var(--violet)]" />}>
          {chapter.diagram && <VisualDiagram type={chapter.diagram} t={t} />}
          <ol className="grid gap-3 mt-3">
            {chapter.steps.map((step, j) => {
              const key = `${chapter.id}:${j}`;
              const done = checks.includes(key);
              return (
                <li
                  key={key}
                  className={`rounded-xl border p-3.5 transition-colors flex items-start gap-3 ${
                    done ? 'bg-[var(--emerald)]/[0.06] border-[var(--emerald)]/30' : 'bg-[var(--surface-2)] border-[var(--border)]'
                  }`}
                >
                  <div className="pt-0.5">
                    <CustomCheckbox checked={done} onChange={() => toggleCheck(key)} ariaLabel={t('Mark complete', 'Tamamlandı kimi qeyd et')} />
                  </div>
                  <span className={`text-sm leading-relaxed ${done ? 'text-[var(--text)]' : 'text-[var(--muted)]'}`}>{t(...step)}</span>
                </li>
              );
            })}
          </ol>
          {chapter.source && (
            <a href={chapter.source} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--cyan)] hover:underline mt-4">
              {t('Official Binance guide', 'Rəsmi Binance təlimatı')} ↗
            </a>
          )}
        </Card>
      ))}

      {(page === 'risk' || page === 'trading') && <Simulator t={t} />}
    </div>
  );
}
