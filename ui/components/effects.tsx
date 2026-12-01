import React, { useEffect, useRef, useState } from 'react';
import { motion, useReducedMotion, useScroll, useSpring } from 'framer-motion';
import { Check, Eye, EyeOff, Loader2, X } from 'lucide-react';

/* -------------------------------------------------------------------------- */
/* 1. Simplified Architectural Backdrop (Clean CSS, Zero Canvas Distraction)  */
/* -------------------------------------------------------------------------- */
export function InteractiveGridBg({ calm = false }: { calm?: boolean }) {
  return (
    <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden" aria-hidden="true">
      {/* Subtle architectural top vignette */}
      <div
        className="absolute inset-x-0 top-0 h-[520px]"
        style={{
          background: calm
            ? 'radial-gradient(65% 55% at 50% 0%, color-mix(in srgb, var(--accent) 5%, transparent), transparent 75%)'
            : 'radial-gradient(70% 60% at 50% 0%, color-mix(in srgb, var(--accent) 9%, transparent), transparent 78%)'
        }}
      />
      {/* Whisper-quiet hairline dot grid on non-workspace or very subtle on workspace */}
      {!calm && <div className="absolute inset-0 ox-backdrop-dots opacity-55" />}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 2. Scroll Progress Bar & Tracing Beam                                      */
/* -------------------------------------------------------------------------- */
export function ScrollProgressBar() {
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, { stiffness: 200, damping: 32, restDelta: 0.001 });
  return (
    <motion.div
      aria-hidden="true"
      className="fixed top-0 left-0 right-0 h-[2px] z-[70] origin-left bg-[var(--accent)]"
      style={{ scaleX }}
    />
  );
}

export function TracingBeam({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start 80%', 'end 30%'] });
  const scaleY = useSpring(scrollYProgress, { stiffness: 180, damping: 28 });

  return (
    <div ref={ref} className={`relative pl-6 sm:pl-9 ${className}`}>
      <div aria-hidden="true" className="absolute left-1.5 sm:left-3 top-2 bottom-2 w-[2px] bg-[var(--border)] rounded-full overflow-hidden">
        <motion.div className="w-full h-full origin-top bg-[var(--accent)]" style={{ scaleY }} />
      </div>
      {children}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 3. Clean Single-Elevation Surface Card                                     */
/* -------------------------------------------------------------------------- */
export function SpotlightCard({
  children,
  className = '',
  beam = false
}: {
  children: React.ReactNode;
  className?: string;
  beam?: boolean;
}) {
  return (
    <div
      className={`relative overflow-hidden ox-glass rounded-2xl transition-colors duration-150 ${
        beam ? 'hover:border-[var(--border-strong)]' : ''
      } ${className}`}
    >
      {children}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 4. ActionButton (Crisp Press, Spinner, Checkmark / Error States)           */
/* -------------------------------------------------------------------------- */
export type ButtonStatus = 'idle' | 'loading' | 'success' | 'error';

export function ActionButton({
  children,
  variant = 'primary',
  status = 'idle',
  disabled = false,
  type = 'button',
  value,
  onClick,
  className = '',
  ariaLabel
}: {
  children: React.ReactNode;
  variant?: 'primary' | 'secondary' | 'danger' | 'ghost';
  status?: ButtonStatus;
  disabled?: boolean;
  type?: 'button' | 'submit' | 'reset';
  value?: string;
  onClick?: (e: React.MouseEvent<HTMLButtonElement>) => void;
  className?: string;
  ariaLabel?: string;
}) {
  const variantCls =
    status === 'success'
      ? 'bg-[var(--emerald)] text-white border-[var(--emerald)]'
      : status === 'error'
      ? 'bg-[var(--crimson)]/15 text-[var(--crimson)] border-[var(--crimson)]/45'
      : variant === 'primary'
      ? 'bg-[var(--accent)] text-white border-[var(--accent)] hover:bg-[var(--accent-hover)] shadow-sm'
      : variant === 'danger'
      ? 'bg-[var(--crimson)]/12 text-[var(--crimson)] border-[var(--crimson)]/30 hover:bg-[var(--crimson)]/20'
      : variant === 'ghost'
      ? 'bg-transparent text-[var(--text)] border-transparent hover:bg-[var(--surface-2)]'
      : 'bg-[var(--surface-2)] text-[var(--text)] border-[var(--border)] hover:border-[var(--border-strong)]';

  return (
    <motion.button
      type={type}
      value={value}
      aria-label={ariaLabel}
      disabled={disabled || status === 'loading'}
      whileTap={disabled || status === 'loading' ? undefined : { scale: 0.985 }}
      transition={{ duration: 0.1 }}
      onClick={onClick}
      className={`relative inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[40px] rounded-xl border text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors duration-150 disabled:opacity-50 disabled:cursor-not-allowed ${variantCls} ${className}`}
    >
      {status === 'loading' && <Loader2 size={15} className="animate-spin" aria-hidden="true" />}
      {status === 'success' && (
        <motion.span initial={{ scale: 0.6 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 450, damping: 24 }}>
          <Check size={15} strokeWidth={2.5} aria-hidden="true" />
        </motion.span>
      )}
      {status === 'error' && <X size={15} aria-hidden="true" />}
      <span className="inline-flex items-center gap-2">{children}</span>
    </motion.button>
  );
}

/* -------------------------------------------------------------------------- */
/* 5. Custom Checkbox, Custom Switch & Password Input                         */
/* -------------------------------------------------------------------------- */
export function CustomCheckbox({
  checked,
  onChange,
  label,
  name,
  ariaLabel,
  disabled = false
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label?: React.ReactNode;
  name?: string;
  ariaLabel?: string;
  disabled?: boolean;
}) {
  return (
    <label className={`inline-flex items-center gap-2.5 select-none ${disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}`}>
      <input
        type="checkbox"
        name={name}
        aria-label={ariaLabel}
        checked={checked}
        disabled={disabled}
        onChange={e => onChange(e.target.checked)}
        className="sr-only"
      />
      <motion.span
        aria-hidden="true"
        animate={checked ? { scale: [0.92, 1.05, 1] } : { scale: 1 }}
        transition={{ type: 'spring', stiffness: 480, damping: 26 }}
        className={`relative grid place-items-center w-5 h-5 rounded-md border transition-colors ${
          checked
            ? 'bg-[var(--accent)] border-[var(--accent)]'
            : 'bg-[var(--surface-2)] border-[var(--border-strong)] hover:border-[var(--accent)]'
        }`}
      >
        <svg viewBox="0 0 16 16" className="w-3.5 h-3.5 text-white" fill="none">
          <motion.path
            d="M3.5 8.5L6.5 11.5L12.5 4.5"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            initial={false}
            animate={{ pathLength: checked ? 1 : 0, opacity: checked ? 1 : 0 }}
            transition={{ duration: 0.16 }}
          />
        </svg>
      </motion.span>
      {label && <span className="text-sm text-[var(--text)]">{label}</span>}
    </label>
  );
}

export function CustomSwitch({
  checked,
  onChange,
  label,
  disabled = false
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label?: React.ReactNode;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className="inline-flex items-center gap-3 cursor-pointer disabled:opacity-50 text-left"
    >
      <span
        className={`relative inline-flex items-center w-11 h-6 rounded-full p-[3px] transition-colors duration-150 border ${
          checked
            ? 'bg-[var(--accent)] border-[var(--accent)]'
            : 'bg-[var(--surface-2)] border-[var(--border-strong)]'
        }`}
      >
        <motion.span
          layout
          transition={{ type: 'spring', stiffness: 520, damping: 32 }}
          className={`w-[16px] h-[16px] rounded-full bg-white shadow-sm ${checked ? 'translate-x-[20px]' : 'translate-x-0'}`}
        />
      </span>
      {label && <span className="text-sm font-medium text-[var(--text)]">{label}</span>}
    </button>
  );
}

export function PasswordField({
  label,
  name,
  autoComplete,
  required = false,
  minLength,
  maxLength,
  placeholder,
  value,
  onChange
}: {
  label: React.ReactNode;
  name?: string;
  autoComplete?: string;
  required?: boolean;
  minLength?: number;
  maxLength?: number;
  placeholder?: string;
  value?: string;
  onChange?: (val: string) => void;
}) {
  const [visible, setVisible] = useState(false);
  return (
    <label className="grid gap-1.5 min-w-0">
      <span className="text-xs font-medium text-[var(--muted)]">{label}</span>
      <div className="relative flex items-center">
        <input
          name={name}
          type={visible ? 'text' : 'password'}
          autoComplete={autoComplete}
          required={required}
          minLength={minLength}
          maxLength={maxLength}
          placeholder={placeholder}
          value={value}
          onChange={onChange ? e => onChange(e.target.value) : undefined}
          className="ox-input pr-11 font-mono"
        />
        <button
          type="button"
          onClick={() => setVisible(v => !v)}
          aria-label={visible ? 'Hide secret' : 'Show secret'}
          className="absolute right-1.5 p-2 rounded-lg text-[var(--muted)] hover:text-[var(--text)] hover:bg-[var(--surface)] transition-colors cursor-pointer"
        >
          {visible ? <EyeOff size={16} /> : <Eye size={16} />}
        </button>
      </div>
    </label>
  );
}

/* -------------------------------------------------------------------------- */
/* 6. Number Ticker, Price Change Flash & Clean Text Reveal                   */
/* -------------------------------------------------------------------------- */
export function NumberTicker({ value, decimals = 2, suffix = '' }: { value: number; decimals?: number; suffix?: string }) {
  const reduce = useReducedMotion();
  const [display, setDisplay] = useState(value);
  const prevRef = useRef(value);

  useEffect(() => {
    if (!Number.isFinite(value)) return;
    if (reduce) {
      setDisplay(value);
      prevRef.current = value;
      return;
    }
    const start = prevRef.current;
    const diff = value - start;
    if (Math.abs(diff) < 1e-9) return;
    const duration = 320;
    const started = performance.now();
    let raf = 0;
    const step = (now: number) => {
      const progress = Math.min(1, (now - started) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplay(start + diff * eased);
      if (progress < 1) raf = requestAnimationFrame(step);
      else prevRef.current = value;
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value, reduce]);

  if (!Number.isFinite(value)) return <span>—</span>;
  return (
    <span className="font-mono tabular-nums">
      {display.toLocaleString(undefined, { maximumFractionDigits: decimals })}
      {suffix}
    </span>
  );
}

export function PriceFlash({ value, decimals = 6 }: { value: number; decimals?: number }) {
  const prevRef = useRef<number | null>(null);
  const [flash, setFlash] = useState<'up' | 'down' | ''>('');

  useEffect(() => {
    if (!Number.isFinite(value)) return;
    if (prevRef.current !== null && prevRef.current !== value) {
      setFlash(value > prevRef.current ? 'up' : 'down');
      const id = setTimeout(() => setFlash(''), 850);
      prevRef.current = value;
      return () => clearTimeout(id);
    }
    prevRef.current = value;
  }, [value]);

  if (!Number.isFinite(value)) return <span className="font-mono text-[var(--muted)]">—</span>;
  return (
    <span
      className={`font-mono tabular-nums px-1 py-0.5 rounded transition-colors ${
        flash === 'up' ? 'ox-flash-up' : flash === 'down' ? 'ox-flash-down' : ''
      }`}
    >
      {value.toLocaleString(undefined, { maximumFractionDigits: decimals })}
    </span>
  );
}

export function TextReveal({ text, className = '' }: { text: string; className?: string }) {
  const reduce = useReducedMotion();
  if (reduce) return <span className={className}>{text}</span>;
  return (
    <motion.span
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
      className={`inline-block ${className}`}
    >
      {text}
    </motion.span>
  );
}
