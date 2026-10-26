import { motion } from "motion/react";
import { ArrowRight, Check, Flame, Sparkles, Trophy, Volume2, X } from "lucide-react";
import { useEffect, useState } from "react";
import type { WordCard } from "../../api/queries5";
import { cx, Skeleton } from "../../components/app/ui";
import { SpeakButton } from "./Glossary";
import { useKid } from "./KidContext";
import { KCard, KLabel, KTitle } from "./kit";

const shuffle = <T,>(xs: T[]) => xs.map((x) => [Math.random(), x] as const).sort((a, b) => a[0] - b[0]).map(([, x]) => x);

export default function WordsPage() {
  const { english, openWord, stage } = useKid();
  const [playing, setPlaying] = useState(false);
  if (!english) return <Skeleton className="h-64 rounded-[22px]" />;
  const picture = stage.words === "picture";

  return (
    <div className="space-y-4">
      <div>
        <KTitle>{picture ? "Picture words" : "My words"}</KTitle>
        <p className="k-muted mt-2 text-[15.5px] font-semibold">
          {picture
            ? "Listen to a word, then tap its picture!"
            : english.home_language === "en"
              ? "A new word every day, and a game to remember them."
              : `English words with their ${english.language_name} meaning. Tap the speaker to hear them.`}
        </p>
      </div>

      {!picture && (
        <div className="grid grid-cols-2 gap-3">
          <KCard className="text-center">
            <div className="flex items-center justify-center gap-1.5 text-[34px] font-extrabold leading-none"><Flame size={26} className="k-accent" />{english.streak}</div>
            <div className="k-muted mt-1.5 text-[13px] font-bold">day streak</div>
          </KCard>
          <KCard className="text-center" index={1}>
            <div className="flex items-center justify-center gap-1.5 text-[34px] font-extrabold leading-none"><Sparkles size={24} className="k-accent" />{english.learned.length}</div>
            <div className="k-muted mt-1.5 text-[13px] font-bold">words learned</div>
          </KCard>
        </div>
      )}

      {picture ? (
        <PictureGame words={english.glossary.filter((w) => w.emoji)} />
      ) : playing ? (
        <MeaningGame words={english.glossary} onExit={() => setPlaying(false)} />
      ) : (
        <KCard index={2}>
          <KLabel icon={<Trophy size={14} />}>Word game</KLabel>
          <p className="text-[18px] font-extrabold">Match each word to its meaning.</p>
          <p className="k-muted mt-1 text-[14px] font-semibold">5 quick rounds. You can hear every word.</p>
          <button onClick={() => setPlaying(true)} className="k-btn mt-4 flex h-12 items-center gap-2 rounded-full px-6 text-[15px] font-extrabold">Play <ArrowRight size={18} /></button>
        </KCard>
      )}

      {!picture && (
        <KCard index={3}>
          <KLabel>Words I know</KLabel>
          {english.learned.length === 0 ? (
            <p className="k-muted text-[15px] font-semibold">Tap "I learned it" on the word of the day, or on any underlined word, to collect it here.</p>
          ) : (
            <ul className="divide-y divide-[var(--k-line)]">
              {english.learned.map((w) => (
                <li key={w.word} className="flex items-center gap-3 py-3">
                  {w.emoji && <span className="text-[28px] leading-none">{w.emoji}</span>}
                  <button onClick={() => openWord(w)} className="min-w-0 flex-1 text-left">
                    <span className="block text-[17px] font-extrabold">{w.word}{w.translation && <span className="k-muted font-semibold"> · {w.translation}</span>}</span>
                    <span className="k-muted block truncate text-[13.5px] font-semibold">{w.meaning}</span>
                  </button>
                  <SpeakButton id={`mine-${w.word}`} text={w.word} label={`Say ${w.word}`} />
                </li>
              ))}
            </ul>
          )}
        </KCard>
      )}
    </div>
  );
}

