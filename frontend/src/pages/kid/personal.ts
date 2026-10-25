/** Likes, dislikes and colours a child picks. Keys match the backend (services/personal.py). */
import type { CSSProperties } from "react";

export type Interest = {
  key: string;
  emoji: string;
  label: string;
  /** What "today's lesson" is called for a fan of this. */
  quest: string;
  /** A health question this child might actually want to ask. */
  ask: { young: string; older: string };
};

export const INTERESTS: Interest[] = [
  { key: "animals", emoji: "🐾", label: "Animals", quest: "Today's adventure", ask: { young: "Why do I wash my hands after I pet a dog?", older: "Can I get sick from my pet?" } },
  { key: "space", emoji: "🚀", label: "Space", quest: "Today's mission", ask: { young: "How do astronauts brush their teeth?", older: "How do astronauts stay healthy in space?" } },
  { key: "dinosaurs", emoji: "🦕", label: "Dinosaurs", quest: "Today's dig", ask: { young: "Did dinosaurs have strong bones like me?", older: "Why do bones need calcium?" } },
  { key: "vehicles", emoji: "🚂", label: "Things that go", quest: "Today's journey", ask: { young: "Why do I wear a seatbelt?", older: "Why do I feel sick in the car?" } },
  { key: "sports", emoji: "🏏", label: "Sports", quest: "Today's match", ask: { young: "Why do I get thirsty when I play?", older: "What should I eat before a match?" } },
  { key: "music", emoji: "🎵", label: "Music", quest: "Today's jam", ask: { young: "Why do loud sounds hurt my ears?", older: "Can headphones hurt my ears?" } },
  { key: "dance", emoji: "💃", label: "Dance", quest: "Today's moves", ask: { young: "Why does my heart go fast when I dance?", older: "Why are my muscles sore after dancing?" } },
  { key: "art", emoji: "🎨", label: "Drawing & art", quest: "Today's project", ask: { young: "Why are my eyes tired after drawing?", older: "How can I stop my eyes getting tired from screens?" } },
  { key: "nature", emoji: "🌿", label: "Nature", quest: "Today's expedition", ask: { young: "Why is playing outside good for me?", older: "Why does being outdoors make me feel better?" } },
  { key: "ocean", emoji: "🐠", label: "The sea", quest: "Today's dive", ask: { young: "Why do I need sun cream at the beach?", older: "How do I stay safe swimming in the sea?" } },
  { key: "cooking", emoji: "🍳", label: "Cooking", quest: "Today's recipe", ask: { young: "What food makes me strong?", older: "What makes a meal healthy?" } },
  { key: "stories", emoji: "📖", label: "Stories", quest: "Today's chapter", ask: { young: "Tell me a story about being brave at the doctor", older: "Why is reading before bed good for sleep?" } },
  { key: "science", emoji: "🔬", label: "Science", quest: "Today's experiment", ask: { young: "How does my body fight germs?", older: "How do vaccines actually work?" } },
  { key: "gaming", emoji: "🎮", label: "Video games", quest: "Today's level", ask: { young: "How long can I play games?", older: "How much screen time is too much?" } },
];

export const DISLIKES = [
  { key: "scary", emoji: "👻", label: "Scary stuff" },
  { key: "bugs", emoji: "🐛", label: "Bugs" },
  { key: "loud", emoji: "🔊", label: "Loud sounds" },
  { key: "needles", emoji: "💉", label: "Needles" },
];

export const interestOf = (key: string) => INTERESTS.find((i) => i.key === key);

// ---------------------------------------------------------------- colours

type Palette = { key: string; label: string; swatch: string; dark?: boolean; vars: Record<string, string> };

const light = (accent: string, accentInk: string, bg: string, soft: string) => ({
  "--k-bg": bg,
  "--k-surface": "#ffffff",
  "--k-ink": "#1f1b16",
  "--k-muted": "rgb(31 27 22 / 0.64)",
  "--k-faint": "rgb(31 27 22 / 0.42)",
  "--k-line": "rgb(31 27 22 / 0.12)",
  "--k-accent": accent,
  "--k-accent-ink": accentInk,
  "--k-soft": soft,
  "--k-good": "#1d7a45",
  "--k-good-bg": "#dbf1e2",
  "--k-bad": "#c0392b",
  "--k-bad-bg": "#fbe1dd",
});

export const PALETTES: Palette[] = [
  { key: "tomato", label: "Tomato", swatch: "#e4572e", vars: light("#e4572e", "#ffffff", "#fff4ee", "#ffe1d4") },
  { key: "sunflower", label: "Sunflower", swatch: "#f5b700", vars: light("#f5b700", "#1f1b16", "#fff9e6", "#ffeeb3") },
  { key: "grass", label: "Grass", swatch: "#3e9b2f", vars: light("#3e9b2f", "#ffffff", "#f2f8ee", "#d6edcc") },
  { key: "sky", label: "Sky", swatch: "#2f7fe0", vars: light("#2f7fe0", "#ffffff", "#eef5fe", "#d4e6fc") },
  { key: "grape", label: "Grape", swatch: "#7a4fd0", vars: light("#7a4fd0", "#ffffff", "#f5f1fd", "#e3d9fa") },
  { key: "bubblegum", label: "Bubblegum", swatch: "#e0457b", vars: light("#e0457b", "#ffffff", "#fef1f5", "#fbd6e3") },
  { key: "teal", label: "Sea green", swatch: "#0e9384", vars: light("#0e9384", "#ffffff", "#edf8f6", "#cbeee8") },
  {
    key: "midnight",
    label: "Midnight",
    swatch: "#1f222d",
    dark: true,
    vars: {
      "--k-bg": "#15171f",
      "--k-surface": "#1f222d",
      "--k-ink": "#f4f1e8",
      "--k-muted": "rgb(244 241 232 / 0.64)",
      "--k-faint": "rgb(244 241 232 / 0.42)",
      "--k-line": "rgb(244 241 232 / 0.13)",
      "--k-accent": "#f2c14e",
      "--k-accent-ink": "#15171f",
      "--k-soft": "#2a2e3b",
      "--k-good": "#6fd39a",
      "--k-good-bg": "rgb(111 211 154 / 0.16)",
      "--k-bad": "#ff8a7a",
      "--k-bad-bg": "rgb(255 138 122 / 0.16)",
    },
  },
];

export const paletteOf = (key: string | null | undefined) => PALETTES.find((p) => p.key === key) ?? PALETTES[3];
export const paletteStyle = (key: string | null | undefined) => paletteOf(key).vars as CSSProperties;
