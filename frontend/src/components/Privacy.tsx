import { motion, useScroll, useTransform } from "motion/react";
import { Eye, LifeBuoy, ShieldCheck } from "lucide-react";
import { useRef } from "react";
import { Eyebrow, Reveal, SpotlightCard, SplitWords } from "./ui/motion";

const RINGS = [
  { r: 26, label: "Only them", color: "var(--color-violet)", items: ["💬 Chats", "🌸 Periods", "🌈 Mood notes"], speed: 40 },
  { r: 38, label: "Guardians until 18", color: "var(--color-teal)", items: ["📄 Reports", "💉 Vaccines", "📈 Growth", "💊 Medicines"], speed: 60 },
  { r: 49, label: "Shared by choice", color: "var(--color-apricot)", items: ["👨‍👩‍👧 Family", "🩺 Doctor"], speed: 90 },
];

function Orbit() {
  const ref = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start end", "center center"] });
  return (
    <div ref={ref} className="relative mx-auto aspect-square w-[78%] max-w-[540px] sm:w-full">
      <svg viewBox="0 0 100 100" className="absolute inset-0 h-full w-full overflow-visible">
        {RINGS.map((ring, i) => (
          <RingPath key={ring.label} ring={ring} progress={scrollYProgress} index={i} />
        ))}
      </svg>

      {/* Orbiting items */}
      {RINGS.map((ring, i) =>
        ring.items.map((item, j) => {
          // Spread items evenly; stagger rings so labels don't line up.
          const start = (360 / ring.items.length) * j + i * 35;
          const spin = { duration: ring.speed, repeat: Infinity, ease: "linear" } as const;
          return (
            <motion.div key={item} className="pointer-events-none absolute inset-0" animate={{ rotate: [start, start + 360] }} transition={spin}>
              {/* Counter-rotate so the chip stays upright while it orbits. */}
              <motion.div
                className="absolute whitespace-nowrap rounded-full glass px-2.5 py-1 text-[11px] sm:text-[12px]"
                style={{ left: `${50 + ring.r}%`, top: "50%", x: "-50%", y: "-50%" }}
                animate={{ rotate: [-start, -start - 360] }}
                transition={spin}
              >
                {item}
              </motion.div>
            </motion.div>
          );
        }),
      )}

      {/* Centre */}
      <div className="absolute left-1/2 top-1/2 grid h-[22%] w-[22%] -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-gradient-to-br from-violet/40 to-teal/30 text-4xl shadow-[0_0_80px_color-mix(in_srgb,var(--color-violet)_50%,transparent)] ring-1 ring-white/20">
        🦊
      </div>
    </div>
  );
}

function RingPath({ ring, progress, index }: { ring: (typeof RINGS)[number]; progress: ReturnType<typeof useScroll>["scrollYProgress"]; index: number }) {
  const start = index * 0.15;
  const pathLength = useTransform(progress, [start, start + 0.55], [0, 1]);
  const opacity = useTransform(progress, [start, start + 0.2], [0, 1]);
  // viewBox is 100 wide, so ring.r (% of the container width) is also the radius in SVG units.
  return (
    <motion.g style={{ opacity }}>
      <motion.circle
        cx="50" cy="50" r={ring.r} fill="none" stroke={ring.color} strokeOpacity="0.45" strokeWidth="0.35"
        style={{ pathLength, rotate: -90, transformOrigin: "50px 50px" }}
      />
      <text x="50" y={50 - ring.r - 1.6} textAnchor="middle" fontSize="2.6" fill={ring.color} letterSpacing="0.3">
        {ring.label.toUpperCase()}
      </text>
    </motion.g>
  );
}

export function Privacy() {
  return (
    <section id="privacy" className="relative px-5 py-40">
      <div className="mx-auto max-w-6xl">
        <div className="mx-auto max-w-3xl text-center">
          <Reveal>
            <Eyebrow color="text-violet">Private by design</Eyebrow>
          </Reveal>
          <h2 className="text-[clamp(2.2rem,5vw,4.4rem)] font-semibold leading-[1] tracking-[-0.04em]">
            <SplitWords text="Parents see the *records.* Children keep their *thoughts.*" />
          </h2>
          <Reveal delay={0.2}>
            <p className="mx-auto mt-8 max-w-2xl text-[17px] leading-relaxed text-white/60">
              Every piece of data has an owner. Guardians manage medical records until 18, but a child's
              conversations with Buddy, their period log and their mood notes are never visible to anyone else, by
              design and enforced on the server.
            </p>
          </Reveal>
        </div>

        <div className="mt-20 grid items-center gap-12 lg:grid-cols-[1.1fr_1fr]">
          <Orbit />
          <div className="space-y-5">
            <Reveal>
              <SpotlightCard className="p-7" glow="color-mix(in srgb, var(--color-rose) 20%, transparent)">
                <div className="flex gap-4">
                  <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-rose/15 text-rose">
                    <LifeBuoy size={20} />
                  </span>
                  <div>
                    <h3 className="text-[19px] font-semibold">If something's wrong, Buddy knows what to say.</h3>
                    <p className="mt-2 text-[15px] leading-relaxed text-white/55">
                      If a child says they're being hurt, bullied or targeted online, Buddy responds calmly: it's not
                      their fault, tell a trusted adult. It always shows the right helpline. This stays private,
                      because the person hurting them could be anyone.
                    </p>
                    <div className="mt-4 flex flex-wrap gap-2 text-[12px]">
                      {["Childline 1098", "Emergency 112", "Tele-MANAS 14416"].map((h) => (
                        <span key={h} className="rounded-full border hairline bg-white/[0.04] px-3 py-1 text-white/70">
                          {h}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              </SpotlightCard>
            </Reveal>
            <Reveal delay={0.1}>
              <SpotlightCard className="p-7" glow="color-mix(in srgb, var(--color-teal) 18%, transparent)">
                <div className="flex gap-4">
                  <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-teal/15 text-teal">
                    <Eye size={20} />
                  </span>
                  <div>
                    <h3 className="text-[19px] font-semibold">See who looked, and when.</h3>
                    <p className="mt-2 text-[15px] leading-relaxed text-white/55">
                      Every time a guardian opens a record, it's logged. Teens can see exactly what was viewed. Trust
                      goes both ways.
                    </p>
                  </div>
                </div>
              </SpotlightCard>
            </Reveal>
            <Reveal delay={0.2}>
              <SpotlightCard className="p-7">
                <div className="flex gap-4">
                  <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-violet/15 text-violet">
                    <ShieldCheck size={20} />
                  </span>
                  <div>
                    <h3 className="text-[19px] font-semibold">Your questions stay off AI companies' servers.</h3>
                    <p className="mt-2 text-[15px] leading-relaxed text-white/55">
                      The AI runs locally, not at an AI company. No ads, no tracking, no selling data. Not now, not ever.
                    </p>
                  </div>
                </div>
              </SpotlightCard>
            </Reveal>
          </div>
        </div>
      </div>
    </section>
  );
}
