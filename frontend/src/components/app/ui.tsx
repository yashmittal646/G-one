import { AnimatePresence, motion } from "motion/react";
import { Eye, EyeOff, Loader2, X } from "lucide-react";
import {
  type ButtonHTMLAttributes,
  forwardRef,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");

// ---------------------------------------------------------------- Button

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "ghost" | "danger";
  size?: "sm" | "md" | "lg";
  loading?: boolean;
  icon?: ReactNode;
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = "primary", size = "md", loading, icon, className, children, disabled, ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      disabled={disabled || loading}
      className={cx(
        "inline-flex select-none items-center justify-center gap-2 rounded-full font-medium transition-all duration-200 active:scale-[0.97] disabled:pointer-events-none disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet/70 focus-visible:ring-offset-2 focus-visible:ring-offset-ink-950",
        size === "sm" && "h-9 px-3.5 text-[13px]",
        size === "md" && "h-11 px-5 text-[14.5px]",
        size === "lg" && "h-13 px-7 text-[15.5px]",
        variant === "primary" && "bg-white text-ink-950 hover:bg-white/90 shadow-[0_8px_30px_-8px_color-mix(in_srgb,var(--color-white)_35%,transparent)]",
        variant === "secondary" && "border hairline bg-white/[0.05] text-white hover:bg-white/[0.09]",
        variant === "ghost" && "text-white/70 hover:bg-white/[0.06] hover:text-white",
        variant === "danger" && "bg-rose/90 text-white hover:bg-rose",
        className,
      )}
      {...rest}
    >
      {loading ? <Loader2 size={16} className="animate-spin" /> : icon}
      {children}
    </button>
  );
});

// ---------------------------------------------------------------- Form fields

export function Field({ label, error, hint, children, htmlFor }: { label: string; error?: string; hint?: string; children: ReactNode; htmlFor?: string }) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={htmlFor} className="block text-[13px] font-medium text-white/70">
        {label}
      </label>
      {children}
      {error ? (
        <p role="alert" className="text-[12.5px] text-rose">
          {error}
        </p>
      ) : (
        hint && <p className="text-[12.5px] text-white/40">{hint}</p>
      )}
    </div>
  );
}

const inputBase =
  "h-12 w-full rounded-2xl border bg-white/[0.04] px-4 text-[15px] text-white placeholder:text-white/30 outline-none transition-colors focus:border-violet/60 focus:bg-white/[0.06]";

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement> & { invalid?: boolean }>(function Input(
  { className, invalid, ...rest },
  ref,
) {
  return <input ref={ref} className={cx(inputBase, invalid ? "border-rose/60" : "hairline", "[color-scheme:dark]", className)} {...rest} />;
});

/** Password field with a show/hide button (people mistype on phones). */
export const PasswordInput = forwardRef<HTMLInputElement, Omit<InputHTMLAttributes<HTMLInputElement>, "type"> & { invalid?: boolean }>(function PasswordInput(
  { className, ...rest },
  ref,
) {
  const [shown, setShown] = useState(false);
  return (
    <div className="relative">
      <Input ref={ref} type={shown ? "text" : "password"} className={cx("pr-12", className)} {...rest} />
      <button type="button" onClick={() => setShown((s) => !s)} aria-label={shown ? "Hide password" : "Show password"} aria-pressed={shown}
        className="absolute right-1.5 top-1/2 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-full text-white/45 hover:bg-white/10 hover:text-white">
        {shown ? <EyeOff size={17} /> : <Eye size={17} />}
      </button>
    </div>
  );
});

export const Select = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement> & { invalid?: boolean }>(function Select(
  { className, invalid, children, ...rest },
  ref,
) {
  return (
    <select ref={ref} className={cx(inputBase, "appearance-none [color-scheme:dark]", invalid ? "border-rose/60" : "hairline", className)} {...rest}>
      {children}
    </select>
  );
});

