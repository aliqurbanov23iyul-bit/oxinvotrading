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
import { apiFetch, setAuthToken } from './lib/api';

interface AuthState {
  loading: boolean;
  needsSetup: boolean;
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
  const [section, setSection] = useState<NavSection>('dashboard');
  const [auth, setAuth] = useState<AuthState>({
    loading: true,
    needsSetup: false,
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
        needsSetup: boolean;
        authenticated: boolean;
        username: string | null;
      }>('/api/auth/status');
      setAuth({
        loading: false,
        needsSetup: res.needsSetup,
        authenticated: res.authenticated,
        username: res.username || '',
      });
    } catch {
      setAuth({ loading: false, needsSetup: false, authenticated: false, username: '' });
    }
  };

  useEffect(() => {
    refreshAuthStatus();
    const onUnauth = () => {
      setAuth((prev) => ({ ...prev, authenticated: false, username: '' }));
    };
    window.addEventListener('oxinvo:unauthorized', onUnauth);
    return () => window.removeEventListener('oxinvo:unauthorized', onUnauth);
  }, []);

  const handleLogout = async () => {
    await apiFetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
    setAuthToken(null);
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
          needsSetup={auth.needsSetup}
          darkMode={darkMode}
          onToggleTheme={() => setDarkMode((d) => !d)}
          onAuthenticated={(username) =>
            setAuth({ loading: false, needsSetup: false, authenticated: true, username })
          }
        />
      ) : (
        <LayoutShell
          activeSection={section}
          onSelectSection={setSection}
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
