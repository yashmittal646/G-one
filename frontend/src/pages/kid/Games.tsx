/** Little games for 0-8: no reading, big targets, everything said out loud. Health themes where it fits
 * (wash the germs off, clean the teeth, feed your buddy good food). Ordered by what the child loves. */
import { AnimatePresence, motion } from "motion/react";
import { X } from "lucide-react";
import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { cx } from "../../components/app/ui";
import { firstName } from "../../lib/format";
import { tidyName } from "../../lib/theme";
import { Celebrate } from "./Activities";
import { useKid } from "./KidContext";
import { KTitle } from "./kit";

// ---------------------------------------------------------------- sound

let audio: AudioContext | null = null;
/** A short soft tone (no audio files needed). `quiet` for children who don't like loud sounds. */
function tone(freq: number, { dur = 0.25, vol = 0.18, type = "sine" as OscillatorType, slide = 0, quiet = false } = {}) {
  try {
    audio ??= new AudioContext();
    const t = audio.currentTime;
    const o = audio.createOscillator();
    const g = audio.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(freq * slide, t + dur);
    g.gain.setValueAtTime(vol * (quiet ? 0.35 : 1), t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(audio.destination);
    o.start(t);
    o.stop(t + dur);
  } catch {
    /* no audio: the game still works */
  }
}

function useSounds() {
  const { speech, p } = useKid();
  const quiet = (p.dislikes ?? []).includes("loud");
  const say = useCallback((text: string, rate = 0.9) => speech.speak(`g-${Date.now()}-${Math.random()}`, text, { rate }), [speech]);
  const pop = useCallback(() => tone(520, { dur: 0.12, slide: 2.2, quiet }), [quiet]);
  const yay = useCallback(() => [523, 659, 784].forEach((f, i) => setTimeout(() => tone(f, { dur: 0.18, quiet }), i * 110)), [quiet]);
  const note = useCallback((f: number) => tone(f, { dur: 0.6, type: "triangle", vol: 0.22, quiet }), [quiet]);
  return { say, pop, yay, note, quiet };
}

const NUMBERS = ["one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];
const shuffle = <T,>(xs: T[]) => xs.map((x) => [Math.random(), x] as const).sort((a, b) => a[0] - b[0]).map(([, x]) => x);
const pick = <T,>(xs: T[]) => xs[Math.floor(Math.random() * xs.length)];

// ---------------------------------------------------------------- the games

type GameProps = { onWin: () => void };

/** Where's the buddy? Lift the blankets. (Object permanence: the classic toddler game.) */
function Peekaboo({ onWin }: GameProps) {
  const { mascot, p } = useKid();
  const { say, pop, yay } = useSounds();
  const count = p.age < 2 ? 2 : 3;
  const [hideAt, setHideAt] = useState(() => Math.floor(Math.random() * count));
  const [open, setOpen] = useState<number | null>(null);
  const [found, setFound] = useState(0);
  const colors = ["#e4572e", "#2f7fe0", "#f5b700"];

  const lift = (i: number) => {
    if (open !== null) return;
    setOpen(i);
    if (i === hideAt) {
      yay();
      say(`Peekaboo! You found ${mascot.name}!`);
      setTimeout(() => {
        if (found + 1 >= 3) return onWin();
        setFound((f) => f + 1);
        setOpen(null);
        setHideAt(Math.floor(Math.random() * count));
      }, 1800);
    } else {
      pop();
      say("Not here! Try again!");
      setTimeout(() => setOpen(null), 900);
    }
  };

  return (
    <div>
      <p className="mb-5 text-center text-[22px] font-extrabold">Where is {mascot.name}? {"⭐".repeat(found)}</p>
      <div className={cx("grid gap-4", count === 2 ? "grid-cols-2" : "grid-cols-3")}>
        {Array.from({ length: count }).map((_, i) => (
          <button key={i} onClick={() => lift(i)} aria-label={`Blanket ${i + 1}`} className="k-card relative grid aspect-[3/4] place-items-center overflow-hidden">
            <span className="text-[64px]">{open === i && i === hideAt ? mascot.emoji : open === i ? "💨" : ""}</span>
            <motion.span className="absolute inset-0 rounded-[inherit] border-b-4 border-black/10" style={{ background: colors[i] }}
              animate={open === i ? { y: "-85%", rotate: -6 } : { y: 0, rotate: 0 }} transition={{ type: "spring", stiffness: 260, damping: 20 }} />
          </button>
        ))}
      </div>
    </div>
  );
}

const SOUND_PACKS: Record<string, { title: string; items: [string, string, string][] }> = {
  animals: { title: "Animal sounds", items: [["🐶", "dog", "woof woof"], ["🐱", "cat", "meow"], ["🐮", "cow", "moo"], ["🦆", "duck", "quack quack"], ["🐑", "sheep", "baa baa"], ["🦁", "lion", "roar"]] },
  vehicles: { title: "Things that go", items: [["🚗", "car", "vroom vroom"], ["🚂", "train", "choo choo"], ["🚒", "fire engine", "nee naw nee naw"], ["✈️", "aeroplane", "zoom"], ["🚲", "bicycle", "ring ring"], ["🚌", "bus", "beep beep"]] },
  music: { title: "Music makers", items: [["🥁", "drum", "boom boom"], ["🎺", "trumpet", "toot toot"], ["🎸", "guitar", "strum strum"], ["🔔", "bell", "ding dong"], ["🎹", "piano", "plink plonk"], ["🪇", "shaker", "shake shake"]] },
  dinosaurs: { title: "Dino sounds", items: [["🦖", "T. rex", "roar"], ["🦕", "long-neck dinosaur", "stomp stomp"], ["🥚", "dinosaur egg", "crack crack"], ["🌋", "volcano", "rumble rumble"]] },
  ocean: { title: "Sea sounds", items: [["🐟", "fish", "blub blub"], ["🐬", "dolphin", "click click"], ["🐳", "whale", "whoosh"], ["🦀", "crab", "snap snap"], ["🌊", "wave", "splash"], ["🐸", "frog", "ribbit"]] },
};

/** Tap a picture: it wiggles and makes its sound ("The cow says moo!"). Packs follow what they love. */
function Sounds({ onWin }: GameProps) {
  const { loves } = useKid();
  const { say } = useSounds();
  const packs = useMemo(() => {
    const keys = Object.keys(SOUND_PACKS);
    const liked = loves.map((l) => l.key).filter((k) => keys.includes(k));
    return [...liked, ...keys.filter((k) => !liked.includes(k))];
  }, [loves]);
  const [pack, setPack] = useState(packs[0]);
  const [active, setActive] = useState<string | null>(null);
  const [heard, setHeard] = useState<Set<string>>(new Set());
  const items = SOUND_PACKS[pack].items;

  useEffect(() => {
    if (heard.size >= items.length) setTimeout(onWin, 1500);
  }, [heard, items.length, onWin]);

  return (
    <div>
      <div className="mb-4 flex flex-wrap gap-2">
        {packs.map((k) => (
          <button key={k} onClick={() => { setPack(k); setHeard(new Set()); }} className={cx("h-10 rounded-full px-4 text-[14px] font-extrabold", k === pack ? "k-btn" : "k-soft")}>
            {SOUND_PACKS[k].items[0][0]} {SOUND_PACKS[k].title}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
        {items.map(([emoji, name, sound]) => (
          <motion.button key={name} whileTap={{ scale: 0.9 }}
            animate={active === name ? { rotate: [0, -12, 12, -8, 8, 0], scale: [1, 1.15, 1] } : {}} transition={{ duration: 0.7 }}
            onClick={() => { setActive(name); setHeard((h) => new Set(h).add(name)); say(`The ${name} says ${sound}!`); setTimeout(() => setActive(null), 700); }}
            className={cx("k-card flex aspect-square flex-col items-center justify-center gap-1", heard.has(name) && "k-soft")} aria-label={name}>
            <span className="text-[68px] leading-none">{emoji}</span>
            <AnimatePresence>{active === name && <motion.span initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="text-[18px] font-extrabold">{sound}!</motion.span>}</AnimatePresence>
          </motion.button>
        ))}
      </div>
    </div>
  );
}

/** Bubbles float up; tap to pop and count. 10 pops wins. */
function Bubbles({ onWin }: GameProps) {
  const { loves } = useKid();
  const { say, pop } = useSounds();
  const [bubbles, setBubbles] = useState<{ id: number; x: number; size: number; emoji?: string }[]>([]);
  const [popped, setPopped] = useState(0);
  const nextId = useRef(0);
  const extras = loves.map((l) => l.emoji);

  useEffect(() => {
    const t = setInterval(() => {
      setBubbles((b) => (b.length > 6 ? b : [...b, { id: nextId.current++, x: 8 + Math.random() * 74, size: 64 + Math.random() * 40, emoji: extras.length && Math.random() < 0.35 ? pick(extras) : undefined }]));
    }, 850);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const hit = (id: number) => {
    pop();
    setBubbles((b) => b.filter((x) => x.id !== id));
    const n = popped + 1;
    setPopped(n);
    say(NUMBERS[n - 1] ?? "pop!", 1.05);
    if (n >= 10) setTimeout(onWin, 700);
  };

  return (
    <div>
      <p className="mb-3 text-center text-[22px] font-extrabold">Pop the bubbles! <span className="k-accent">{popped}</span> / 10</p>
      <div className="k-card relative h-[460px] overflow-hidden" style={{ background: "var(--k-soft)" }}>
        <AnimatePresence>
          {bubbles.map((b) => (
            <motion.button key={b.id} aria-label="Bubble" onClick={() => hit(b.id)}
              initial={{ y: 480, opacity: 0.9 }} animate={{ y: -120 }} exit={{ scale: 1.6, opacity: 0, transition: { duration: 0.2 } }}
              transition={{ duration: 6 + Math.random() * 2, ease: "linear" }}
              onAnimationComplete={() => setBubbles((x) => x.filter((y) => y.id !== b.id))}
              className="absolute grid place-items-center rounded-full border-[3px] border-white/90 text-[30px]"
              style={{ left: `${b.x}%`, width: b.size, height: b.size, background: "radial-gradient(circle at 30% 30%, rgba(255,255,255,0.95), rgba(255,255,255,0.25) 40%, rgba(120,190,255,0.35))" }}>
              {b.emoji}
            </motion.button>
          ))}
        </AnimatePresence>
      </div>
    </div>
  );
}

/** Germs on a hand: tap each one to scrub it away with bubbles. */
function GermSplat({ onWin }: GameProps) {
  const { say, pop, yay } = useSounds();
  const [germs, setGerms] = useState(() => Array.from({ length: 6 }, (_, i) => ({ id: i, x: 18 + Math.random() * 60, y: 18 + Math.random() * 58, gone: false })));
  const left = germs.filter((g) => !g.gone).length;
  const scrub = (id: number) => {
    pop();
    const n = left - 1;
    setGerms((gs) => gs.map((g) => (g.id === id ? { ...g, gone: true } : g)));
    if (n === 0) {
      yay();
      say("All clean! Bye bye germs! Washing hands keeps you healthy.");
      setTimeout(onWin, 1600);
    } else say(pick(["Bye bye germ!", "Scrub scrub!", "Bubbles!", "Got it!"]));
  };
  return (
    <div>
      <p className="mb-3 text-center text-[22px] font-extrabold">Wash the germs off! 🧼 {left} left</p>
      <div className="k-card relative grid h-[420px] place-items-center overflow-hidden">
        <span className="select-none text-[260px] leading-none">🖐️</span>
        {germs.map((g) => (
          <AnimatePresence key={g.id}>
            {!g.gone ? (
              <motion.button aria-label="Germ" onClick={() => scrub(g.id)} className="absolute text-[46px]"
                style={{ left: `${g.x}%`, top: `${g.y}%` }} animate={{ rotate: [0, 15, -15, 0], scale: [1, 1.1, 1] }} transition={{ duration: 1.4, repeat: Infinity }}
                exit={{ scale: 0, opacity: 0 }}>🦠</motion.button>
            ) : (
              <motion.span className="pointer-events-none absolute text-[40px]" style={{ left: `${g.x}%`, top: `${g.y}%` }} initial={{ scale: 0.5, opacity: 1 }} animate={{ scale: 1.6, opacity: 0, y: -40 }} transition={{ duration: 0.9 }}>🫧</motion.span>
            )}
          </AnimatePresence>
        ))}
      </div>
    </div>
  );
}

/** Tap the yellow spots to make the teeth sparkle. */
function SparklyTeeth({ onWin }: GameProps) {
  const { say, pop, yay } = useSounds();
  const [dirty, setDirty] = useState<Set<number>>(() => new Set(shuffle([0, 1, 2, 3, 4, 5, 6, 7]).slice(0, 5)));
  const clean = (i: number) => {
    if (!dirty.has(i)) return;
    pop();
    const next = new Set(dirty);
    next.delete(i);
    setDirty(next);
    if (!next.size) {
      yay();
      say("Sparkly clean teeth! Brush twice a day!");
      setTimeout(onWin, 1600);
    } else say(pick(["Brush brush!", "Shiny!", "Sparkle!"]));
  };
  const tooth = (i: number) => (
    <motion.button key={i} onClick={() => clean(i)} whileTap={{ scale: 0.9 }} aria-label={dirty.has(i) ? "Dirty tooth" : "Clean tooth"}
      className="relative h-20 flex-1 rounded-b-[22px] rounded-t-[10px] border-[3px] border-[var(--k-ink)] bg-white">
      {dirty.has(i) ? <span className="absolute inset-x-2 top-3 h-6 rounded-full bg-[#d6b44a]" /> : <span className="absolute right-1 top-1 text-[16px]">✨</span>}
    </motion.button>
  );
  return (
    <div>
      <p className="mb-3 text-center text-[22px] font-extrabold">Brush the yellow spots away! 🪥</p>
      <div className="k-card p-5" style={{ background: "#f8c5c5" }}>
        <div className="flex gap-1.5">{[0, 1, 2, 3].map(tooth)}</div>
        <div className="my-4 h-10 rounded-full bg-[#b5424a]" />
        <div className="flex gap-1.5 [&>button]:rotate-180">{[4, 5, 6, 7].map(tooth)}</div>
      </div>
    </div>
  );
}

const FOODS: [string, string][] = [
  ["🍎", "Crunchy apple!"], ["🍌", "Yummy banana! Bananas give you energy."], ["🥕", "Crunchy carrot!"], ["🥛", "Milk for strong bones!"],
  ["🍚", "Yummy rice!"], ["🥚", "An egg helps you grow!"], ["🍇", "Sweet grapes!"], ["🥦", "Broccoli, like a little tree!"], ["🥭", "Juicy mango!"], ["🍊", "Orange! Full of vitamins."],
];

/** Tap good food to feed your buddy. */
function FeedBuddy({ onWin }: GameProps) {
  const { mascot } = useKid();
  const { say, pop } = useSounds();
  const [plate] = useState(() => shuffle(FOODS).slice(0, 6));
  const [eaten, setEaten] = useState<string[]>([]);
  const [chomp, setChomp] = useState(0);
  const feed = ([emoji, line]: [string, string]) => {
    if (eaten.includes(emoji)) return;
    pop();
    setChomp((c) => c + 1);
    say(line);
    const n = [...eaten, emoji];
    setEaten(n);
    if (n.length === plate.length) setTimeout(() => { say(`${mascot.name} is full and happy! Thank you!`); setTimeout(onWin, 1600); }, 900);
  };
  return (
    <div>
      <p className="mb-3 text-center text-[22px] font-extrabold">Feed {mascot.name}!</p>
      <div className="k-card mb-4 grid place-items-center py-6">
        <motion.span key={chomp} className="text-[110px] leading-none" animate={chomp ? { scale: [1, 1.2, 0.95, 1], rotate: [0, -6, 6, 0] } : {}} transition={{ duration: 0.5 }}>{mascot.emoji}</motion.span>
        <span className="k-muted mt-2 text-[15px] font-bold">{eaten.length ? `Yum! ${eaten.join(" ")}` : "Tap a food to feed me!"}</span>
      </div>
      <div className="grid grid-cols-3 gap-3">
        {plate.map((f) => (
          <motion.button key={f[0]} onClick={() => feed(f)} disabled={eaten.includes(f[0])} whileTap={{ scale: 0.85 }}
            className={cx("k-card grid aspect-square place-items-center text-[56px]", eaten.includes(f[0]) && "opacity-25")}>
            {f[0]}
          </motion.button>
        ))}
      </div>
    </div>
  );
}

const COLOURS: [string, string][] = [["red", "#e53935"], ["blue", "#1e88e5"], ["yellow", "#fdd835"], ["green", "#43a047"], ["orange", "#fb8c00"], ["purple", "#8e24aa"], ["pink", "#ec6aa0"]];

/** "Tap the blue one!" */
function FindColour({ onWin }: GameProps) {
  const { say, pop, yay } = useSounds();
  const [round, setRound] = useState(0);
  const [wrong, setWrong] = useState<string | null>(null);
  const { target, options } = useMemo(() => {
    const opts = shuffle(COLOURS).slice(0, 3);
    return { target: pick(opts), options: opts };
  }, [round]);
  useEffect(() => { say(`Tap the ${target[0]} one!`); }, [target, say]);
  const tap = (c: [string, string]) => {
    if (c[0] === target[0]) {
      yay();
      say(`Yes! ${c[0]}!`);
      setTimeout(() => (round + 1 >= 5 ? onWin() : setRound((r) => r + 1)), 1100);
    } else {
      pop();
      setWrong(c[0]);
      say(`That's ${c[0]}. Find ${target[0]}!`);
      setTimeout(() => setWrong(null), 600);
    }
  };
  return (
    <div>
      <p className="mb-5 text-center text-[24px] font-extrabold">Tap the <span style={{ color: target[1] }}>{target[0]}</span> one! {"⭐".repeat(round)}</p>
      <div className="grid grid-cols-3 gap-4">
        {options.map((c) => (
          <motion.button key={c[0]} onClick={() => tap(c)} whileTap={{ scale: 0.9 }} animate={wrong === c[0] ? { x: [0, -8, 8, -5, 5, 0] } : {}}
            aria-label={c[0]} className="aspect-square rounded-full border-[3px] border-[var(--k-ink)] shadow-[4px_4px_0_var(--k-ink)]" style={{ background: c[1] }} />
        ))}
      </div>
    </div>
  );
}

/** Tap each thing to count it out loud. Uses something they love. */
function Counting({ onWin }: GameProps) {
  const { loves } = useKid();
  const { say, pop, yay } = useSounds();
  const things = loves.length ? loves.map((l) => l.emoji) : ["🍎", "⭐", "🐶"];
  const [round, setRound] = useState(0);
  const [n] = useState(() => [2, 3, 4, 3, 5]);
  const total = n[round];
  const [tapped, setTapped] = useState<Set<number>>(new Set());
  const emoji = useMemo(() => pick(things), [round]); // eslint-disable-line react-hooks/exhaustive-deps

  const tap = (i: number) => {
    if (tapped.has(i)) return;
    pop();
    const next = new Set(tapped).add(i);
    setTapped(next);
    say(NUMBERS[next.size - 1], 1);
    if (next.size === total) {
      setTimeout(() => { yay(); say(`${NUMBERS[total - 1]}! Well done!`); }, 500);
      setTimeout(() => { if (round + 1 >= n.length) onWin(); else { setRound(round + 1); setTapped(new Set()); } }, 1800);
    }
  };
  return (
    <div>
      <p className="mb-5 text-center text-[24px] font-extrabold">Let's count! <span className="k-accent">{tapped.size}</span></p>
      <div className="k-card flex min-h-[280px] flex-wrap items-center justify-center gap-4 p-6">
        {Array.from({ length: total }).map((_, i) => (
          <motion.button key={`${round}-${i}`} onClick={() => tap(i)} initial={{ scale: 0 }} animate={{ scale: tapped.has(i) ? 1.15 : 1 }} transition={{ type: "spring", stiffness: 300, damping: 15, delay: i * 0.08 }}
            className={cx("relative grid h-24 w-24 place-items-center rounded-full text-[56px]", tapped.has(i) && "k-soft")} aria-label={`Thing ${i + 1}`}>
            {emoji}
            {tapped.has(i) && <span className="k-btn absolute -right-1 -top-1 grid h-8 w-8 place-items-center rounded-full text-[16px] font-extrabold">{[...tapped].indexOf(i) + 1}</span>}
          </motion.button>
        ))}
      </div>
    </div>
  );
}

/** Six coloured pads, each a note. Free play. */
function MusicPad({ onWin }: GameProps) {
  const { note } = useSounds();
  const pads: [string, number][] = [["#e53935", 262], ["#fb8c00", 294], ["#fdd835", 330], ["#43a047", 349], ["#1e88e5", 392], ["#8e24aa", 440], ["#ec6aa0", 494], ["#00897b", 523]];
  const [hit, setHit] = useState<number | null>(null);
  const [plays, setPlays] = useState(0);
  return (
    <div>
      <p className="mb-5 text-center text-[22px] font-extrabold">Make music! 🎶</p>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {pads.map(([c, f], i) => (
          <motion.button key={c} onPointerDown={() => { note(f); setHit(i); setPlays((p) => p + 1); setTimeout(() => setHit(null), 180); }}
            animate={hit === i ? { scale: 0.92 } : { scale: 1 }} aria-label={`Note ${i + 1}`}
            className="h-28 rounded-[22px] border-[3px] border-[var(--k-ink)] shadow-[4px_4px_0_var(--k-ink)]" style={{ background: c }} />
        ))}
      </div>
      {plays >= 12 && <button onClick={onWin} className="k-btn mx-auto mt-6 flex h-14 items-center rounded-full px-8 text-[18px] font-extrabold">I'm done! 🎉</button>}
    </div>
  );
}

/** Flip two cards at a time to find the pairs. Pictures come from what they love. */
function MemoryPairs({ onWin }: GameProps) {
  const { p, loves } = useKid();
  const { pop, yay, say } = useSounds();
  const pairs = p.age <= 5 ? 3 : 6;
  const [cards] = useState(() => {
    const pool = [...new Set([...loves.map((l) => l.emoji), "🍎", "⭐", "🐶", "🚗", "🌸", "🎈", "🐟", "🦋"])].slice(0, pairs);
    return shuffle([...pool, ...pool]).map((emoji, id) => ({ id, emoji }));
  });
  const [open, setOpen] = useState<number[]>([]);
  const [matched, setMatched] = useState<Set<string>>(new Set());
  const busy = open.length === 2;

  const flip = (id: number) => {
    if (busy || open.includes(id) || matched.has(cards[id].emoji)) return;
    pop();
    const next = [...open, id];
    setOpen(next);
    if (next.length < 2) return;
    const [a, b] = next.map((x) => cards[x].emoji);
    if (a === b) {
      const m = new Set(matched).add(a);
      setTimeout(() => {
        yay();
        setMatched(m);
        setOpen([]);
        if (m.size === pairs) { say("You found all the pairs!"); setTimeout(onWin, 1200); } else say("A pair!");
      }, 450);
    } else setTimeout(() => setOpen([]), 900);
  };

  return (
    <div>
      <p className="mb-4 text-center text-[22px] font-extrabold">Find the pairs! {matched.size} / {pairs}</p>
      <div className={cx("grid gap-3", pairs === 3 ? "grid-cols-3" : "grid-cols-4")}>
        {cards.map((c) => {
          const shown = open.includes(c.id) || matched.has(c.emoji);
          return (
            <motion.button key={c.id} onClick={() => flip(c.id)} aria-label={shown ? c.emoji : "Hidden card"}
              animate={shown ? { scale: [0.88, 1.06, 1] } : { scale: 1 }} transition={{ duration: 0.3 }}
              className={cx("k-card grid aspect-square place-items-center text-[44px]", shown ? "" : "k-accent-bg", matched.has(c.emoji) && "opacity-60")}>
              {shown ? c.emoji : "?"}
            </motion.button>
          );
        })}
      </div>
    </div>
  );
}

const SHAPES: [string, string][] = [["circle", "M50 10a40 40 0 1 0 0.01 0Z"], ["square", "M14 14h72v72H14Z"], ["triangle", "M50 10 90 88H10Z"], ["star", "M50 6l12 30h32l-26 19 10 32-28-20-28 20 10-32L6 36h32Z"], ["heart", "M50 88 14 52C2 40 6 18 26 16c12-1 20 8 24 16 4-8 12-17 24-16 20 2 24 24 12 36Z"]];
const SHAPE_COLOURS = ["#e53935", "#1e88e5", "#43a047", "#fb8c00", "#8e24aa"];

/** "Where does the circle go?" Tap the matching outline. */
function ShapeMatch({ onWin }: GameProps) {
  const { say, pop, yay } = useSounds();
  const [round, setRound] = useState(0);
  const [wrong, setWrong] = useState<string | null>(null);
  const [rounds] = useState(() => Array.from({ length: 5 }, () => {
    const opts = shuffle(SHAPES).slice(0, 3);
    return { target: pick(opts), colour: pick(SHAPE_COLOURS), options: opts };
  }));
  const r = rounds[round];
  useEffect(() => { say(`Where does the ${r.target[0]} go?`); }, [round]); // eslint-disable-line react-hooks/exhaustive-deps
  const tap = (s: [string, string]) => {
    if (s[0] === r.target[0]) {
      yay();
      say(`Yes! The ${s[0]}!`);
      setTimeout(() => (round + 1 >= 5 ? onWin() : setRound(round + 1)), 1000);
    } else {
      pop();
      setWrong(s[0]);
      say(`That's a ${s[0]}.`);
      setTimeout(() => setWrong(null), 600);
    }
  };
  return (
    <div>
      <div className="k-card mb-5 grid place-items-center py-6">
        <svg viewBox="0 0 100 100" className="h-32 w-32"><path d={r.target[1]} fill={r.colour} stroke="var(--k-ink)" strokeWidth="4" strokeLinejoin="round" /></svg>
        <p className="mt-2 text-[20px] font-extrabold">Where does the {r.target[0]} go? {"⭐".repeat(round)}</p>
      </div>
      <div className="grid grid-cols-3 gap-4">
        {r.options.map((s) => (
          <motion.button key={s[0]} onClick={() => tap(s)} whileTap={{ scale: 0.9 }} animate={wrong === s[0] ? { x: [0, -8, 8, -5, 5, 0] } : {}} aria-label={s[0]}
            className="k-card grid aspect-square place-items-center">
            <svg viewBox="0 0 100 100" className="h-20 w-20"><path d={s[1]} fill="none" stroke="var(--k-ink)" strokeWidth="5" strokeDasharray="10 7" strokeLinejoin="round" /></svg>
          </motion.button>
        ))}
      </div>
    </div>
  );
}

const WEATHER: { sky: string; name: string; right: [string, string]; wrong: [string, string][]; say: string }[] = [
  { sky: "☀️", name: "sunny", right: ["🧢", "a sun hat"], wrong: [["🧣", "a scarf"], ["☂️", "an umbrella"]], say: "It's sunny and hot! A sun hat keeps the sun off. And drink water!" },
  { sky: "🌧️", name: "rainy", right: ["☂️", "an umbrella"], wrong: [["🕶️", "sunglasses"], ["🩴", "flip-flops"]], say: "It's raining! An umbrella keeps you dry." },
  { sky: "❄️", name: "cold", right: ["🧥", "a warm coat"], wrong: [["🩳", "shorts"], ["🧢", "a sun hat"]], say: "Brrr, it's cold! A warm coat keeps you cosy." },
  { sky: "🌬️", name: "windy", right: ["🧣", "a scarf"], wrong: [["🩴", "flip-flops"], ["🕶️", "sunglasses"]], say: "It's windy! A scarf keeps your neck warm." },
];

/** Look at the weather, pick what to wear. */
function DressWeather({ onWin }: GameProps) {
  const { say, pop, yay } = useSounds();
  const [order] = useState(() => shuffle(WEATHER));
  const [i, setI] = useState(0);
  const [wrong, setWrong] = useState<string | null>(null);
  const w = order[i];
  const [choices, setChoices] = useState(() => shuffle([order[0].right, ...order[0].wrong]));
  useEffect(() => { say(`It's ${w.name}! What should we wear?`); }, [i]); // eslint-disable-line react-hooks/exhaustive-deps
  const tap = (c: [string, string]) => {
    if (c[0] === w.right[0]) {
      yay();
      say(w.say);
      setTimeout(() => {
        if (i + 1 >= order.length) return onWin();
        setChoices(shuffle([order[i + 1].right, ...order[i + 1].wrong]));
        setI(i + 1);
      }, 2200);
    } else {
      pop();
      setWrong(c[0]);
      say(`Hmm, ${c[1]}? Not today!`);
      setTimeout(() => setWrong(null), 700);
    }
  };
  return (
    <div>
      <div className="k-card mb-5 grid place-items-center py-6">
        <motion.span key={i} initial={{ scale: 0.5 }} animate={{ scale: 1 }} className="text-[100px] leading-none">{w.sky}</motion.span>
        <p className="mt-2 text-[22px] font-extrabold">It's {w.name}! What should we wear?</p>
      </div>
      <div className="grid grid-cols-3 gap-4">
        {choices.map((c) => (
          <motion.button key={c[0]} onClick={() => tap(c)} whileTap={{ scale: 0.9 }} animate={wrong === c[0] ? { x: [0, -8, 8, -5, 5, 0] } : {}} aria-label={c[1]}
            className="k-card grid aspect-square place-items-center text-[60px]">{c[0]}</motion.button>
        ))}
      </div>
    </div>
  );
}

const MOVES: [string, string][] = [
  ["👃", "Touch your nose!"], ["👏", "Clap your hands!"], ["🦶", "Stamp your feet!"], ["🙌", "Hands up high!"],
  ["👂", "Touch your ears!"], ["🦘", "Jump like a kangaroo!"], ["🌀", "Spin around slowly!"], ["😝", "Make a silly face!"],
];

/** The buddy calls out a move; do it, then tap Done. Gets little ones moving. */
function BuddySays({ onWin }: GameProps) {
  const { mascot } = useKid();
  const { say, yay } = useSounds();
  const [moves] = useState(() => shuffle(MOVES).slice(0, 5));
  const [i, setI] = useState(0);
  const m = moves[i];
  useEffect(() => { say(`${mascot.name} says: ${m[1]}`); }, [i]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="text-center">
      <div className="k-card grid place-items-center py-8">
        <span className="text-[44px]">{mascot.emoji}</span>
        <p className="k-muted mt-1 text-[16px] font-bold">{mascot.name} says…</p>
        <motion.span key={i} initial={{ scale: 0.4, rotate: -20 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: "spring", stiffness: 260, damping: 14 }} className="mt-3 text-[110px] leading-none">{m[0]}</motion.span>
        <p className="mt-3 text-[26px] font-extrabold">{m[1]}</p>
      </div>
      <button onClick={() => { yay(); if (i + 1 >= moves.length) onWin(); else setI(i + 1); }} className="k-btn mt-5 flex h-16 w-full items-center justify-center rounded-full text-[20px] font-extrabold">
        I did it! {"⭐".repeat(i + 1)}
      </button>
    </div>
  );
}

const PLATE: [string, string, boolean][] = [
  ["🍎", "apple", true], ["🥦", "broccoli", true], ["🍚", "rice and dal", true], ["🥛", "milk", true], ["🥕", "carrot", true], ["🍌", "banana", true], ["🥚", "egg", true], ["🫓", "roti", true],
  ["🍬", "sweets", false], ["🍟", "chips", false], ["🥤", "fizzy drink", false], ["🍩", "doughnut", false], ["🍫", "chocolate", false], ["🍦", "ice cream", false],
];

/** Sort food into "every day" and "sometimes". No food is "bad": treats are fine sometimes. */
function EverydaySometimes({ onWin }: GameProps) {
  const { say, pop, yay } = useSounds();
  const [items] = useState(() => shuffle(PLATE).slice(0, 8));
  const [i, setI] = useState(0);
  const [score, setScore] = useState(0);
  const [feedback, setFeedback] = useState<string | null>(null);
  const it = items[i];
  const answer = (everyday: boolean) => {
    if (feedback) return;
    const ok = everyday === it[2];
    if (ok) { yay(); setScore((s) => s + 1); } else pop();
    const line = it[2] ? `${it[1]} is an every day food. It helps you grow!` : `${it[1]} is a sometimes treat. Fine now and then!`;
    setFeedback(`${ok ? "Yes! " : ""}${line}`);
    say(`${ok ? "Yes! " : ""}${line}`);
    setTimeout(() => { setFeedback(null); if (i + 1 >= items.length) onWin(); else setI(i + 1); }, 1900);
  };
  return (
    <div>
      <p className="mb-3 text-center text-[20px] font-extrabold">Every day, or sometimes? <span className="k-accent">{score}</span>/{items.length}</p>
      <div className="k-card mb-4 grid min-h-[230px] place-items-center p-6 text-center">
        <motion.span key={i} initial={{ y: -30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="text-[96px] leading-none">{it[0]}</motion.span>
        <p className="mt-2 text-[22px] font-extrabold capitalize">{it[1]}</p>
        {feedback && <p className="k-muted mt-2 text-[15px] font-bold">{feedback}</p>}
      </div>
      <div className="grid grid-cols-2 gap-3">
        <button onClick={() => answer(true)} className="k-btn h-16 rounded-full text-[17px] font-extrabold">🌞 Every day</button>
        <button onClick={() => answer(false)} className="k-btn k-btn-quiet h-16 rounded-full text-[17px] font-extrabold">🎉 Sometimes</button>
      </div>
    </div>
  );
}

const FACTS: [string, boolean, string][] = [
  ["Your heart is a muscle.", true, "It's a muscle that pumps blood all day, even when you sleep."],
  ["Antibiotics cure colds.", false, "Colds are caused by viruses. Antibiotics only work on bacteria."],
  ["You should wash your hands for about 20 seconds.", true, "That's about two 'Happy Birthday' songs."],
  ["Teenagers need about 8 to 10 hours of sleep.", true, "Sleep helps your brain learn and your body grow."],
  ["Sugary drinks are good for your teeth.", false, "Sugar feeds the germs that make holes in teeth."],
  ["Vaccines help your body learn to fight germs.", true, "They train your immune system without you getting the illness."],
  ["You only need to brush your teeth once a week.", false, "Brush twice a day, morning and night."],
  ["Your bones keep growing until your late teens or twenties.", true, "Calcium, vitamin D and moving about help them grow strong."],
  ["Feeling sad sometimes means something is wrong with you.", false, "Everyone feels sad sometimes. Talking to someone you trust helps."],
  ["Drinking water helps you think clearly.", true, "Even a little dehydration can make it harder to concentrate."],
  ["It's safe to share passwords with online friends.", false, "Keep passwords private, even from friends."],
  ["Exercise can improve your mood.", true, "Moving your body releases chemicals that help you feel good."],
];

/** Quick true-or-false health facts for older children. */
function TrueOrFalse({ onWin }: GameProps) {
  const { pop, yay } = useSounds();
  const [qs] = useState(() => shuffle(FACTS).slice(0, 6));
  const [i, setI] = useState(0);
  const [score, setScore] = useState(0);
  const [picked, setPicked] = useState<boolean | null>(null);
  const q = qs[i];
  const answer = (v: boolean) => {
    if (picked !== null) return;
    setPicked(v);
    if (v === q[1]) { yay(); setScore((s) => s + 1); } else pop();
  };
  return (
    <div>
      <p className="mb-3 text-center text-[18px] font-extrabold">Question {i + 1} of {qs.length} · <span className="k-accent">{score}</span> right</p>
      <div className="k-card mb-4 min-h-[180px] p-6">
        <p className="text-[22px] font-extrabold leading-snug">{q[0]}</p>
        {picked !== null && (
          <motion.p initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className={cx("mt-4 text-[16px] font-bold", picked === q[1] ? "k-good" : "k-bad")}>
            {picked === q[1] ? "Right! " : `It's ${q[1] ? "true" : "false"}. `}<span className="text-[var(--k-ink)]">{q[2]}</span>
          </motion.p>
        )}
      </div>
      {picked === null ? (
        <div className="grid grid-cols-2 gap-3">
          <button onClick={() => answer(true)} className="k-btn h-16 rounded-full text-[18px] font-extrabold">True</button>
          <button onClick={() => answer(false)} className="k-btn k-btn-quiet h-16 rounded-full text-[18px] font-extrabold">False</button>
        </div>
      ) : (
        <button onClick={() => { if (i + 1 >= qs.length) onWin(); else { setI(i + 1); setPicked(null); } }} className="k-btn h-16 w-full rounded-full text-[18px] font-extrabold">
          {i + 1 >= qs.length ? `Finish · ${score}/${qs.length}` : "Next"}
        </button>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- catalogue

type Game = { key: string; title: string; emoji: string; min: number; max: number; tags: string[]; C: (p: GameProps) => ReactNode };

export const GAMES: Game[] = [
  { key: "peekaboo", title: "Peekaboo", emoji: "🙈", min: 0, max: 4, tags: ["stories"], C: Peekaboo },
  { key: "sounds", title: "Tap & hear", emoji: "🐮", min: 0, max: 6, tags: ["animals", "vehicles", "music", "dinosaurs", "ocean"], C: Sounds },
  { key: "bubbles", title: "Pop the bubbles", emoji: "🫧", min: 0, max: 7, tags: ["ocean", "science"], C: Bubbles },
  { key: "music", title: "Music pad", emoji: "🎹", min: 0, max: 8, tags: ["music", "dance"], C: MusicPad },
  { key: "feed", title: "Feed your buddy", emoji: "🥕", min: 1, max: 6, tags: ["cooking", "animals"], C: FeedBuddy },
  { key: "germs", title: "Wash the germs", emoji: "🦠", min: 2, max: 8, tags: ["science"], C: GermSplat },
  { key: "teeth", title: "Sparkly teeth", emoji: "🦷", min: 2, max: 8, tags: [], C: SparklyTeeth },
  { key: "colours", title: "Find the colour", emoji: "🎨", min: 2, max: 5, tags: ["art"], C: FindColour },
  { key: "counting", title: "Let's count", emoji: "🔢", min: 2, max: 6, tags: ["science"], C: Counting },
  { key: "shapes", title: "Shape match", emoji: "🔷", min: 2, max: 5, tags: ["art", "science"], C: ShapeMatch },
  { key: "buddy-says", title: "Buddy says", emoji: "👃", min: 2, max: 6, tags: ["dance", "sports"], C: BuddySays },
  { key: "memory", title: "Memory pairs", emoji: "🃏", min: 3, max: 8, tags: ["animals", "stories"], C: MemoryPairs },
  { key: "weather", title: "Dress for the weather", emoji: "☔", min: 3, max: 7, tags: ["nature"], C: DressWeather },
  { key: "everyday", title: "Every day or sometimes?", emoji: "🥗", min: 5, max: 11, tags: ["cooking", "sports"], C: EverydaySometimes },
  { key: "true-false", title: "True or false?", emoji: "✅", min: 8, max: 14, tags: ["science"], C: TrueOrFalse },
];

/** Games for this age, the ones matching what they love first. */
export function useGames() {
  const { p, loves } = useKid();
  return useMemo(() => {
    const liked = new Set(loves.map((l) => l.key));
    return GAMES.filter((g) => p.age >= g.min && p.age <= g.max)
      .map((g, i) => ({ g, score: g.tags.some((t) => liked.has(t)) ? -100 + i : i }))
      .sort((a, b) => a.score - b.score)
      .map(({ g }) => g);
  }, [p.age, loves]);
}

export function GameTiles({ limit }: { limit?: number }) {
  const games = useGames();
  return (
    <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
      {games.slice(0, limit).map((g, i) => (
        <motion.div key={g.key} initial={{ opacity: 0, scale: 0.92 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 0.04 * i, type: "spring", stiffness: 300, damping: 22 }}>
          <Link to={`/kid/games/${g.key}`} className="k-card flex aspect-square flex-col items-center justify-center gap-2 p-3 text-center">
            <span className="text-[60px] leading-none">{g.emoji}</span>
            <span className="text-[16px] font-extrabold leading-tight">{g.title}</span>
          </Link>
        </motion.div>
      ))}
    </div>
  );
}

export default function GamesPage() {
  const { p } = useKid();
  const games = useGames();
  return (
    <div>
      <KTitle>Games</KTitle>
      <p className="k-muted mb-5 mt-2 text-[16px] font-bold">{games.length ? `Pick a game, ${firstName(tidyName(p.display_name))}!` : "No games here yet. Try the word game instead!"}</p>
      {games.length ? <GameTiles /> : <Link to="/kid/words" className="k-btn inline-flex h-12 items-center rounded-full px-6 font-extrabold">Word game</Link>}
    </div>
  );
}

export function GamePage() {
  const { key } = useParams();
  const navigate = useNavigate();
  const games = useGames();
  const g = games.find((x) => x.key === key);
  const [won, setWon] = useState(false);
  const [round, setRound] = useState(0);
  const onWin = useCallback(() => setWon(true), []);
  if (!g) return <Link to="/kid/games" className="k-btn inline-flex h-12 items-center rounded-full px-6 font-extrabold">See all games</Link>;
  const G = g.C;
  return (
    <div>
      <div className="mb-4 flex items-center gap-3">
        <button onClick={() => navigate("/kid/games")} aria-label="Back to games" className="k-btn k-btn-quiet grid h-11 w-11 shrink-0 place-items-center rounded-full"><X size={19} /></button>
        <h1 className="text-[clamp(1.6rem,6vw,2.2rem)] font-extrabold leading-tight tracking-tight">{g.emoji} {g.title}</h1>
      </div>
      {won ? <Celebrate title="You did it!" again={() => { setWon(false); setRound((r) => r + 1); }} /> : <G key={round} onWin={onWin} />}
    </div>
  );
}
