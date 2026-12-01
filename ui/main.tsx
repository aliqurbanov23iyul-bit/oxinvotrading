import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { api, ApiError, clearSessionAuth } from './shared';
import type { Translate } from './market-utils';
import { Pages } from './pages';
import { AIHub } from './hub';
import { Academy } from './academy';
import { LiveDesk, MarketDetail } from './market-desk';
import { LandingPage } from './components/landing';
import { LoginPage } from './components/login';
import { allNavItems, CommandShell, navGroups } from './components/shell';
import './style.css';

const academyRoutes = ['getting-started', 'crypto', 'binance', 'trading', 'risk', 'glossary'];
const hubRoutes = ['council', 'ai-chat', 'ai-management', 'system'];

function readRoute() {
  const [rawPage, query] = location.hash.slice(1).split('?');
  const symbol = new URLSearchParams(query).get('symbol') ?? '';
  return {
    page: rawPage === 'performance' ? 'portfolio' : rawPage,
    pair: /^[A-Z0-9]{2,16}USDT$/.test(symbol) ? symbol : 'BTCUSDT'
  };
}

function App() {
  const [route, setRoute] = useState(readRoute);
  const [session, setSession] = useState<any>(null);
  const [online, setOnline] = useState<boolean | null>(null);
  const [settings, setSettings] = useState<any>(null);
  const [lang, setLang] = useState<'az' | 'en'>(() => (localStorage.getItem('ox-lang') === 'en' ? 'en' : 'az'));
  const [theme, setTheme] = useState<'dark' | 'light'>(() => (localStorage.getItem('ox-theme') === 'light' ? 'light' : 'dark'));
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  const [toast, setToast] = useState('');

  const t: Translate = (en, az) => (lang === 'az' ? az : en);

  useEffect(() => {
    const check = () => {
      void fetch('/api/health', { cache: 'no-store', signal: AbortSignal.timeout(4400) })
        .then(async r => setOnline(r.ok && (await r.json()).status === 'online'))
        .catch(() => setOnline(false));
    };
    check();
    const timer = setInterval(check, 6000);
    const onHash = () => {
      setRoute(readRoute());
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', onHash);
    return () => {
      clearInterval(timer);
      window.removeEventListener('hashchange', onHash);
    };
  }, []);

  useEffect(() => {
    if (online === true) {
      void api('/auth/status')
        .then(setSession)
        .catch(e => setError((e as Error).message));
    }
  }, [online]);

  useEffect(() => {
    if (session?.authenticated) {
      void api('/settings')
        .then(savePrefs)
        .catch(e => setToast((e as Error).message));
    }
  }, [session?.authenticated]);

  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(''), 4300);
    return () => clearTimeout(id);
  }, [toast]);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.documentElement.lang = lang;
    localStorage.setItem('ox-theme', theme);
    localStorage.setItem('ox-lang', lang);
  }, [lang, theme]);

  function savePrefs(next: any) {
    setSettings(next);
    if (next?.language === 'en' || next?.language === 'az') setLang(next.language);
    if (next?.theme === 'light' || next?.theme === 'dark') setTheme(next.theme);
  }

  function expire() {
    clearSessionAuth();
    setSession({ authenticated: false, configured: session?.configured ?? true });
    setSettings(null);
  }

  async function preferences(key: 'theme' | 'language') {
    const val = key === 'theme' ? (theme === 'dark' ? 'light' : 'dark') : lang === 'az' ? 'en' : 'az';
    if (!settings) {
      if (key === 'theme') setTheme(val as 'dark' | 'light');
      else setLang(val as 'az' | 'en');
      return;
    }
    try {
      savePrefs(await api('/settings', 'PUT', { ...settings, [key]: val }));
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) expire();
      else setToast((e as Error).message);
    }
  }

  async function login(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fields = new FormData(e.currentTarget);
    const username = String(fields.get('username') ?? '').trim();
    const password = String(fields.get('password') ?? '');
    if (!username || !password) {
      setError(t('Please enter both username and password.', 'Zəhmət olmasa istifadəçi adı və şifrəni daxil edin.'));
      return;
    }
    setPending(true);
    setError('');
    try {
      await api('/auth/login', 'POST', { username, password, rememberMe: false });
      const nextSession = await api('/auth/status');
      if (!nextSession.authenticated) throw new Error(t('Administrator session could not be verified.', 'Administrator sessiyası təsdiqlənmədi.'));
      setSession(nextSession);
      if (route.page === 'signin') location.hash = 'dashboard';
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setPending(false);
    }
  }

  const publicAcademy = route.page === 'academy' || route.page.startsWith('learn-');
  const privatePage = allNavItems.find(([id]) => id === route.page);
  const authenticated = Boolean(session?.authenticated);
  const showLogin = route.page === 'signin' || Boolean(privatePage && !authenticated);

  if (showLogin) {
    return (
      <LoginPage
        lang={lang}
        theme={theme}
        online={online}
        configured={session?.configured}
        pending={pending}
        error={error}
        onSubmit={login}
        onToggleTheme={() => void preferences('theme')}
        onToggleLang={() => void preferences('language')}
        t={t}
      />
    );
  }

  if (!privatePage) {
    const learnSection = academyRoutes.includes(route.page.slice(6)) ? route.page.slice(6) : 'getting-started';
    return (
      <LandingPage
        lang={lang}
        theme={theme}
        online={online}
        authenticated={authenticated}
        publicAcademy={publicAcademy}
        learnSection={learnSection}
        academyTabs={allNavItems.filter(([id]) => academyRoutes.includes(id)).map(([id, en, az]) => [id, en, az])}
        onToggleTheme={() => void preferences('theme')}
        onToggleLang={() => void preferences('language')}
        t={t}
        academyContent={<Academy page={learnSection} t={t} publicView />}
      />
    );
  }

  const page = privatePage[0];
  const activeNav = allNavItems.find(([id]) => id === page) ?? allNavItems[0];
  const group = navGroups.find(item => item[2].some(entry => entry[0] === page)) ?? navGroups[0];
  const title = t(activeNav[1], activeNav[2]);
  const groupLabel = t(group[0], group[1]);

  return (
    <CommandShell
      page={page}
      title={title}
      groupLabel={groupLabel}
      lang={lang}
      theme={theme}
      online={online}
      onPreference={key => void preferences(key)}
      onLogout={async () => {
        try {
          await api('/auth/logout', 'POST');
          expire();
          location.hash = '';
        } catch (e) {
          setToast((e as Error).message);
        }
      }}
      t={t}
      toast={toast}
      onDismissToast={() => setToast('')}
    >
      {academyRoutes.includes(page) ? (
        <Academy page={page} t={t} />
      ) : page === 'live' || page === 'watchlist' ? (
        <LiveDesk watch={page === 'watchlist'} t={t} expire={expire} />
      ) : page === 'market' ? (
        <MarketDetail initial={route.pair} t={t} expire={expire} />
      ) : hubRoutes.includes(page) ? (
        <AIHub page={page} expire={expire} t={t} />
      ) : (
        <Pages page={page} t={t} settings={settings} online={online} savePrefs={savePrefs} toast={setToast} expire={expire} />
      )}
    </CommandShell>
  );
}

createRoot(document.getElementById('root')!).render(<App />);