/** Pill-style single choice (e.g. sex). */
export function Segmented<T extends string>({ value, onChange, options, name }: { value: T | undefined; onChange: (v: T) => void; options: { value: T; label: string }[]; name: string }) {
  return (
    <div role="radiogroup" aria-label={name} className="grid auto-cols-fr grid-flow-col gap-1 rounded-2xl border hairline bg-white/[0.03] p-1">
      {options.map((o) => (
        <button
          type="button"
          role="radio"
          aria-checked={value === o.value}
          key={o.value}
          onClick={() => onChange(o.value)}
          className={cx(
            "relative h-10 rounded-xl text-[14px] transition-colors",
            value === o.value ? "text-ink-950" : "text-white/60 hover:text-white",
          )}
        >
          {value === o.value && <motion.span layoutId={`seg-${name}`} className="absolute inset-0 rounded-xl bg-white" transition={{ type: "spring", stiffness: 500, damping: 35 }} />}
          <span className="relative">{o.label}</span>
        </button>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------- Surfaces

/** Surface with a soft gradient border; pass `accent` to tint the border in a theme colour. */
export function Card({ className, children, as: Tag = "div" }: { className?: string; children: ReactNode; as?: "div" | "section" | "article" }) {
  return <Tag className={cx("accent-card rounded-[24px]", className)}>{children}</Tag>;
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cx("animate-pulse rounded-2xl bg-white/[0.06]", className)} />;
}

export function EmptyState({ icon, title, body, action }: { icon: ReactNode; title: string; body?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center rounded-[24px] border border-dashed border-white/12 px-6 py-12 text-center">
      <div className="grid h-14 w-14 place-items-center rounded-2xl bg-white/[0.05] text-2xl text-white/60">{icon}</div>
      <h3 className="mt-4 text-[17px] font-semibold">{title}</h3>
      {body && <p className="mt-1.5 max-w-sm text-[14px] text-white/50">{body}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function Badge({ children, tone = "neutral" }: { children: ReactNode; tone?: "neutral" | "teal" | "violet" | "apricot" | "rose" }) {
  return (
    <span
      className={cx(
        "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11.5px] font-medium",
        tone === "neutral" && "bg-white/[0.07] text-white/70",
        tone === "teal" && "bg-teal/15 text-teal",
        tone === "violet" && "bg-violet/15 text-violet",
        tone === "apricot" && "bg-apricot/15 text-apricot",
        tone === "rose" && "bg-rose/15 text-rose",
      )}
    >
      {children}
    </span>
  );
}

/** Quiet avatar: emoji or initial on soft glass with a hairline ring. `glow` = a faint brand halo (selected person). */
export function Avatar({ name, emoji, size = 44, glow = false }: { name: string; emoji?: string | null; size?: number; seed?: string; glow?: boolean }) {
  return (
    <span
      className="grid shrink-0 place-items-center rounded-full bg-gradient-to-b from-white/[0.12] to-white/[0.03] font-medium text-white/85 ring-1 ring-white/[0.14]"
      style={{
        width: size,
        height: size,
        fontSize: emoji ? size * 0.5 : size * 0.38,
        boxShadow: glow ? `0 0 0 1px color-mix(in srgb, var(--color-violet) 35%, transparent), 0 8px ${size * 0.5}px -${size * 0.15}px color-mix(in srgb, var(--color-violet) 45%, transparent)` : undefined,
      }}
      aria-hidden
    >
      {emoji || name.trim().charAt(0).toUpperCase()}
    </span>
  );
}

export function PageHeader({ title, subtitle, action }: { title: ReactNode; subtitle?: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-[clamp(1.7rem,3.2vw,2.4rem)] font-semibold leading-tight tracking-[-0.03em]">{title}</h1>
        {subtitle && <p className="mt-1.5 text-[15px] text-white/50">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

// ---------------------------------------------------------------- Modal

export function Modal({ open, onClose, title, children, wide }: { open: boolean; onClose: () => void; title: string; children: ReactNode; wide?: boolean }) {
  const titleId = useId();
  const panel = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;

  // Keyboard and screen-reader friendly: focus moves into the dialog, Tab stays inside it, Escape closes it,
  // and focus goes back to whatever opened it.
  useEffect(() => {
    if (!open) return;
    const opener = document.activeElement as HTMLElement | null;
    const focusables = () =>
      [...(panel.current?.querySelectorAll<HTMLElement>('a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])') ?? [])];
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") return close.current();
      if (e.key !== "Tab") return;
      const f = focusables();
      if (!f.length) return;
      if (e.shiftKey && document.activeElement === f[0]) {
        e.preventDefault();
        f[f.length - 1].focus();
      } else if (!e.shiftKey && document.activeElement === f[f.length - 1]) {
        e.preventDefault();
        f[0].focus();
      }
    };
    document.addEventListener("keydown", onKey);
    const raf = requestAnimationFrame(() => {
      if (panel.current?.contains(document.activeElement)) return; // an autoFocus field already took it
      (panel.current?.querySelector<HTMLElement>("input,select,textarea") ?? focusables()[0])?.focus();
    });
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
      opener?.focus?.();
    };
  }, [open]);

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-[70] flex items-end justify-center sm:items-center sm:p-6" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} />
          <motion.div
            ref={panel}
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            className={cx(
              "relative max-h-[92svh] w-full overflow-y-auto rounded-t-[28px] border hairline bg-ink-900/95 p-6 shadow-2xl backdrop-blur-xl sm:rounded-[28px] sm:p-8",
              wide ? "sm:max-w-2xl" : "sm:max-w-lg",
            )}
            initial={{ y: 40, opacity: 0, scale: 0.98 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: 30, opacity: 0, scale: 0.98 }}
            transition={{ type: "spring", stiffness: 380, damping: 32 }}
          >
            <div className="mb-6 flex items-center justify-between gap-4">
              <h2 id={titleId} className="text-[20px] font-semibold tracking-tight">
                {title}
              </h2>
              <button onClick={onClose} aria-label="Close" className="grid h-9 w-9 place-items-center rounded-full text-white/60 hover:bg-white/10 hover:text-white">
                <X size={18} />
              </button>
            </div>
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}

export { cx };
