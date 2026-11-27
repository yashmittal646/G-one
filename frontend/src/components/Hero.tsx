import { motion, type MotionValue, useMotionValue, useScroll, useSpring, useTransform } from "motion/react";
import { ArrowRight, Check, Lock, Sparkles } from "lucide-react";
import { type ReactNode, useRef } from "react";
import { EASE, Magnetic, SplitWords } from "./ui/motion";

/** A glass card floating at a given depth: moves with the mouse and drifts on scroll. */
function Floater({
  children,
  depth,
  className,
  mx,
  my,
  scroll,
  delay,
}: {
  children: ReactNode;
  depth: number;
  className: string;
  mx: MotionValue<number>;
  my: MotionValue<number>;
  scroll: MotionValue<number>;
  delay: number;
}) {
  const x = useTransform(mx, (v) => v * depth * 40);
  const yMouse = useTransform(my, (v) => v * depth * 30);
  const yScroll = useTransform(scroll, [0, 1], [0, -260 * depth]);
  const y = useTransform(() => yMouse.get() + yScroll.get());
  return (
    <motion.div
      className={`absolute hidden xl:block ${className}`}
      style={{ x, y }}
      initial={{ opacity: 0, scale: 0.85, filter: "blur(12px)" }}
      animate={{ opacity: 1, scale: 1, filter: "blur(0px)" }}
      transition={{ duration: 1.4, delay, ease: EASE }}
    >
      <motion.div animate={{ y: [0, -10, 0] }} transition={{ duration: 6 + depth * 3, repeat: Infinity, ease: "easeInOut" }}>
        {children}
      </motion.div>
    </motion.div>
  );
}

function Sparkline() {
  const pts = [10.4, 10.9, 11.3, 11.1, 11.8, 12.4, 12.6];
  const path = pts.map((v, i) => `${i === 0 ? "M" : "L"}${(i / (pts.length - 1)) * 180},${70 - (v - 9.5) * 18}`).join(" ");
  return (
    <svg viewBox="0 0 180 76" className="h-[76px] w-[180px]">
      <rect x="0" y={70 - (15.5 - 9.5) * 18} width="180" height={(15.5 - 11.5) * 18} fill="color-mix(in srgb, var(--color-teal) 8%, transparent)" />
      <motion.path
        d={path}
        fill="none"
        stroke="url(#spark)"
        strokeWidth="2.5"
        strokeLinecap="round"
        initial={{ pathLength: 0 }}
        animate={{ pathLength: 1 }}
        transition={{ duration: 2.2, delay: 1.2, ease: EASE }}
      />
      <defs>
        <linearGradient id="spark" x1="0" x2="1">
          <stop offset="0" stopColor="var(--color-rose)" />
          <stop offset="1" stopColor="var(--color-teal)" />
        </linearGradient>
      </defs>
    </svg>
  );
}