/** For children who don't read yet: hear a word, tap the right picture out of three. */
function PictureGame({ words }: { words: WordCard[] }) {
  const { speech, english } = useKid();
  const [picked, setPicked] = useState<string | null>(null);
  const [score, setScore] = useState(0);
  // The rounds are fixed when a game starts: they must not reshuffle when anything re-renders.
  const deal = () => shuffle(words).slice(0, 6).map((word) => ({ word, options: shuffle([word, ...shuffle(words.filter((w) => w.word !== word.word)).slice(0, 2)]) }));
  const [rounds, setRounds] = useState(deal);
  const [i, setI] = useState(0);
  const r = rounds[i];
  const say = (w: WordCard) => speech.speak(`pg-${w.word}-${Date.now()}`, `Where is the ${w.word}?`, { rate: 0.85 });

  // Ask each question once, when it appears.
  useEffect(() => {
    if (r) say(r.word);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [r]);

  if (!words.length) return null;
  if (i >= rounds.length)
    return (
      <KCard className="text-center">
        <div className="text-[80px] leading-none">{score === rounds.length ? "🏆" : "🌟"}</div>
        <h2 className="mt-3 text-[28px] font-extrabold">{score} out of {rounds.length}!</h2>
        <button onClick={() => { setRounds(deal()); setI(0); setScore(0); setPicked(null); }} className="k-btn mx-auto mt-5 flex h-14 items-center rounded-full px-8 text-[18px] font-extrabold">Play again</button>
      </KCard>
    );

  return (
    <KCard>
      <div className="flex items-center justify-between">
        <span className="k-accent text-[13px] font-extrabold uppercase tracking-[0.1em]">{i + 1} of {rounds.length}</span>
        <button onClick={() => say(r.word)} className="k-btn flex h-12 items-center gap-2 rounded-full px-5 text-[16px] font-extrabold"><Volume2 size={19} /> Hear it</button>
      </div>
      <p className="mt-4 text-center text-[24px] font-extrabold">Where is the <span className="k-accent">{r.word.word}</span>?</p>
      {r.word.translation && <p className="k-muted text-center text-[15px] font-bold">{english?.language_name}: {r.word.translation}</p>}
      <div className="mt-5 grid grid-cols-3 gap-3">
        {r.options.map((o) => {
          const state = !picked ? "idle" : o.word === r.word.word ? "right" : o.word === picked ? "wrong" : "dim";
          return (
            <motion.button key={o.word} disabled={!!picked} whileTap={{ scale: 0.9 }} animate={state === "wrong" ? { x: [0, -8, 8, -5, 5, 0] } : state === "right" ? { scale: [1, 1.12, 1] } : {}}
              onClick={() => {
                setPicked(o.word);
                const ok = o.word === r.word.word;
                if (ok) setScore((s) => s + 1);
                speech.speak(`pg-r-${Date.now()}`, ok ? `Yes! ${r.word.word}!` : `That's a ${o.word}. Here's the ${r.word.word}!`, { rate: 0.9 });
              }}
              aria-label={o.word}
              className={cx("k-card grid aspect-square place-items-center text-[56px]", state === "right" && "k-good-bg", state === "wrong" && "k-bad-bg", state === "dim" && "opacity-40")}>
              {o.emoji}
            </motion.button>
          );
        })}
      </div>
      {picked && (
        <button onClick={() => { setI(i + 1); setPicked(null); }} className="k-btn mt-5 flex h-14 w-full items-center justify-center gap-2 rounded-full text-[18px] font-extrabold">
          Next <ArrowRight size={20} />
        </button>
      )}
    </KCard>
  );
}

function MeaningGame({ words, onExit }: { words: WordCard[]; onExit: () => void }) {
  const { english } = useKid();
  // Fixed per game, so a background refresh of the word list can't reshuffle the questions mid-game.
  const deal = () => shuffle(words).slice(0, 5).map((word) => ({ word, options: shuffle([word, ...shuffle(words.filter((w) => w.word !== word.word)).slice(0, 2)]) }));
  const [rounds, setRounds] = useState(deal);
  const [i, setI] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [score, setScore] = useState(0);

  if (i >= rounds.length)
    return (
      <KCard className="text-center">
        <div className="text-[56px] leading-none">{score === rounds.length ? "🏆" : score >= 3 ? "🌟" : "💪"}</div>
        <h2 className="mt-3 text-[24px] font-extrabold">{score} out of {rounds.length}!</h2>
        <p className="k-muted mt-1 text-[15px] font-semibold">{score === rounds.length ? "Every single one!" : "Play again to beat your score."}</p>
        <div className="mt-5 flex justify-center gap-2">
          <button onClick={onExit} className="k-btn k-btn-quiet h-12 rounded-full px-5 text-[15px] font-bold">Done</button>
          <button onClick={() => { setRounds(deal()); setI(0); setScore(0); setPicked(null); }} className="k-btn h-12 rounded-full px-6 text-[15px] font-extrabold">Play again</button>
        </div>
      </KCard>
    );

  const r = rounds[i];
  const showTranslation = english?.home_language !== "en";
  return (
    <motion.div key={i} initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }}>
      <KCard>
        <div className="flex items-center justify-between">
          <span className="k-accent text-[12px] font-extrabold uppercase tracking-[0.1em]">Round {i + 1} of {rounds.length}</span>
          <button onClick={onExit} aria-label="Stop playing" className="k-tile grid h-9 w-9 place-items-center rounded-full"><X size={16} /></button>
        </div>
        <div className="mt-4 flex items-center gap-3">
          {r.word.emoji && <span className="text-[40px] leading-none">{r.word.emoji}</span>}
          <h2 className="text-[36px] font-extrabold leading-none tracking-tight">{r.word.word}</h2>
          <SpeakButton id={`game-${i}`} text={r.word.word} label={`Say ${r.word.word}`} />
        </div>
        <p className="k-muted mt-2 text-[14px] font-semibold">What does it mean?</p>
        <div className="mt-4 space-y-2.5">
          {r.options.map((o) => {
            const state = !picked ? "idle" : o.word === r.word.word ? "right" : o.word === picked ? "wrong" : "dim";
            return (
              <motion.button key={o.word} disabled={!!picked} animate={state === "wrong" ? { x: [0, -8, 8, -5, 5, 0] } : {}}
                onClick={() => { setPicked(o.word); if (o.word === r.word.word) setScore((s) => s + 1); }}
                className={cx("flex w-full items-center justify-between gap-3 rounded-2xl border-2 px-4 py-3.5 text-left text-[16px] font-semibold",
                  state === "right" ? "k-good-bg k-good border-current" : state === "wrong" ? "k-bad-bg k-bad border-current" : "k-soft border-transparent", state === "dim" && "opacity-50")}>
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
          <button onClick={() => { setI(i + 1); setPicked(null); }} className="k-btn mt-5 flex h-12 w-full items-center justify-center gap-2 rounded-full text-[15px] font-extrabold">
            {i + 1 < rounds.length ? "Next word" : "See my score"} <ArrowRight size={18} />
          </button>
        )}
      </KCard>
    </motion.div>
  );
}
