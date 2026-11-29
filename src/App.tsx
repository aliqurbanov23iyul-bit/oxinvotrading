import { useCallback, useEffect, useRef, useState } from 'react';
import { ToastProvider } from './components/ToastProvider';
import { LoginScreen } from './components/LoginScreen';
import { LayoutShell, type NavSection } from './components/LayoutShell';
import { DashboardView } from './views/DashboardView';
import { TelegramView } from './views/TelegramView';
import { MarketAnalysisView } from './views/MarketAnalysisView';
import { AIEngineView } from './views/AIEngineView';
import { SignalsView } from './views/SignalsView';
import { PaperTradingView } from './views/PaperTradingView';
import { SystemLogsView } from './views/SystemLogsView';
import { SettingsView } from './views/SettingsView';
import { apiFetch, checkBackendHealth } from './lib/api';

const sections: NavSection[] = ['dashboard', 'telegram', 'market', 'ai', 'signals', 'paper', 'logs', 'settings'];

function getSection(): NavSection {
  return sections.find((item) => location.pathname === `/${item}`) ?? 'dashboard';
}

interface AuthState {
  authenticated: boolean;
  username: string;
}

export default function App() {
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem('oxinvo_theme') === 'dark';
    } catch {
      return false;
    }
  });
  const [section, setSection] = useState<NavSection>(getSection);
  const [backendOnline, setBackendOnline] = useState<boolean | null>(null);
  const [auth, setAuth] = useState<AuthState>({
    authenticated: false,
    username: '',
  });
  const checkId = useRef(0);
  const authVersion = useRef(0);

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem('oxinvo_theme', darkMode ? 'dark' : 'light');
    } catch {
      // ignore storage errors
    }
  }, [darkMode]);

  const refreshStatus = useCallback(() => {
    const id = ++checkId.current;
    const version = authVersion.current;
    void checkBackendHealth().then((online) => {
      if (id === checkId.current) setBackendOnline(online);
    });
    void apiFetch<{ authenticated: boolean; username: string | null }>('/api/auth/status')
      .then((session) => {
        if (id !== checkId.current || version !== authVersion.current) return;
        setAuth(session?.authenticated === true && typeof session.username === 'string'
          ? { authenticated: true, username: session.username }
          : { authenticated: false, username: '' });
      })
      .catch(() => {
        // Session lookup does not determine backend availability.
      });
  }, []);

  useEffect(() => {
    refreshStatus();
    const onUnauth = () => {
      authVersion.current++;
      setAuth((prev) => ({ ...prev, authenticated: false, username: '' }));
    };
    const onPopState = () => setSection(getSection());
    const interval = window.setInterval(refreshStatus, 20_000);
    window.addEventListener('oxinvo:unauthorized', onUnauth);
    window.addEventListener('popstate', onPopState);
    return () => {
      checkId.current++;
      window.clearInterval(interval);
      window.removeEventListener('oxinvo:unauthorized', onUnauth);
      window.removeEventListener('popstate', onPopState);
    };
  }, [refreshStatus]);

  const handleLogout = async () => {
    authVersion.current++;
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
    } catch {
      void checkBackendHealth().then(setBackendOnline);
    }
    authVersion.current++;
    setAuth((prev) => ({ ...prev, authenticated: false, username: '' }));
  };

  return (
    <ToastProvider>
      {backendOnline === null ? (
        <div className="min-h-screen bg-[#F4F6F9] dark:bg-[#0B1120] flex items-center justify-center text-sm text-slate-500">
          OXINVO yüklənir...
        </div>
      ) : !auth.authenticated || !backendOnline ? (
        <LoginScreen
          offline={!backendOnline}
          onRetry={refreshStatus}
          darkMode={darkMode}
          onToggleTheme={() => setDarkMode((d) => !d)}
          onAuthenticated={(username) => {
            authVersion.current++;
            setAuth({ authenticated: true, username });
          }}
        />
      ) : (
        <LayoutShell
          activeSection={section}
          onSelectSection={(next) => {
            if (next === section) return;
            history.pushState({}, '', next === 'dashboard' ? '/' : `/${next}`);
            setSection(next);
          }}
          username={auth.username}
          darkMode={darkMode}
          onToggleTheme={() => setDarkMode((d) => !d)}
          onLogout={handleLogout}
        >
          {section === 'dashboard' && <DashboardView />}
          {section === 'telegram' && <TelegramView />}
          {section === 'market' && <MarketAnalysisView />}
          {section === 'ai' && <AIEngineView />}
          {section === 'signals' && <SignalsView />}
          {section === 'paper' && <PaperTradingView />}
          {section === 'logs' && <SystemLogsView />}
          {section === 'settings' && <SettingsView />}
        </LayoutShell>
      )}
    </ToastProvider>
  );
}
