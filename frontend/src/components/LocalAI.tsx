import { motion } from "motion/react";
import { Counter, Eyebrow, Reveal, SplitWords } from "./ui/motion";

const LINES: [string, string][] = [
  ["$", "ollama run gemma3:4b"],
  ["✓", "model loaded on GPU · 2.9 GB"],
  ["✓", "safety screen ready · 6 categories"],
  ["✓", "72 tokens/s · answers in ~3s"],
  ["→", "0 bytes sent to the cloud"],
];

export function LocalAI() {
  return (
    <section className="relative px-5 py-40">
      <div className="mx-auto grid max-w-6xl items-center gap-16 lg:grid-cols-2">
        <Reveal>
          <div className="glass overflow-hidden rounded-[28px]">
            <div className="flex items-center gap-2 border-b hairline px-5 py-3.5">
              <span className="h-3 w-3 rounded-full bg-rose/70" />
              <span className="h-3 w-3 rounded-full bg-apricot/70" />
              <span className="h-3 w-3 rounded-full bg-teal/70" />
              <span className="ml-3 text-[12px] text-white/40">your-laptop · lifelong</span>
            </div>
            <div className="space-y-3 p-6 font-mono text-[13.5px]">
              {LINES.map(([sym, text], i) => (
                <motion.div
                  key={text}
                  className="flex gap-3"
                  initial={{ opacity: 0, x: -12 }}
                  whileInView={{ opacity: 1, x: 0 }}
                  viewport={{ once: true }}
                  transition={{ delay: 0.3 + i * 0.35, duration: 0.5 }}
                >
                  <span className={sym === "$" ? "text-violet" : sym === "→" ? "text-apricot" : "text-teal"}>{sym}</span>
                  <span className={i === 0 ? "text-white" : "text-white/65"}>{text}</span>
                </motion.div>
              ))}
              <motion.span
                className="inline-block h-4 w-2 bg-white/70"
                animate={{ opacity: [1, 0, 1] }}
                transition={{ duration: 1, repeat: Infinity }}
              />
            </div>
          </div>
        </Reveal>

        <div>
          <Reveal>
            <Eyebrow color="text-apricot">Free, forever</Eyebrow>
          </Reveal>
          <h2 className="text-[clamp(2.2rem,5vw,4.2rem)] font-semibold leading-[1] tracking-[-0.04em]">
            <SplitWords text="The AI lives on *your* laptop." />
          </h2>
          <Reveal delay={0.2}>
            <p className="mt-8 max-w-lg text-[17px] leading-relaxed text-white/60">
              No subscriptions and no servers reading your family's health. The assistant runs on an open model on your
              own computer, grounded in checked medical facts and tested against real situations before every release.
            </p>
          </Reveal>
          <div className="mt-12 grid grid-cols-2 gap-6">
            {[
              [<>₹<Counter to={0} /></>, "per month"],
              [<Counter to={100} suffix="%" />, "of data stays home"],
              [<>~<Counter to={3} suffix="s" /></>, "per answer"],
              [<Counter to={120} />, "safety test runs"],
            ].map(([value, label], i) => (
              <Reveal key={i} delay={0.1 * i}>
                <div className="border-l hairline pl-5">
                  <div className="text-gradient text-[42px] font-semibold leading-none tracking-tight">{value}</div>
                  <div className="mt-2 text-[14px] text-white/50">{label}</div>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
