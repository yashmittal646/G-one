import { format, parseISO } from "date-fns";
import { motion } from "motion/react";
import { AlertTriangle, Bandage, Bone, Circle, FileText, FlaskConical, HeartPulse, History, type LucideIcon, Pill, Ruler, ScanLine, Sprout, Stethoscope, Syringe, Thermometer } from "lucide-react";
import { useMemo, useState } from "react";
import { type TimelineItem, useTimeline } from "../../api/queries3";
import { Button, cx, EmptyState, Skeleton } from "../../components/app/ui";
import { firstName } from "../../lib/format";
import { usePerson } from "./Person";

const STYLE: Record<string, { Icon: LucideIcon; color: string; label: string; group: string }> = {
  illness: { Icon: Thermometer, color: "var(--color-rose)", label: "Illness", group: "history" },
  allergy: { Icon: AlertTriangle, color: "var(--color-apricot)", label: "Allergy", group: "history" },
  condition: { Icon: HeartPulse, color: "var(--color-rose)", label: "Condition", group: "history" },
  surgery: { Icon: Bandage, color: "var(--color-rose)", label: "Surgery", group: "history" },
  injury: { Icon: Bone, color: "var(--color-rose)", label: "Injury", group: "history" },
  prescription: { Icon: Pill, color: "var(--color-violet)", label: "Prescription", group: "medicines" },
  document_report: { Icon: FlaskConical, color: "var(--color-teal)", label: "Lab report", group: "reports" },
  document_scan: { Icon: ScanLine, color: "var(--color-teal)", label: "Scan", group: "reports" },
  document_other: { Icon: FileText, color: "var(--color-teal)", label: "Document", group: "reports" },
  vaccination: { Icon: Syringe, color: "var(--color-apricot)", label: "Vaccine", group: "checkups" },
  symptom: { Icon: Thermometer, color: "var(--color-violet)", label: "Symptom", group: "history" },
  puberty: { Icon: Sprout, color: "var(--color-teal)", label: "Milestone", group: "growth" },
  growth: { Icon: Ruler, color: "var(--color-teal)", label: "Growth", group: "growth" },
};
const styleOf = (kind: string) =>
  STYLE[kind] ?? (kind.startsWith("appointment_") ? { Icon: Stethoscope, color: "var(--color-violet)", label: "Check-up", group: "checkups" } : { Icon: Circle, color: "var(--color-white)", label: kind, group: "history" });

const FILTERS = [
  ["all", "Everything"],
  ["history", "Illnesses & symptoms"],
  ["medicines", "Prescriptions"],
  ["reports", "Reports"],
  ["checkups", "Check-ups & vaccines"],
  ["growth", "Growth"],
] as const;

export default function TimelinePage() {
  const p = usePerson();
  const timeline = useTimeline(p.id);
  const [filter, setFilter] = useState<(typeof FILTERS)[number][0]>("all");

  const months = useMemo(() => {
    const items = (timeline.data?.pages.flat() ?? []).filter((i) => filter === "all" || styleOf(i.kind).group === filter);
    const out: [string, TimelineItem[]][] = [];
    for (const it of items) {
      const key = format(parseISO(it.on), "MMMM yyyy");
      const last = out.at(-1);
      if (last?.[0] === key) last[1].push(it);
      else out.push([key, [it]]);
    }
    return out;
  }, [timeline.data, filter]);

  return (
    <div>
      <div className="-mx-1 mb-8 flex gap-1.5 overflow-x-auto px-1 pb-1 [scrollbar-width:none]">
        {FILTERS.map(([key, label]) => (
          <button key={key} onClick={() => setFilter(key)}
            className={cx("whitespace-nowrap rounded-full px-3.5 py-1.5 text-[13px] transition-colors", filter === key ? "bg-white text-ink-950" : "bg-white/[0.05] text-white/65 hover:bg-white/10")}>
            {label}
          </button>
        ))}
      </div>

      {timeline.isLoading ? (
        <div className="space-y-3">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-16" />)}</div>
      ) : months.length === 0 ? (
        <EmptyState icon={<History size={22} />} title="Nothing here yet" body={`As you add records, reports, check-ups and vaccines, ${firstName(p.display_name)}'s story builds up here.`} />
      ) : (
        <div className="relative">
          <div className="absolute bottom-0 left-[19px] top-2 w-px bg-gradient-to-b from-white/15 via-white/[0.07] to-transparent" />
          {months.map(([month, items]) => (
            <section key={month} className="mb-8">
              <h2 className="sticky top-16 z-10 mb-3 ml-12 inline-block rounded-full bg-ink-950/80 px-3 py-1 text-[12px] font-medium uppercase tracking-[0.16em] text-white/45 backdrop-blur lg:top-4">
                {month}
              </h2>
              <ol className="space-y-2.5">
                {items.map((it, i) => {
                  const s = styleOf(it.kind);
                  return (
                    <motion.li
                      key={it.kind + it.ref_id}
                      initial={{ opacity: 0, x: -12 }}
                      whileInView={{ opacity: 1, x: 0 }}
                      viewport={{ once: true, margin: "-40px" }}
                      transition={{ duration: 0.45, delay: Math.min(i * 0.04, 0.3), ease: [0.16, 1, 0.3, 1] }}
                      className="relative flex gap-4"
                    >
                      <span className="relative z-[1] grid h-10 w-10 shrink-0 place-items-center rounded-full bg-ink-950 text-white/55 ring-1 ring-white/10">
                        <s.Icon size={16} />
                      </span>
                      <div className="min-w-0 flex-1 rounded-2xl accent-card px-4 py-3">
                        <div className="flex flex-wrap items-baseline justify-between gap-2">
                          <span className="font-medium">{it.title}</span>
                          <span className="text-[12px] text-white/40">{format(parseISO(it.on), "d MMM")}</span>
                        </div>
                        <div className="mt-0.5 text-[12.5px]">
                          <span className="text-white/55">{s.label}</span>
                          {it.detail && <span className="text-white/50"> · {it.detail}</span>}
                        </div>
                      </div>
                    </motion.li>
                  );
                })}
              </ol>
            </section>
          ))}
          {timeline.hasNextPage && (
            <div className="ml-14">
              <Button variant="secondary" loading={timeline.isFetchingNextPage} onClick={() => timeline.fetchNextPage()}>Show older</Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
