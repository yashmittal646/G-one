/** Expressive building blocks for the logged-in app: accent cards, gradient icon tiles, editable date chips,
 * count-up numbers, progress bars and rings. */
import { differenceInCalendarDays, format, parseISO } from "date-fns";
import { animate, motion, useInView } from "motion/react";
import { CalendarDays, Loader2 } from "lucide-react";
import { type CSSProperties, type ReactNode, useEffect, useId, useRef, useState } from "react";
import { ACCENTS, type Accent } from "../../lib/theme";
import { cx } from "./ui";

const EASE = [0.16, 1, 0.3, 1] as const;

/** Glass card with a gradient border and glow in its accent colour. Children fade up in sequence via `index`. */
export function AccentCard({ accent, children, className, index = 0, glow = true }: { accent: Accent; children: ReactNode; className?: string; index?: number; glow?: boolean }) {
  const a = ACCENTS[accent];
  return (
    <motion.section
      initial={{ opacity: 0, y: 18, scale: 0.985 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.7, delay: 0.06 * index, ease: EASE }}
      whileHover={{ y: -3 }}
      className={cx("accent-card group overflow-hidden rounded-[26px]", className)}
      style={{ "--accent-from": a.from, "--accent-to": a.to } as CSSProperties}
    >
      {glow && (
        <div
          aria-hidden
          className="pointer-events-none absolute -right-20 -top-24 h-56 w-56 rounded-full opacity-40 blur-3xl transition-opacity duration-700 group-hover:opacity-70"
          style={{ background: `radial-gradient(circle, ${a.glow}, transparent 70%)` }}
        />
      )}
      <div className="relative">{children}</div>
    </motion.section>
  );
}

/** Gradient square with an icon, used as the visual anchor of a section. */
export function IconTile({ accent, children, size = 40 }: { accent: Accent; children: ReactNode; size?: number }) {
  const a = ACCENTS[accent];
  return (
    <span
      className={cx("grid shrink-0 place-items-center rounded-2xl bg-gradient-to-br text-ink-950 shadow-lg", a.tile)}
      style={{ width: size, height: size, boxShadow: `0 10px 30px -10px ${a.glow}` }}
    >
      {children}
    </span>
  );
}

export function SectionTitle({ accent, icon, title, action }: { accent: Accent; icon: ReactNode; title: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-5 flex items-center justify-between gap-3">
      <h2 className="flex items-center gap-3 text-[17px] font-semibold tracking-tight">
        <IconTile accent={accent} size={38}>{icon}</IconTile>
        {title}
      </h2>
      {action}
    </div>
  );
}

