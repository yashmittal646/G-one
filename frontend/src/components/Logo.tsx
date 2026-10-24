import { useId } from "react";

export function LogoMark({ className = "h-7 w-7" }: { className?: string }) {
  // Unique per instance: a gradient defined inside a hidden copy (e.g. the desktop sidebar on mobile) can't be referenced.
  const gid = useId();
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden>
      <defs>
        <linearGradient id={gid} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#5eead4" />
          <stop offset=".5" stopColor="#a78bfa" />
          <stop offset="1" stopColor="#fdba74" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="18" fill="rgba(255,255,255,0.06)" stroke="rgba(255,255,255,0.12)" />
      <path d="M14 34c6-14 14-14 18 0s12 14 18 0" fill="none" stroke={`url(#${gid})`} strokeWidth="6" strokeLinecap="round" />
    </svg>
  );
}

export function Logo() {
  return (
    <a href="#top" className="flex items-center gap-2.5 font-semibold tracking-tight">
      <LogoMark />
      <span className="text-[17px]">Lifelong</span>
    </a>
  );
}
