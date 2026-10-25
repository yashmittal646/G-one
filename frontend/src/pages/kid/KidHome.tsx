import { motion } from "motion/react";
import { ArrowRight, Check, Flame, Lock, Pill, Star } from "lucide-react";
import type { ReactNode } from "react";
import { Link } from "react-router";
import { toast } from "sonner";
import { useDoses, useLogDose } from "../../api/queries";
import { useLearnWord, useLogMood, useModules, useMood } from "../../api/queries5";
import { cx, Skeleton } from "../../components/app/ui";
import { firstName, isoToday, slotLabel } from "../../lib/format";
import { SpeakButton } from "./Glossary";
import { useKid } from "./KidContext";

const EASE = [0.16, 1, 0.3, 1] as const;

export function KCard({ children, className, index = 0 }: { children: ReactNode; className?: string; index?: number }) {
  return (
    <motion.section initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, delay: 0.06 * index, ease: EASE }}
      className={cx("k-card rounded-[28px] p-5 sm:p-6", className)}>
      {children}
    </motion.section>
  );
}

export function KLabel({ icon, children }: { icon?: ReactNode; children: ReactNode }) {
  return <div className="k-accent mb-2 flex items-center gap-1.5 text-[12px] font-semibold uppercase tracking-[0.12em]">{icon}{children}</div>;
}

const hello = () => {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
};

export default function KidHome() {
  const { p, teen } = useKid();
  return (
    <div className="space-y-4">
      <motion.header initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.7, ease: EASE }} className="pb-2">
        <p className="k-muted text-[15px] font-medium">{hello()},</p>
        {teen ? (
          <h1 className="mt-1 text-[clamp(2.2rem,7vw,3.2rem)] font-semibold leading-[1.02] tracking-[-0.04em]">
            <span className="font-serif font-normal italic text-gradient">{firstName(p.display_name)}</span>.
          </h1>
        ) : (
          <h1 className="mt-1 text-[clamp(2.2rem,8vw,3.2rem)] font-bold leading-[1.02] tracking-tight">{firstName(p.display_name)} ✨</h1>
        )}
      </motion.header>
      <Quest />
      <WordOfTheDay />
      <div className="grid gap-4 sm:grid-cols-2">
        <Medicines />
        <MoodCheck />
      </div>
      <AskBuddy />
    </div>
  );
}

// ---------------------------------------------------------------- today's lesson

function Quest() {
  const { p, teen } = useKid();
  const modules = useModules(p.id);
  if (modules.isLoading) return <Skeleton className="h-36 rounded-[28px]" />;
  const all = modules.data ?? [];
  const done = all.filter((m) => m.status === "completed").length;
  const next = all.find((m) => m.status === "started") ?? all.find((m) => m.status !== "completed");
  return (
    <KCard index={0}>
      <KLabel icon={<Star size={14} fill="currentColor" />}>{teen ? "Next to read" : "Today's quest"}</KLabel>
      {next ? (
        <Link to={`/kid/learn/${next.slug}`} className="group flex items-center justify-between gap-4">
          <div className="min-w-0">
            <div className="text-[20px] font-semibold leading-snug tracking-tight">{next.title}</div>
            <div className="mt-3 h-2.5 w-full max-w-xs overflow-hidden rounded-full bg-[var(--k-line)]">
              <motion.div className="k-grad h-full rounded-full" initial={{ width: 0 }} animate={{ width: `${all.length ? (done / all.length) * 100 : 0}%` }} transition={{ duration: 1, ease: EASE }} />
            </div>
            <div className="k-muted mt-1.5 text-[13px]">{done} of {all.length} lessons done</div>
          </div>
          <span className="k-btn grid h-12 w-12 shrink-0 place-items-center rounded-full transition-transform group-hover:translate-x-0.5">
            <ArrowRight size={20} />
          </span>
        </Link>
      ) : (
        <div className="text-[18px] font-semibold">You finished every lesson! 🎉 New ones unlock as you grow.</div>
      )}
    </KCard>
  );
}

// ---------------------------------------------------------------- word of the day

function WordOfTheDay() {
  const { p, english } = useKid();
  const learn = useLearnWord(p.id);
  if (!english) return <Skeleton className="h-44 rounded-[28px]" />;
  const w = english.today;
  return (
    <KCard index={1}>
      <div className="flex items-start justify-between gap-3">
        <KLabel>Word of the day</KLabel>
        {english.streak > 0 && (
          <span className="k-soft flex items-center gap-1 rounded-full px-2.5 py-1 text-[12.5px] font-semibold">
            <Flame size={14} className="text-orange-500" /> {english.streak} day{english.streak > 1 ? "s" : ""}
          </span>
        )}
      </div>
      <div className="flex items-center gap-3">
        <h2 className="text-[38px] font-bold leading-none tracking-tight">{w.word}</h2>
        <SpeakButton id="wotd" text={`${w.word}. ${w.meaning}. ${w.example}`} label={`Hear ${w.word}`} />
      </div>
      <p className="mt-2 text-[17px] leading-snug">{w.meaning}</p>
      {w.translation && (
        <p className="mt-2 flex items-center gap-2 text-[16px]">
          <span className="k-faint text-[12px] font-semibold uppercase tracking-[0.12em]">{english.language_name}</span>
          <span className="font-semibold">{w.translation}</span>
          <SpeakButton id="wotd-tr" text={w.translation} locale={english.speech_locale} label={`Hear it in ${english.language_name}`} className="h-8 w-8" />
        </p>
      )}
      <p className="k-muted mt-3 text-[15px] italic">"{w.example}"</p>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        {english.today_learned ? (
          <span className="k-good-bg k-good inline-flex h-11 items-center gap-2 rounded-full px-5 text-[14.5px] font-semibold"><Check size={17} /> Learned today!</span>
        ) : (
          <motion.button whileTap={{ scale: 0.95 }} disabled={learn.isPending}
            onClick={() => learn.mutate(w.word, { onSuccess: () => toast.success(`"${w.word}" is now in your words ⭐`) })}
            className="k-btn inline-flex h-11 items-center gap-2 rounded-full px-5 text-[14.5px] font-semibold">
            <Star size={16} /> I learned it
          </motion.button>
        )}
        <Link to="/kid/words" className="k-soft inline-flex h-11 items-center rounded-full px-5 text-[14.5px] font-medium">Play a word game</Link>
      </div>
    </KCard>
  );
}

