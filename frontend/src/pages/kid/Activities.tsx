/** Play-together activities for little ones: nothing to read, everything is said out loud. */
import { AnimatePresence, motion } from "motion/react";
import { ArrowLeft, ArrowRight, Pause, Play, RotateCcw } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import type { Module } from "../../api/queries5";
import { cx } from "../../components/app/ui";
import { useKid } from "./KidContext";

type PointItem = { emoji: string; word: string; say: string };
type Step = { emoji: string; text: string; say: string; seconds?: number };

export function Celebrate({ title, again }: { title: string; again: () => void }) {
  const { mascot } = useKid();
  return (
    <motion.div initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: "spring", stiffness: 260, damping: 18 }}
      className="k-card relative overflow-hidden p-8 text-center">
      <Burst />
      <motion.div className="text-[84px] leading-none" animate={{ rotate: [0, -14, 14, -8, 0], y: [0, -14, 0] }} transition={{ duration: 1.1 }}>{mascot.emoji}</motion.div>
      <h2 className="mt-4 text-[30px] font-extrabold">{title}</h2>
      <div className="mt-6 flex justify-center gap-3">
        <button onClick={again} className="k-btn k-btn-quiet flex h-14 items-center gap-2 rounded-full px-6 text-[17px] font-extrabold"><RotateCcw size={18} /> Again</button>
        <Link to="/kid" className="k-btn flex h-14 items-center rounded-full px-7 text-[17px] font-extrabold">Home</Link>
      </div>
    </motion.div>
  );
}

function Burst() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0">
      {Array.from({ length: 12 }).map((_, i) => {
        const a = (i / 12) * Math.PI * 2;
        return (
          <motion.span key={i} className="absolute left-1/2 top-20 text-[24px]" initial={{ x: 0, y: 0, opacity: 1, scale: 0.4 }}
            animate={{ x: Math.cos(a) * 150, y: Math.sin(a) * 120, opacity: 0, scale: 1.2 }} transition={{ duration: 1.2, ease: "easeOut" }}>
            {["⭐", "🎉", "✨"][i % 3]}
          </motion.span>
        );
      })}
    </div>
  );
}

