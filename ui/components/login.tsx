import React, { useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { Aperture, ArrowLeft, ArrowRight, CheckCircle2, Globe2, LockKeyhole, Moon, ShieldCheck, Sun } from 'lucide-react';
import type { Translate } from '../market-utils';
import { ActionButton, InteractiveGridBg, PasswordField } from './effects';

export function LoginPage({
  t,
  lang,
  theme,
  onToggleTheme,
  onToggleLang,
  online,
  configured,
  error,
  pending,
  onSubmit,
}: {
  t: Translate;
  lang: string;
  theme: string;
  onToggleTheme: () => void;
  onToggleLang: () => void;
  online: boolean | null;
  configured: boolean | undefined;
  error: string;
  pending: boolean;
  onSubmit: (e: React.FormEvent<HTMLFormElement>) => void;
}) {
  const reduce = useReducedMotion();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');

  const safeguards = [
    t('Argon2id credential verification with rate-limit protection', 'Sorğu limiti qorumalı Argon2id şifrə yoxlaması'),
    t('Partitioned HttpOnly & CSRF session protection', 'Partitioned HttpOnly və CSRF sessiya qoruması'),
    t('Read-only market telemetry — zero exchange fund custody', 'Yalnız oxuma rejimli telemetriya — real vəsaitə çıxış yoxdur')
  ];

  return (
    <div className="relative min-h-screen flex flex-col justify-between text-[var(--text)]">
      <InteractiveGridBg />

      <header className="relative z-10 max-w-7xl w-full mx-auto px-5 sm:px-8 h-16 flex items-center justify-between">
        <a href="#" className="inline-flex items-center gap-2.5 font-display text-lg font-bold tracking-[0.16em]">
          <Aperture size={20} className="text-[var(--accent-ink)]" />
          <span>OXINVO</span>
        </a>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={t('Toggle theme', 'Mövzunu dəyiş')}
            className="p-2 rounded-xl border border-[var(--border)] bg-[var(--surface-solid)] text-[var(--muted)] hover:text-[var(--text)] transition-colors cursor-pointer"
          >
            {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
          </button>
          <button
            type="button"
            onClick={onToggleLang}
            aria-label={t('Toggle language', 'Dili dəyiş')}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[var(--border)] bg-[var(--surface-solid)] text-xs font-semibold text-[var(--muted)] hover:text-[var(--text)] transition-colors cursor-pointer"
          >
            <Globe2 size={14} />
            <span>{lang === 'az' ? 'EN' : 'AZ'}</span>
          </button>
        </div>
      </header>

      <main className="relative z-10 max-w-5xl w-full mx-auto px-5 sm:px-8 py-10 grid lg:grid-cols-12 items-center gap-12">
        <div className="lg:col-span-6 grid gap-5">
          <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[var(--accent-ink)]">
            <ShieldCheck size={15} />
            <span>{t('Administrator Session', 'Administrator Sessiyası')}</span>
          </div>
          <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight leading-tight">
            {t('Sign in to OXINVO Workspace.', 'OXINVO İş Sahəsinə daxil ol.')}
          </h1>
          <p className="text-sm sm:text-base text-[var(--muted)] max-w-lg leading-relaxed">
            {t(
              'Monitor 39+ live Binance pairs, inspect multi-agent AI Council syntheses, manage provider priorities, and review verified market signals.',
              '39+ canlı Binance cütünü izlə, çox-agentli AI Şurası hesabatlarını yoxla, provayder prioritetlərini idarə et və siqnalları təhlil et.'
            )}
          </p>
          <ul className="grid gap-2.5 pt-2">
            {safeguards.map(item => (
              <li key={item} className="flex items-start gap-2.5 text-sm text-[var(--muted)]">
                <CheckCircle2 size={16} className="text-[var(--emerald)] shrink-0 mt-0.5" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>

        <motion.section
          initial={reduce ? false : { opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.22 }}
          className="lg:col-span-6 w-full max-w-md mx-auto ox-glass rounded-2xl p-7 sm:p-8"
        >
          <div className="flex items-center justify-between mb-6">
            <div>
              <h2 className="font-display text-xl font-bold">{t('Administrator Sign In', 'Administrator Girişi')}</h2>
              <p className="text-xs text-[var(--muted)] mt-1">
                {online === true ? t('Backend connected', 'Backend qoşulub') : online === false ? t('Backend offline', 'Backend oflayndır') : t('Checking connection…', 'Bağlantı yoxlanır…')}
              </p>
            </div>
            <span className="p-2.5 rounded-xl bg-[var(--accent-soft)] border border-[var(--border)] text-[var(--accent-ink)]">
              <LockKeyhole size={18} />
            </span>
          </div>

          <form onSubmit={onSubmit} className="grid gap-4">
            <label className="grid gap-1.5">
              <span className="text-xs font-medium text-[var(--muted)]">{t('Username', 'İstifadəçi adı')}</span>
              <input
                name="username"
                value={username}
                onChange={e => setUsername(e.target.value)}
                autoComplete="username"
                required
                className="ox-input"
              />
            </label>

            <PasswordField
              label={t('Password', 'Şifrə')}
              name="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={setPassword}
            />

            {error && (
              <p className="rounded-xl border border-[var(--crimson)]/35 bg-[var(--crimson)]/10 text-[var(--crimson)] px-3.5 py-2.5 text-xs" role="alert">
                {error}
              </p>
            )}

            {configured === false && (
              <p className="rounded-xl border border-[var(--amber)]/35 bg-[var(--amber)]/10 text-[var(--amber)] px-3.5 py-2.5 text-xs">
                {t(
                  'Administrator credentials are not configured on the backend.',
                  'Backend-də administrator məlumatları konfiqurasiya edilməyib.'
                )}
              </p>
            )}

            <ActionButton
              type="submit"
              variant="primary"
              status={pending ? 'loading' : 'idle'}
              disabled={pending || online !== true || configured === false}
              className="w-full justify-between"
            >
              <span>{t('Sign in', 'Daxil ol')}</span>
              <ArrowRight size={16} />
            </ActionButton>
          </form>


          <div className="mt-5 flex items-center justify-between text-xs text-[var(--muted)]">
            <a href="#" className="inline-flex items-center gap-1.5 hover:text-[var(--text)] transition-colors">
              <ArrowLeft size={14} />
              <span>{t('Back to home', 'Ana səhifəyə qayıt')}</span>
            </a>
            <a href="#learn-getting-started" className="hover:text-[var(--accent-ink)] transition-colors">
              {t('Academy', 'Akademiya')}
            </a>
          </div>
        </motion.section>
      </main>

      <footer className="relative z-10 max-w-7xl w-full mx-auto px-5 sm:px-8 py-6 text-xs text-[var(--muted)] flex justify-between">
        <span>OXINVO</span>
        <span>{t('Argon2id + CSRF + HttpOnly Session Protection', 'Argon2id + CSRF + HttpOnly Sessiya Qoruması')}</span>
      </footer>
    </div>
  );
}
