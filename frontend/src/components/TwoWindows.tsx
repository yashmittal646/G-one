import { motion, type MotionValue, useMotionTemplate, useScroll, useTransform } from "motion/react";
import { Activity, CalendarCheck, FileText, Pill, Sparkles, Star } from "lucide-react";
import { useRef } from "react";
import { Eyebrow } from "./ui/motion";

function ChildScreen() {
  return (
    <div className="absolute inset-0 overflow-hidden bg-[radial-gradient(circle_at_20%_10%,#ffd8a8,transparent_50%),radial-gradient(circle_at_90%_30%,#ffb3c7,transparent_45%),linear-gradient(160deg,#ffe8cc,#ffd1dc_60%,#e9d5ff)] p-6 text-[#3b1d3a]">
      <div className="flex items-center justify-between">
        <div>
          <div className="text-[13px] font-medium opacity-60">Good morning,</div>
          <div className="text-[26px] font-bold tracking-tight">Anaya ✨</div>
        </div>
        <div className="grid h-12 w-12 place-items-center rounded-2xl bg-white/70 text-2xl shadow-sm">🦊</div>
      </div>

      <div className="mt-5 rounded-3xl bg-white/75 p-4 shadow-sm">
        <div className="mb-2 flex items-center gap-2 text-[12px] font-semibold uppercase tracking-wider text-[#c2410c]">
          <Star size={14} fill="currentColor" /> Today's quest
        </div>
        <div className="text-[17px] font-semibold leading-snug">Safe touch, unsafe touch</div>
        <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-[#fde3cf]">
          <div className="h-full w-2/3 rounded-full bg-gradient-to-r from-[#fb923c] to-[#f472b6]" />
        </div>
        <div className="mt-1.5 text-[12px] opacity-60">2 of 3 cards · quiz next</div>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3">
        <div className="rounded-3xl bg-[#fff7ed]/90 p-4 shadow-sm">
          <div className="text-2xl">💊</div>
          <div className="mt-2 text-[14px] font-semibold">Iron syrup</div>
          <div className="text-[12px] opacity-60">tap when done</div>
        </div>
        <div className="rounded-3xl bg-[#f5f3ff]/90 p-4 shadow-sm">
          <div className="text-2xl">🌈</div>
          <div className="mt-2 text-[14px] font-semibold">How do you feel?</div>
          <div className="mt-1 flex gap-1 text-lg">😄🙂😐😕</div>
        </div>
      </div>

      <div className="mt-4 rounded-3xl bg-white/80 p-4 shadow-sm">
        <div className="mb-2 text-[12px] font-semibold opacity-60">Ask Buddy anything 🔒 only you can see this</div>
        <div className="rounded-2xl bg-[#fff1e6] px-3 py-2 text-[14px]">Why do I get pimples? 🤔</div>
      </div>
    </div>
  );
}

function AdultScreen() {
  return (
    <div className="absolute inset-0 overflow-hidden bg-[linear-gradient(170deg,#11111d,#0b0b14)] p-6">
      <div className="flex items-center justify-between">
        <div>
          <div className="text-[12px] text-white/45">Family overview</div>
          <div className="text-[22px] font-semibold tracking-tight">Good morning, Priya</div>
        </div>
        <div className="flex -space-x-2">
          {["🦊", "🐼", "🌿"].map((e) => (
            <span key={e} className="grid h-9 w-9 place-items-center rounded-full border-2 border-[#0b0b14] bg-white/10 text-base">
              {e}
            </span>
          ))}
        </div>
      </div>

      <div className="mt-5 rounded-2xl border hairline bg-white/[0.04] p-4">
        <div className="flex items-center justify-between text-[12px] text-white/50">
          <span className="flex items-center gap-2"><Activity size={14} className="text-teal" /> Anaya · Haemoglobin</span>
          <span className="text-teal">in range</span>
        </div>
        <svg viewBox="0 0 300 80" className="mt-2 h-20 w-full">
          <rect x="0" y="10" width="300" height="38" fill="rgba(94,234,212,0.07)" />
          <path d="M0,62 L50,55 L100,49 L150,52 L200,38 L250,30 L300,26" fill="none" stroke="#5eead4" strokeWidth="2.5" />
          {[[0, 62], [100, 49], [200, 38], [300, 26]].map(([x, y]) => (
            <circle key={x} cx={x} cy={y} r="3.5" fill="#0b0b14" stroke="#5eead4" strokeWidth="2" />
          ))}
        </svg>
      </div>

      <div className="mt-4 space-y-2.5">
        {[
          [CalendarCheck, "Annual paediatric check-up", "Thu, 6 Nov", "text-violet"],
          [Pill, "Iron syrup · 8:00", "taken by Anaya", "text-teal"],
          [FileText, "CBC report · 3 values to review", "AI read it", "text-apricot"],
        ].map(([Icon, title, sub, color]) => {
          const I = Icon as typeof Pill;
          return (
            <div key={title as string} className="flex items-center gap-3 rounded-2xl border hairline bg-white/[0.03] p-3">
              <span className={`grid h-9 w-9 place-items-center rounded-xl bg-white/[0.06] ${color as string}`}>
                <I size={16} />
              </span>
              <div className="flex-1 text-[13.5px] leading-tight">
                <div>{title as string}</div>
                <div className="text-[12px] text-white/45">{sub as string}</div>
              </div>
            </div>
          );
        })}
      </div>

      <div className="mt-4 flex items-center gap-2 rounded-2xl bg-gradient-to-r from-violet/20 to-teal/10 p-3 text-[13px] text-white/80">
        <Sparkles size={15} className="text-violet" /> "Is her ferritin low enough to worry about?"
      </div>
    </div>
  );
}

function Copy({ progress, range, eyebrow, color, title, body }: {
  progress: MotionValue<number>;
  range: [number, number, number, number];
  eyebrow: string;
  color: string;
  title: string;
  body: string[];
}) {
  const opacity = useTransform(progress, range, [0, 1, 1, 0]);
  const y = useTransform(progress, range, [40, 0, 0, -40]);
  return (
    <motion.div className="absolute inset-x-0 top-1/2 -translate-y-1/2" style={{ opacity, y }}>
      <Eyebrow color={color}>{eyebrow}</Eyebrow>
      <h2 className="text-[clamp(2.2rem,4.6vw,4rem)] font-semibold leading-[1] tracking-[-0.035em]">{title}</h2>
      <ul className="mt-8 space-y-4 text-[17px] leading-relaxed text-white/60">
        {body.map((b) => (
          <li key={b} className="flex gap-3">
            <span className={`mt-[11px] h-1.5 w-1.5 shrink-0 rounded-full bg-current ${color}`} />
            {b}
          </li>
        ))}
      </ul>
    </motion.div>
  );
}

export function TwoWindows() {
  const ref = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end end"] });

  // 0-0.4: child window · 0.4-0.6: wipe · 0.6-1: adult window
  const wipe = useTransform(scrollYProgress, [0.38, 0.62], [100, 0]);
  const clip = useMotionTemplate`inset(0 0 0 ${wipe}%)`;
  const lineLeft = useMotionTemplate`${wipe}%`;
  const lineOpacity = useTransform(scrollYProgress, [0.36, 0.4, 0.6, 0.64], [0, 1, 1, 0]);
  const deviceRotate = useTransform(scrollYProgress, [0, 0.5, 1], [-6, 0, 6]);
  const deviceScale = useTransform(scrollYProgress, [0, 0.15, 0.85, 1], [0.9, 1, 1, 0.95]);
  const glow = useTransform(scrollYProgress, [0.3, 0.7], ["rgba(253,186,116,0.35)", "rgba(94,234,212,0.28)"]);
  // Bridging line shown while the device wipes from one window to the other.
  const midOpacity = useTransform(scrollYProgress, [0.4, 0.46, 0.54, 0.6], [0, 1, 1, 0]);
  const midScale = useTransform(scrollYProgress, [0.4, 0.6], [0.94, 1.04]);

  return (
    <section id="windows" ref={ref} className="relative h-[300vh]">
      <div className="sticky top-0 flex h-screen items-center overflow-hidden px-5">
        <div className="mx-auto grid w-full max-w-6xl items-center gap-16 lg:grid-cols-[1fr_auto]">
          <div className="relative hidden h-[460px] lg:block">
            <motion.div className="absolute inset-x-0 top-1/2 -translate-y-1/2" style={{ opacity: midOpacity, scale: midScale }}>
              <p className="text-[clamp(2.4rem,5vw,4.4rem)] font-semibold leading-[1] tracking-[-0.04em]">
                Same family.
                <br />
                <span className="font-serif font-normal italic text-gradient">Two windows.</span>
              </p>
              <p className="mt-6 max-w-sm text-[16px] text-white/50">One account holds both, and each person only sees what's theirs.</p>
            </motion.div>
            <Copy
              progress={scrollYProgress}
              range={[0, 0.08, 0.36, 0.46]}
              eyebrow="For your child"
              color="text-apricot"
              title="A window that feels like a friend."
              body={[
                "Bright, playful and made for small hands: quests, quizzes and a mood check-in.",
                "Buddy, an AI friend who answers body questions honestly and kindly, at their level.",
                "Private by default. Their chats are theirs, and nobody else can read them.",
              ]}
            />
            <Copy
              progress={scrollYProgress}
              range={[0.56, 0.66, 0.97, 1]}
              eyebrow="For you"
              color="text-teal"
              title="A calm command centre for the whole family."
              body={[
                "Every prescription, report and illness, organised in one timeline.",
                "Upload a lab report and the AI reads the values into graphs you can trust.",
                "Check-ups, vaccines and doses arrive as gentle reminders, before you forget.",
              ]}
            />
          </div>

          {/* Device */}
          <motion.div className="relative mx-auto" style={{ rotate: deviceRotate, scale: deviceScale }}>
            <motion.div className="absolute -inset-16 -z-10 rounded-full blur-3xl" style={{ background: glow }} />
            <div className="relative h-[640px] w-[330px] overflow-hidden rounded-[52px] border-[10px] border-[#18182a] bg-black shadow-[0_60px_120px_-30px_rgba(0,0,0,0.8)] ring-1 ring-white/10 max-sm:h-[520px] max-sm:w-[268px]">
              <ChildScreen />
              <motion.div className="absolute inset-0" style={{ clipPath: clip }}>
                <AdultScreen />
              </motion.div>
              <motion.div
                className="pointer-events-none absolute inset-y-0 w-[2px] bg-white shadow-[0_0_24px_6px_rgba(255,255,255,0.6)]"
                style={{ left: lineLeft, opacity: lineOpacity }}
              />
              <div className="absolute left-1/2 top-2.5 h-[26px] w-[96px] -translate-x-1/2 rounded-full bg-black" />
            </div>
            <div className="mt-6 flex justify-center gap-2 text-[12px] text-white/50 lg:hidden">
              Scroll to switch windows: child → parent
            </div>
          </motion.div>
        </div>
      </div>
    </section>
  );
}
