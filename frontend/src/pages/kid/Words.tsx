import { motion } from "motion/react";
import { ArrowRight, Check, Flame, Sparkles, Trophy, X } from "lucide-react";
import { useMemo, useState } from "react";
import type { WordCard } from "../../api/queries5";
import { cx, Skeleton } from "../../components/app/ui";
import { SpeakButton } from "./Glossary";
import { KCard, KLabel } from "./KidHome";
import { useKid } from "./KidContext";

const shuffle = <T,>(xs: T[]) => xs.map((x) => [Math.random(), x] as const).sort((a, b) => a[0] - b[0]).map(([, x]) => x);

export default function WordsPage() {
  const { english, openWord, teen } = useKid();
  const [playing, setPlaying] = useState(false);
  if (!english) return <Skeleton className="h-64 rounded-[28px]" />;

  return (
    <div className="space-y-4">
      <div>
        <h1 className={cx("text-[clamp(2rem,7vw,2.8rem)] leading-[1.05] tracking-tight", teen ? "font-semibold" : "font-bold")}>My words</h1>
        <p className="k-muted mt-2 text-[15.5px]">
          {english.home_language === "en"
            ? "Learn a new word every day and play to remember them."
            : `Learn English words with their ${english.language_name} meaning. Tap 🔊 to hear them.`}
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <KCard className="text-center">
          <div className="flex items-center justify-center gap-1.5 text-[34px] font-bold leading-none"><Flame size={26} className="text-orange-500" />{english.streak}</div>
          <div className="k-muted mt-1.5 text-[13px]">day streak</div>
        </KCard>
        <KCard className="text-center" index={1}>
          <div className="flex items-center justify-center gap-1.5 text-[34px] font-bold leading-none"><Sparkles size={24} className="k-accent" />{english.learned.length}</div>
          <div className="k-muted mt-1.5 text-[13px]">words learned</div>
        </KCard>
      </div>

      {playing ? (
        <Game words={english.glossary} onExit={() => setPlaying(false)} />
      ) : (
        <KCard index={2}>
          <KLabel icon={<Trophy size={14} />}>Word game</KLabel>
          <p className="text-[18px] font-semibold">Match each word to its meaning.</p>
          <p className="k-muted mt-1 text-[14px]">5 quick rounds. You can hear every word.</p>
          <button onClick={() => setPlaying(true)} className="k-btn mt-4 flex h-12 items-center gap-2 rounded-full px-6 text-[15px] font-semibold">Play <ArrowRight size={18} /></button>
        </KCard>
      )}

      <KCard index={3}>
        <KLabel>Words I know</KLabel>
        {english.learned.length === 0 ? (
          <p className="k-muted text-[15px]">Tap "I learned it" on the word of the day, or on any underlined word in a lesson, to collect it here.</p>
        ) : (
          <ul className="divide-y divide-[var(--k-line)]">
            {english.learned.map((w) => (
              <li key={w.word} className="flex items-center gap-3 py-3">
                <button onClick={() => openWord(w)} className="min-w-0 flex-1 text-left">
                  <span className="block text-[17px] font-semibold">{w.word}{w.translation && <span className="k-muted font-normal"> · {w.translation}</span>}</span>
                  <span className="k-muted block truncate text-[13.5px]">{w.meaning}</span>
                </button>
                <SpeakButton id={`mine-${w.word}`} text={w.word} label={`Say ${w.word}`} />
              </li>
            ))}
          </ul>
        )}
      </KCard>
    </div>
  );
}

type Round = { word: WordCard; options: WordCard[] };

function Game({ words, onExit }: { words: WordCard[]; onExit: () => void }) {
  const { english } = useKid();
  const rounds = useMemo<Round[]>(() => {
    const pool = shuffle(words).slice(0, 5);
    return pool.map((word) => ({ word, options: shuffle([word, ...shuffle(words.filter((w) => w.word !== word.word)).slice(0, 2)]) }));
  }, [words]);
  const [i, setI] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [score, setScore] = useState(0);

  if (i >= rounds.length)
    return (
      <KCard className="text-center">
        <div className="text-[56px] leading-none">{score === rounds.length ? "🏆" : score >= 3 ? "🌟" : "💪"}</div>
        <h2 className="mt-3 text-[24px] font-bold">{score} out of {rounds.length}!</h2>
        <p className="k-muted mt-1 text-[15px]">{score === rounds.length ? "Every single one. Amazing!" : "Play again to beat your score."}</p>
        <div className="mt-5 flex justify-center gap-2">
          <button onClick={onExit} className="k-soft h-12 rounded-full px-5 text-[15px] font-medium">Done</button>
          <button onClick={() => { setI(0); setScore(0); setPicked(null); }} className="k-btn h-12 rounded-full px-6 text-[15px] font-semibold">Play again</button>
        </div>
      </KCard>
    );

  const r = rounds[i];
  const showTranslation = english?.home_language !== "en";
  return (
    <motion.div key={i} initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }}>
      <KCard>
        <div className="flex items-center justify-between">
          <span className="k-accent text-[12px] font-semibold uppercase tracking-[0.12em]">Round {i + 1} of {rounds.length}</span>
          <button onClick={onExit} aria-label="Stop playing" className="k-soft grid h-9 w-9 place-items-center rounded-full"><X size={16} /></button>
        </div>
        <div className="mt-4 flex items-center gap-3">
          <h2 className="text-[36px] font-bold leading-none tracking-tight">{r.word.word}</h2>
          <SpeakButton id={`game-${i}`} text={r.word.word} label={`Say ${r.word.word}`} />
        </div>
        <p className="k-muted mt-2 text-[14px]">What does it mean?</p>
        <div className="mt-4 space-y-2.5">
          {r.options.map((o) => {
            const state = !picked ? "idle" : o.word === r.word.word ? "right" : o.word === picked ? "wrong" : "dim";
            return (
              <motion.button key={o.word} disabled={!!picked}
                animate={state === "wrong" ? { x: [0, -8, 8, -5, 5, 0] } : {}}
                onClick={() => { setPicked(o.word); if (o.word === r.word.word) setScore((s) => s + 1); }}
                className={cx("flex w-full items-center justify-between gap-3 rounded-2xl px-4 py-3.5 text-left text-[16px] transition-colors",
                  state === "right" ? "k-good-bg k-good" : state === "wrong" ? "bg-rose-500/15 text-rose-600" : "k-soft", state === "dim" && "opacity-50")}>
                <span>
                  {o.meaning}
                  {showTranslation && o.translation && <span className="k-muted block text-[14px]">{o.translation}</span>}
                </span>
                {state === "right" && <Check size={20} strokeWidth={3} />}
                {state === "wrong" && <X size={20} strokeWidth={3} />}
              </motion.button>
            );
          })}
        </div>
        {picked && (
          <button onClick={() => { setI(i + 1); setPicked(null); }} className="k-btn mt-5 flex h-12 w-full items-center justify-center gap-2 rounded-full text-[15px] font-semibold">
            {i + 1 < rounds.length ? "Next word" : "See my score"} <ArrowRight size={18} />
          </button>
        )}
      </KCard>
    </motion.div>
  );
}