/** Tap a big picture: it bounces, the word appears, and it's said aloud ("Nose! Touch your nose!"). */
export function PointSay({ m, onDone }: { m: Module; onDone: () => void }) {
  const { speech } = useKid();
  const items = m.activity as PointItem[];
  const [seen, setSeen] = useState<Set<string>>(new Set());
  const [active, setActive] = useState<PointItem | null>(null);
  const [round, setRound] = useState(0);
  const finished = seen.size === items.length;
  const reported = useRef(false);

  useEffect(() => {
    if (finished && !reported.current) {
      reported.current = true;
      onDone();
    }
  }, [finished, onDone]);

  if (finished && !active)
    return <Celebrate title="You found them all!" again={() => { setSeen(new Set()); setRound((r) => r + 1); reported.current = true; }} />;

  return (
    <div key={round}>
      <p className="k-muted mb-4 text-[17px] font-bold">{m.body}</p>
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
        {items.map((it) => (
          <motion.button
            key={it.word}
            whileTap={{ scale: 0.92 }}
            animate={active?.word === it.word ? { y: [0, -16, 0], rotate: [0, -6, 6, 0] } : {}}
            transition={{ duration: 0.6 }}
            onClick={() => {
              setActive(it);
              setSeen((s) => new Set(s).add(it.word));
              speech.speak(`pt-${it.word}-${Date.now()}`, it.say, { rate: 0.85 });
            }}
            className={cx("k-card flex aspect-square flex-col items-center justify-center gap-2", seen.has(it.word) && "k-soft")}
            aria-label={it.word}
          >
            <span className="text-[72px] leading-none">{it.emoji}</span>
            <span className={cx("text-[22px] font-extrabold transition-opacity", seen.has(it.word) ? "opacity-100" : "opacity-0")}>{it.word}</span>
          </motion.button>
        ))}
      </div>
      <AnimatePresence>
        {active && (
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 20 }}
            className="k-card fixed inset-x-4 bottom-6 z-30 mx-auto flex max-w-md items-center gap-4 p-4" onClick={() => setActive(null)}>
            <span className="text-[48px] leading-none">{active.emoji}</span>
            <span className="flex-1 text-[19px] font-extrabold leading-snug">{active.say}</span>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/** One step at a time, said aloud; steps with `seconds` get a big countdown ("rub for 20 seconds"). */
export function Routine({ m, onDone }: { m: Module; onDone: () => void }) {
  const { speech, autoRead } = useKid();
  const steps = m.activity as Step[];
  const [i, setI] = useState(0);
  const [done, setDone] = useState(false);
  const step = steps[i];

  useEffect(() => {
    if (!done && step && autoRead) speech.speak(`rt-${m.slug}-${i}`, step.say, { rate: 0.88 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [i, done]);

  if (done) return <Celebrate title="All done! Great job!" again={() => { setI(0); setDone(false); }} />;

  return (
    <div>
      <div className="mb-4 flex gap-1.5">
        {steps.map((_, j) => <span key={j} className={cx("h-3 flex-1 rounded-full border-2 border-[var(--k-ink)]", j <= i ? "bg-[var(--k-accent)]" : "bg-[var(--k-surface)]")} />)}
      </div>
      <AnimatePresence mode="wait">
        <motion.div key={i} initial={{ opacity: 0, x: 40 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -40 }} transition={{ duration: 0.3 }}
          className="k-card flex min-h-[360px] flex-col items-center justify-center p-6 text-center">
          <motion.div className="text-[110px] leading-none" animate={{ scale: [1, 1.08, 1] }} transition={{ duration: 1.6, repeat: Infinity }}>{step.emoji}</motion.div>
          <h2 className="mt-5 text-[30px] font-extrabold leading-tight">{step.text}</h2>
          {step.seconds && <Countdown key={i} seconds={step.seconds} />}
          <button onClick={() => speech.speak(`rt-say-${i}`, step.say, { rate: 0.88 })} className="k-muted mt-4 text-[15px] font-bold underline underline-offset-4">Say it again</button>
        </motion.div>
      </AnimatePresence>
      <div className="mt-4 flex gap-3">
        {i > 0 && <button onClick={() => setI(i - 1)} aria-label="Back" className="k-btn k-btn-quiet grid h-16 w-16 place-items-center rounded-full"><ArrowLeft size={24} /></button>}
        <button
          onClick={() => {
            if (i + 1 < steps.length) setI(i + 1);
            else {
              setDone(true);
              onDone();
            }
          }}
          className="k-btn flex h-16 flex-1 items-center justify-center gap-2 rounded-full text-[20px] font-extrabold"
        >
          {i + 1 < steps.length ? "Next" : "Finished!"} <ArrowRight size={22} />
        </button>
      </div>
    </div>
  );
}

function Countdown({ seconds }: { seconds: number }) {
  const [left, setLeft] = useState(seconds);
  const [running, setRunning] = useState(false);
  useEffect(() => {
    if (!running || left <= 0) return;
    const t = setTimeout(() => setLeft((l) => l - 1), 1000);
    return () => clearTimeout(t);
  }, [running, left]);
  const pct = 1 - left / seconds;
  return (
    <div className="mt-6 flex items-center gap-4">
      <div className="relative grid h-24 w-24 place-items-center">
        <svg viewBox="0 0 36 36" className="absolute inset-0 -rotate-90">
          <circle cx="18" cy="18" r="15.5" fill="none" stroke="var(--k-soft)" strokeWidth="4" />
          <circle cx="18" cy="18" r="15.5" fill="none" stroke="var(--k-accent)" strokeWidth="4" strokeLinecap="round"
            strokeDasharray={`${pct * 97.4} 97.4`} style={{ transition: "stroke-dasharray 1s linear" }} />
        </svg>
        <span className="relative text-[30px] font-extrabold tabular-nums">{left === 0 ? "🎉" : left}</span>
      </div>
      {left > 0 && (
        <button onClick={() => setRunning((r) => !r)} className="k-btn flex h-14 items-center gap-2 rounded-full px-6 text-[17px] font-extrabold">
          {running ? <><Pause size={18} /> Pause</> : <><Play size={18} /> Start</>}
        </button>
      )}
    </div>
  );
}
