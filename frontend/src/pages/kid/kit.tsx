/** Small building blocks shared by the child-window pages. */
import { motion } from "motion/react";
import type { ReactNode } from "react";
import type { Module } from "../../api/queries5";
import { cx } from "../../components/app/ui";

const EASE = [0.16, 1, 0.3, 1] as const;

export function KCard({ children, className, index = 0 }: { children: ReactNode; className?: string; index?: number }) {
  return (
    <motion.section initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, delay: 0.05 * index, ease: EASE }}
      className={cx("k-card p-5 sm:p-6", className)}>
      {children}
    </motion.section>
  );
}

export function KLabel({ icon, children }: { icon?: ReactNode; children: ReactNode }) {
  return <div className="k-accent mb-2 flex items-center gap-1.5 text-[12.5px] font-extrabold uppercase tracking-[0.1em]">{icon}{children}</div>;
}

export function KTitle({ children }: { children: ReactNode }) {
  return <h1 className="text-[clamp(2rem,7.5vw,3rem)] font-extrabold leading-[1.04] tracking-tight">{children}</h1>;
}

export const TOPICS: Record<string, [string, string]> = {
  body: ["🫶", "My body"],
  safety: ["🛡️", "Staying safe"],
  hygiene: ["🧼", "Keeping clean"],
  feelings: ["💛", "Feelings"],
  nutrition: ["🥗", "Food"],
  sleep: ["🌙", "Sleep"],
  puberty: ["🌱", "Growing up"],
};

/** The picture that stands for a lesson (activities use their first picture). */
export const moduleEmoji = (m: Module) => (m.activity[0] as { emoji?: string } | undefined)?.emoji ?? TOPICS[m.topic]?.[0] ?? "📘";
