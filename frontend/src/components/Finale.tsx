import { LegalLinks } from "../pages/legal/LegalLinks";
import { motion, useScroll, useTransform } from "motion/react";
import { ArrowRight } from "lucide-react";
import { useRef } from "react";
import { Link } from "react-router";
import { Wordmark } from "./Logo";
import { Magnetic } from "./ui/motion";

export function CallToAction() {
  const ref = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start end", "end end"] });
  const scale = useTransform(scrollYProgress, [0, 1], [0.82, 1]);
  const orb = useTransform(scrollYProgress, [0, 1], [0.4, 1.15]);
  const rotate = useTransform(scrollYProgress, [0, 1], [-30, 30]);

  return (
    <section id="start" ref={ref} className="relative overflow-x-clip px-5 pb-32 pt-40">
      <motion.div
        aria-hidden
        className="absolute left-1/2 top-1/2 -z-10 h-[680px] w-[680px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[conic-gradient(from_0deg,#5eead4,#a78bfa,#fdba74,#fb7185,#5eead4)] opacity-40 blur-[120px]"
        style={{ scale: orb, rotate }}
      />
      <motion.div className="mx-auto max-w-5xl text-center" style={{ scale }}>
        <h2 className="text-[clamp(3rem,9vw,8.5rem)] font-semibold leading-[0.92] tracking-[-0.05em]">
          Start the timeline
          <br />
          <span className="font-serif font-normal italic text-gradient">today.</span>
        </h2>
        <p className="mx-auto mt-8 max-w-xl text-[18px] text-white/60">
          Add your child in a minute. Their vaccines, check-ups and first lessons are ready before you finish your tea.
        </p>
        <div className="mt-12 flex flex-wrap justify-center gap-3">
          <Magnetic>
            <Link to="/signup" className="group inline-flex items-center gap-2 rounded-full bg-white px-8 py-4 text-[16px] font-semibold text-ink-950 shadow-[0_0_60px_color-mix(in_srgb,var(--color-white)_25%,transparent)]">
              Create your family space
              <ArrowRight size={18} className="transition-transform group-hover:translate-x-1" />
            </Link>
          </Magnetic>
          <Magnetic>
            <Link to="/login" className="inline-flex items-center rounded-full border hairline bg-white/[0.05] px-8 py-4 text-[16px] text-white/80 backdrop-blur hover:bg-white/[0.09]">
              I already have an account
            </Link>
          </Magnetic>
        </div>
      </motion.div>
    </section>
  );
}

export function Footer() {
  return (
    <footer className="border-t hairline px-5 py-14">
      <div className="mx-auto flex max-w-6xl flex-col gap-10 md:flex-row md:items-start md:justify-between">
        <div className="max-w-sm">
          <div className="flex items-center gap-2.5 font-semibold">
            <Wordmark />
          </div>
          <p className="mt-4 text-[13px] leading-relaxed text-white/40">
            G-one gives general health information and organises your records. It is not a doctor and doesn't
            replace medical advice. In an emergency call <span className="text-white/70">112</span>. Children can call
            Childline <span className="text-white/70">1098</span>, free, any time.
          </p>
        </div>
        <div className="grid grid-cols-2 gap-x-16 gap-y-3 text-[14px] text-white/55 sm:grid-cols-3">
          {["Two windows", "Grows with you", "Buddy", "Privacy", "Features", "Get started"].map((l, i) => (
            <a key={l} href={["#windows", "#journey", "#buddy", "#privacy", "#features", "#start"][i]} className="hover:text-white">
              {l}
            </a>
          ))}
        </div>
      </div>
      <div className="mx-auto mt-12 max-w-6xl text-[12px] text-white/30">© {new Date().getFullYear()} G-one · Made with care in India</div>
      <LegalLinks className="mx-auto mt-4 max-w-6xl" />
    </footer>
  );
}
