/** The mark: a G whose lower stroke is a 1. The G takes the text colour, so it works on dark and light pages. */
export function LogoMark({ className = "h-7 w-7", accent = "#5eead4" }: { className?: string; accent?: string }) {
  return (
    <svg viewBox="7 7 50 50" className={className} fill="none" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M45.5 18.5A19 19 0 1 0 40 49" stroke="currentColor" />
      <path d="M39 36 49 29.5V50" stroke={accent} />
    </svg>
  );
}

/** Mark and name together. */
export function Wordmark({ mark = "h-7 w-7", accent, className = "" }: { mark?: string; accent?: string; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2.5 whitespace-nowrap font-semibold tracking-tight ${className}`}>
      <LogoMark className={mark} accent={accent} /> G-one
    </span>
  );
}

export function Logo() {
  return (
    <a href="#top" className="inline-flex">
      <Wordmark className="text-[17px]" />
    </a>
  );
}
