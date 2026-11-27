import { motion, useInView } from "motion/react";
import { Check, ClipboardList, FileScan, HeartPulse, Pill, QrCode, Sprout, Stethoscope } from "lucide-react";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { EASE, Eyebrow, Reveal, SpotlightCard, SplitWords } from "./ui/motion";

function CardHead({ icon, color, title, body }: { icon: ReactNode; color: string; title: string; body: string }) {
  return (
    <div>
      <span className={`grid h-10 w-10 place-items-center rounded-xl bg-white/[0.06] ${color}`}>{icon}</span>
      <h3 className="mt-5 text-[21px] font-semibold tracking-tight">{title}</h3>
      <p className="mt-2 max-w-md text-[15px] leading-relaxed text-white/55">{body}</p>
    </div>
  );
}

/** Report gets "scanned", values fly out and the chart draws itself. Loops while visible. */
function ReportToGraph() {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { margin: "-20% 0px" });
  const [cycle, setCycle] = useState(0);
  useEffect(() => {
    if (!inView) return;
    const id = setInterval(() => setCycle((c) => c + 1), 5200);
    return () => clearInterval(id);
  }, [inView]);
  const rows = [
    ["Haemoglobin", "10.4", "low"],
    ["Ferritin", "8", "low"],
    ["WBC", "7800", "ok"],
    ["Platelets", "2.6", "ok"],
  ];
  return (
    <div ref={ref}>
    {/* Re-keying the inner grid replays the animation each cycle; the observed element stays mounted. */}
    <div key={cycle} className="relative mt-8 grid grid-cols-[1fr_1.3fr] items-center gap-5">
      <div className="relative overflow-hidden rounded-2xl bg-white/[0.93] p-4 text-[#1a1a2e] shadow-xl">
        <div className="text-[10px] font-bold tracking-wide">SUNRISE DIAGNOSTICS</div>
        <div className="mb-3 text-[9px] opacity-50">CBC · 12/09/2026</div>
        {rows.map(([n, v]) => (
          <div key={n} className="flex justify-between border-b border-black/5 py-1 text-[11px]">
            <span>{n}</span>
            <span className="font-semibold">{v}</span>
          </div>
        ))}
        {inView && (
          <motion.div
            className="absolute inset-x-0 h-10 bg-gradient-to-b from-transparent via-teal/50 to-transparent"
            initial={{ top: "-20%" }}
            animate={{ top: "110%" }}
            transition={{ duration: 1.6, ease: "easeInOut" }}
          />
        )}
      </div>
      <div className="space-y-2">
        {rows.map(([n, v, s], i) => (
          <motion.div
            key={n}
            className="flex items-center justify-between rounded-xl border hairline bg-white/[0.04] px-3 py-2 text-[13px]"
            initial={{ opacity: 0, x: -30 }}
            animate={inView ? { opacity: 1, x: 0 } : {}}
            transition={{ delay: 1.2 + i * 0.15, duration: 0.6, ease: EASE }}
          >
            <span className="text-white/70">{n}</span>
            <span className={s === "low" ? "text-rose" : "text-teal"}>
              {v} {s === "low" ? "↓" : "✓"}
            </span>
          </motion.div>
        ))}
        <svg viewBox="0 0 200 50" className="h-12 w-full">
          <motion.path
            d="M0,40 C30,38 50,30 80,32 S130,18 160,14 S190,10 200,8"
            fill="none"
            stroke="url(#fg)"
            strokeWidth="2.5"
            strokeLinecap="round"
            initial={{ pathLength: 0 }}
            animate={inView ? { pathLength: 1 } : {}}
            transition={{ delay: 2, duration: 1.6, ease: EASE }}
          />
          <defs>
            <linearGradient id="fg" x1="0" x2="1">
              <stop offset="0" stopColor="var(--color-rose)" />
              <stop offset="1" stopColor="var(--color-teal)" />
            </linearGradient>
          </defs>
        </svg>
      </div>
    </div>
    </div>
  );
}

function DoseList() {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref);
  const [done, setDone] = useState(0);
  useEffect(() => {
    if (!inView) return;
    const id = setInterval(() => setDone((d) => (d + 1) % 5), 1100);
    return () => clearInterval(id);
  }, [inView]);
  const doses = [
    ["08:00", "Iron syrup · 5 ml"],
    ["14:00", "Azithromycin 250"],
    ["21:00", "Vitamin D drops"],
    ["SOS", "Paracetamol if fever"],
  ];
  return (
    <div ref={ref} className="mt-6 space-y-2">
      {doses.map(([t, n], i) => (
        <div key={n} className="flex items-center gap-3 rounded-xl border hairline bg-white/[0.03] px-3 py-2.5 text-[13px]">
          <motion.span
            className="grid h-5 w-5 place-items-center rounded-md border border-white/20"
            animate={i < done && t !== "SOS" ? { backgroundColor: "var(--color-teal)", borderColor: "var(--color-teal)" } : { backgroundColor: "rgba(0,0,0,0)" }}
          >
            {i < done && t !== "SOS" && <Check size={13} className="text-ink-950" strokeWidth={3} />}
          </motion.span>
          <span className="w-11 text-white/40 tabular-nums">{t}</span>
          <span className={i < done && t !== "SOS" ? "text-white/40 line-through" : ""}>{n}</span>
        </div>
      ))}
    </div>
  );
}

