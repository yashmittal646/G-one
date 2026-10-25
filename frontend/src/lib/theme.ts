/** The app uses the landing page's palette: teal, violet and apricot, plus rose for alerts.
 * Colour carries meaning (good / soon / overdue), it is not decoration. */

export type Accent = "violet" | "teal" | "apricot" | "rose";

export const ACCENTS: Record<Accent, { icon: string; dot: string; from: string; to: string }> = {
  violet: { icon: "text-violet", dot: "bg-violet", from: "#a78bfa", to: "#5eead4" },
  teal: { icon: "text-teal", dot: "bg-teal", from: "#5eead4", to: "#a78bfa" },
  apricot: { icon: "text-apricot", dot: "bg-apricot", from: "#fdba74", to: "#fb7185" },
  rose: { icon: "text-rose", dot: "bg-rose", from: "#fb7185", to: "#fdba74" },
};

/** "ananya sharma" -> "Ananya Sharma" (only if typed all-lowercase; respects "McDonald", "D'Souza"). */
export function tidyName(name: string) {
  const t = name.trim().replace(/\s+/g, " ");
  return t === t.toLowerCase() ? t.replace(/(^|[\s'-])(\p{L})/gu, (_, a, b) => a + b.toUpperCase()) : t;
}
