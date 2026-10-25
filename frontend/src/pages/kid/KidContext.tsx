import { createContext, useContext } from "react";
import type { Profile } from "../../api/client";
import type { English, WordCard } from "../../api/queries5";
import type { useSpeech } from "../../lib/speech";
import type { Mascot } from "./mascots";
import type { Interest } from "./personal";
import type { Stage } from "./stages";

export type Kid = {
  p: Profile;
  stage: Stage;
  mascot: Mascot;
  /** What they love, most-loved first (drives naming, examples and words). */
  loves: Interest[];
  /** Speak things automatically (little ones), unless they said they don't like loud sounds. */
  autoRead: boolean;
  /** Started by a grown-up on their device (under 14): leaving needs their password. */
  kidMode: boolean;
  english: English | undefined;
  speech: ReturnType<typeof useSpeech>;
  openWord: (w: WordCard) => void;
};

export const KidContext = createContext<Kid | null>(null);

export function useKid(): Kid {
  const k = useContext(KidContext);
  if (!k) throw new Error("useKid outside the child window");
  return k;
}