function Ecg() {
  return (
    <div className="mt-6">
      <div className="relative h-20 overflow-hidden mask-fade-x">
        <motion.svg
          viewBox="0 0 400 60"
          preserveAspectRatio="none"
          className="absolute h-full w-[200%]"
          animate={{ x: ["0%", "-50%"] }}
          transition={{ duration: 3.2, repeat: Infinity, ease: "linear" }}
        >
          <path
            d="M0,30 L40,30 L50,22 L58,30 L80,30 L88,6 L96,54 L104,30 L130,30 L140,24 L150,30 L200,30 L240,30 L250,22 L258,30 L280,30 L288,6 L296,54 L304,30 L330,30 L340,24 L350,30 L400,30"
            fill="none" stroke="var(--color-rose)" strokeWidth="2" strokeLinejoin="round" vectorEffect="non-scaling-stroke"
          />
        </motion.svg>
      </div>
      <div className="mt-3 grid grid-cols-3 gap-2 text-[13px]">
        {[["BP", "118/76"], ["Pulse", "72"], ["SpO₂", "98%"]].map(([k, v]) => (
          <div key={k} className="rounded-xl bg-white/[0.04] px-3 py-2">
            <div className="text-[11px] text-white/40">{k}</div>
            <div className="font-medium tabular-nums">{v}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

function QrCard() {
  // Deterministic pseudo-QR pattern.
  const cells = Array.from({ length: 121 }, (_, i) => ((i * 7919) % 13) % 3 === 0 || [0, 1, 2, 11, 13, 22, 23, 24, 8, 9, 10, 19, 21, 30, 31, 32, 88, 89, 90, 99, 101, 110, 111, 112].includes(i));
  return (
    <div className="mt-6 flex items-center gap-5">
      <motion.div
        className="grid grid-cols-11 gap-[2px] rounded-xl bg-white p-2.5"
        whileHover={{ scale: 1.06, rotate: -2 }}
        transition={{ type: "spring", stiffness: 300, damping: 15 }}
      >
        {cells.map((on, i) => (
          <span key={i} className={`h-[7px] w-[7px] rounded-[1px] ${on ? "bg-ink-950" : "bg-white"}`} />
        ))}
      </motion.div>
      <div className="text-[13px] leading-relaxed">
        <div className="font-semibold">Anaya · B+</div>
        <div className="text-rose">Allergy: Penicillin</div>
        <div className="text-white/50">Asthma · Salbutamol</div>
        <div className="text-white/50">Mum · +91 98••• ••210</div>
      </div>
    </div>
  );
}

function FamilyTree() {
  return (
    <div className="mt-6 flex items-center gap-4 text-[12px]">
      <div className="space-y-2">
        {["👵 Gran · thyroid", "👨 Dad · diabetes"].map((t, i) => (
          <motion.div
            key={t}
            className="whitespace-nowrap rounded-full border hairline bg-white/[0.04] px-3 py-1.5"
            initial={{ opacity: 0, x: -10 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true }}
            transition={{ delay: 0.2 + i * 0.15 }}
          >
            {t}
          </motion.div>
        ))}
      </div>
      <motion.svg viewBox="0 0 40 40" className="h-10 w-10 text-apricot" initial={{ opacity: 0 }} whileInView={{ opacity: 1 }} viewport={{ once: true }} transition={{ delay: 0.6 }}>
        <path d="M2 20h30m-8-8 8 8-8 8" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
      </motion.svg>
      <motion.div
        className="rounded-2xl bg-apricot/15 px-3 py-2 text-apricot"
        initial={{ opacity: 0, scale: 0.9 }}
        whileInView={{ opacity: 1, scale: 1 }}
        viewport={{ once: true }}
        transition={{ delay: 0.8, type: "spring" }}
      >
        Sugar tests from <b>20</b>, not 30
      </motion.div>
    </div>
  );
}

function Calendar() {
  return (
    <div className="mt-6 grid grid-cols-7 gap-1.5">
      {Array.from({ length: 28 }, (_, i) => {
        const period = i >= 2 && i <= 6;
        const predicted = i >= 26;
        const mood = ["😄", "🙂", "😐", "🙂", "😄"][i % 5];
        return (
          <motion.div
            key={i}
            className={`grid aspect-square place-items-center rounded-lg text-[10px] ${
              period ? "bg-rose/30" : predicted ? "border border-dashed border-rose/50" : "bg-white/[0.04]"
            }`}
            initial={{ opacity: 0, scale: 0.6 }}
            whileInView={{ opacity: 1, scale: 1 }}
            viewport={{ once: true }}
            transition={{ delay: i * 0.02 }}
          >
            {i % 4 === 0 ? mood : ""}
          </motion.div>
        );
      })}
    </div>
  );
}

function Brief() {
  const lines = ["11 y/o F · tiredness 3 weeks", "Hb 10.4 ↓ · ferritin 8 ↓ · MCV 71 ↓", "Likely iron deficiency, ask about iron supplements", "Penicillin allergy · on salbutamol"];
  return (
    <div className="mt-6 space-y-2 font-mono text-[12px]">
      {lines.map((l, i) => (
        <motion.div
          key={l}
          className="overflow-hidden whitespace-nowrap border-r-2 border-transparent text-white/70"
          initial={{ width: 0 }}
          whileInView={{ width: "100%" }}
          viewport={{ once: true }}
          transition={{ delay: 0.3 + i * 0.6, duration: 0.8, ease: "linear" }}
        >
          <span className="mr-2 text-violet">›</span>
          {l}
        </motion.div>
      ))}
    </div>
  );
}

export function Features() {
  return (
    <section id="features" className="relative px-5 py-40">
      <div className="mx-auto max-w-6xl">
        <div className="max-w-3xl">
          <Reveal>
            <Eyebrow color="text-teal">Everything, in one place</Eyebrow>
          </Reveal>
          <h2 className="text-[clamp(2.2rem,5vw,4.4rem)] font-semibold leading-[1] tracking-[-0.04em]">
            <SplitWords text="The paperwork of *raising a human*, handled." />
          </h2>
        </div>

        <div className="mt-16 grid gap-5 md:grid-cols-6">
          <Reveal className="md:col-span-4">
            <SpotlightCard className="h-full p-8" glow="color-mix(in srgb, var(--color-teal) 18%, transparent)">
              <CardHead
                icon={<FileScan size={19} />}
                color="text-teal"
                title="Snap a report. Get a graph."
                body="Upload a lab report and the AI reads every value, reference range and date. You confirm them, and they join a timeline you can actually read."
              />
              <ReportToGraph />
            </SpotlightCard>
          </Reveal>
          <Reveal className="md:col-span-2" delay={0.1}>
            <SpotlightCard className="h-full p-8">
              <CardHead icon={<Pill size={19} />} color="text-violet" title="Doses, ticked off." body="Prescriptions become daily checklists, and kids can tick their own." />
              <DoseList />
            </SpotlightCard>
          </Reveal>

          <Reveal className="md:col-span-2">
            <SpotlightCard className="h-full p-8" glow="color-mix(in srgb, var(--color-rose) 18%, transparent)">
              <CardHead icon={<HeartPulse size={19} />} color="text-rose" title="Vitals with clear flags." body="BP, sugar, SpO₂ and temperature, checked against age-right ranges." />
              <Ecg />
            </SpotlightCard>
          </Reveal>
          <Reveal className="md:col-span-2" delay={0.1}>
            <SpotlightCard className="h-full p-8" glow="color-mix(in srgb, var(--color-apricot) 18%, transparent)">
              <CardHead icon={<QrCode size={19} />} color="text-apricot" title="Emergency card." body="A QR code a paramedic can scan. Revoke it any time." />
              <QrCard />
            </SpotlightCard>
          </Reveal>
          <Reveal className="md:col-span-2" delay={0.2}>
            <SpotlightCard className="h-full p-8" glow="color-mix(in srgb, var(--color-apricot) 18%, transparent)">
              <CardHead icon={<Sprout size={19} />} color="text-apricot" title="Knows your family." body="Family history moves screenings earlier, automatically." />
              <FamilyTree />
            </SpotlightCard>
          </Reveal>

          <Reveal className="md:col-span-3">
            <SpotlightCard className="h-full p-8" glow="color-mix(in srgb, var(--color-rose) 16%, transparent)">
              <CardHead icon={<ClipboardList size={19} />} color="text-rose" title="Periods & mood, privately." body="Predicts the next period, spots irregular cycles and gently notices low weeks. Shared only if they choose." />
              <Calendar />
            </SpotlightCard>
          </Reveal>
          <Reveal className="md:col-span-3" delay={0.1}>
            <SpotlightCard className="h-full p-8">
              <CardHead icon={<Stethoscope size={19} />} color="text-violet" title="Walk in prepared." body="One tap builds a doctor-visit brief: history, recent results and the right questions to ask." />
              <Brief />
            </SpotlightCard>
          </Reveal>
        </div>
      </div>
    </section>
  );
}
