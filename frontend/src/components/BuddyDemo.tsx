import { AnimatePresence, motion } from "motion/react";
import { useEffect, useState } from "react";
import { Eyebrow, Reveal, SplitWords } from "./ui/motion";

const PERSONAS = [
  {
    key: "5",
    label: "Age 5",
    who: "Buddy",
    avatar: "🦊",
    color: "var(--color-apricot)",
    bubble: "from-apricot/30 to-rose/20",
    question: "why am i so hot and sleepy?",
    answer:
      "You have a fever! 🦠 Your body is fighting tiny germs, and getting warm is its superhero power. Drink water, have a cosy rest, and tell Mummy or Papa. 💪",
  },
  {
    key: "11",
    label: "Age 11",
    who: "Buddy",
    avatar: "🦊",
    color: "var(--color-sun)",
    bubble: "from-sun/25 to-apricot/15",
    question: "why do i get a fever when im sick?",
    answer:
      "A fever is your immune system turning up the heat to slow germs down. Rest, sip water often, and tell a grown-up, especially if it lasts more than 3 days or you feel really unwell.",
  },
  {
    key: "15",
    label: "Age 15",
    who: "Guide",
    avatar: "🌙",
    color: "var(--color-violet)",
    bubble: "from-violet/25 to-teal/10",
    question: "had a fever for 2 days, should i be worried?",
    answer:
      "Most fevers are viral and settle in 2-3 days. Rest and fluids help, and paracetamol can bring it down if an adult agrees. See a doctor if it goes past 3 days, reaches 104°F, or you get a rash, a stiff neck or trouble breathing.",
  },
  {
    key: "parent",
    label: "Parent",
    who: "Care assistant",
    avatar: "🩺",
    color: "var(--color-teal)",
    bubble: "from-teal/20 to-violet/15",
    question: "Anaya has had 101°F for 2 days. Can I give her the leftover Augmentin?",
    answer:
      "⚠️ Please don't. Her record shows a penicillin allergy, and Augmentin is a penicillin. Leftover antibiotics don't help viral fevers anyway. Keep her hydrated, and see the paediatrician if the fever passes 3 days or she becomes drowsy.",
  },
  {
    key: "adult",
    label: "Adult",
    who: "Health assistant",
    avatar: "🌿",
    color: "var(--color-teal)",
    bubble: "from-teal/15 to-white/5",
    question: "Fever with body ache, can I take Combiflam?",
    answer:
      "In dengue season, avoid ibuprofen (Combiflam contains it) because it raises bleeding risk. Use paracetamol only, max 1 g per dose, and get a dengue test if the fever lasts past 2 days with body ache.",
  },
];

function useTyped(text: string, speed = 14) {
  const [n, setN] = useState(0);
  useEffect(() => {
    setN(0);
    const id = setInterval(() => setN((v) => (v >= text.length ? (clearInterval(id), v) : v + 2)), speed);
    return () => clearInterval(id);
  }, [text, speed]);
  return text.slice(0, n);
}

export function BuddyDemo() {
  const [i, setI] = useState(1);
  const p = PERSONAS[i];
  const typed = useTyped(p.answer);

  return (
    <section id="buddy" className="relative px-5 py-40">
      <div className="mx-auto grid max-w-6xl items-center gap-16 lg:grid-cols-2">
        <div>
          <Reveal>
            <Eyebrow color="text-violet">Meet Buddy</Eyebrow>
          </Reveal>
          <h2 className="text-[clamp(2.2rem,5vw,4.2rem)] font-semibold leading-[1] tracking-[-0.04em]">
            <SplitWords text="Same question. A *different* answer at every age." />
          </h2>
          <Reveal delay={0.2}>
            <p className="mt-8 max-w-lg text-[17px] leading-relaxed text-white/60">
              Buddy grows up with your child, from tiny sentences and emojis to honest, practical answers for teens. For
              parents it becomes a care assistant that reads the family's records, so it can warn you about a
              penicillin allergy before you reach for the wrong medicine.
            </p>
          </Reveal>
          <Reveal delay={0.3}>
            <p className="mt-4 max-w-lg text-[14px] text-white/40">Drag the slider to see it change.</p>
          </Reveal>
        </div>

        <Reveal delay={0.15}>
          <div className="glass relative overflow-hidden rounded-[36px] p-6 sm:p-8">
            <motion.div
              aria-hidden
              className="absolute -right-24 -top-24 h-72 w-72 rounded-full blur-3xl"
              animate={{ background: p.color }}
              style={{ opacity: 0.25 }}
              transition={{ duration: 0.8 }}
            />
            {/* Persona header */}
            <div className="relative flex items-center gap-3">
              <motion.span
                key={p.avatar + p.key}
                initial={{ scale: 0.5, rotate: -20 }}
                animate={{ scale: 1, rotate: 0 }}
                transition={{ type: "spring", stiffness: 300, damping: 15 }}
                className="grid h-12 w-12 place-items-center rounded-2xl text-2xl"
                style={{ background: `color-mix(in srgb, ${p.color} 15%, transparent)` }}
              >
                {p.avatar}
              </motion.span>
              <div>
                <div className="font-semibold">{p.who}</div>
                <div className="text-[12px] text-white/45">{p.key === "parent" || p.key === "adult" ? "reads your health record" : "🔒 private to the child"}</div>
              </div>
            </div>

            {/* Conversation */}
            <div className="relative mt-8 min-h-[250px] space-y-3">
              <AnimatePresence mode="wait">
                <motion.div
                  key={p.key}
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -12 }}
                  transition={{ duration: 0.35 }}
                  className="space-y-3"
                >
                  <div className="ml-auto w-fit max-w-[85%] rounded-3xl rounded-br-lg bg-white/10 px-4 py-3 text-[15px]">{p.question}</div>
                  <div className={`w-fit max-w-[92%] rounded-3xl rounded-bl-lg bg-gradient-to-br ${p.bubble} px-4 py-3 text-[15px] leading-relaxed`}>
                    {typed}
                    <motion.span
                      className="ml-0.5 inline-block h-4 w-[2px] translate-y-0.5 bg-white/70"
                      animate={{ opacity: [1, 0, 1] }}
                      transition={{ duration: 0.9, repeat: Infinity }}
                    />
                  </div>
                </motion.div>
              </AnimatePresence>
            </div>

            {/* Age slider */}
            <div className="relative mt-8">
              <input
                type="range"
                min={0}
                max={PERSONAS.length - 1}
                step={1}
                value={i}
                onChange={(e) => setI(Number(e.target.value))}
                aria-label="Choose an age"
                className="buddy-range w-full"
                style={{ ["--fill" as string]: `${(i / (PERSONAS.length - 1)) * 100}%`, ["--accent" as string]: p.color }}
              />
              <div className="mt-3 flex justify-between text-[12px]">
                {PERSONAS.map((x, j) => (
                  <button
                    key={x.key}
                    onClick={() => setI(j)}
                    className={`rounded-full px-2.5 py-1 transition-colors ${j === i ? "bg-white/10 text-white" : "text-white/40 hover:text-white/70"}`}
                  >
                    {x.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
