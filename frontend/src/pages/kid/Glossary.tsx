/** Tap-a-word help: known words in lessons and chats are underlined; tapping shows the meaning (and the home-language
 * translation), reads it aloud, and lets the child add it to their words. */
import { AnimatePresence, motion } from "motion/react";
import { Check, Star, Volume2, X } from "lucide-react";
import { type ReactNode, useMemo } from "react";
import { createPortal } from "react-dom";
import { toast } from "sonner";
import { type WordCard, useLearnWord } from "../../api/queries5";
import { cx } from "../../components/app/ui";
import { useCanSpeak, useSpeaking } from "../../lib/speech";
import { useKid } from "./KidContext";
import { kidLook } from "./look";

/** Returns a `wrap` function for <Markdown> that turns glossary words into tappable buttons. */
export function useGlossWrap() {
  const { english, openWord } = useKid();
  return useMemo(() => {
    const list = english?.glossary ?? [];
    if (!list.length) return undefined;
    const byWord = new Map(list.map((w) => [w.word.toLowerCase(), w]));
    // Longest first so "private parts" wins over "private"; allow simple plurals ("germ" -> "germs").
    const words = [...byWord.keys()].sort((a, b) => b.length - a.length).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
    const re = new RegExp(`\\b(${words.join("|")})(s|es)?\\b`, "gi");
    return (text: string, key: string): ReactNode => {
      const out: ReactNode[] = [];
      const seen = new Set<string>();
      let last = 0;
      for (const m of text.matchAll(re)) {
        const w = byWord.get(m[1].toLowerCase());
        if (!w || seen.has(w.word)) continue; // underline each word once per paragraph - less noise
        seen.add(w.word);
        if (m.index! > last) out.push(text.slice(last, m.index));
        out.push(
          <button key={`${key}-${m.index}`} type="button" className="k-gloss" onClick={() => openWord(w)} aria-label={`What does ${w.word} mean?`}>
            {m[0]}
          </button>,
        );
        last = m.index! + m[0].length;
      }
      if (!out.length) return text;
      if (last < text.length) out.push(text.slice(last));
      return <span key={key}>{out}</span>;
    };
  }, [english?.glossary, openWord]);
}

export function SpeakButton({ id, text, locale, label, className }: { id: string; text: string; locale?: string; label: string; className?: string }) {
  const { speech } = useKid();
  const speaking = useSpeaking();
  const can = useCanSpeak(locale ?? "en-IN");
  if (!speech.supported || !can) return null;
  const on = speaking === id;
  return (
    <button
      type="button"
      onClick={() => speech.speak(id, text, { locale })}
      aria-label={on ? "Stop reading" : label}
      aria-pressed={on}
      className={cx("inline-grid h-10 w-10 shrink-0 place-items-center rounded-full transition-colors", on ? "k-accent-bg" : "k-soft hover:brightness-95", className)}
    >
      <Volume2 size={18} className={on ? "animate-pulse" : ""} />
    </button>
  );
}

export function WordSheet({ word, onClose }: { word: WordCard | null; onClose: () => void }) {
  const { p, english } = useKid();
  const learn = useLearnWord(p.id);
  const known = !!english?.learned.some((l) => l.word === word?.word);
  const lang = english?.language_name;
  const look = kidLook(p); // the sheet is portalled outside the window, so it needs the child's look again

  return createPortal(
    <AnimatePresence>
      {word && (
        <motion.div className={cx("fixed inset-0 z-[80] flex items-end justify-center sm:items-center", look.classes)}
          style={{ ...look.style, background: "transparent" }} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <div className="absolute inset-0 bg-black/40" onClick={onClose} />
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={`The word ${word.word}`}
            className="k-card relative w-full max-w-md rounded-b-none p-6 sm:rounded-b-[var(--k-radius)]"
            initial={{ y: 60 }}
            animate={{ y: 0 }}
            exit={{ y: 60 }}
            transition={{ type: "spring", stiffness: 420, damping: 34 }}
          >
            <button onClick={onClose} aria-label="Close" className="k-tile absolute right-4 top-4 grid h-9 w-9 place-items-center rounded-full"><X size={17} /></button>
            <div className="flex items-center gap-3">
              {word.emoji && <span className="text-[44px] leading-none">{word.emoji}</span>}
              <h2 className="text-[34px] font-extrabold leading-none tracking-tight">{word.word}</h2>
              <SpeakButton id={`sheet-${word.word}`} text={word.word} label={`Say ${word.word}`} />
            </div>
            <p className="mt-3 text-[18px] leading-snug">{word.meaning}</p>
            {word.translation && (
              <div className="k-tile mt-4 flex items-center justify-between gap-3 px-4 py-3">
                <div>
                  <div className="k-faint text-[11px] font-semibold uppercase tracking-[0.14em]">In {lang}</div>
                  <div className="mt-0.5 text-[22px] font-semibold">{word.translation}</div>
                </div>
                <SpeakButton id={`sheet-tr-${word.word}`} text={word.translation} locale={english?.speech_locale} label={`Say it in ${lang}`} />
              </div>
            )}
            <p className="k-muted mt-4 text-[15px] italic">"{word.example}"</p>
            <button
              disabled={known || learn.isPending}
              onClick={() => learn.mutate(word.word, { onSuccess: () => toast.success(`"${word.word}" added to your words`) })}
              className={cx("mt-6 flex h-12 w-full items-center justify-center gap-2 rounded-full text-[15px] font-extrabold", known ? "k-good-bg k-good" : "k-btn")}
            >
              {known ? <><Check size={18} /> In your words</> : <><Star size={18} /> I learned this word</>}
            </button>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
