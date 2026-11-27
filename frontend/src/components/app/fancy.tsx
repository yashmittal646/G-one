/** Building blocks for the logged-in app, in the landing page's visual language: quiet glass surfaces,
 * hairlines, serif accents, colour only where it carries meaning. */
import { differenceInCalendarDays, format, parseISO } from "date-fns";
import { animate, motion, useInView } from "motion/react";
import { CalendarDays, Loader2 } from "lucide-react";
import { type ReactNode, useEffect, useId, useRef, useState } from "react";
import { ACCENTS, type Accent } from "../../lib/theme";
import { cx } from "./ui";

const EASE = [0.16, 1, 0.3, 1] as const;

/** Glass surface that rises in on mount; `index` staggers siblings. (`accent` only tints its title icon.) */
export function AccentCard({ children, className, index = 0 }: { accent?: Accent; children: ReactNode; className?: string; index?: number }) {
  return (
    <motion.section
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.8, delay: 0.05 * index, ease: EASE }}
      className={cx("accent-card rounded-[24px]", className)}
    >
      {children}
    </motion.section>
  );
}

/** Small hairline circle holding a muted icon; pass `accent` only when the colour means something. */
export function IconTile({ accent, children, size = 36 }: { accent?: Accent; children: ReactNode; size?: number }) {
  return (
    <span className={cx("grid shrink-0 place-items-center rounded-full border border-white/[0.08]", accent ? ACCENTS[accent].icon : "text-white/55")} style={{ width: size, height: size }}>
      {children}
    </span>
  );
}

export function SectionTitle({ accent, icon, title, action }: { accent?: Accent; icon: ReactNode; title: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-4 flex items-center justify-between gap-3">
      <h2 className="flex items-center gap-3 text-[17px] font-semibold tracking-[-0.02em]">
        <IconTile accent={accent} size={32}>{icon}</IconTile>
        {title}
      </h2>
      {action}
    </div>
  );
}

