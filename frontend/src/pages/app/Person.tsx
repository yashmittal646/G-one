import { motion } from "motion/react";
import { AlertTriangle, Check, CheckCircle2, ChevronRight, Pill, Syringe, TestTube2, X } from "lucide-react";
import { type ReactNode, useMemo } from "react";
import { Link, NavLink, Outlet, useOutletContext, useParams } from "react-router";
import { toast } from "sonner";
import type { Profile } from "../../api/client";
import {
  useAllergies,
  useAppointments,
  useCompleteAppointment,
  useDoses,
  useLabs,
  useLogDose,
  useMarkVaccineGiven,
  useProfile,
  useVaccinations,
} from "../../api/queries";
import { Avatar, Badge, Button, Card, cx, EmptyState, Skeleton } from "../../components/app/ui";
import { dueLabel, firstName, isoToday, shortDate, slotLabel } from "../../lib/format";

const TABS = [
  ["", "Overview"],
  ["records", "Records"],
  ["reports", "Reports & labs"],
  ["medicines", "Medicines"],
  ["health", "Vitals & growth"],
  ["schedule", "Check-ups & vaccines"],
  ["timeline", "Timeline"],
  ["assistant", "AI assistant"],
  ["settings", "Settings"],
] as const;

export const usePerson = () => useOutletContext<Profile>();

/** Guardians and adults managing themselves can edit; shared (grantee) access is treated as read-only in the UI. */
export const canEdit = (p: Profile) => p.role === "guardian" || (p.role === "self" && p.window === "adult");

