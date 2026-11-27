import { motion, useMotionValueEvent, useScroll, useSpring } from "motion/react";
import { useState } from "react";
import { Link } from "react-router";
import { homeFor, useSession } from "../lib/auth";
import { Logo } from "./Logo";
import { ThemeToggle } from "./ThemeToggle";
import { LanguageMenu } from "./LanguageMenu";
import { Magnetic } from "./ui/motion";

const LINKS = [
  ["Two windows", "#windows"],
  ["Grows with you", "#journey"],
  ["Buddy", "#buddy"],
  ["Privacy", "#privacy"],
  ["Features", "#features"],
] as const;

export function Nav() {
  const { scrollY, scrollYProgress } = useScroll();
  const progress = useSpring(scrollYProgress, { stiffness: 120, damping: 30 });
  const [hidden, setHidden] = useState(false);
  const [solid, setSolid] = useState(false);
  const session = useSession();

  // Hide when scrolling down, reveal on the way up.
  useMotionValueEvent(scrollY, "change", (y) => {
    const prev = scrollY.getPrevious() ?? 0;
    setHidden(y > prev && y > 400);
    setSolid(y > 40);
  });

  return (
    <>
      <motion.div className="fixed inset-x-0 top-0 z-50 h-[2px] origin-left bg-gradient-to-r from-teal via-violet to-apricot" style={{ scaleX: progress }} />
      <motion.header
        className="fixed inset-x-0 top-4 z-40 flex justify-center px-4"
        animate={{ y: hidden ? -110 : 0 }}
        transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
      >
        <nav
          className={`flex w-full max-w-6xl items-center justify-between rounded-full px-4 py-2.5 transition-all duration-500 sm:px-6 ${
            solid ? "glass" : "border border-transparent"
          }`}
        >
          <Logo />
          <div className="hidden items-center gap-1 text-[13.5px] text-white/65 md:flex">
            {LINKS.map(([label, href]) => (
              <a key={href} href={href} className="rounded-full px-3.5 py-2 transition-colors hover:bg-white/[0.06] hover:text-white">
                {label}
              </a>
            ))}
          </div>
          <div className="flex items-center gap-1.5">
          <LanguageMenu />
          <ThemeToggle />
          <Magnetic strength={0.25}>
            <Link
              to={session ? homeFor(session) : "/signup"}
              className="rounded-full bg-white px-4 py-2 text-[13.5px] font-semibold text-ink-950 transition-transform hover:scale-[1.04]"
            >
              {session ? "Open my space" : "Get started"}
            </Link>
          </Magnetic>
          </div>
        </nav>
      </motion.header>
    </>
  );
}
