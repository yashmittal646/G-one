import { format, parseISO } from "date-fns";
import { motion } from "motion/react";
import { ArrowRight, Check, Flame, HeartPulse, Lock, Star } from "lucide-react";
import { Link } from "react-router";
import { toast } from "sonner";
import { useAllergies, useAppointments, useDoses, useLogDose } from "../../api/queries";
import { useLearnWord, useLogMood, useModules, useMood } from "../../api/queries5";
import { cx, Skeleton } from "../../components/app/ui";
import { firstName, isoToday, slotLabel } from "../../lib/format";
import { SpeakButton } from "./Glossary";
import { useKid } from "./KidContext";
import { GameTiles, useGames } from "./Games";
import { KCard, KLabel, KTitle, moduleEmoji } from "./kit";

const EASE = [0.16, 1, 0.3, 1] as const;

const hello = () => {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
};

export default function KidHome() {
  const { stage } = useKid();
  if (stage.togetherMode) return <TotHome />;
  return (
    <div className="space-y-4">
      <Greeting />
      {stage.myHealth && <MyHealth />}
      <Quest />
      <WordOfTheDay />
      {(stage.meds !== "none" || stage.mood > 0) && (
        <div className="grid gap-4 sm:grid-cols-2">
          {stage.meds !== "none" && <Medicines />}
          {stage.mood > 0 && <MoodCheck />}
        </div>
      )}
      {!stage.reads && <GamesSection title="Games" />}
      {!stage.reads && <PlayTiles />}
      {stage.reads && <GamesSection title="Quick games" limit={2} />}
      {stage.chat !== "none" && <AskBuddy />}
    </div>
  );
}

function Greeting() {
  const { p, stage, loves } = useKid();
  const name = firstName(p.display_name);
  return (
    <motion.header initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, ease: EASE }} className="pb-1">
      <p className="k-muted text-[16px] font-bold">{hello()},</p>
      <KTitle>{name}{stage.look === "calm" ? "." : "!"}</KTitle>
      {stage.look !== "calm" && loves.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-2" aria-label="Things you love">
          {loves.map((l) => <span key={l.key} className="k-soft rounded-full px-3 py-1 text-[13px] font-bold">{l.emoji} {l.label}</span>)}
        </div>
      )}
    </motion.header>
  );
}

// ---------------------------------------------------------------- 0-2: play together

function TotHome() {
  const { p, speech } = useKid();
  const name = firstName(p.display_name);
  return (
    <div className="space-y-5">
      <motion.header initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="flex items-center gap-3">
        <KTitle>Hi {name}! 👋</KTitle>
        <SpeakButton id="tot-hi" text={`Hello ${name}! Let's play!`} label="Say hello" />
      </motion.header>
      <p className="k-soft rounded-2xl px-4 py-3 text-[14.5px] font-bold">Play together: hold the phone with {name} and tap a picture. Everything is said out loud.</p>
      <FirstWords />
      <GamesSection title="Games" />
      <section>
        <h2 className="mb-3 text-[20px] font-extrabold">Let's do it together</h2>
        <PlayTiles big />
      </section>
      <button onClick={() => speech.stop()} className="sr-only">Stop sound</button>
    </div>
  );
}

function FirstWords() {
  const { english } = useKid();
  if (!english) return <Skeleton className="h-44 rounded-[22px]" />;
  const w = english.today;
  return (
    <KCard>
      <KLabel>Word of the day</KLabel>
      <div className="flex items-center gap-5">
        <motion.span className="text-[92px] leading-none" animate={{ rotate: [0, -6, 6, 0] }} transition={{ duration: 2.4, repeat: Infinity, ease: "easeInOut" }}>{w.emoji ?? "⭐"}</motion.span>
        <div className="min-w-0 flex-1">
          <div className="text-[40px] font-extrabold leading-none">{w.word}</div>
          {w.translation && <div className="k-muted mt-2 text-[17px] font-bold">{english.language_name}: {w.translation}</div>}
          <div className="mt-3 flex gap-2">
            <SpeakButton id="fw-en" text={w.word} label={`Say ${w.word}`} className="h-12 w-12" />
            {w.translation && <SpeakButton id="fw-tr" text={w.translation} locale={english.speech_locale} label={`Say it in ${english.language_name}`} className="h-12 w-12" />}
          </div>
        </div>
      </div>
      <Link to="/kid/words" className="k-btn mt-5 flex h-12 items-center justify-center rounded-full text-[16px] font-extrabold">Find the picture game</Link>
    </KCard>
  );
}

