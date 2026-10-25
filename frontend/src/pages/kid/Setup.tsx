/** First visit: the child (or, for toddlers, the grown-up holding the phone) makes the window theirs. */
import { AnimatePresence, motion } from "motion/react";
import { ArrowLeft, ArrowRight, Check } from "lucide-react";
import { useState } from "react";
import { useSetPreferences } from "../../api/queries5";
import { cx } from "../../components/app/ui";
import { firstName } from "../../lib/format";
import { useKid } from "./KidContext";
import { MASCOTS } from "./mascots";
import { DISLIKES, INTERESTS, PALETTES } from "./personal";

const EASE = [0.16, 1, 0.3, 1] as const;
const MAX_LOVES = 5;

function Chip({ on, onClick, emoji, label, size = "md" }: { on: boolean; onClick: () => void; emoji: string; label: string; size?: "md" | "lg" }) {
  return (
    <motion.button
      type="button"
      whileTap={{ scale: 0.95 }}
      onClick={onClick}
      aria-pressed={on}
      className={cx(
        "k-card relative flex flex-col items-center justify-center gap-1.5 text-center font-bold transition-colors",
        size === "lg" ? "aspect-square text-[15px]" : "px-2 py-3.5 text-[14px]",
        on && "k-accent-bg",
      )}
    >
      {on && <span className="absolute right-2 top-2 grid h-6 w-6 place-items-center rounded-full bg-[var(--k-surface)] text-[var(--k-ink)]"><Check size={14} strokeWidth={3} /></span>}
      <span className={size === "lg" ? "text-[44px] leading-none" : "text-[32px] leading-none"}>{emoji}</span>
      <span className="leading-tight">{label}</span>
    </motion.button>
  );
}

export function BuddyGrid({ value, onChange }: { value: string | null; onChange: (k: string) => void }) {
  const { stage } = useKid();
  const older = stage.look === "calm";
  const list = older ? [...MASCOTS.filter((m) => m.teen), ...MASCOTS.filter((m) => !m.teen)] : MASCOTS.filter((m) => !m.teen);
  return (
    <div className="grid grid-cols-3 gap-3 sm:grid-cols-4">
      {list.map((m) => <Chip key={m.key} size="lg" on={value === m.key} onClick={() => onChange(m.key)} emoji={m.emoji} label={m.name} />)}
    </div>
  );
}

