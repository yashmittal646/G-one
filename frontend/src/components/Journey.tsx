import { motion, useScroll, useSpring, useTransform } from "motion/react";
import { useLayoutEffect, useRef, useState } from "react";
import { Eyebrow } from "./ui/motion";

const STAGES = [
  {
    age: "0",
    label: "Birth",
    title: "Every vaccine, already scheduled.",
    color: "var(--color-teal)",
    emoji: "👶",
    points: ["Full IAP vaccine schedule from day one", "Well-baby check-ups and growth tracking", "Every report and prescription in one place"],
  },
  {
    age: "4",
    label: "Little explorer",
    title: "Learning their body, the right words.",
    color: "var(--color-apricot)",
    emoji: "🧸",
    points: ["\"My Amazing Body\" with real, calm names", "Safe touch, unsafe touch: No · Go · Tell", "Buddy answers in tiny, playful sentences"],
  },
  {
    age: "8",
    label: "Curious minds",
    title: "Secrets, surprises and staying safe.",
    color: "var(--color-sun)",
    emoji: "🪁",
    points: ["Secrets vs surprises, and online safety", "\"What is puberty?\" unlocks gently", "Mood check-ins with a big emoji scale"],
  },
  {
    age: "11",
    label: "Changing bodies",
    title: "Puberty, explained kindly.",
    color: "var(--color-rose)",
    emoji: "🌱",
    points: ["You record the start of puberty, and new lessons unlock", "Periods, wet dreams, skin and hygiene", "A private period tracker that predicts the next one"],
  },
  {
    age: "14",
    label: "Their own key",
    title: "A private login of their own.",
    color: "var(--color-violet)",
    emoji: "🔑",
    points: ["You hand them a one-time code", "Their chats, moods and periods become fully private", "You still manage the medical records"],
  },
  {
    age: "18",
    label: "Handover",
    title: "Their health, in their hands.",
    color: "var(--color-teal)",
    emoji: "🎓",
    points: ["Guardian access ends automatically", "Every record from birth comes with them", "They choose what to share back with family"],
  },
  {
    age: "∞",
    label: "Adulthood",
    title: "Prevention that knows your family.",
    color: "var(--color-apricot)",
    emoji: "🌿",
    points: ["Screenings by age, sex and family history", "BP, sugar and vitals with clear flags", "An AI doctor-visit brief in one tap"],
  },
];

export function Journey() {
  const section = useRef<HTMLElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const [distance, setDistance] = useState(0);

  useLayoutEffect(() => {
    const measure = () => setDistance(Math.max(0, (track.current?.scrollWidth ?? 0) - innerWidth + 80));
    measure();
    addEventListener("resize", measure);
    return () => removeEventListener("resize", measure);
  }, []);

  const { scrollYProgress } = useScroll({ target: section, offset: ["start start", "end end"] });
  const smooth = useSpring(scrollYProgress, { stiffness: 90, damping: 24, mass: 0.4 });
  const x = useTransform(smooth, [0.05, 0.95], [0, -distance]);
  const rail = useTransform(smooth, [0.05, 0.95], [0, 1]);

  return (
    <section id="journey" ref={section} className="relative" style={{ height: `calc(100vh + ${distance}px + 40vh)` }}>
      <div className="sticky top-0 flex h-screen flex-col justify-center overflow-hidden">
        <div className="mx-auto mb-10 w-full max-w-6xl px-5">
          <Eyebrow color="text-apricot">Grows with you</Eyebrow>
          <h2 className="max-w-3xl text-[clamp(2.2rem,5vw,4.4rem)] font-semibold leading-[1] tracking-[-0.04em]">
            From first breath to <span className="font-serif font-normal italic text-gradient">first job</span>.
          </h2>
        </div>

        <motion.div ref={track} className="flex w-max gap-6 pl-[max(20px,calc((100vw-72rem)/2+20px))] pr-20" style={{ x }}>
          {STAGES.map((s, i) => (
            <motion.article
              key={s.age}
              className="group relative w-[min(78vw,400px)] shrink-0 overflow-hidden rounded-[32px] glass p-8"
              initial={{ opacity: 0, y: 40 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.9, delay: i * 0.05, ease: [0.16, 1, 0.3, 1] }}
            >
              <div
                aria-hidden
                className="pointer-events-none absolute -right-6 -top-10 select-none text-[190px] font-bold leading-none tracking-tighter opacity-[0.16] transition-opacity duration-700 group-hover:opacity-30"
                style={{ WebkitTextStroke: `2px ${s.color}`, color: "transparent" }}
              >
                {s.age}
              </div>
              <div className="relative">
                <div className="flex items-center gap-3">
                  <span className="grid h-12 w-12 place-items-center rounded-2xl text-2xl" style={{ background: `color-mix(in srgb, ${s.color} 13%, transparent)` }}>
                    {s.emoji}
                  </span>
                  <div>
                    <div className="text-[11px] uppercase tracking-[0.22em]" style={{ color: s.color }}>
                      {s.age === "∞" ? "18+" : `Age ${s.age}`}
                    </div>
                    <div className="text-[14px] text-white/60">{s.label}</div>
                  </div>
                </div>
                <h3 className="mt-16 text-[28px] font-semibold leading-[1.1] tracking-tight">{s.title}</h3>
                <ul className="mt-6 space-y-3 text-[15px] text-white/60">
                  {s.points.map((p) => (
                    <li key={p} className="flex gap-3">
                      <span className="mt-[9px] h-1 w-3 shrink-0 rounded-full" style={{ background: s.color }} />
                      {p}
                    </li>
                  ))}
                </ul>
              </div>
            </motion.article>
          ))}
        </motion.div>

        {/* Progress rail */}
        <div className="mx-auto mt-12 w-full max-w-6xl px-5">
          <div className="relative h-[2px] rounded-full bg-white/10">
            <motion.div className="absolute inset-y-0 left-0 right-0 origin-left rounded-full bg-gradient-to-r from-teal via-apricot to-violet" style={{ scaleX: rail }} />
          </div>
          <div className="mt-3 flex justify-between text-[11px] uppercase tracking-[0.2em] text-white/35">
            <span>Birth</span>
            <span>14 · own login</span>
            <span>18 · handover</span>
            <span>G-one</span>
          </div>
        </div>
      </div>
    </section>
  );
}