function GamesSection({ title, limit = 4 }: { title: string; limit?: number }) {
  const games = useGames();
  if (!games.length) return null;
  return (
    <section>
      <div className="mb-3 flex items-baseline justify-between">
        <h2 className="text-[20px] font-extrabold">{title}</h2>
        {games.length > limit && <Link to="/kid/games" className="k-accent text-[15px] font-extrabold">All {games.length} →</Link>}
      </div>
      <GameTiles limit={limit} />
    </section>
  );
}

function PlayTiles({ big }: { big?: boolean }) {
  const { p } = useKid();
  const modules = useModules(p.id);
  const list = (modules.data ?? []).filter((m) => m.kind !== "read" || !big);
  if (modules.isLoading) return <Skeleton className="h-40 rounded-[22px]" />;
  if (!list.length) return null;
  return (
    <section>
      {!big && <h2 className="mb-3 text-[18px] font-extrabold">Let's play</h2>}
      <div className="grid grid-cols-2 gap-4">
        {list.slice(0, big ? 8 : 4).map((m, i) => (
          <motion.div key={m.id} initial={{ opacity: 0, scale: 0.92 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 0.05 * i, type: "spring", stiffness: 300, damping: 22 }}>
            <Link to={`/kid/learn/${m.slug}`} className="k-card relative flex aspect-square flex-col items-center justify-center gap-2 p-3 text-center">
              {m.status === "completed" && <span className="k-good-bg k-good absolute right-2.5 top-2.5 grid h-7 w-7 place-items-center rounded-full"><Check size={15} strokeWidth={3} /></span>}
              <span className="text-[60px] leading-none">{moduleEmoji(m)}</span>
              <span className="text-[16px] font-extrabold leading-tight">{m.title}</span>
            </Link>
          </motion.div>
        ))}
      </div>
    </section>
  );
}

// ---------------------------------------------------------------- today's lesson, named after what they love

function Quest() {
  const { p, stage, loves } = useKid();
  const modules = useModules(p.id);
  if (modules.isLoading) return <Skeleton className="h-36 rounded-[22px]" />;
  const all = modules.data ?? [];
  const done = all.filter((m) => m.status === "completed").length;
  const next = all.find((m) => m.status === "started") ?? all.find((m) => m.status !== "completed");
  const label = stage.look === "calm" ? "Next up" : loves[0]?.quest ?? "Today's quest";
  return (
    <KCard index={0}>
      <KLabel icon={stage.look === "calm" ? undefined : <span className="text-[15px]">{loves[0]?.emoji ?? <Star size={14} fill="currentColor" />}</span>}>{label}</KLabel>
      {next ? (
        <Link to={`/kid/learn/${next.slug}`} className="flex items-center justify-between gap-4">
          <div className="flex min-w-0 items-center gap-4">
            {stage.look !== "calm" && <span className="k-tile grid h-16 w-16 shrink-0 place-items-center text-[36px]">{moduleEmoji(next)}</span>}
            <div className="min-w-0">
              <div className="text-[21px] font-extrabold leading-snug tracking-tight">{next.title}</div>
              <div className="k-muted mt-1 text-[13.5px] font-bold">{done} of {all.length} done</div>
            </div>
          </div>
          <span className="k-btn grid h-12 w-12 shrink-0 place-items-center rounded-full"><ArrowRight size={21} /></span>
        </Link>
      ) : (
        <div className="text-[18px] font-extrabold">You finished everything! 🎉 New ones unlock as you grow.</div>
      )}
    </KCard>
  );
}

// ---------------------------------------------------------------- word of the day

function WordOfTheDay() {
  const { p, stage, english } = useKid();
  const learn = useLearnWord(p.id);
  if (!english) return <Skeleton className="h-44 rounded-[22px]" />;
  const w = english.today;
  const picture = stage.words === "picture";
  return (
    <KCard index={1}>
      <div className="flex items-start justify-between gap-3">
        <KLabel>Word of the day</KLabel>
        {english.streak > 0 && (
          <span className="k-soft flex items-center gap-1 rounded-full px-2.5 py-1 text-[12.5px] font-extrabold">
            <Flame size={14} className="k-accent" /> {english.streak} day{english.streak > 1 ? "s" : ""}
          </span>
        )}
      </div>
      <div className="flex items-center gap-4">
        {(picture || stage.look !== "calm") && w.emoji && <span className={picture ? "text-[76px] leading-none" : "text-[44px] leading-none"}>{w.emoji}</span>}
        <div className="min-w-0">
          <div className="flex items-center gap-3">
            <h2 className="text-[38px] font-extrabold leading-none tracking-tight">{w.word}</h2>
            <SpeakButton id="wotd" text={picture ? w.word : `${w.word}. ${w.meaning}. ${w.example}`} label={`Hear ${w.word}`} />
          </div>
          {!picture && <p className="mt-2 text-[17px] font-semibold leading-snug">{w.meaning}</p>}
        </div>
      </div>
      {w.translation && (
        <p className="mt-3 flex items-center gap-2 text-[16px]">
          <span className="k-faint text-[12px] font-extrabold uppercase tracking-[0.1em]">{english.language_name}</span>
          <span className="font-extrabold">{w.translation}</span>
          <SpeakButton id="wotd-tr" text={w.translation} locale={english.speech_locale} label={`Hear it in ${english.language_name}`} className="h-8 w-8" />
        </p>
      )}
      {!picture && <p className="k-muted mt-3 text-[15px] font-semibold italic">"{w.example}"</p>}
      <div className="mt-4 flex flex-wrap items-center gap-2">
        {english.today_learned ? (
          <span className="k-good-bg k-good inline-flex h-11 items-center gap-2 rounded-full px-5 text-[14.5px] font-extrabold"><Check size={17} /> Learned today!</span>
        ) : (
          <button disabled={learn.isPending} onClick={() => learn.mutate(w.word, { onSuccess: () => toast.success(`"${w.word}" is in your words ⭐`) })}
            className="k-btn inline-flex h-11 items-center gap-2 rounded-full px-5 text-[14.5px] font-extrabold">
            <Star size={16} /> I learned it
          </button>
        )}
        <Link to="/kid/words" className="k-btn k-btn-quiet inline-flex h-11 items-center rounded-full px-5 text-[14.5px] font-bold">{picture ? "Picture game" : "Word game"}</Link>
      </div>
    </KCard>
  );
}

// ---------------------------------------------------------------- medicines (6+ only)

function Medicines() {
  const { p, stage } = useKid();
  const today = isoToday();
  const doses = useDoses(p.id, today);
  const log = useLogDose(p.id);
  const list = doses.data ?? [];
  const withGrownUp = stage.meds === "grownup";
  if (!doses.isLoading && !list.length && withGrownUp) return null; // nothing to show a young child
  return (
    <KCard index={2}>
      <KLabel>{withGrownUp ? "Medicine time" : "Medicines today"}</KLabel>
      {doses.isLoading ? (
        <Skeleton className="h-16" />
      ) : !list.length ? (
        <p className="k-muted text-[15px] font-semibold">No medicines today.</p>
      ) : (
        <>
          {withGrownUp && <p className="k-muted mb-3 text-[14px] font-semibold">Only take medicine a grown-up gives you. Tap when they have.</p>}
          <ul className="space-y-2">
            {list.map((d) => {
              const taken = d.status === "taken";
              return (
                <li key={d.medication_id + d.slot}>
                  <button disabled={taken || log.isPending}
                    onClick={() => log.mutate({ medicationId: d.medication_id, body: { scheduled_on: today, slot: d.slot, status: "taken" } }, { onSuccess: () => toast.success("Well done!") })}
                    className={cx("flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left", taken ? "k-good-bg" : "k-soft")}>
                    <span className={cx("grid h-10 w-10 shrink-0 place-items-center rounded-full border-[2.5px]", taken ? "border-transparent bg-[var(--k-good)] text-white" : "border-dashed border-[var(--k-faint)]")}>
                      {taken && <Check size={18} strokeWidth={3} />}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[15px] font-extrabold">{d.name}</span>
                      <span className="k-muted block text-[12.5px] font-semibold">
                        {slotLabel(d.slot)}{d.dose ? ` · ${d.dose}` : ""} · {taken ? "done!" : withGrownUp ? "a grown-up gave it" : "tap when done"}
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </KCard>
  );
}

// ---------------------------------------------------------------- mood

const FACES5 = [[5, "😄", "Great"], [4, "🙂", "Good"], [3, "😐", "Okay"], [2, "😕", "Not great"], [1, "😢", "Sad"]] as const;
const FACES3 = [[5, "😄", "Happy"], [3, "😐", "Okay"], [1, "😢", "Sad"]] as const;

function MoodCheck() {
  const { p, stage } = useKid();
  const mood = useMood(p.id);
  const save = useLogMood(p.id);
  const today = isoToday();
  const todays = mood.data?.entries.find((e) => e.logged_on === today);
  const faces = stage.mood === 3 ? FACES3 : FACES5;
  return (
    <KCard index={3}>
      <KLabel>How do you feel?</KLabel>
      <div className="flex justify-between gap-1">
        {faces.map(([value, face, label]) => {
          const on = todays?.mood === value;
          return (
            <motion.button key={value} whileTap={{ scale: 0.85 }} aria-label={label} aria-pressed={on}
              onClick={() => save.mutate({ logged_on: today, mood: value, tags: todays?.tags ?? [] })}
              className={cx("grid place-items-center rounded-2xl border-2 transition-all", stage.mood === 3 ? "h-16 w-16 text-[38px]" : "h-12 w-12 text-[28px]",
                on ? "k-soft scale-110 border-[var(--k-ink)]" : "border-transparent", todays && !on && "opacity-40 grayscale")}>
              {face}
            </motion.button>
          );
        })}
      </div>
      <p className="k-muted mt-3 flex items-center gap-1.5 text-[13px] font-semibold">
        {todays ? (todays.mood <= 2 ? "Thanks for telling me." : "Thanks for checking in!") : <><Lock size={12} /> {stage.look === "calm" ? "Private unless you choose to share it." : "Just for you."}</>}
      </p>
      {todays && todays.mood <= 2 && stage.chat !== "none" && <Link to="/kid/buddy" className="k-accent mt-1 inline-block text-[14px] font-extrabold">Talk to my buddy →</Link>}
    </KCard>
  );
}

// ---------------------------------------------------------------- teens: their own health, read-only

function MyHealth() {
  const { p } = useKid();
  const appts = useAppointments(p.id);
  const allergies = useAllergies(p.id);
  const next = appts.data?.[0];
  return (
    <KCard index={0}>
      <KLabel icon={<HeartPulse size={14} />}>My health</KLabel>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="k-tile p-3.5">
          <div className="k-faint text-[11.5px] font-bold uppercase tracking-[0.08em]">Next check-up</div>
          <div className="mt-1 text-[15.5px] font-bold">{next ? `${next.title}` : "Nothing booked"}</div>
          {next && <div className="k-muted text-[13px]">{format(parseISO(next.due_on), "EEE, d MMM")}</div>}
        </div>
        <div className="k-tile p-3.5">
          <div className="k-faint text-[11.5px] font-bold uppercase tracking-[0.08em]">Allergies</div>
          <div className="mt-1 text-[15.5px] font-bold">{allergies.data?.length ? allergies.data.map((a) => a.title).join(", ") : "None recorded"}</div>
        </div>
      </div>
    </KCard>
  );
}

// ---------------------------------------------------------------- ask buddy

function AskBuddy() {
  const { mascot, stage } = useKid();
  return (
    <KCard index={4}>
      <Link to="/kid/buddy" className="flex items-center gap-4">
        <span className="k-tile grid h-14 w-14 shrink-0 place-items-center text-[30px]">{mascot.emoji}</span>
        <span className="min-w-0 flex-1">
          <span className="block text-[18px] font-extrabold">{stage.chat === "tap" ? `Talk to ${mascot.name}` : `Ask ${mascot.name} anything`}</span>
          <span className="k-muted flex items-center gap-1.5 text-[13.5px] font-semibold"><Lock size={12} /> Only you can see what you ask</span>
        </span>
        <ArrowRight size={20} className="k-muted shrink-0" />
      </Link>
    </KCard>
  );
}