export function Hero() {
  const ref = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end start"] });
  const mx = useSpring(useMotionValue(0), { stiffness: 60, damping: 20 });
  const my = useSpring(useMotionValue(0), { stiffness: 60, damping: 20 });

  const contentY = useTransform(scrollYProgress, [0, 1], [0, 180]);
  const contentOpacity = useTransform(scrollYProgress, [0, 0.7], [1, 0]);
  const contentScale = useTransform(scrollYProgress, [0, 1], [1, 0.92]);

  return (
    <section
      id="top"
      ref={ref}
      className="relative flex min-h-[100svh] items-center justify-center overflow-hidden px-5 pt-28 pb-20"
      onPointerMove={(e) => {
        mx.set(e.clientX / innerWidth - 0.5);
        my.set(e.clientY / innerHeight - 0.5);
      }}
    >
      {/* Floating product fragments */}
      <Floater depth={0.9} className="left-[3%] bottom-[9%]" mx={mx} my={my} scroll={scrollYProgress} delay={0.9}>
        <div className="glass w-[250px] rounded-3xl p-4">
          <div className="mb-3 flex items-center gap-2 text-[11px] uppercase tracking-widest text-apricot">
            <span className="grid h-6 w-6 place-items-center rounded-full bg-gradient-to-br from-apricot to-rose text-[13px]">🦊</span>
            Buddy · age 11
          </div>
          <div className="ml-auto mb-2 w-fit rounded-2xl rounded-br-md bg-white/10 px-3 py-2 text-[13px]">why does my voice crack?</div>
          <div className="w-fit rounded-2xl rounded-bl-md bg-gradient-to-br from-apricot/25 to-rose/20 px-3 py-2 text-[13px] leading-snug">
            Your voice box is growing! It squeaks for a while, then gets deeper. Totally normal 🎈
          </div>
        </div>
      </Floater>

      <Floater depth={0.5} className="right-[4%] bottom-[11%]" mx={mx} my={my} scroll={scrollYProgress} delay={1.1}>
        <div className="glass w-[230px] rounded-3xl p-4">
          <div className="flex items-baseline justify-between">
            <span className="text-[12px] text-white/60">Haemoglobin</span>
            <span className="text-[11px] text-teal">↑ back in range</span>
          </div>
          <div className="mt-1 text-2xl font-semibold tracking-tight">
            12.6 <span className="text-sm font-normal text-white/50">g/dL</span>
          </div>
          <Sparkline />
        </div>
      </Floater>

      <Floater depth={1.2} className="left-[5%] top-[17%]" mx={mx} my={my} scroll={scrollYProgress} delay={1.3}>
        <div className="glass flex w-[230px] items-center gap-3 rounded-2xl p-3.5">
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-teal/15 text-teal">
            <Check size={18} />
          </span>
          <div className="text-[13px] leading-tight">
            <div className="font-medium">MMR · dose 2</div>
            <div className="text-white/50">Given · 14 Oct · Dr. Kulkarni</div>
          </div>
        </div>
      </Floater>

      <Floater depth={0.7} className="right-[5%] top-[17%]" mx={mx} my={my} scroll={scrollYProgress} delay={1.5}>
        <div className="glass flex w-[250px] items-center gap-3 rounded-2xl p-3.5">
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-violet/15 text-violet">
            <Lock size={17} />
          </span>
          <div className="text-[13px] leading-tight">
            <div className="font-medium">Private chat</div>
            <div className="text-white/50">Only Anaya can read this</div>
          </div>
        </div>
      </Floater>

      <Floater depth={0.35} className="right-[30%] top-[12%]" mx={mx} my={my} scroll={scrollYProgress} delay={1.7}>
        <div className="glass flex items-center gap-3 rounded-full py-2 pl-2 pr-4">
          <svg viewBox="0 0 36 36" className="h-9 w-9 -rotate-90">
            <circle cx="18" cy="18" r="15" fill="none" stroke="color-mix(in srgb, var(--color-white) 10%, transparent)" strokeWidth="3" />
            <motion.circle
              cx="18" cy="18" r="15" fill="none" stroke="var(--color-violet)" strokeWidth="3" strokeLinecap="round"
              initial={{ pathLength: 0 }} animate={{ pathLength: 11 / 18 }} transition={{ duration: 2, delay: 1.9, ease: EASE }}
            />
          </svg>
          <div className="text-[12px] leading-tight">
            <div className="font-medium">11 of 18 years</div>
            <div className="text-white/50">growing up together</div>
          </div>
        </div>
      </Floater>

      {/* Headline */}
      <motion.div className="relative z-10 mx-auto max-w-5xl text-center" style={{ y: contentY, opacity: contentOpacity, scale: contentScale }}>
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 1, delay: 0.2, ease: EASE }}
          className="mx-auto mb-8 inline-flex items-center gap-2 rounded-full border hairline bg-white/[0.04] px-4 py-1.5 text-[12.5px] text-white/70 backdrop-blur"
        >
          <Sparkles size={14} className="text-apricot" />
          Free · Private · AI that runs on your own laptop
        </motion.div>

        <h1 className="text-[clamp(2.9rem,8.2vw,7.4rem)] font-semibold leading-[0.95] tracking-[-0.045em]">
          <SplitWords text="Health that *grows* up" delay={0.35} />
          <br className="hidden sm:block" />{" "}
          <SplitWords text="with your child." delay={0.6} />
        </h1>

        <motion.p
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 1.2, delay: 1.1, ease: EASE }}
          className="mx-auto mt-8 max-w-2xl text-[clamp(1.05rem,1.6vw,1.3rem)] leading-relaxed text-white/60"
        >
          One companion from first vaccines to first job. A playful, private window for your child, and a calm
          command centre for you, with records, reports and reminders, all in one place.
        </motion.p>

        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 1.2, delay: 1.3, ease: EASE }}
          className="mt-11 flex flex-wrap items-center justify-center gap-3"
        >
          <Magnetic>
            <a
              href="#start"
              className="group relative inline-flex items-center gap-2 overflow-hidden rounded-full bg-white px-7 py-4 text-[15px] font-semibold text-ink-950"
            >
              <span className="absolute inset-0 -translate-x-full bg-gradient-to-r from-teal via-violet to-apricot transition-transform duration-700 ease-out group-hover:translate-x-0" />
              <span className="relative">Start your family's timeline</span>
              <ArrowRight size={17} className="relative transition-transform group-hover:translate-x-1" />
            </a>
          </Magnetic>
          <Magnetic>
            <a href="#windows" className="inline-flex items-center gap-2 rounded-full border hairline bg-white/[0.04] px-7 py-4 text-[15px] text-white/80 backdrop-blur transition-colors hover:bg-white/[0.08]">
              See how it works
            </a>
          </Magnetic>
        </motion.div>
      </motion.div>

      {/* Scroll cue */}
      <motion.div
        className="absolute bottom-8 left-1/2 flex -translate-x-1/2 flex-col items-center gap-2 text-[11px] uppercase tracking-[0.3em] text-white/40"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 2.2, duration: 1 }}
        style={{ opacity: contentOpacity }}
      >
        Scroll
        <span className="relative h-10 w-[1px] overflow-hidden bg-white/10">
          <motion.span
            className="absolute inset-x-0 top-0 h-4 bg-gradient-to-b from-transparent to-white"
            animate={{ y: [-16, 40] }}
            transition={{ duration: 1.6, repeat: Infinity, ease: "easeInOut" }}
          />
        </span>
      </motion.div>
    </section>
  );
}
