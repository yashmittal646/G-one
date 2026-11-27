import { AnimatePresence, motion } from "motion/react";
import { Check, Languages } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { LANGUAGES, setLanguage, useLanguage } from "../lib/i18n";

/** The language switch: an icon that opens a short list, each language written in its own script. */
export function LanguageMenu({ className = "", up = false }: { className?: string; up?: boolean }) {
  const lang = useLanguage();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: Event) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);
  const label = LANGUAGES.find(([k]) => k === lang)?.[1] ?? "English";
  return (
    <div ref={ref} className={`relative shrink-0 ${className}`}>
      <button type="button" onClick={() => setOpen(!open)} aria-haspopup="listbox" aria-expanded={open} aria-label="Language" title="Language"
        className="grid h-9 w-9 place-items-center rounded-full text-white/60 transition-colors hover:bg-white/10 hover:text-white">
        <Languages size={17} />
        <span className="sr-only" data-no-translate>{label}</span>
      </button>
      <AnimatePresence>
        {open && (
          <motion.ul role="listbox" aria-label="Language" data-no-translate
            initial={{ opacity: 0, y: up ? 6 : -6, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: up ? 6 : -6, scale: 0.97 }} transition={{ duration: 0.16 }}
            className={`absolute right-0 z-[70] w-44 overflow-hidden rounded-2xl border hairline bg-ink-900/95 p-1.5 shadow-2xl backdrop-blur-xl ${up ? "bottom-11" : "top-11"}`}>
            {LANGUAGES.map(([key, native, english]) => (
              <li key={key}>
                <button type="button" role="option" aria-selected={lang === key} lang={key}
                  onClick={() => { setLanguage(key); setOpen(false); }}
                  className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-[14px] transition-colors hover:bg-white/[0.07] ${lang === key ? "text-white" : "text-white/70"}`}>
                  <span>{native}{key !== "en" && <span className="ml-1.5 text-[11.5px] text-white/40">{english}</span>}</span>
                  {lang === key && <Check size={14} className="text-teal" />}
                </button>
              </li>
            ))}
          </motion.ul>
        )}
      </AnimatePresence>
    </div>
  );
}