// ---------------------------------------------------------------- medicines

function Medicines() {
  const { p } = useKid();
  const today = isoToday();
  const doses = useDoses(p.id, today);
  const log = useLogDose(p.id);
  const list = doses.data ?? [];
  return (
    <KCard index={2}>
      <KLabel icon={<Pill size={14} />}>Medicines today</KLabel>
      {doses.isLoading ? (
        <Skeleton className="h-16" />
      ) : !list.length ? (
        <p className="k-muted text-[15px]">No medicines today. 🌈</p>
      ) : (
        <ul className="space-y-2">
          {list.map((d) => {
            const taken = d.status === "taken";
            return (
              <li key={d.medication_id + d.slot}>
                <motion.button
                  whileTap={{ scale: 0.97 }}
                  disabled={taken || log.isPending}
                  onClick={() => log.mutate({ medicationId: d.medication_id, body: { scheduled_on: today, slot: d.slot, status: "taken" } }, { onSuccess: () => toast.success("Well done! 💪") })}
                  className={cx("flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left transition-colors", taken ? "k-good-bg" : "k-soft")}
                >
                  <span className={cx("grid h-10 w-10 shrink-0 place-items-center rounded-full", taken ? "bg-[var(--k-good)] text-white" : "border-2 border-dashed border-[var(--k-faint)]")}>
                    {taken && <Check size={18} strokeWidth={3} />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] font-semibold">{d.name}</span>
                    <span className="k-muted block text-[12.5px]">{slotLabel(d.slot)}{d.dose ? ` · ${d.dose}` : ""} · {taken ? "done!" : "tap when done"}</span>
                  </span>
                </motion.button>
              </li>
            );
          })}
        </ul>
      )}
    </KCard>
  );
}

// ---------------------------------------------------------------- mood

const FACES = [
  [5, "😄", "Great"],
  [4, "🙂", "Good"],
  [3, "😐", "Okay"],
  [2, "😕", "Not great"],
  [1, "😢", "Sad"],
] as const;

function MoodCheck() {
  const { p, teen } = useKid();
  const mood = useMood(p.id);
  const save = useLogMood(p.id);
  const today = isoToday();
  const todays = mood.data?.entries.find((e) => e.logged_on === today);
  return (
    <KCard index={3}>
      <KLabel>How do you feel?</KLabel>
      <div className="flex justify-between gap-1">
        {FACES.map(([value, face, label]) => {
          const on = todays?.mood === value;
          return (
            <motion.button key={value} whileTap={{ scale: 0.85 }} aria-label={label} aria-pressed={on}
              onClick={() => save.mutate({ logged_on: today, mood: value, tags: todays?.tags ?? [] })}
              className={cx("grid h-12 w-12 place-items-center rounded-2xl text-[28px] transition-all", on ? "k-soft scale-110 shadow-sm" : todays ? "opacity-40 grayscale" : "hover:scale-110")}>
              {face}
            </motion.button>
          );
        })}
      </div>
      <p className="k-muted mt-3 flex items-center gap-1.5 text-[13px]">
        {todays ? (todays.mood <= 2 ? "Thanks for telling me. Want to talk to your buddy about it?" : "Thanks for checking in!") : "Tap a face. "}
        {!todays && <><Lock size={12} /> {teen ? "Private unless you choose to share it." : "Just for you."}</>}
      </p>
      {todays && todays.mood <= 2 && <Link to="/kid/buddy" className="k-accent mt-1 inline-block text-[14px] font-semibold">Talk to my buddy →</Link>}
    </KCard>
  );
}

// ---------------------------------------------------------------- ask buddy

function AskBuddy() {
  const { mascot, teen } = useKid();
  return (
    <KCard index={4}>
      <Link to="/kid/buddy" className="flex items-center gap-4">
        <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl text-[30px]" style={{ background: `${mascot.color}33` }}>{mascot.emoji}</span>
        <span className="min-w-0 flex-1">
          <span className="block text-[18px] font-semibold">Ask {mascot.name} anything</span>
          <span className="k-muted flex items-center gap-1.5 text-[13.5px]"><Lock size={12} /> Only you can see what you ask{teen ? "." : " 🔒"}</span>
        </span>
        <ArrowRight size={20} className="k-muted shrink-0" />
      </Link>
    </KCard>
  );
}