/** Animated number that counts up when it scrolls into view. */
export function CountUp({ value, className }: { value: number; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const seen = useInView(ref, { once: true });
  const [shown, setShown] = useState(0);
  useEffect(() => {
    if (!seen) return;
    // Animate from 0 the first time, from the previous number afterwards.
    const c = animate(0, value, { duration: 1.1, ease: EASE, onUpdate: (n) => setShown(Math.round(n)) });
    return () => c.stop();
  }, [seen, value]);
  return <span ref={ref} className={cx("tabular-nums", className)}>{shown}</span>;
}

export function ProgressBar({ value, accent, className }: { value: number; accent: Accent; className?: string }) {
  return (
    <div className={cx("h-2.5 overflow-hidden rounded-full bg-white/[0.07]", className)}>
      <motion.div
        className={cx("relative h-full overflow-hidden rounded-full bg-gradient-to-r", ACCENTS[accent].bar)}
        initial={{ width: 0 }}
        animate={{ width: `${Math.max(0, Math.min(1, value)) * 100}%` }}
        transition={{ duration: 1.1, ease: EASE }}
      >
        <motion.span
          className="absolute inset-y-0 w-10 bg-gradient-to-r from-transparent via-white/50 to-transparent"
          animate={{ x: ["-40px", "400px"] }}
          transition={{ duration: 2.4, repeat: Infinity, repeatDelay: 1.5, ease: "easeInOut" }}
        />
      </motion.div>
    </div>
  );
}

export function ProgressRing({ value, accent, size = 64, children }: { value: number; accent: Accent; size?: number; children?: ReactNode }) {
  const id = useId();
  const a = ACCENTS[accent];
  return (
    <div className="relative grid shrink-0 place-items-center" style={{ width: size, height: size }}>
      <svg viewBox="0 0 36 36" className="absolute inset-0 -rotate-90">
        <defs>
          <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor={a.from} />
            <stop offset="1" stopColor={a.to} />
          </linearGradient>
        </defs>
        <circle cx="18" cy="18" r="15.5" fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="3.2" />
        <motion.circle cx="18" cy="18" r="15.5" fill="none" stroke={`url(#${id})`} strokeWidth="3.2" strokeLinecap="round"
          initial={{ pathLength: 0 }} animate={{ pathLength: Math.max(0.001, value) }} transition={{ duration: 1.4, ease: EASE }}
          style={{ filter: `drop-shadow(0 0 4px ${a.glow})` }} />
      </svg>
      <div className="relative text-center">{children}</div>
    </div>
  );
}

/** Relative hint shown under a date: "today", "tomorrow", "in 2 weeks", "3 days ago". */
export function relativeHint(iso: string) {
  const d = differenceInCalendarDays(parseISO(iso), new Date());
  if (d === 0) return "today";
  if (d === 1) return "tomorrow";
  if (d === -1) return "yesterday";
  if (d < 0) return d > -14 ? `${-d} days ago` : d > -60 ? `${Math.round(-d / 7)} weeks ago` : `${Math.round(-d / 30)} months ago`;
  if (d < 14) return `in ${d} days`;
  if (d < 60) return `in ${Math.round(d / 7)} weeks`;
  return `in ${Math.round(d / 30)} months`;
}

/**
 * A real date the user can change in place: shows "Sun, 8 Nov" with a calendar icon; clicking opens the
 * browser's date picker and saves the new date immediately.
 */
export function DateChip({
  value,
  onChange,
  tone = "neutral",
  editable = true,
  label = "Change date",
  showYear,
}: {
  value: string;
  onChange?: (iso: string) => Promise<unknown> | void;
  tone?: "neutral" | "overdue" | "soon" | "done";
  editable?: boolean;
  label?: string;
  showYear?: boolean;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [saving, setSaving] = useState(false);
  const d = parseISO(value);
  const year = showYear ?? d.getFullYear() !== new Date().getFullYear();
  const text = format(d, year ? "EEE, d MMM yyyy" : "EEE, d MMM");
  const toneCls = {
    neutral: "border-white/12 bg-white/[0.05] text-white/85 hover:border-white/25 hover:bg-white/[0.09]",
    overdue: "border-rose-400/40 bg-rose-500/15 text-rose-200 hover:border-rose-300/60",
    soon: "border-amber-300/40 bg-amber-400/15 text-amber-100 hover:border-amber-200/60",
    done: "border-teal-300/30 bg-teal-400/10 text-teal-100",
  }[tone];

  const open = () => {
    const el = input.current;
    if (!el) return;
    try {
      el.showPicker();
    } catch {
      el.focus();
      el.click();
    }
  };

  return (
    <span className="relative inline-flex">
      <button
        type="button"
        onClick={editable && onChange ? open : undefined}
        disabled={!editable || !onChange}
        aria-label={editable && onChange ? `${label}: ${text}` : text}
        className={cx(
          "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[13px] font-medium transition-all",
          toneCls,
          editable && onChange ? "cursor-pointer active:scale-95" : "cursor-default",
        )}
      >
        {saving ? <Loader2 size={13} className="animate-spin" /> : <CalendarDays size={13} className="opacity-70" />}
        {text}
      </button>
      {editable && onChange && (
        <input
          ref={input}
          type="date"
          tabIndex={-1}
          aria-hidden
          value={value}
          onChange={async (e) => {
            if (!e.target.value || e.target.value === value) return;
            setSaving(true);
            try {
              await onChange(e.target.value);
            } finally {
              setSaving(false);
            }
          }}
          className="pointer-events-none absolute bottom-0 left-0 h-0 w-0 opacity-0 [color-scheme:dark]"
        />
      )}
    </span>
  );
}

/** Big friendly empty state for a card, with a call to action. */
export function CardEmpty({ emoji, text, action }: { emoji: string; text: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center py-6 text-center">
      <motion.div animate={{ y: [0, -6, 0] }} transition={{ duration: 3.5, repeat: Infinity, ease: "easeInOut" }} className="text-[38px]">
        {emoji}
      </motion.div>
      <p className="mt-2 max-w-xs text-[14px] text-white/55">{text}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
