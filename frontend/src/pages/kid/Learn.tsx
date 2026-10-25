import { AnimatePresence, motion } from "motion/react";
import { ArrowLeft, ArrowRight, Check, RotateCcw, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { type Module, useModules, useSaveProgress } from "../../api/queries5";
import { Markdown } from "../../components/app/Markdown";
import { cx, Skeleton } from "../../components/app/ui";
import { SpeakButton, useGlossWrap } from "./Glossary";
import { KCard } from "./KidHome";
import { useKid } from "./KidContext";

const EASE = [0.16, 1, 0.3, 1] as const;

export const TOPICS: Record<string, [string, string]> = {
  body: ["🫶", "My body"],
  safety: ["🛡️", "Staying safe"],
  hygiene: ["🧼", "Keeping clean"],
  feelings: ["💛", "Feelings"],
  nutrition: ["🥗", "Food"],
  puberty: ["🌱", "Growing up"],
};

export default function LearnPage() {
  const { p, teen } = useKid();
  const modules = useModules(p.id);
  const groups = useMemo(() => {
    const g = new Map<string, Module[]>();
    for (const m of modules.data ?? []) g.set(m.topic, [...(g.get(m.topic) ?? []), m]);
    return [...g.entries()];
  }, [modules.data]);

  return (
    <div>
      <h1 className={cx("text-[clamp(2rem,7vw,2.8rem)] leading-[1.05] tracking-tight", teen ? "font-semibold tracking-[-0.04em]" : "font-bold")}>
        {teen ? <>Things worth <span className="font-serif font-normal italic">knowing</span></> : "Let's learn!"}
      </h1>
      <p className="k-muted mt-2 text-[15.5px]">{teen ? "Short, honest reads. New ones unlock as you grow." : "Tap a lesson. Underlined words have a meaning you can tap too."}</p>
      <div className="mt-6 space-y-6">
        {modules.isLoading && [0, 1].map((i) => <Skeleton key={i} className="h-28 rounded-[28px]" />)}
        {groups.map(([topic, list], gi) => (
          <section key={topic}>
            <h2 className="k-muted mb-2 flex items-center gap-2 px-1 text-[13px] font-semibold uppercase tracking-[0.12em]">
              <span className="text-[16px]">{TOPICS[topic]?.[0] ?? "📘"}</span> {TOPICS[topic]?.[1] ?? topic}
            </h2>
            <div className="grid gap-3 sm:grid-cols-2">
              {list.map((m, i) => (
                <motion.div key={m.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.04 * (gi * 2 + i), duration: 0.5, ease: EASE }}>
                  <Link to={`/kid/learn/${m.slug}`} className="k-card flex items-center gap-3 rounded-[24px] p-4 transition-transform active:scale-[0.98]">
                    <span className="min-w-0 flex-1">
                      <span className="block text-[16.5px] font-semibold leading-snug">{m.title}</span>
                      <span className="k-muted text-[12.5px]">{m.quiz.length ? `${m.quiz.length} quiz question${m.quiz.length > 1 ? "s" : ""}` : "Quick read"}</span>
                    </span>
                    {m.status === "completed" ? (
                      <span className="k-good-bg k-good grid h-9 w-9 place-items-center rounded-full"><Check size={17} strokeWidth={3} /></span>
                    ) : m.status === "started" ? (
                      <span className="k-soft rounded-full px-2.5 py-1 text-[11.5px] font-semibold">Continue</span>
                    ) : (
                      <span className="k-faint"><ArrowRight size={18} /></span>
                    )}
                  </Link>
                </motion.div>
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- one lesson

type Q = { q: string; options: string[]; answer: number };

export function LessonPage() {
  const { slug } = useParams();
  const { p, teen } = useKid();
  const modules = useModules(p.id);
  const save = useSaveProgress(p.id);
  const navigate = useNavigate();
  const wrap = useGlossWrap();
  const m = modules.data?.find((x) => x.slug === slug);
  const cards = useMemo(() => (m ? m.body.split(/\n{2,}/).filter((c) => c.trim()) : []), [m]);
  const quiz = (m?.quiz ?? []) as Q[];
  const [step, setStep] = useState(0);
  const [attempt, setAttempt] = useState(0);
  const started = useRef(false);

  useEffect(() => {
    if (m && m.status === "new" && !started.current) {
      started.current = true;
      save.mutate({ moduleId: m.id, status: "started" });
    }
  }, [m, save]);

  if (modules.isLoading) return <Skeleton className="h-80 rounded-[28px]" />;
  if (!m) return <KCard><p className="text-[17px]">That lesson isn't available. <Link to="/kid/learn" className="k-accent font-semibold">See all lessons</Link></p></KCard>;

  const total = cards.length + (quiz.length ? 1 : 0);
  const inQuiz = step >= cards.length;

  return (
    <div>
      <div className="mb-4 flex items-center gap-3">
        <button onClick={() => navigate("/kid/learn")} aria-label="Back to lessons" className="k-card grid h-10 w-10 shrink-0 place-items-center rounded-full"><X size={18} /></button>
        <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-[var(--k-line)]">
          <motion.div className="k-grad h-full rounded-full" animate={{ width: `${((step + 1) / total) * 100}%` }} transition={{ duration: 0.5, ease: EASE }} />
        </div>
        <span className="k-muted w-10 text-right text-[13px] tabular-nums">{Math.min(step + 1, total)}/{total}</span>
      </div>
      <h1 className={cx("mb-4 text-[clamp(1.7rem,6vw,2.3rem)] leading-tight tracking-tight", teen ? "font-semibold" : "font-bold")}>{m.title}</h1>

      <AnimatePresence mode="wait">
        {!inQuiz ? (
          <motion.div key={step} initial={{ opacity: 0, x: 30 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -30 }} transition={{ duration: 0.35, ease: EASE }}>
            <KCard className="min-h-[220px]">
              <div className="flex items-start gap-3">
                <Markdown text={cards[step]} wrap={wrap} className={cx("flex-1 leading-relaxed", teen ? "text-[17px]" : "text-[19px]")} strong="font-bold" />
                <SpeakButton id={`card-${m.slug}-${step}`} text={cards[step]} label="Read this to me" />
              </div>
            </KCard>
            <div className="mt-4 flex gap-2">
              {step > 0 && (
                <button onClick={() => setStep(step - 1)} className="k-card grid h-14 w-14 place-items-center rounded-full" aria-label="Back"><ArrowLeft size={20} /></button>
              )}
              <button
                onClick={() => {
                  if (step + 1 < cards.length || quiz.length) setStep(step + 1);
                  else save.mutate({ moduleId: m.id, status: "completed" }, { onSuccess: () => setStep(total) });
                }}
                className="k-btn flex h-14 flex-1 items-center justify-center gap-2 rounded-full text-[17px] font-semibold"
              >
                {step + 1 < cards.length ? "Next" : quiz.length ? "Quiz time!" : "Finish"} <ArrowRight size={19} />
              </button>
            </div>
          </motion.div>
        ) : step < total || quiz.length ? (
          <motion.div key={`quiz-${attempt}`} initial={{ opacity: 0, x: 30 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.35, ease: EASE }}>
            <Quiz quiz={quiz} onDone={(score) => save.mutateAsync({ moduleId: m.id, status: "completed", score })} onRetry={() => setAttempt((a) => a + 1)} />
          </motion.div>
        ) : (
          <Finished key="done" />
        )}
      </AnimatePresence>
    </div>
  );
}

function Quiz({ quiz, onDone, onRetry }: { quiz: Q[]; onDone: (score: number) => Promise<unknown>; onRetry: () => void }) {
  const [i, setI] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [right, setRight] = useState(0);
  const [done, setDone] = useState(false);
  const wrap = useGlossWrap();
  const q = quiz[i];

  if (done) return <Finished score={right} of={quiz.length} onRetry={onRetry} />;
  const correct = picked === q.answer;

  const next = async () => {
    const score = right + (correct ? 1 : 0);
    if (i + 1 < quiz.length) {
      setRight(score);
      setI(i + 1);
      setPicked(null);
    } else {
      setRight(score);
      await onDone(score);
      setDone(true);
    }
  };

  return (
    <KCard>
      <div className="k-accent text-[12px] font-semibold uppercase tracking-[0.12em]">Question {i + 1} of {quiz.length}</div>
      <div className="mt-2 flex items-start gap-3">
        <h2 className="flex-1 text-[21px] font-semibold leading-snug"><Markdown text={q.q} wrap={wrap} className="" strong="font-bold" /></h2>
        <SpeakButton id={`q-${i}`} text={`${q.q} ${q.options.join(". ")}`} label="Read the question" />
      </div>
      <div className="mt-5 space-y-2.5">
        {q.options.map((o, j) => {
          const state = picked === null ? "idle" : j === q.answer ? "right" : j === picked ? "wrong" : "dim";
          return (
            <motion.button
              key={o}
              whileTap={picked === null ? { scale: 0.97 } : undefined}
              animate={state === "wrong" ? { x: [0, -8, 8, -5, 5, 0] } : {}}
              disabled={picked !== null}
              onClick={() => setPicked(j)}
              className={cx(
                "flex w-full items-center justify-between gap-3 rounded-2xl px-4 py-3.5 text-left text-[16.5px] font-medium transition-colors",
                state === "right" ? "k-good-bg k-good" : state === "wrong" ? "bg-rose-500/15 text-rose-600" : "k-soft",
                state === "dim" && "opacity-50",
              )}
            >
              {o}
              {state === "right" && <Check size={20} strokeWidth={3} />}
              {state === "wrong" && <X size={20} strokeWidth={3} />}
            </motion.button>
          );
        })}
      </div>
      {picked !== null && (
        <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="mt-5 flex items-center justify-between gap-3">
          <p className="text-[16px] font-semibold">{correct ? "Yes! That's right 🎉" : "Not quite. The green one is right."}</p>
          <button onClick={next} className="k-btn flex h-12 items-center gap-2 rounded-full px-6 text-[15px] font-semibold">
            {i + 1 < quiz.length ? "Next" : "Finish"} <ArrowRight size={18} />
          </button>
        </motion.div>
      )}
    </KCard>
  );
}

function Finished({ score, of, onRetry }: { score?: number; of?: number; onRetry?: () => void }) {
  const { mascot } = useKid();
  const perfect = of !== undefined && score === of;
  return (
    <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} transition={{ type: "spring", stiffness: 260, damping: 20 }}>
      <KCard className="relative overflow-hidden text-center">
        {perfect && <Burst />}
        <motion.div className="text-[72px] leading-none" animate={{ rotate: [0, -12, 12, -6, 0], y: [0, -10, 0] }} transition={{ duration: 1.2 }}>{mascot.emoji}</motion.div>
        <h2 className="mt-4 text-[26px] font-bold tracking-tight">{perfect ? "Perfect score!" : "Lesson done!"}</h2>
        {of !== undefined && <p className="k-muted mt-1 text-[16px]">You got {score} out of {of}.</p>}
        <p className="k-muted mt-1 text-[15px]">{mascot.name} is proud of you.</p>
        <div className="mt-6 flex justify-center gap-2">
          {onRetry && !perfect && (
            <button onClick={onRetry} className="k-soft flex h-12 items-center gap-2 rounded-full px-5 text-[15px] font-medium"><RotateCcw size={16} /> Try again</button>
          )}
          <Link to="/kid/learn" className="k-btn flex h-12 items-center rounded-full px-6 text-[15px] font-semibold">More lessons</Link>
        </div>
      </KCard>
    </motion.div>
  );
}

/** A small celebratory burst of stars. */
function Burst() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0">
      {Array.from({ length: 14 }).map((_, i) => {
        const a = (i / 14) * Math.PI * 2;
        return (
          <motion.span key={i} className="absolute left-1/2 top-16 text-[22px]"
            initial={{ x: 0, y: 0, opacity: 1, scale: 0.4 }}
            animate={{ x: Math.cos(a) * 140, y: Math.sin(a) * 110, opacity: 0, scale: 1.1 }}
            transition={{ duration: 1.3, ease: "easeOut", delay: 0.1 }}>
            {i % 2 ? "⭐" : "✨"}
          </motion.span>
        );
      })}
    </div>
  );
}
