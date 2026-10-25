/** What the child window offers at each age. One place decides it, so a 2-year-old never sees a medicine
 * checklist and a 16-year-old never gets a sticker-book screen. */

export type StageKey = "tot" | "little" | "early" | "middle" | "teen" | "older";

export type Stage = {
  key: StageKey;
  label: string;
  /** chunky: thick outlines + sticker shadows (toys) · soft: lighter outlines · calm: quiet, near-adult */
  look: "chunky" | "soft" | "calm";
  /** Can read on their own? If not: pictures first, everything is read aloud. */
  reads: boolean;
  /** Speak lesson cards and buddy replies automatically. */
  autoRead: boolean;
  /** none: no chat (too young) · tap: picture questions + talk button · type: keyboard (+ talk button if `mic`) */
  chat: "none" | "tap" | "type";
  mic: boolean;
  /** none: grown-ups handle medicines · grownup: "did a grown-up give it?" · self: tick off your own */
  meds: "none" | "grownup" | "self";
  /** Mood faces offered (0 = none). */
  mood: 0 | 3 | 5;
  /** Word learning: picture cards, or words with meanings. */
  words: "picture" | "word";
  /** Read-only view of their own check-ups, allergies and medicines. */
  myHealth: boolean;
  /** Talks to the grown-up holding the phone, not the child. */
  togetherMode: boolean;
};

const STAGES: Stage[] = [
  { key: "tot", label: "0-2", look: "chunky", reads: false, autoRead: true, chat: "none", mic: false, meds: "none", mood: 0, words: "picture", myHealth: false, togetherMode: true },
  { key: "little", label: "3-5", look: "chunky", reads: false, autoRead: true, chat: "tap", mic: true, meds: "none", mood: 3, words: "picture", myHealth: false, togetherMode: false },
  { key: "early", label: "6-8", look: "chunky", reads: true, autoRead: false, chat: "type", mic: true, meds: "grownup", mood: 5, words: "word", myHealth: false, togetherMode: false },
  { key: "middle", label: "9-12", look: "soft", reads: true, autoRead: false, chat: "type", mic: false, meds: "self", mood: 5, words: "word", myHealth: false, togetherMode: false },
  { key: "teen", label: "13-15", look: "calm", reads: true, autoRead: false, chat: "type", mic: false, meds: "self", mood: 5, words: "word", myHealth: true, togetherMode: false },
  { key: "older", label: "16-17", look: "calm", reads: true, autoRead: false, chat: "type", mic: false, meds: "self", mood: 5, words: "word", myHealth: true, togetherMode: false },
];

export function stageFor(age: number): Stage {
  if (age <= 2) return STAGES[0];
  if (age <= 5) return STAGES[1];
  if (age <= 8) return STAGES[2];
  if (age <= 12) return STAGES[3];
  if (age <= 15) return STAGES[4];
  return STAGES[5];
}
