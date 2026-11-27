import { motion } from "motion/react";
import type { ReactNode } from "react";
import { Link } from "react-router";
import { Wordmark } from "../../components/Logo";
import { LegalLinks } from "../legal/LegalLinks";
import { ThemeToggle } from "../../components/ThemeToggle";
import { LanguageMenu } from "../../components/LanguageMenu";
import { ShaderBackground } from "../../components/ShaderBackground";

const QUOTES = [
  ["Every vaccine, already scheduled.", "From the day they're born."],
  ["Their chats stay theirs.", "Parents see records, never conversations."],
  ["Reports become graphs.", "Snap it, confirm it, done."],
];

export function AuthLayout({ title, subtitle, children, footer }: { title: string; subtitle: string; children: ReactNode; footer: ReactNode }) {
  const [q1, q2] = QUOTES[new Date().getMinutes() % QUOTES.length];
  return (
    <div className="grid min-h-svh lg:grid-cols-[1.05fr_1fr]">
      {/* Story panel (desktop) */}
      <aside className="relative hidden overflow-hidden lg:block">
        <ShaderBackground />
        <div className="relative flex h-full flex-col justify-between p-12">
          <Link to="/" className="flex items-center gap-2.5 font-semibold">
            <Wordmark />
          </Link>
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 1, ease: [0.16, 1, 0.3, 1] }}>
            <p className="max-w-md text-[44px] font-semibold leading-[1.02] tracking-[-0.035em]">{q1}</p>
            <p className="mt-3 font-serif text-[26px] italic text-gradient">{q2}</p>
          </motion.div>
          <p className="text-[12px] text-white/40">Free · Private · AI that runs on your own laptop</p>
        </div>
      </aside>

      {/* Form */}
      <div className="fixed right-4 top-4 z-50 flex gap-1.5"><LanguageMenu className="rounded-full bg-white/[0.06] backdrop-blur" /><ThemeToggle className="bg-white/[0.06] backdrop-blur" /></div>
      <main className="relative flex flex-col bg-[radial-gradient(ellipse_at_top,var(--color-glow),var(--color-ink-950)_70%)] px-5 py-8 sm:px-10">
        <Link to="/" className="flex items-center gap-2.5 font-semibold lg:hidden">
          <Wordmark />
        </Link>
        <div className="mx-auto flex w-full max-w-[420px] flex-1 flex-col justify-center py-10">
          <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1] }}>
            <h1 className="text-[34px] font-semibold leading-tight tracking-[-0.03em]">{title}</h1>
            <p className="mt-2 text-[15px] text-white/55">{subtitle}</p>
            <div className="mt-9">{children}</div>
            <div className="mt-8 text-center text-[14px] text-white/50">{footer}</div>
          </motion.div>
        </div>
        <LegalLinks className="justify-center" />
      </main>
    </div>
  );
}
