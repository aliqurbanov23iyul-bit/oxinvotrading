import { api } from '../shared';
import { usePairs } from '../market-desk';
import React, { useEffect, useMemo, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import {
  Activity,
  Aperture,
  Bell,
  BookOpen,
  CandlestickChart,
  ChartNoAxesCombined,
  ChevronDown,
  CircleHelp,
  Command,
  Cpu,
  Database,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageCircle,
  Moon,
  Newspaper,
  PanelLeftClose,
  PanelLeftOpen,
  Radio,
  Search,
  Send,
  Settings,
  ShieldCheck,
  Sparkles,
  Star,
  Sun,
  Wallet,
  X
} from 'lucide-react';
import { displayName, filterCommandItems, type CommandItem, type Translate } from '../market-utils';
import { InteractiveGridBg, ScrollProgressBar } from './effects';

export const navGroups = [
  [
    'Overview',
    'İcmal',
    [
      ['dashboard', 'Dashboard', 'İdarəetmə paneli', LayoutDashboard],
      ['getting-started', 'Getting Started', 'İlk addımlar', CircleHelp]
    ]
  ],
  [
    'Market',
    'Bazar',
    [
      ['live', 'Live Market', 'Canlı bazar', Activity],
      ['market', 'Market Analysis', 'Bazar analizi', CandlestickChart],
      ['scanner', 'Market Scanner', 'Bazar skaneri', Radio],
      ['watchlist', 'Watchlist', 'İzləmə siyahısı', Star]
    ]
  ],
  [
    'Intelligence',
    'Analitika',
    [
      ['analysis', 'AI Analysis', 'AI analizi', Sparkles],
      ['council', 'AI Council', 'AI şurası', Cpu],
      ['ai-chat', 'AI Chat', 'AI söhbəti', MessageCircle],
      ['signals', 'Trading Signals', 'Ticarət siqnalları', ChartNoAxesCombined],
      ['news', 'Crypto News', 'Kripto xəbərləri', Newspaper]
    ]
  ],
  [
    'Trading',
    'Ticarət',
    [
      ['paper', 'Paper Trading', 'Virtual ticarət', Wallet],
      ['portfolio', 'Portfolio', 'Portfel', ChartNoAxesCombined],
      ['history', 'Trading History', 'Ticarət tarixçəsi', History],
      ['backtest', 'Backtesting', 'Tarixi sınaq', History]
    ]
  ],
  [
    'Academy',
    'Akademiya',
    [
      ['crypto', 'What is crypto?', 'Kriptovalyuta nədir?', BookOpen],
      ['binance', 'Binance Guide', 'Binance bələdçisi', BookOpen],
      ['trading', 'Learn to Trade', 'Ticarəti öyrən', CandlestickChart],
      ['risk', 'Risk Management', 'Risk idarəetməsi', ShieldCheck],
      ['glossary', 'Glossary', 'Terminlər lüğəti', BookOpen]
    ]
  ],
  [
    'Management',
    'İdarəetmə',
    [
      ['ai-management', 'AI Management', 'AI idarəetməsi', Cpu],
      ['telegram', 'Telegram Bot', 'Telegram botu', Send],
      ['system', 'System Control', 'Sistem idarəetməsi', Database],
      ['logs', 'Logs', 'Sistem jurnalı', History],
      ['settings', 'Settings', 'Ayarlar', Settings]
    ]
  ]
] as const;

export const allNavItems = navGroups.flatMap(g => [...g[2]]);

function FlagIcon({ lang }: { lang: 'az' | 'en' }) {
  if (lang === 'az') {
    return (
      <svg viewBox="0 0 24 24" className="w-4 h-4 rounded-full shrink-0 border border-white/20" aria-hidden="true">
        <rect width="24" height="8" y="0" fill="#00B5E2" />
        <rect width="24" height="8" y="8" fill="#EF3340" />
        <rect width="24" height="8" y="16" fill="#509E2F" />
        <circle cx="11.5" cy="12" r="2.2" fill="#FFF" />
        <circle cx="12.2" cy="12" r="1.7" fill="#EF3340" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" className="w-4 h-4 rounded-full shrink-0 border border-white/20" aria-hidden="true">
      <rect width="24" height="24" fill="#012169" />
      <path d="M0 0L24 24M24 0L0 24" stroke="#FFF" strokeWidth="3.5" />
      <path d="M12 0V24M0 12H24" stroke="#FFF" strokeWidth="5.5" />
      <path d="M12 0V24M0 12H24" stroke="#C8102E" strokeWidth="3" />
    </svg>
  );
}

export function CommandShell({
  page,
  title,
  groupLabel,
  lang,
  theme,
  online,
  onPreference,
  onLogout,
  t,
  toast,
  onDismissToast,
  children
}: {
  page: string;
  title: string;
  groupLabel: string;
  lang: 'az' | 'en';
  theme: 'dark' | 'light';
  online: boolean | null;
  onPreference: (key: 'theme' | 'language') => void;
  onLogout: () => Promise<void>;
  t: Translate;
  toast: string;
  onDismissToast: () => void;
  children: React.ReactNode;
}) {
  const reduce = useReducedMotion();
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem('ox-sidebar-collapsed') === '1');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [paletteQuery, setPaletteQuery] = useState('');
  const [langMenuOpen, setLangMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [tourOpen, setTourOpen] = useState(false);

  const toggleCollapse = () => {
    setCollapsed(v => {
      const next = !v;
      localStorage.setItem('ox-sidebar-collapsed', next ? '1' : '0');
      return next;
    });
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen(v => !v);
        setPaletteQuery('');
      } else if (e.key === 'Escape') {
        setPaletteOpen(false);
        setDrawerOpen(false);
        setLangMenuOpen(false);
        setNotifOpen(false);
        setTourOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const pairs = usePairs();
  const [alerts,setAlerts]=useState<{id?:number;event:string;status:string}[]>([]);
  useEffect(()=>{if(!notifOpen)return;let active=true;setAlerts([]);api('/telegram').then(data=>{if(active)setAlerts(data.notifications??[]);}).catch(()=>{});return()=>{active=false;};},[notifOpen]);

  const commandItems = useMemo<CommandItem[]>(() => {
    const routeItems: CommandItem[] = allNavItems.map(([id, enLabel, azLabel]) => ({
      id: `route-${id}`,
      label: t(enLabel, azLabel),
      category: t('Workspace', 'İş Sahəsi'),
      keywords: `${id} ${enLabel} ${azLabel}`,
      hash: `#${id}`
    }));
    const marketItems: CommandItem[] = pairs.map(sym => ({
      id: `pair-${sym}`,
      label: `${sym.replace('USDT', '')} / USDT · ${displayName(sym)}`,
      category: t('Binance Market', 'Binance Bazarı'),
      keywords: `${sym} ${displayName(sym)} chart analyze`,
      hash: `#market?symbol=${sym}`
    }));
    return [...routeItems, ...marketItems];
  }, [t,pairs]);

  const filteredCommands = useMemo(() => filterCommandItems(commandItems, paletteQuery, 14), [commandItems, paletteQuery]);

  const renderSidebarNav = (mobile = false) => (
    <nav className="flex-1 overflow-y-auto px-2.5 py-3 grid gap-4" aria-label={t('Main navigation', 'Əsas naviqasiya')}>
      {navGroups.map(([enGroup, azGroup, entries]) => (
        <div key={enGroup} className="grid gap-1">
          {(!collapsed || mobile) && (
            <div className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--muted)]">
              {t(enGroup, azGroup)}
            </div>
          )}
          {entries.map(entry => {
            const [id, enLabel, azLabel, Icon] = entry;
            const active = page === id;
            const label = t(enLabel, azLabel);
            return (
              <a
                key={id}
                href={`#${id}`}
                title={collapsed && !mobile ? label : undefined}
                aria-current={active ? 'page' : undefined}
                onClick={() => setDrawerOpen(false)}
                className={`relative flex items-center gap-3 px-3 py-2 rounded-xl text-[13px] font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[var(--accent-soft)] text-[var(--text)]'
                    : 'text-[var(--muted)] hover:text-[var(--text)] hover:bg-[var(--surface-2)]'
                }`}
              >
                <Icon size={16} className={`shrink-0 ${active ? 'text-[var(--accent-ink)]' : ''}`} />
                {(!collapsed || mobile) && <span className="truncate">{label}</span>}
              </a>
            );
          })}
        </div>
      ))}
    </nav>
  );

  return (
    <div className="relative min-h-screen bg-[var(--bg)] text-[var(--text)] flex">
      <InteractiveGridBg calm />
      <ScrollProgressBar />

      {/* Desktop Collapsible Sidebar */}
      <aside
        className={`hidden lg:flex flex-col sticky top-0 h-screen z-20 border-r border-[var(--border)] bg-[var(--navy)] transition-all duration-200 ${
          collapsed ? 'w-[72px]' : 'w-[252px]'
        }`}
      >
        <div className="h-16 px-3.5 border-b border-[var(--border)] flex items-center justify-between gap-2 shrink-0">
          <a href="#dashboard" className="flex items-center gap-2.5 min-w-0">
            <span className="w-8 h-8 rounded-lg bg-[var(--accent)] text-white grid place-items-center shrink-0">
              <Aperture size={18} />
            </span>
            {!collapsed && <strong className="font-display text-base font-bold tracking-tight truncate">OXINVO</strong>}
          </a>
          <button
            type="button"
            onClick={toggleCollapse}
            aria-label={collapsed ? t('Expand sidebar', 'Menyunu genişləndir') : t('Collapse sidebar', 'Menyunu yığ')}
            className="p-2 rounded-lg text-[var(--muted)] hover:text-[var(--text)] hover:bg-[var(--surface-2)] transition-colors cursor-pointer"
          >
            {collapsed ? <PanelLeftOpen size={17} /> : <PanelLeftClose size={17} />}
          </button>
        </div>

        {renderSidebarNav(false)}

        <div className="p-3 border-t border-[var(--border)] shrink-0">
            <button
              type="button"
              onClick={() => void onLogout()}
              className="w-full flex items-center justify-center gap-2.5 px-3 py-2.5 rounded-xl border border-[var(--border)] text-[var(--muted)] hover:text-[var(--crimson)] hover:border-[var(--crimson)]/40 text-xs font-semibold transition-colors cursor-pointer"
            >
              <LogOut size={16} />
              {!collapsed && <span>{t('Sign out', 'Çıxış')}</span>}
            </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <button
            type="button"
            aria-label={t('Close navigation', 'Menyunu bağla')}
            onClick={() => setDrawerOpen(false)}
            className="fixed inset-0 bg-black/60 backdrop-blur-sm"
          />
          <aside className="relative z-10 w-[276px] max-w-[85vw] h-full bg-[var(--navy)] border-r border-[var(--border)] flex flex-col">
            <div className="h-16 px-4 border-b border-[var(--border)] flex items-center justify-between">
              <a href="#dashboard" className="flex items-center gap-2.5" onClick={() => setDrawerOpen(false)}>
                <span className="w-8 h-8 rounded-lg bg-[var(--accent)] text-white grid place-items-center">
                  <Aperture size={18} />
                </span>
                <strong className="font-display font-bold">OXINVO</strong>
              </a>
              <button
                type="button"
                aria-label={t('Close navigation', 'Menyunu bağla')}
                onClick={() => setDrawerOpen(false)}
                className="p-2 rounded-lg text-[var(--muted)] hover:text-[var(--text)]"
              >
                <X size={20} />
              </button>
            </div>
            {renderSidebarNav(true)}
            <div className="p-3 border-t border-[var(--border)]">
              <button
                type="button"
                onClick={() => {
                  setDrawerOpen(false);
                  void onLogout();
                }}
                className="w-full flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl border border-[var(--border)] text-xs font-semibold"
              >
                <LogOut size={15} /> {t('Sign out', 'Çıxış')}
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Workspace Column */}
      <div className="relative z-10 flex-1 min-w-0 flex flex-col pb-20 lg:pb-6">
        {/* Sticky Top Header */}
        <header className="sticky top-0 z-30 h-16 px-4 sm:px-6 border-b border-[var(--border)] bg-[var(--bg)]/92 backdrop-blur-md flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              aria-label={t('Open navigation', 'Menyunu aç')}
              aria-expanded={drawerOpen}
              onClick={() => setDrawerOpen(true)}
              className="lg:hidden p-2 rounded-xl border border-[var(--border)] text-[var(--text)]"
            >
              <Menu size={18} />
            </button>

            <div className="hidden sm:flex items-center gap-2 text-xs text-[var(--muted)] min-w-0">
              <span className="truncate">{groupLabel}</span>
              <span>/</span>
              <strong className="text-[var(--text)] font-semibold truncate">{title}</strong>
            </div>

            <button
              type="button"
              onClick={() => {
                setPaletteOpen(true);
                setPaletteQuery('');
              }}
              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface-solid)] hover:border-[var(--border-strong)] text-xs text-[var(--muted)] transition-colors cursor-pointer"
            >
              <Search size={14} />
              <span className="hidden md:inline">{t('Search pages or coins…', 'Səhifə və ya koin axtar…')}</span>
              <kbd className="hidden sm:inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-[var(--surface-2)] font-mono text-[10px]">
                <Command size={10} />K
              </kbd>
            </button>
          </div>

          <div className="flex items-center gap-2">
            {/* System Connection Indicator */}
            <span
              role="status"
              className={`hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-mono font-medium whitespace-nowrap ${
                online
                  ? 'border-[var(--emerald)]/30 bg-[var(--emerald)]/10 text-[var(--emerald)]'
                  : 'border-[var(--crimson)]/35 bg-[var(--crimson)]/10 text-[var(--crimson)]'
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  online ? 'bg-[var(--emerald)]' : 'bg-[var(--crimson)]'
                }`}
              />
              {online === null ? t('Checking', 'Yoxlanır') : online ? t('Online', 'Onlayn') : 'OFFLINE'}
            </span>

            {/* Notification Popover */}
            <div className="relative">
              <button
                type="button"
                aria-label={t('Notifications', 'Bildirişlər')}
                onClick={() => setNotifOpen(v => !v)}
                className="p-2 rounded-xl border border-[var(--border)] bg-[var(--surface-solid)] hover:border-[var(--border-strong)] text-[var(--muted)] hover:text-[var(--text)] transition-colors cursor-pointer"
              >
                <Bell size={16} />
              </button>
              {notifOpen && (
                <div className="absolute right-0 mt-2 w-72 rounded-xl border border-[var(--border-strong)] bg-[var(--surface-solid)] p-3.5 shadow-xl z-40 grid gap-2">
                  <div className="text-xs font-semibold uppercase tracking-wider text-[var(--muted)]">
                    {t('Workspace Alerts', 'Mərkəz Bildirişləri')}
                  </div>
                  <p className="text-xs text-[var(--text)] leading-relaxed">
                    {alerts.map(item => <span className="block py-1" key={item.id ?? item.event}>{item.event} · {item.status}</span>)}
                    {alerts.length === 0 && t("No recent alerts", "Son bildiriş yoxdur")}
                  </p>
                </div>
              )}
            </div>

            {/* Language Selector */}
            <div className="relative">
              <button
                type="button"
                aria-label={t('Change language', 'Dili dəyiş')}
                onClick={() => setLangMenuOpen(v => !v)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface-solid)] hover:border-[var(--border-strong)] text-xs font-semibold cursor-pointer"
              >
                <FlagIcon lang={lang} />
                <span className="uppercase">{lang}</span>
                <ChevronDown size={13} className="text-[var(--muted)]" />
              </button>
              {langMenuOpen && (
                <div className="absolute right-0 mt-2 w-40 rounded-xl border border-[var(--border-strong)] bg-[var(--surface-solid)] p-1.5 shadow-xl z-40 grid gap-1">
                  {(['az', 'en'] as const).map(code => (
                    <button
                      key={code}
                      type="button"
                      onClick={() => {
                        if (lang !== code) onPreference('language');
                        setLangMenuOpen(false);
                      }}
                      className={`flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-medium text-left cursor-pointer ${
                        lang === code ? 'bg-[var(--accent-soft)] text-[var(--text)]' : 'hover:bg-[var(--surface-2)] text-[var(--muted)]'
                      }`}
                    >
                      <FlagIcon lang={code} />
                      <span>{code === 'az' ? 'Azərbaycanca' : 'English'}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Theme Switch */}
            <button
              type="button"
              onClick={() => onPreference('theme')}
              aria-label={t('Change theme', 'Mövzunu dəyiş')}
              className="p-2 rounded-xl border border-[var(--border)] bg-[var(--surface-solid)] hover:border-[var(--border-strong)] text-[var(--muted)] hover:text-[var(--text)] transition-colors cursor-pointer"
            >
              {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
            </button>

            {/* Guided Tour Trigger */}
            <button
              type="button"
              onClick={() => setTourOpen(true)}
              aria-label={t('Workspace guide', 'Panel bələdçisi')}
              className="p-2 rounded-xl border border-[var(--border)] bg-[var(--surface-solid)] hover:border-[var(--border-strong)] text-[var(--muted)] hover:text-[var(--text)] transition-colors cursor-pointer"
            >
              <CircleHelp size={16} />
            </button>
          </div>
        </header>


        {/* Main Content */}
        <main className="flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-6 py-6">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
            <h1 className="text-2xl sm:text-3xl font-bold font-display tracking-tight">{title}</h1>
            {page === 'dashboard' && (
              <a href="#getting-started" className="text-xs font-semibold text-[var(--accent-ink)] hover:underline">
                {t('Getting Started', 'İlk addımlar')} ↗
              </a>
            )}
          </div>

          <motion.div
            key={page}
            initial={reduce ? false : { opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.14 }}
          >
            {children}
          </motion.div>
        </main>
      </div>

      {/* Compact Mobile Bottom Navigation Bar */}
      <nav
        aria-label={t('Mobile quick navigation', 'Mobil sürətli naviqasiya')}
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 h-14 bg-[var(--navy)]/95 backdrop-blur-md border-t border-[var(--border)] flex items-center justify-around px-2"
      >
        {(
          [
            ['dashboard', t('Home', 'Panel'), LayoutDashboard],
            ['live', t('Markets', 'Bazar'), Activity],
            ['council', t('Council', 'Şura'), Cpu],
            ['paper', t('Paper', 'Virtual'), Wallet]
          ] as const
        ).map(([id, label, Icon]) => {
          const active = page === id;
          return (
            <a
              key={id}
              href={`#${id}`}
              className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium px-2 py-1 rounded-lg ${
                active ? 'text-[var(--accent-ink)]' : 'text-[var(--muted)]'
              }`}
            >
              <Icon size={17} />
              <span>{label}</span>
            </a>
          );
        })}
        <button
          type="button"
          onClick={() => setDrawerOpen(true)}
          className="flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium text-[var(--muted)] px-2 py-1"
        >
          <Menu size={17} />
          <span>{t('More', 'Menyu')}</span>
        </button>
      </nav>

      {/* Ctrl+K Command Palette Modal */}
      {paletteOpen && (
        <div className="fixed inset-0 z-50 grid place-items-start justify-items-center bg-black/60 backdrop-blur-sm p-4 pt-16 sm:pt-24">
          <div className="fixed inset-0" onClick={() => setPaletteOpen(false)} />
          <div
            role="dialog"
            aria-modal="true"
            aria-label={t('Command Palette', 'Əmr Palitrası')}
            className="relative z-10 w-full max-w-xl rounded-2xl border border-[var(--border-strong)] bg-[var(--surface-solid)] shadow-2xl overflow-hidden"
          >
            <div className="flex items-center gap-3 px-4 py-3 border-b border-[var(--border)]">
              <Search size={17} className="text-[var(--accent-ink)] shrink-0" />
              <input
                autoFocus
                value={paletteQuery}
                onChange={e => setPaletteQuery(e.target.value)}
                placeholder={t('Jump to any page or Binance USDT pair…', 'İstənilən səhifəyə və ya Binance USDT cütünə keç…')}
                className="w-full bg-transparent text-sm text-[var(--text)] focus:outline-none"
              />
              <button type="button" onClick={() => setPaletteOpen(false)} className="text-xs font-mono text-[var(--muted)] px-1.5 py-0.5 rounded border border-[var(--border)]">
                ESC
              </button>
            </div>
            <div className="max-h-80 overflow-y-auto p-2 grid gap-1">
              {filteredCommands.map(item => (
                <a
                  key={item.id}
                  href={item.hash}
                  onClick={() => setPaletteOpen(false)}
                  className="flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl hover:bg-[var(--accent-soft)] transition-colors text-sm"
                >
                  <span className="font-medium text-[var(--text)]">{item.label}</span>
                  <span className="text-[11px] font-mono text-[var(--muted)]">{item.category}</span>
                </a>
              ))}
              {!filteredCommands.length && (
                <p className="p-6 text-center text-sm text-[var(--muted)]">{t('No matching destinations.', 'Uyğun bölmə tapılmadı.')}</p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* User-Triggered Guided Tour Modal */}
      {tourOpen && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/60 backdrop-blur-sm p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-label={t('OXINVO Quick Tour', 'OXINVO Sürətli Bələdçi')}
            className="ox-glass rounded-2xl p-6 max-w-lg w-full border border-[var(--border-strong)] shadow-2xl grid gap-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold font-display">{t('OXINVO Workspace Guide', 'OXINVO İş Sahəsi Bələdçisi')}</h2>
              <button type="button" onClick={() => setTourOpen(false)} className="p-1.5 rounded-lg text-[var(--muted)] hover:text-[var(--text)]">
                <X size={18} />
              </button>
            </div>
            <ul className="grid gap-3 text-sm text-[var(--muted)]">
              <li className="rounded-xl bg-[var(--surface-2)] border border-[var(--border)] p-3">
                <strong className="text-[var(--accent-ink)] block mb-0.5">Ctrl+K / Cmd+K</strong>
                {t('Open the Command Palette anytime to jump across 25 pages and 39+ Binance pairs.', 'İstənilən vaxt 25 səhifə və 39+ Binance cütü arasında sürətli keçid üçün Əmr Palitrasını aç.')}
              </li>
              <li className="rounded-xl bg-[var(--surface-2)] border border-[var(--border)] p-3">
                <strong className="text-[var(--accent-ink)] block mb-0.5">{t('8-Agent AI Council', '8-Agentli AI Şurası')}</strong>
                {t('Inspect individual Technical, News, Bull, Bear, Critic, and Risk Gate decisions in #council.', '#council bölməsində Texniki, Xəbər, Yüksəliş, Eniş, Tənqidçi və Risk Qapısı qərarlarını yoxla.')}
              </li>
              <li className="rounded-xl bg-[var(--surface-2)] border border-[var(--border)] p-3">
                <strong className="text-[var(--emerald)] block mb-0.5">{t('Crypto Academy & Simulator', 'Kripto Akademiyası və Simulyator')}</strong>
                {t('Study risk management and test R/R ratios before using optional Paper Trading.', 'İstəyə bağlı Virtual Ticarətdən əvvəl risk idarəetməsini və R/R nisbətini öyrən.')}
              </li>
            </ul>
          </div>
        </div>
      )}

      {/* Toast */}
      {toast && (
        <div
          role="status"
          className="fixed bottom-16 lg:bottom-6 right-4 sm:right-6 z-50 flex items-center gap-3 px-4 py-3 rounded-xl border border-[var(--border-strong)] bg-[var(--surface-solid)] shadow-xl text-sm font-medium"
        >
          <span>{toast}</span>
          <button type="button" aria-label={t('Dismiss', 'Bağla')} onClick={onDismissToast} className="text-[var(--muted)] hover:text-[var(--text)]">
            <X size={15} />
          </button>
        </div>
      )}
    </div>
  );
}
