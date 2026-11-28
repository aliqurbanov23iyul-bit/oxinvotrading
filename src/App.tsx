import { useEffect, useState } from 'react';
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
import { apiFetch } from './lib/api';

const sections: NavSection[] = ['dashboard', 'telegram', 'market', 'ai', 'signals', 'paper', 'logs', 'settings'];

function getSection(): NavSection {
  return sections.find((item) => location.pathname === `/${item}`) ?? 'dashboard';
}

interface AuthState {
  loading: boolean;
  offline: boolean;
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
  const [auth, setAuth] = useState<AuthState>({
    loading: true,
    offline: false,
    authenticated: false,
    username: '',
  });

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

  const refreshAuthStatus = async () => {
    try {
      const res = await apiFetch<{
        authenticated: boolean;
        username: string | null;
      }>('/api/auth/status');
      setAuth({
        loading: false,
        offline: false,
        authenticated: res.authenticated,
        username: res.username || '',
      });
    } catch {
      setAuth({ loading: false, offline: true, authenticated: false, username: '' });
    }
  };

  useEffect(() => {
    refreshAuthStatus();
    const onUnauth = () => {
      setAuth((prev) => ({ ...prev, authenticated: false, username: '' }));
    };
    const onPopState = () => setSection(getSection());
    const interval = window.setInterval(refreshAuthStatus, 20_000);
    window.addEventListener('oxinvo:unauthorized', onUnauth);
    window.addEventListener('popstate', onPopState);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener('oxinvo:unauthorized', onUnauth);
      window.removeEventListener('popstate', onPopState);
    };
  }, []);

  const handleLogout = async () => {
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
    } catch {
      setAuth({ loading: false, offline: true, authenticated: false, username: '' });
      return;
    }
    setAuth((prev) => ({ ...prev, authenticated: false, username: '' }));
  };

  return (
    <ToastProvider>
      {auth.loading ? (
        <div className="min-h-screen bg-[#F4F6F9] dark:bg-[#0B1120] flex items-center justify-center text-sm text-slate-500">
          OXINVO yüklənir...
        </div>
      ) : !auth.authenticated ? (
        <LoginScreen
          offline={auth.offline}
          onRetry={refreshAuthStatus}
          darkMode={darkMode}
          onToggleTheme={() => setDarkMode((d) => !d)}
          onAuthenticated={(username) =>
            setAuth({ loading: false, offline: false, authenticated: true, username })
          }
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
