/** Read-aloud with the browser's built-in speech engine (free, works offline on most devices).
 *
 * It's a small store outside React on purpose: only the button that is speaking re-renders when speech starts or
 * stops. (Keeping this in shared React state re-rendered the whole child window on every word, which made it lag,
 * and an effect that spoke on render could loop forever.) */
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";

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

// ---- the store
let current: string | null = null;
const listeners = new Set<() => void>();
const emit = (id: string | null) => {
  current = id;
  listeners.forEach((l) => l());
};
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

function stop() {
  if (!supported) return;
  window.speechSynthesis.cancel();
  if (current !== null) emit(null);
}

/** Say `text`. Calling again with the id that is already speaking stops it (a speaker button toggles). */
function speak(id: string, text: string, { locale = "en-IN", rate = 0.92 }: { locale?: string; rate?: number } = {}) {
  if (!supported) return;
  window.speechSynthesis.cancel();
  if (current === id) return emit(null);
  // Read the words, not the markdown symbols.
  const clean = text.replace(/\*\*|__|[*_`#>]/g, "").replace(/\n+/g, ". ");
  const u = new SpeechSynthesisUtterance(clean);
  u.lang = locale;
  u.rate = rate;
  const voice = pickVoice(voicesNow(), locale);
  if (voice) u.voice = voice;
  u.onend = u.onerror = () => {
    if (current === id) emit(null);
  };
  emit(id);
  window.speechSynthesis.speak(u);
}

/** Stable for the life of the app: safe to put in context and effect dependencies. */
export const speech = { supported, speak, stop };

/** Which speaker button is talking right now (re-renders only the components that ask). */
export const useSpeaking = () => useSyncExternalStore(subscribe, () => current, () => null);

/** Kept for existing callers; stops talking when the page using it goes away. */
export function useSpeech() {
  useEffect(() => () => stop(), []);
  return speech;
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
