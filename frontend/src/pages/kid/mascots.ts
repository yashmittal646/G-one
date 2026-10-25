/** Buddies a child can pick. The key is stored on the profile; the AI plays that character for younger kids. */
export type Mascot = { key: string; emoji: string; name: string; color: string; teen?: boolean };

export const MASCOTS: Mascot[] = [
  { key: "fox", emoji: "🦊", name: "Foxy", color: "#fb923c" },
  { key: "panda", emoji: "🐼", name: "Pandu", color: "#94a3b8" },
  { key: "owl", emoji: "🦉", name: "Hoot", color: "#d97706" },
  { key: "dino", emoji: "🦖", name: "Dino", color: "#22c55e" },
  { key: "cat", emoji: "🐱", name: "Mimi", color: "#f472b6" },
  { key: "unicorn", emoji: "🦄", name: "Sparkle", color: "#c084fc" },
  { key: "robot", emoji: "🤖", name: "Bolt", color: "#38bdf8" },
  { key: "turtle", emoji: "🐢", name: "Shelly", color: "#14b8a6" },
  { key: "dolphin", emoji: "🐬", name: "Splash", color: "#3b82f6" },
  { key: "lion", emoji: "🦁", name: "Leo", color: "#f59e0b" },
  { key: "moon", emoji: "🌙", name: "Luna", color: "#a78bfa", teen: true },
  { key: "leaf", emoji: "🌿", name: "Sage", color: "#5eead4", teen: true },
];

export const mascotOf = (key: string | null | undefined, teen = false): Mascot =>
  MASCOTS.find((m) => m.key === key) ?? (teen ? MASCOTS[10] : MASCOTS[0]);

/** Teens get the calm "Guide" look; younger children the warm, playful one. */
export const isTeen = (age: number) => age >= 13;
