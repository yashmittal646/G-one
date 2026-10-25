/** Read-aloud with the browser's built-in speech engine (free, works offline on most devices).
 * Reports the character being spoken so lessons can highlight words as they're read. */
import { useCallback, useEffect, useRef, useState } from "react";

const supported = typeof window !== "undefined" && "speechSynthesis" in window;

function voicesNow(): SpeechSynthesisVoice[] {
  return supported ? window.speechSynthesis.getVoices() : [];
}

/** Best voice for a locale like "en-IN": exact match, then same language, else nothing. */
function pickVoice(voices: SpeechSynthesisVoice[], locale: string) {
  const lang = locale.split("-")[0];
  return (
    voices.find((v) => v.lang.replace("_", "-") === locale) ??
    voices.find((v) => v.lang.toLowerCase().startsWith(lang)) ??
    null
  );
}

/** Voices load asynchronously in Chrome; re-render once they arrive. */
export function useVoices() {
  const [voices, setVoices] = useState(voicesNow);
  useEffect(() => {
    if (!supported) return;
    const update = () => setVoices(voicesNow());
    window.speechSynthesis.addEventListener("voiceschanged", update);
    return () => window.speechSynthesis.removeEventListener("voiceschanged", update);
  }, []);
  return voices;
}

/** Can this device speak this locale? (English always falls back to any English voice.) */
export function useCanSpeak(locale: string) {
  const voices = useVoices();
  return supported && (locale.startsWith("en") ? true : !!pickVoice(voices, locale));
}

export function useSpeech() {
  const voices = useVoices();
  const [speaking, setSpeaking] = useState<string | null>(null);
  const [charIndex, setCharIndex] = useState(-1);
  const current = useRef<string | null>(null);

  const stop = useCallback(() => {
    if (!supported) return;
    current.current = null;
    window.speechSynthesis.cancel();
    setSpeaking(null);
    setCharIndex(-1);
  }, []);

  const speak = useCallback(
    (id: string, text: string, { locale = "en-IN", rate = 0.92 }: { locale?: string; rate?: number } = {}) => {
      if (!supported) return;
      window.speechSynthesis.cancel();
      if (current.current === id) {
        // Pressing the same button again stops it.
        current.current = null;
        setSpeaking(null);
        setCharIndex(-1);
        return;
      }
      // Read the words, not the markdown symbols.
      const clean = text.replace(/\*\*|__|[*_`#>]/g, "").replace(/\n+/g, ". ");
      const u = new SpeechSynthesisUtterance(clean);
      u.lang = locale;
      u.rate = rate;
      const voice = pickVoice(voices, locale);
      if (voice) u.voice = voice;
      u.onboundary = (e) => e.name === "word" && current.current === id && setCharIndex(e.charIndex);
      u.onend = u.onerror = () => {
        if (current.current !== id) return;
        current.current = null;
        setSpeaking(null);
        setCharIndex(-1);
      };
      current.current = id;
      setSpeaking(id);
      setCharIndex(0);
      window.speechSynthesis.speak(u);
    },
    [voices],
  );

  useEffect(() => () => { if (supported) window.speechSynthesis.cancel(); }, []);

  return { supported, speak, stop, speaking, charIndex };
}

// ---------------------------------------------------------------- listening (talk instead of typing)

type Recognition = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  start(): void;
  stop(): void;
  abort(): void;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onend: (() => void) | null;
  onerror: ((e: { error: string }) => void) | null;
};
type RecognitionCtor = new () => Recognition;

const Recognizer: RecognitionCtor | undefined =
  typeof window !== "undefined" ? ((window as unknown as Record<string, RecognitionCtor | undefined>).SpeechRecognition ?? (window as unknown as Record<string, RecognitionCtor | undefined>).webkitSpeechRecognition) : undefined;

/** Speech-to-text from the browser (Chrome/Edge/Safari). `onFinal` gets the whole sentence when they stop talking. */
export function useListen(onFinal: (text: string) => void, locale = "en-IN") {
  const [listening, setListening] = useState(false);
  const [heard, setHeard] = useState("");
  const rec = useRef<Recognition | null>(null);
  const cb = useRef(onFinal);
  cb.current = onFinal;

  const start = useCallback(() => {
    if (!Recognizer || rec.current) return;
    const r = new Recognizer();
    r.lang = locale;
    r.interimResults = true;
    r.continuous = false;
    let text = "";
    r.onresult = (e) => {
      text = Array.from(e.results).map((res) => res[0].transcript).join(" ");
      setHeard(text);
    };
    r.onend = () => {
      rec.current = null;
      setListening(false);
      setHeard("");
      if (text.trim()) cb.current(text.trim());
    };
    r.onerror = () => { text = ""; };
    rec.current = r;
    setListening(true);
    r.start();
  }, [locale]);

  const stop = useCallback(() => rec.current?.stop(), []);
  useEffect(() => () => rec.current?.abort(), []);
  return { supported: !!Recognizer, listening, heard, start, stop };
}
