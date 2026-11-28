export function OxinvoLogo({ size = 32 }: { size?: number }) {
  return (
    <div className="inline-flex items-center gap-2.5 select-none">
      <svg
        width={size}
        height={size}
        viewBox="0 0 36 36"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect
          x="1"
          y="1"
          width="34"
          height="34"
          rx="9"
          className="fill-sky-50 stroke-sky-200 dark:fill-sky-950/70 dark:stroke-sky-800"
          strokeWidth="1.5"
        />
        <circle
          cx="18"
          cy="18"
          r="8.5"
          className="stroke-sky-600 dark:stroke-sky-400"
          strokeWidth="2.4"
        />
        <path
          d="M14 20.5L17 16.5L19.8 19L23 14.5"
          className="stroke-sky-500 dark:stroke-sky-300"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      <span className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0">
        OXINVO
      </span>
    </div>
  );
}
