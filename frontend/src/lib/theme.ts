/** Colour themes. Every person gets a stable theme from their id, so their banner, avatar ring and cards
 * share one identity. Class strings are written out in full so Tailwind can see them. */

export type Accent = "violet" | "teal" | "apricot" | "rose" | "sky" | "lime";

export const ACCENTS: Record<
  Accent,
  { tile: string; text: string; soft: string; border: string; glow: string; from: string; to: string; bar: string }
> = {
  violet: { tile: "from-violet-400 to-fuchsia-500", text: "text-violet-300", soft: "bg-violet-500/15", border: "border-violet-400/30", glow: "rgba(167,139,250,0.45)", from: "#a78bfa", to: "#e879f9", bar: "from-violet-400 to-fuchsia-400" },
  teal: { tile: "from-teal-300 to-cyan-500", text: "text-teal-300", soft: "bg-teal-400/15", border: "border-teal-300/30", glow: "rgba(94,234,212,0.4)", from: "#5eead4", to: "#22d3ee", bar: "from-teal-300 to-cyan-400" },
  apricot: { tile: "from-amber-300 to-orange-500", text: "text-amber-300", soft: "bg-amber-400/15", border: "border-amber-300/30", glow: "rgba(253,186,116,0.45)", from: "#fcd34d", to: "#fb923c", bar: "from-amber-300 to-orange-400" },
  rose: { tile: "from-rose-400 to-pink-500", text: "text-rose-300", soft: "bg-rose-500/15", border: "border-rose-400/30", glow: "rgba(251,113,133,0.45)", from: "#fb7185", to: "#ec4899", bar: "from-rose-400 to-pink-400" },
  sky: { tile: "from-sky-400 to-indigo-500", text: "text-sky-300", soft: "bg-sky-500/15", border: "border-sky-400/30", glow: "rgba(56,189,248,0.4)", from: "#38bdf8", to: "#6366f1", bar: "from-sky-400 to-indigo-400" },
  lime: { tile: "from-lime-300 to-emerald-500", text: "text-lime-300", soft: "bg-lime-400/15", border: "border-lime-300/30", glow: "rgba(190,242,100,0.35)", from: "#bef264", to: "#10b981", bar: "from-lime-300 to-emerald-400" },
};

const PERSON_ORDER: Accent[] = ["violet", "apricot", "teal", "rose", "sky", "lime"];

export function personAccent(seed: string): Accent {
  const n = [...seed].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
  return PERSON_ORDER[n % PERSON_ORDER.length];
}

/** "ananya sharma" -> "Ananya Sharma" (only if typed all-lowercase; respects "McDonald", "D'Souza"). */
export function tidyName(name: string) {
  const t = name.trim().replace(/\s+/g, " ");
  return t === t.toLowerCase() ? t.replace(/(^|[\s'-])(\p{L})/gu, (_, a, b) => a + b.toUpperCase()) : t;
}