/** Number that counts up when it scrolls into view. */
export function CountUp({ value, className }: { value: number; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const seen = useInView(ref, { once: true });
  const [shown, setShown] = useState(0);
  useEffect(() => {
    if (!seen) return;
    const c = animate(0, value, { duration: 1.2, ease: EASE, onUpdate: (n) => setShown(Math.round(n)) });
    return () => c.stop();
  }, [seen, value]);
  return <span ref={ref} className={cx("tabular-nums", className)}>{shown}</span>;
}

/** Thin progress line in the brand gradient. */
export function ProgressBar({ value, className }: { value: number; accent?: Accent; className?: string }) {
  return (
    <div className={cx("h-1.5 overflow-hidden rounded-full bg-white/[0.07]", className)}>
      <motion.div
        className="h-full rounded-full bg-gradient-to-r from-teal to-violet"
        initial={{ width: 0 }}
        animate={{ width: `${Math.max(0, Math.min(1, value)) * 100}%` }}
        transition={{ duration: 1.2, ease: EASE }}
      />
    </div>
  );
}

export function ProgressRing({ value, size = 64, children }: { value: number; accent?: Accent; size?: number; children?: ReactNode }) {
  const id = useId();
  return (
    <div className="relative grid shrink-0 place-items-center" style={{ width: size, height: size }}>
      <svg viewBox="0 0 36 36" className="absolute inset-0 -rotate-90">
        <defs>
          <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="var(--color-teal)" />
            <stop offset="1" stopColor="var(--color-violet)" />
          </linearGradient>
        </defs>
        <circle cx="18" cy="18" r="16" fill="none" stroke="color-mix(in srgb, var(--color-white) 7%, transparent)" strokeWidth="2" />
        <motion.circle cx="18" cy="18" r="16" fill="none" stroke={`url(#${id})`} strokeWidth="2" strokeLinecap="round"
          initial={{ pathLength: 0 }} animate={{ pathLength: Math.max(0.001, value) }} transition={{ duration: 1.4, ease: EASE }} />
      </svg>
      <div className="relative text-center">{children}</div>
    </div>
  );
}

/** "today", "tomorrow", "in 2 weeks", "3 days ago". */
export function relativeHint(iso: string) {
  const d = differenceInCalendarDays(parseISO(iso), new Date());
  if (d === 0) return "today";
  if (d === 1) return "tomorrow";
  if (d === -1) return "yesterday";
  const span = (n: number) => {
    if (n < 14) return `${n} days`;
    if (n < 60) return `${Math.round(n / 7)} weeks`;
    if (n < 730) return `${Math.round(n / 30)} months`;
    return `${Math.round(n / 365)} years`;
  };
  return d < 0 ? `${span(-d)} ago` : `in ${span(d)}`;
}

type Tone = "neutral" | "overdue" | "soon" | "done";

/** Opens the native date picker from any trigger and reports the picked date. */
function useDatePicker(value: string, onChange?: (iso: string) => Promise<unknown> | void) {
  const input = useRef<HTMLInputElement>(null);
  const [saving, setSaving] = useState(false);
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
  const hidden = onChange ? (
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
  ) : null;
  return { open, saving, hidden };
}

const CHIP_TONE: Record<Tone, string> = {
  neutral: "border-white/10 text-white/80 hover:border-white/25 hover:text-white",
  overdue: "border-rose/35 text-rose hover:border-rose/60",
  soon: "border-apricot/35 text-apricot hover:border-apricot/60",
  done: "border-teal/30 text-teal",
};

/** A real date the user can change in place ("Sun, 8 Nov"); clicking opens the date picker and saves at once. */
export function DateChip({ value, onChange, tone = "neutral", editable = true, label = "Change date", showYear }: {
  value: string;
  onChange?: (iso: string) => Promise<unknown> | void;
  tone?: Tone;
  editable?: boolean;
  label?: string;
  showYear?: boolean;
}) {
  const can = editable && !!onChange;
  const { open, saving, hidden } = useDatePicker(value, can ? onChange : undefined);
  const d = parseISO(value);
  const year = showYear ?? d.getFullYear() !== new Date().getFullYear();
  const text = format(d, year ? "EEE, d MMM yyyy" : "EEE, d MMM");
  return (
    <span className="relative inline-flex">
      <button
        type="button"
        onClick={can ? open : undefined}
        disabled={!can}
        aria-label={can ? `${label}: ${text}` : text}
        className={cx("inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[12.5px] font-medium tabular-nums transition-colors", CHIP_TONE[tone], can ? "cursor-pointer" : "cursor-default")}
      >
        {saving ? <Loader2 size={12} className="animate-spin" /> : <CalendarDays size={12} className="opacity-60" />}
        {text}
      </button>
      {hidden}
    </span>
  );
}

/** Calendar-leaf date (big day number, month above, weekday below) - the anchor of "coming up" rows. */
export function DateBlock({ value, onChange, tone = "neutral", editable = true, label = "Change date" }: {
  value: string;
  onChange?: (iso: string) => Promise<unknown> | void;
  tone?: Tone;
  editable?: boolean;
  label?: string;
}) {
  const can = editable && !!onChange;
  const { open, saving, hidden } = useDatePicker(value, can ? onChange : undefined);
  const d = parseISO(value);
  const accent = tone === "overdue" ? "text-rose" : tone === "soon" ? "text-apricot" : "text-white/45";
  return (
    <span className="relative inline-flex">
      <button
        type="button"
        onClick={can ? open : undefined}
        disabled={!can}
        aria-label={can ? `${label}: ${format(d, "EEE, d MMM yyyy")}` : format(d, "EEE, d MMM yyyy")}
        className={cx(
          "group/date flex w-[54px] flex-col items-center rounded-2xl border border-white/[0.08] bg-white/[0.03] py-1.5 transition-colors",
          can && "cursor-pointer hover:border-white/25 hover:bg-white/[0.06]",
        )}
      >
        <span className={cx("text-[10px] font-semibold uppercase tracking-[0.14em]", accent)}>{format(d, "MMM")}</span>
        <span className="text-[21px] font-semibold leading-none tabular-nums">{saving ? <Loader2 size={18} className="my-0.5 animate-spin" /> : format(d, "d")}</span>
        <span className="text-[10px] text-white/40">{format(d, "EEE")}</span>
      </button>
      {hidden}
    </span>
  );
}

/** Quiet empty state inside a card, with an optional call to action. */
export function CardEmpty({ icon, text, action }: { icon: ReactNode; text: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center py-7 text-center">
      <span className="grid h-11 w-11 place-items-center rounded-full border border-white/[0.08] text-white/45">{icon}</span>
      <p className="mt-3 max-w-xs text-[14px] leading-relaxed text-white/50">{text}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