export function LovesGrid({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) {
  const toggle = (k: string) => onChange(value.includes(k) ? value.filter((x) => x !== k) : value.length < MAX_LOVES ? [...value, k] : value);
  return (
    <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-4">
      {INTERESTS.map((i) => <Chip key={i.key} on={value.includes(i.key)} onClick={() => toggle(i.key)} emoji={i.emoji} label={i.label} />)}
    </div>
  );
}

export function NotForMeGrid({ value, loves, onChange }: { value: string[]; loves: string[]; onChange: (v: string[]) => void }) {
  const toggle = (k: string) => onChange(value.includes(k) ? value.filter((x) => x !== k) : [...value, k]);
  const options = [...DISLIKES, ...INTERESTS.filter((i) => !loves.includes(i.key))];
  return (
    <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-4">
      {options.map((o) => <Chip key={o.key} on={value.includes(o.key)} onClick={() => toggle(o.key)} emoji={o.emoji} label={o.label} />)}
    </div>
  );
}

export function ColourGrid({ value, onChange }: { value: string | null; onChange: (k: string) => void }) {
  return (
    <div className="grid grid-cols-4 gap-3">
      {PALETTES.map((c) => (
        <motion.button key={c.key} type="button" whileTap={{ scale: 0.92 }} onClick={() => onChange(c.key)} aria-pressed={value === c.key} aria-label={c.label}
          className="flex flex-col items-center gap-1.5">
          <span className="grid aspect-square w-full place-items-center rounded-[18px] border-[2.5px] border-[var(--k-ink)]"
            style={{ background: c.swatch, boxShadow: value === c.key ? "0 0 0 4px var(--k-bg), 0 0 0 7px var(--k-ink)" : undefined }}>
            {value === c.key && <Check size={26} strokeWidth={3.5} color={c.key === "sunflower" ? "#1f1b16" : "#fff"} />}
          </span>
          <span className="text-[12.5px] font-bold">{c.label}</span>
        </motion.button>
      ))}
    </div>
  );
}

type Step = "buddy" | "loves" | "nope" | "colour";

export function Setup() {
  const { p, stage } = useKid();
  const save = useSetPreferences(p.id);
  const [step, setStep] = useState<Step>("buddy");
  const [mascot, setMascot] = useState<string | null>(p.mascot ?? null);
  const [loves, setLoves] = useState<string[]>(p.interests ?? []);
  const [nope, setNope] = useState<string[]>(p.dislikes ?? []);
  const [colour, setColour] = useState<string | null>(p.kid_color ?? null);
  const name = firstName(p.display_name);
  const grownUp = stage.togetherMode; // a toddler can't do this; the grown-up sets it up

  const copy: Record<Step, [string, string]> = grownUp
    ? {
        buddy: [`Set up ${name}'s play space`, `Pick a friendly buddy for ${name}. Let them point at the one they like!`],
        loves: [`What does ${name} love?`, "Pick up to 5. We'll use them in words and pictures."],
        nope: ["Anything to avoid?", `Things ${name} doesn't like. You can skip this.`],
        colour: [`${name}'s favourite colour`, "This becomes the colour of their space."],
      }
    : stage.look === "calm"
      ? {
          buddy: ["Make it yours", "Pick a guide. They'll answer your questions privately."],
          loves: ["What are you into?", "Pick up to 5. Examples and words will match them."],
          nope: ["Anything you'd rather avoid?", "Optional. We'll keep it out of your feed and chats."],
          colour: ["Pick your colour", "Midnight is the dark one."],
        }
      : {
          buddy: [`Hi ${name}! Pick your buddy`, "Your buddy helps you learn and answers your questions."],
          loves: ["What do you love?", "Pick up to 5 things!"],
          nope: ["What's not for you?", "Tap anything you don't like. Or skip!"],
          colour: ["Pick your favourite colour", "Your space will be this colour."],
        };

  const order: Step[] = ["buddy", "loves", "nope", "colour"];
  const i = order.indexOf(step);
  const canNext = step === "buddy" ? !!mascot : step === "colour" ? !!colour : true;
  const next = () => {
    if (i < order.length - 1) setStep(order[i + 1]);
    else save.mutate({ mascot: mascot!, interests: loves, dislikes: nope.filter((n) => !loves.includes(n)), kid_color: colour! });
  };

  return (
    <div className="mx-auto flex min-h-svh max-w-2xl flex-col px-5 pb-8 pt-8">
      <div className="mb-6 flex gap-1.5" aria-label={`Step ${i + 1} of 4`}>
        {order.map((s, j) => <span key={s} className={cx("h-2 flex-1 rounded-full border-2 border-[var(--k-ink)]", j <= i ? "bg-[var(--k-accent)]" : "bg-[var(--k-surface)]")} />)}
      </div>
      <AnimatePresence mode="wait">
        <motion.div key={step} initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -24 }} transition={{ duration: 0.35, ease: EASE }} className="flex-1">
          <h1 className="text-[clamp(1.9rem,6vw,2.6rem)] font-extrabold leading-[1.08] tracking-tight">{copy[step][0]}</h1>
          <p className="k-muted mt-2 text-[16px] font-semibold">{copy[step][1]}</p>
          <div className="mt-6">
            {step === "buddy" && <BuddyGrid value={mascot} onChange={setMascot} />}
            {step === "loves" && <LovesGrid value={loves} onChange={setLoves} />}
            {step === "nope" && <NotForMeGrid value={nope} loves={loves} onChange={setNope} />}
            {step === "colour" && <ColourGrid value={colour} onChange={setColour} />}
          </div>
        </motion.div>
      </AnimatePresence>
      <div className="sticky bottom-4 mt-8 flex gap-3">
        {i > 0 && (
          <button onClick={() => setStep(order[i - 1])} aria-label="Back" className="k-btn k-btn-quiet grid h-14 w-14 shrink-0 place-items-center rounded-full"><ArrowLeft size={22} /></button>
        )}
        <button onClick={next} disabled={!canNext || save.isPending} className="k-btn flex h-14 flex-1 items-center justify-center gap-2 rounded-full text-[17px] font-extrabold disabled:opacity-40">
          {step === "nope" && !nope.length ? "Skip" : i === order.length - 1 ? (save.isPending ? "Saving…" : "All done!") : "Next"} <ArrowRight size={20} />
        </button>
      </div>
    </div>
  );
}
