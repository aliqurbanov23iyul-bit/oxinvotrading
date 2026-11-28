import React, { useState } from 'react';
import { Eye, EyeOff, Lock, Moon, Sun, User } from 'lucide-react';
import { OxinvoLogo } from './OxinvoLogo';
import { apiFetch, setAuthToken } from '../lib/api';

interface LoginScreenProps {
  needsSetup: boolean;
  darkMode: boolean;
  onToggleTheme: () => void;
  onAuthenticated: (username: string) => void;
}

const BLUE_DOTS = [
  { top: '12%', left: '14%', delay: '0s', size: 6 },
  { top: '24%', left: '78%', delay: '1.2s', size: 8 },
  { top: '65%', left: '18%', delay: '2.1s', size: 7 },
  { top: '76%', left: '84%', delay: '0.8s', size: 5 },
  { top: '42%', left: '88%', delay: '1.8s', size: 6 },
  { top: '18%', left: '48%', delay: '2.7s', size: 5 },
  { top: '82%', left: '42%', delay: '1.5s', size: 7 },
  { top: '52%', left: '10%', delay: '0.4s', size: 5 },
];

export function LoginScreen({
  needsSetup,
  darkMode,
  onToggleTheme,
  onAuthenticated,
}: LoginScreenProps) {
  const [username, setUsername] = useState(needsSetup ? 'admin' : '');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!username.trim() || !password) {
      setError('İstifadəçi adı və şifrə daxil edilməlidir.');
      return;
    }

    if (needsSetup) {
      if (password.length < 8) {
        setError('Şifrə ən azı 8 simvoldan ibarət olmalıdır.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Şifrələr uyğun gəlmir.');
        return;
      }
    }

    setLoading(true);
    try {
      const endpoint = needsSetup ? '/api/auth/setup' : '/api/auth/login';
      const data = await apiFetch<{ token: string; username: string }>(endpoint, {
        method: 'POST',
        body: JSON.stringify({ username: username.trim(), password, rememberMe }),
      });
      setAuthToken(data.token);
      onAuthenticated(data.username);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Giriş zamanı xəta baş verdi.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative min-h-screen w-full overflow-hidden bg-[#F4F6F9] dark:bg-[#0B1120] flex flex-col items-center justify-center p-4">
      {/* Subtle grid background */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-60 dark:opacity-25"
        style={{
          backgroundImage:
            'linear-gradient(to right, rgba(14, 165, 233, 0.08) 1px, transparent 1px), linear-gradient(to bottom, rgba(14, 165, 233, 0.08) 1px, transparent 1px)',
          backgroundSize: '36px 36px',
        }}
      />

      {/* Subtle animated blue dots */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0">
        {BLUE_DOTS.map((dot, idx) => (
          <span
            key={idx}
            className="login-dot-animate absolute rounded-full bg-sky-400/50 dark:bg-sky-400/40"
            style={{
              top: dot.top,
              left: dot.left,
              width: `${dot.size}px`,
              height: `${dot.size}px`,
              animationDelay: dot.delay,
            }}
          />
        ))}
      </div>

      {/* Theme switch top right */}
      <div className="absolute top-5 right-5 z-10">
        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={darkMode ? 'İşıqlı rejimə keç' : 'Qaranlıq rejimə keç'}
          className="inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 shadow-sm hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
        >
          {darkMode ? <Sun className="w-4 h-4 text-sky-400" /> : <Moon className="w-4 h-4 text-sky-600" />}
          <span>{darkMode ? 'İşıqlı' : 'Qaranlıq'}</span>
        </button>
      </div>

      {/* Auth card */}
      <div className="relative z-10 w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-7 sm:p-8 shadow-xl shadow-slate-200/60 dark:shadow-black/30">
        <div className="flex flex-col items-center text-center mb-7">
          <OxinvoLogo size={38} />
          <h1 className="mt-4 text-xl font-bold text-slate-900 dark:text-white tracking-tight">
            {needsSetup ? 'İlkin Administrator Quraşdırılması' : 'Şəxsi İdarəetmə Panelinə Giriş'}
          </h1>
          <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
            {needsSetup
              ? 'Lokal sisteminiz üçün administrator hesabını yaradın. Şifrə təhlükəsiz şəkildə hash olunur.'
              : 'Kriptovalyuta analiz və avtomatik Telegram siqnal sisteminizə daxil olun.'}
          </p>
        </div>

        {error && (
          <div
            role="alert"
            className="mb-5 rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 px-4 py-3 text-sm text-rose-700 dark:text-rose-300"
          >
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="login-username"
              className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5"
            >
              İstifadəçi adı
            </label>
            <div className="relative">
              <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="login-username"
                type="text"
                autoComplete="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="admin"
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 pl-10 pr-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500/40 focus:border-sky-500 transition-colors"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="login-password"
              className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5"
            >
              Şifrə
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="login-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete={needsSetup ? 'new-password' : 'current-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={needsSetup ? 'Minimum 8 simvol' : 'Şifrənizi daxil edin'}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 pl-10 pr-11 py-2.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500/40 focus:border-sky-500 transition-colors"
              />
              <button
                type="button"
                onClick={() => setShowPassword((s) => !s)}
                aria-label={showPassword ? 'Şifrəni gizlət' : 'Şifrəni göstər'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 transition-colors"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {needsSetup && (
            <div>
              <label
                htmlFor="login-confirm-password"
                className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Şifrəni təsdiqləyin
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="login-confirm-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Şifrəni təkrar daxil edin"
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 pl-10 pr-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500/40 focus:border-sky-500 transition-colors"
                />
              </div>
            </div>
          )}

          <div className="flex items-center justify-between pt-1">
            <label className="inline-flex items-center gap-2 text-sm text-slate-600 dark:text-slate-400 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={rememberMe}
                onChange={(e) => setRememberMe(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 dark:border-slate-700 text-sky-600 focus:ring-sky-500"
              />
              <span>Məni xatırla</span>
            </label>
            <span className="text-xs text-slate-400 dark:text-slate-500">Yalnız lokal şəxsi giriş</span>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full mt-2 rounded-xl bg-sky-600 hover:bg-sky-700 active:scale-[0.99] disabled:opacity-60 text-white font-medium text-sm py-2.5 px-4 shadow-sm transition-all cursor-pointer"
          >
            {loading
              ? 'Yoxlanılır...'
              : needsSetup
                ? 'Administrator Hesabını Yarat və Daxil ol'
                : 'Daxil ol'}
          </button>
        </form>
      </div>
    </div>
  );
}