export function PersonLayout() {
  const { id = "" } = useParams();
  const profile = useProfile(id);
  const allergies = useAllergies(id);

  if (profile.isLoading) return <Skeleton className="h-40" />;
  if (profile.isError || !profile.data)
    return <EmptyState icon="🔍" title="Can't open this profile" body={profile.error?.message} action={<Link to="/app"><Button variant="secondary">Back home</Button></Link>} />;

  const p = profile.data;
  return (
    <div>
      <div className="flex flex-wrap items-center gap-5">
        <motion.div initial={{ scale: 0.6, rotate: -12 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: "spring", stiffness: 260, damping: 16 }}>
          <Avatar name={p.display_name} emoji={p.avatar} size={76} seed={p.id} />
        </motion.div>
        <div className="min-w-0 flex-1">
          <h1 className="text-[clamp(1.7rem,3.4vw,2.5rem)] font-semibold leading-tight tracking-[-0.03em]">{p.display_name}</h1>
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[13.5px] text-white/50">
            <span>{p.age} {p.age === 1 ? "year" : "years"} · {p.sex}</span>
            {p.blood_group && <Badge tone="rose">{p.blood_group}</Badge>}
            {p.role === "guardian" && <Badge tone="violet">You're a guardian</Badge>}
            {p.role === "grantee" && <Badge>Shared with you</Badge>}
            {p.window === "child" && p.has_own_login && <Badge tone="teal">Has own login</Badge>}
            {allergies.data?.map((a) => (
              <Badge key={a.id} tone="apricot"><AlertTriangle size={11} /> {a.title}</Badge>
            ))}
          </div>
        </div>
      </div>

      <nav className="-mx-5 mt-7 overflow-x-auto px-5 [scrollbar-width:none] sm:mx-0 sm:px-0">
        <div className="flex w-max gap-1 rounded-full border hairline bg-white/[0.03] p-1">
          {TABS.map(([path, label]) => (
            <NavLink
              key={path}
              to={path ? `/app/p/${id}/${path}` : `/app/p/${id}`}
              end
              className={({ isActive }) => cx("relative whitespace-nowrap rounded-full px-4 py-2 text-[13.5px] transition-colors", isActive ? "text-ink-950" : "text-white/60 hover:text-white")}
            >
              {({ isActive }) => (
                <>
                  {isActive && <motion.span layoutId="person-tab" className="absolute inset-0 rounded-full bg-white" transition={{ type: "spring", stiffness: 500, damping: 38 }} />}
                  <span className="relative">{label}</span>
                </>
              )}
            </NavLink>
          ))}
        </div>
      </nav>

      <div className="mt-8">
        <Outlet context={p} />
      </div>
    </div>
  );
}

function Section({ title, icon, link, children }: { title: string; icon: ReactNode; link?: [string, string]; children: ReactNode }) {
  return (
    <Card className="p-5 sm:p-6">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="flex items-center gap-2.5 text-[16px] font-semibold">
          <span className="grid h-8 w-8 place-items-center rounded-xl bg-white/[0.06]">{icon}</span>
          {title}
        </h2>
        {link && (
          <Link to={link[0]} className="flex items-center gap-0.5 text-[13px] text-white/45 hover:text-white">
            {link[1]} <ChevronRight size={14} />
          </Link>
        )}
      </div>
      {children}
    </Card>
  );
}

export function TodaysDoses({ id, canWrite }: { id: string; canWrite: boolean }) {
  const today = isoToday();
  const doses = useDoses(id, today);
  const log = useLogDose(id);
  if (doses.isLoading) return <Skeleton className="h-24" />;
  if (!doses.data?.length) return <p className="text-[14px] text-white/45">No medicines scheduled today.</p>;
  return (
    <ul className="space-y-2">
      {doses.data.map((d) => {
        const done = d.status === "taken" || d.status === "skipped";
        return (
          <li key={d.medication_id + d.slot} className="flex items-center gap-3 rounded-2xl bg-white/[0.03] px-3.5 py-2.5">
            <span className="w-[62px] shrink-0 text-[12.5px] tabular-nums text-white/45">{slotLabel(d.slot)}</span>
            <div className="min-w-0 flex-1">
              <div className={cx("truncate text-[14.5px]", done && "text-white/40 line-through")}>{d.name} {d.dose && <span className="text-white/45">· {d.dose}</span>}</div>
              {d.instructions && <div className="truncate text-[12px] text-white/40">{d.instructions}</div>}
            </div>
            {d.status === "missed" && <Badge tone="rose">missed</Badge>}
            {d.status === "skipped" && <Badge>skipped</Badge>}
            {d.status === "taken" ? (
              <span className="grid h-9 w-9 place-items-center rounded-full bg-teal text-ink-950"><Check size={17} strokeWidth={3} /></span>
            ) : (
              canWrite && !done && (
                <div className="flex gap-1">
                  <button
                    aria-label={`Skip ${d.name}`}
                    onClick={() => log.mutate({ medicationId: d.medication_id, body: { scheduled_on: today, slot: d.slot, status: "skipped" } })}
                    className="grid h-9 w-9 place-items-center rounded-full text-white/40 hover:bg-white/10 hover:text-white"
                  >
                    <X size={16} />
                  </button>
                  <button
                    aria-label={`Mark ${d.name} taken`}
                    onClick={() =>
                      log.mutate(
                        { medicationId: d.medication_id, body: { scheduled_on: today, slot: d.slot, status: "taken" } },
                        { onSuccess: () => toast.success(`${d.name} marked as taken`) },
                      )
                    }
                    className="grid h-9 w-9 place-items-center rounded-full border border-teal/50 text-teal hover:bg-teal hover:text-ink-950"
                  >
                    <Check size={17} />
                  </button>
                </div>
              )
            )}
          </li>
        );
      })}
    </ul>
  );
}

function ComingUp({ id, canWrite }: { id: string; canWrite: boolean }) {
  const appts = useAppointments(id);
  const done = useCompleteAppointment(id);
  if (appts.isLoading) return <Skeleton className="h-28" />;
  const list = (appts.data ?? []).slice(0, 5);
  if (!list.length) return <p className="text-[14px] text-white/45">Nothing scheduled.</p>;
  const today = isoToday();
  return (
    <ul className="space-y-2">
      {list.map((a) => (
        <li key={a.id} className="flex items-center gap-3 rounded-2xl bg-white/[0.03] px-3.5 py-2.5">
          <div className="min-w-0 flex-1">
            <div className="truncate text-[14.5px]">{a.title}</div>
            <div className={cx("text-[12.5px]", a.due_on < today ? "text-rose" : "text-white/45")}>
              {dueLabel(a.due_on)}{a.recurrence_months ? ` · every ${a.recurrence_months} months` : ""}
            </div>
          </div>
          {canWrite && (
            <Button
              size="sm"
              variant="secondary"
              loading={done.isPending && done.variables === a.id}
              onClick={() =>
                done.mutate(a.id, {
                  onSuccess: () => toast.success("Marked as done", { description: a.recurrence_months ? "The next one is scheduled automatically." : undefined }),
                })
              }
            >
              Done
            </Button>
          )}
        </li>
      ))}
    </ul>
  );
}

function Vaccines({ id, canWrite }: { id: string; canWrite: boolean }) {
  const vax = useVaccinations(id);
  const given = useMarkVaccineGiven(id);
  if (vax.isLoading) return <Skeleton className="h-28" />;
  const all = vax.data ?? [];
  if (!all.length) return <p className="text-[14px] text-white/45">No vaccine schedule (adults can add vaccines from the schedule tab).</p>;
  const done = all.filter((v) => v.status === "given" || v.status === "done_before").length;
  const pending = all.filter((v) => v.status === "due" || v.status === "overdue").slice(0, 4);
  const pct = done / all.length;
  return (
    <div>
      <div className="flex items-center gap-4">
        <svg viewBox="0 0 36 36" className="h-16 w-16 -rotate-90">
          <circle cx="18" cy="18" r="15" fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="3.5" />
          <motion.circle cx="18" cy="18" r="15" fill="none" stroke="#fdba74" strokeWidth="3.5" strokeLinecap="round"
            initial={{ pathLength: 0 }} animate={{ pathLength: pct }} transition={{ duration: 1.2, ease: [0.16, 1, 0.3, 1] }} />
        </svg>
        <div>
          <div className="text-[22px] font-semibold tabular-nums">{done}<span className="text-white/35">/{all.length}</span></div>
          <div className="text-[12.5px] text-white/45">doses done</div>
        </div>
      </div>
      {pending.length > 0 ? (
        <ul className="mt-4 space-y-2">
          {pending.map((v) => (
            <li key={v.id} className="flex items-center gap-3 rounded-2xl bg-white/[0.03] px-3.5 py-2.5">
              <div className="min-w-0 flex-1">
                <div className="truncate text-[14px]">{v.vaccine} <span className="text-white/45">· dose {v.dose}</span></div>
                <div className={cx("text-[12.5px]", v.status === "overdue" ? "text-rose" : "text-apricot")}>{v.status === "overdue" ? "overdue" : "due"} · {shortDate(v.due_on)}</div>
              </div>
              {canWrite && (
                <Button size="sm" variant="secondary" loading={given.isPending && given.variables?.vaccinationId === v.id}
                  onClick={() => given.mutate({ vaccinationId: v.id, given_on: isoToday() }, { onSuccess: () => toast.success(`${v.vaccine} recorded`) })}>
                  Given
                </Button>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-4 flex items-center gap-2 text-[14px] text-teal"><CheckCircle2 size={16} /> Up to date</p>
      )}
    </div>
  );
}

function LatestResults({ id }: { id: string }) {
  const labs = useLabs(id);
  const latest = useMemo(() => {
    const seen = new Map<string, NonNullable<typeof labs.data>[number]>();
    for (const l of labs.data ?? []) if (!seen.has(l.test_name)) seen.set(l.test_name, l);
    return [...seen.values()].slice(0, 6);
  }, [labs.data]);
  if (labs.isLoading) return <Skeleton className="h-28" />;
  if (!latest.length) return <p className="text-[14px] text-white/45">No lab results yet. Upload a report from the Reports tab.</p>;
  return (
    <div className="grid grid-cols-2 gap-2">
      {latest.map((l) => (
        <div key={l.id} className="rounded-2xl bg-white/[0.03] p-3">
          <div className="truncate text-[12px] text-white/45">{l.test_name}</div>
          <div className="mt-1 flex items-baseline gap-1">
            <span className={cx("text-[19px] font-semibold tabular-nums", l.flag === "low" && "text-rose", l.flag === "high" && "text-apricot")}>{l.value}</span>
            <span className="text-[11.5px] text-white/40">{l.unit}</span>
            {l.flag && <span className={cx("ml-auto text-[11px]", l.flag === "low" ? "text-rose" : "text-apricot")}>{l.flag === "low" ? "↓ low" : "↑ high"}</span>}
          </div>
          <div className="text-[11px] text-white/30">{shortDate(l.taken_on)}</div>
        </div>
      ))}
    </div>
  );
}

export function PersonOverview() {
  const p = usePerson();
  const canWrite = canEdit(p);
  const base = `/app/p/${p.id}`;
  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <Section title="Today's medicines" icon={<Pill size={16} className="text-violet" />} link={[`${base}/medicines`, "All medicines"]}>
        <TodaysDoses id={p.id} canWrite={canWrite || p.role === "self"} />
      </Section>
      <Section title="Coming up" icon={<span className="text-[15px]">🗓️</span>} link={[`${base}/schedule`, "Schedule"]}>
        <ComingUp id={p.id} canWrite={canWrite} />
      </Section>
      <Section title="Vaccines" icon={<Syringe size={16} className="text-apricot" />} link={[`${base}/schedule`, "Vaccine card"]}>
        <Vaccines id={p.id} canWrite={canWrite} />
      </Section>
      <Section title="Latest results" icon={<TestTube2 size={16} className="text-teal" />} link={[`${base}/reports`, "Reports"]}>
        <LatestResults id={p.id} />
      </Section>
    </div>
  );
}

export function ComingSoon({ title, phase, children }: { title: string; phase: number; children?: ReactNode }) {
  const p = usePerson();
  return (
    <EmptyState
      icon="🚧"
      title={`${title} for ${firstName(p.display_name)}`}
      body={`This page is being built in phase ${phase}. The backend for it is ready.`}
      action={children}
    />
  );
}
