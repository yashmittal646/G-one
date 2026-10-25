import { AnimatePresence, motion } from "motion/react";
import { ArrowLeft, ArrowRight, Check, RotateCcw, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { type Module, useModules, useSaveProgress } from "../../api/queries5";
import { Markdown } from "../../components/app/Markdown";
import { cx, Skeleton } from "../../components/app/ui";
import { Celebrate, PointSay, Routine } from "./Activities";
import { SpeakButton, useGlossWrap } from "./Glossary";
import { KCard, KTitle, moduleEmoji, TOPICS } from "./kit";
import { useKid } from "./KidContext";

const EASE = [0.16, 1, 0.3, 1] as const;

export default function LearnPage() {
  const { p, stage } = useKid();
  const modules = useModules(p.id);
  const groups = useMemo(() => {
    const g = new Map<string, Module[]>();
    for (const m of modules.data ?? []) g.set(m.topic, [...(g.get(m.topic) ?? []), m]);
    return [...g.entries()];
  }, [modules.data]);

  if (!stage.reads)
    return (
      <div>
        <KTitle>Let's play!</KTitle>
        <div className="mt-5 grid grid-cols-2 gap-4">
          {modules.isLoading && [0, 1, 2, 3].map((i) => <Skeleton key={i} className="aspect-square rounded-[22px]" />)}
          {modules.data?.map((m, i) => (
            <motion.div key={m.id} initial={{ opacity: 0, scale: 0.92 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 0.04 * i, type: "spring", stiffness: 300, damping: 22 }}>
              <Link to={`/kid/learn/${m.slug}`} className="k-card relative flex aspect-square flex-col items-center justify-center gap-2 p-3 text-center active:translate-x-0.5 active:translate-y-0.5">
                {m.status === "completed" && <span className="k-good-bg k-good absolute right-2.5 top-2.5 grid h-8 w-8 place-items-center rounded-full"><Check size={16} strokeWidth={3} /></span>}
                <span className="text-[64px] leading-none">{moduleEmoji(m)}</span>
                <span className="text-[17px] font-extrabold leading-tight">{m.title}</span>
              </Link>
            </motion.div>
          ))}
        </div>
      </div>
    );

  const calm = stage.look === "calm";
  return (
    <div>
      <KTitle>{calm ? "Worth knowing" : "Let's learn!"}</KTitle>
      <p className="k-muted mt-2 text-[15.5px] font-semibold">
        {calm ? "Short, honest reads. New ones unlock as you grow." : "Tap a lesson. Underlined words have a meaning you can tap too."}
      </p>
      <div className="mt-6 space-y-6">
        {modules.isLoading && [0, 1].map((i) => <Skeleton key={i} className="h-28 rounded-[22px]" />)}
        {groups.map(([topic, list], gi) => (
          <section key={topic}>
            <h2 className="k-muted mb-2.5 flex items-center gap-2 px-1 text-[13px] font-extrabold uppercase tracking-[0.1em]">
              <span className="text-[17px]">{TOPICS[topic]?.[0] ?? "📘"}</span> {TOPICS[topic]?.[1] ?? topic}
            </h2>
            <div className="grid gap-3 sm:grid-cols-2">
              {list.map((m, i) => (
                <motion.div key={m.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.04 * (gi * 2 + i), duration: 0.5, ease: EASE }}>
                  <Link to={`/kid/learn/${m.slug}`} className="k-card flex items-center gap-3 p-4">
                    {!calm && <span className="k-tile grid h-12 w-12 shrink-0 place-items-center text-[26px]">{moduleEmoji(m)}</span>}
                    <span className="min-w-0 flex-1">
                      <span className="block text-[16.5px] font-bold leading-snug">{m.title}</span>
                      <span className="k-muted text-[12.5px] font-semibold">{m.kind !== "read" ? "Activity" : m.quiz.length ? `${m.quiz.length} quiz question${m.quiz.length > 1 ? "s" : ""}` : "Quick read"}</span>
                    </span>
                    {m.status === "completed" ? (
                      <span className="k-good-bg k-good grid h-9 w-9 place-items-center rounded-full"><Check size={17} strokeWidth={3} /></span>
                    ) : m.status === "started" ? (
                      <span className="k-soft rounded-full px-2.5 py-1 text-[11.5px] font-bold">Continue</span>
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

// ---------------------------------------------------------------- one lesson or activity

type Q = { q: string; options: string[]; answer: number };

export function LessonPage() {
  const { slug } = useParams();
  const { p } = useKid();
  const modules = useModules(p.id);
  const save = useSaveProgress(p.id);
  const navigate = useNavigate();
  const m = modules.data?.find((x) => x.slug === slug);
  const started = useRef(false);

  useEffect(() => {
    if (m && m.status === "new" && !started.current) {
      started.current = true;
      save.mutate({ moduleId: m.id, status: "started" });
    }
  }, [m, save]);

  const id = m?.id;
  const complete = useCallback(() => { if (id) save.mutate({ moduleId: id, status: "completed" }); }, [id, save]);

  if (modules.isLoading) return <Skeleton className="h-80 rounded-[22px]" />;
  if (!m) return <KCard><p className="text-[17px] font-semibold">That one isn't available. <Link to="/kid/learn" className="k-accent font-extrabold">See all</Link></p></KCard>;

  return (
    <div>
      <div className="mb-4 flex items-center gap-3">
        <button onClick={() => navigate("/kid/learn")} aria-label="Back" className="k-btn k-btn-quiet grid h-11 w-11 shrink-0 place-items-center rounded-full"><X size={19} /></button>
        <h1 className="text-[clamp(1.6rem,6vw,2.2rem)] font-extrabold leading-tight tracking-tight">{m.title}</h1>
      </div>
      {m.kind === "pointsay" ? <PointSay m={m} onDone={complete} /> : m.kind === "routine" ? <Routine m={m} onDone={complete} /> : <ReadLesson m={m} />}
    </div>
  );
}

function ReadLesson({ m }: { m: Module }) {
  const { p, stage, speech, autoRead } = useKid();
  const save = useSaveProgress(p.id);
  const wrap = useGlossWrap();
  const cards = useMemo(() => m.body.split(/\n{2,}/).filter((c) => c.trim()), [m]);
  const quiz = m.quiz as Q[];
  const [step, setStep] = useState(0);
  const [attempt, setAttempt] = useState(0);
  const total = cards.length + (quiz.length ? 1 : 0);
  const inQuiz = step >= cards.length;

  // Little readers hear each card as it appears.
  useEffect(() => {
    if (autoRead && step < cards.length) speech.speak(`card-${m.slug}-${step}-auto`, cards[step]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step]);

  return (
    <div>
      <div className="mb-4 flex items-center gap-3">
        <div className="h-3 flex-1 overflow-hidden rounded-full border-2 border-[var(--k-ink)] bg-[var(--k-surface)] [.kid-look-calm_&]:border-0 [.kid-look-calm_&]:bg-[var(--k-line)]">
          <motion.div className="h-full bg-[var(--k-accent)]" animate={{ width: `${(Math.min(step + 1, total) / total) * 100}%` }} transition={{ duration: 0.5, ease: EASE }} />
        </div>
        <span className="k-muted w-10 text-right text-[13px] font-bold tabular-nums">{Math.min(step + 1, total)}/{total}</span>
      </div>
      <AnimatePresence mode="wait">
        {!inQuiz ? (
          <motion.div key={step} initial={{ opacity: 0, x: 30 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -30 }} transition={{ duration: 0.3, ease: EASE }}>
            <KCard className="min-h-[220px]">
              <div className="flex items-start gap-3">
                <Markdown text={cards[step]} wrap={wrap} className={cx("flex-1 leading-relaxed", stage.look === "calm" ? "text-[17px]" : "text-[19px] font-semibold")} strong="font-extrabold" />
                <SpeakButton id={`card-${m.slug}-${step}`} text={cards[step]} label="Read this to me" />
              </div>
            </KCard>
            <div className="mt-4 flex gap-3">
              {step > 0 && <button onClick={() => setStep(step - 1)} className="k-btn k-btn-quiet grid h-14 w-14 place-items-center rounded-full" aria-label="Back"><ArrowLeft size={20} /></button>}
              <button
                onClick={() => {
                  if (step + 1 < cards.length || quiz.length) setStep(step + 1);
                  else save.mutate({ moduleId: m.id, status: "completed" }, { onSuccess: () => setStep(total) });
                }}
                className="k-btn flex h-14 flex-1 items-center justify-center gap-2 rounded-full text-[17px] font-extrabold"
              >
                {step + 1 < cards.length ? "Next" : quiz.length ? "Quiz time!" : "Finish"} <ArrowRight size={19} />
              </button>
            </div>
          </motion.div>
        ) : quiz.length ? (
          <motion.div key={`quiz-${attempt}`} initial={{ opacity: 0, x: 30 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.3, ease: EASE }}>
            <Quiz quiz={quiz} onDone={(score) => save.mutateAsync({ moduleId: m.id, status: "completed", score })} onRetry={() => setAttempt((a) => a + 1)} />
          </motion.div>
        ) : (
          <Celebrate key="done" title="Lesson done!" again={() => setStep(0)} />
        )}
      </AnimatePresence>
    </div>
  );
}

function Quiz({ quiz, onDone, onRetry }: { quiz: Q[]; onDone: (score: number) => Promise<unknown>; onRetry: () => void }) {
  const { mascot } = useKid();
  const [i, setI] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [right, setRight] = useState(0);
  const [done, setDone] = useState(false);
  const wrap = useGlossWrap();
  const q = quiz[i];

  if (done) {
    const perfect = right === quiz.length;
    return (
      <KCard className="text-center">
        <div className="text-[72px] leading-none">{perfect ? "🏆" : mascot.emoji}</div>
        <h2 className="mt-3 text-[26px] font-extrabold">{perfect ? "Perfect score!" : "Lesson done!"}</h2>
        <p className="k-muted mt-1 text-[16px] font-semibold">You got {right} out of {quiz.length}.</p>
        <div className="mt-5 flex justify-center gap-3">
          {!perfect && <button onClick={onRetry} className="k-btn k-btn-quiet flex h-12 items-center gap-2 rounded-full px-5 text-[15px] font-bold"><RotateCcw size={16} /> Try again</button>}
          <Link to="/kid/learn" className="k-btn flex h-12 items-center rounded-full px-6 text-[15px] font-extrabold">More</Link>
        </div>
      </KCard>
    );
  }
  const correct = picked === q.answer;
  const next = async () => {
    const score = right + (correct ? 1 : 0);
    setRight(score);
    if (i + 1 < quiz.length) {
      setI(i + 1);
      setPicked(null);
    } else {
      await onDone(score);
      setDone(true);
    }
  };

  return (
    <KCard>
      <div className="k-accent text-[12px] font-extrabold uppercase tracking-[0.1em]">Question {i + 1} of {quiz.length}</div>
      <div className="mt-2 flex items-start gap-3">
        <div className="flex-1 text-[21px] font-bold leading-snug"><Markdown text={q.q} wrap={wrap} className="" strong="font-extrabold" /></div>
        <SpeakButton id={`q-${i}`} text={`${q.q} ${q.options.join(". ")}`} label="Read the question" />
      </div>
      <div className="mt-5 space-y-2.5">
        {q.options.map((o, j) => {
          const state = picked === null ? "idle" : j === q.answer ? "right" : j === picked ? "wrong" : "dim";
          return (
            <motion.button key={o} disabled={picked !== null} animate={state === "wrong" ? { x: [0, -8, 8, -5, 5, 0] } : {}} onClick={() => setPicked(j)}
              className={cx("flex w-full items-center justify-between gap-3 rounded-2xl border-2 px-4 py-3.5 text-left text-[16.5px] font-bold",
                state === "right" ? "k-good-bg k-good border-current" : state === "wrong" ? "k-bad-bg k-bad border-current" : "k-soft border-transparent", state === "dim" && "opacity-50")}>
              {o}
              {state === "right" && <Check size={20} strokeWidth={3} />}
              {state === "wrong" && <X size={20} strokeWidth={3} />}
            </motion.button>
          );
        })}
      </div>
      {picked !== null && (
        <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="mt-5 flex items-center justify-between gap-3">
          <p className="text-[16px] font-extrabold">{correct ? "Yes! That's right 🎉" : "Not quite. The green one is right."}</p>
          <button onClick={next} className="k-btn flex h-12 items-center gap-2 rounded-full px-6 text-[15px] font-extrabold">{i + 1 < quiz.length ? "Next" : "Finish"} <ArrowRight size={18} /></button>
        </motion.div>
      )}
    </KCard>
  );
}
