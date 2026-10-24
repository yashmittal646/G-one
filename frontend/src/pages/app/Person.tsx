import { AnimatePresence, motion } from "motion/react";
import {
  Activity,
  AlertTriangle,
  Bot,
  CalendarCheck,
  Check,
  ChevronRight,
  ClipboardList,
  FileUp,
  History,
  LayoutGrid,
  Pill,
  Pencil,
  Plus,
  Settings,
  Sparkles,
  Syringe,
  TestTube2,
  X,
} from "lucide-react";
import { type CSSProperties, type ReactNode, useMemo, useState } from "react";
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
import { useCatchUpVaccines, usePlanVaccine, useUpdateAppointment } from "../../api/queries3";
import { AccentCard, CardEmpty, DateChip, ProgressBar, ProgressRing, relativeHint, SectionTitle } from "../../components/app/fancy";
import { Avatar, Badge, Button, cx, EmptyState, Skeleton } from "../../components/app/ui";
import { firstName, isoToday, shortDate, slotLabel } from "../../lib/format";
import { ACCENTS, personAccent } from "../../lib/theme";
import { EditProfileModal } from "./EditProfile";

const TABS = [
  ["", "Overview", LayoutGrid],
  ["records", "Records", ClipboardList],
  ["reports", "Reports & labs", TestTube2],
  ["medicines", "Medicines", Pill],
  ["health", "Vitals & growth", Activity],
  ["schedule", "Check-ups & vaccines", CalendarCheck],
  ["timeline", "Timeline", History],
  ["assistant", "AI assistant", Bot],
  ["settings", "Settings", Settings],
] as const;

export const usePerson = () => useOutletContext<Profile>();

/** Guardians and adults managing themselves can edit; shared (grantee) access is treated as read-only in the UI. */
export const canEdit = (p: Profile) => p.role === "guardian" || (p.role === "self" && p.window === "adult");

const EASE = [0.16, 1, 0.3, 1] as const;

// ---------------------------------------------------------------- hero banner + tabs

function Hero({ p }: { p: Profile }) {
  const allergies = useAllergies(p.id);
  const [editing, setEditing] = useState(false);
  const a = ACCENTS[personAccent(p.id)];
  const base = `/app/p/${p.id}`;
  const actions: [string, string, ReactNode][] = [
    [`${base}/reports`, "Upload report", <FileUp key="r" size={17} />],
    [`${base}/medicines`, "Medicines", <Pill key="m" size={17} />],
    [`${base}/health`, "Log vitals", <Activity key="v" size={17} />],
    [`${base}/assistant`, "Ask AI", <Sparkles key="a" size={17} />],
  ];
  return (
    <motion.section
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.8, ease: EASE }}
      className="accent-card relative overflow-hidden rounded-[32px] p-6 sm:p-8"
      style={{ "--accent-from": a.from, "--accent-to": a.to } as CSSProperties}
    >
      {/* colour mesh in the person's theme */}
      <div aria-hidden className="pointer-events-none absolute inset-0">
        <div className="absolute -left-20 -top-28 h-80 w-80 rounded-full blur-3xl [animation:drift_18s_ease-in-out_infinite]" style={{ background: a.glow }} />
        <div className="absolute -bottom-32 right-0 h-80 w-[28rem] rounded-full opacity-70 blur-3xl [animation:drift_24s_ease-in-out_infinite_reverse]" style={{ background: `radial-gradient(circle, ${a.to}55, transparent 70%)` }} />
        <div className="absolute right-8 top-6 text-[120px] leading-none opacity-[0.07] select-none sm:text-[170px]">{p.avatar ?? ""}</div>
      </div>

      <div className="relative flex flex-wrap items-center gap-5 sm:gap-7">
        <motion.div initial={{ scale: 0.5, rotate: -15 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: "spring", stiffness: 240, damping: 14 }}>
          <div className="[animation:float_5s_ease-in-out_infinite]">
            <Avatar name={p.display_name} emoji={p.avatar} size={92} seed={p.id} glow />
          </div>
        </motion.div>
        <div className="min-w-0 flex-1">
          <p className={cx("text-[12px] font-semibold uppercase tracking-[0.2em]", a.text)}>
            {p.role === "self" ? "Your health" : p.window === "child" ? "Growing up" : "Family member"}
          </p>
          <div className="mt-1 flex items-center gap-2">
            <h1 className="text-shimmer text-[clamp(2rem,4.4vw,3.2rem)] font-bold leading-[1.05] tracking-[-0.035em]">{p.display_name}</h1>
            {canEdit(p) && (
              <button onClick={() => setEditing(true)} aria-label="Edit profile" title="Edit name, avatar, blood group"
                className="grid h-9 w-9 place-items-center rounded-full bg-white/[0.07] text-white/60 transition-colors hover:bg-white/15 hover:text-white">
                <Pencil size={15} />
              </button>
            )}
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-1.5 text-[13px]">
            <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-white/80">{p.age} {p.age === 1 ? "year" : "years"} · {p.sex}</span>
            {p.blood_group && <span className="rounded-full bg-rose-500/20 px-2.5 py-0.5 font-semibold text-rose-200">🩸 {p.blood_group}</span>}
            {p.role === "guardian" && <span className="rounded-full bg-violet-500/20 px-2.5 py-0.5 text-violet-200">You're a guardian</span>}
            {p.role === "grantee" && <Badge>Shared with you</Badge>}
            {p.window === "child" && p.has_own_login && <span className="rounded-full bg-teal-400/15 px-2.5 py-0.5 text-teal-200">Has own login</span>}
            {allergies.data?.map((al) => (
              <span key={al.id} className="inline-flex items-center gap-1 rounded-full bg-amber-400/20 px-2.5 py-0.5 font-medium text-amber-200">
                <AlertTriangle size={12} /> {al.title}
              </span>
            ))}
          </div>
        </div>
        {canEdit(p) && (
          <div className="grid w-full grid-cols-4 gap-2 lg:w-auto">
            {actions.map(([to, label, icon], i) => (
              <motion.div key={to} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.25 + i * 0.06, ease: EASE, duration: 0.6 }}>
                <Link to={to} className="group/qa flex flex-col items-center gap-1.5 rounded-2xl bg-white/[0.06] px-2 py-3 text-center text-[11.5px] text-white/75 transition-all hover:-translate-y-0.5 hover:bg-white/[0.12] hover:text-white sm:px-3">
                  <span className={cx("grid h-10 w-10 place-items-center rounded-xl bg-gradient-to-br text-ink-950 transition-transform group-hover/qa:scale-110", a.tile)}>{icon}</span>
                  {label}
                </Link>
              </motion.div>
            ))}
          </div>
        )}
      </div>
      <EditProfileModal key={p.id + String(editing)} p={p} open={editing} onClose={() => setEditing(false)} />
    </motion.section>
  );
}

export function PersonLayout() {
  const { id = "" } = useParams();
  const profile = useProfile(id);

  if (profile.isLoading) return <Skeleton className="h-56 rounded-[32px]" />;
  if (profile.isError || !profile.data)
    return <EmptyState icon="🔍" title="Can't open this profile" body={profile.error?.message} action={<Link to="/app"><Button variant="secondary">Back home</Button></Link>} />;

  const p = profile.data;
  const a = ACCENTS[personAccent(p.id)];
  return (
    <div>
      <Hero p={p} />

      {/* Scrolls sideways when narrow; the right edge fades to hint there's more. */}
      <nav className="-mx-5 mt-6 overflow-x-auto px-5 [scrollbar-width:none] [mask-image:linear-gradient(90deg,black_92%,transparent)] sm:mx-0 sm:px-0 lg:[mask-image:none]">
        <div className="flex w-max gap-0.5 rounded-2xl border hairline bg-white/[0.035] p-1.5 backdrop-blur-xl">
          {TABS.map(([path, label, Icon]) => (
            <NavLink
              key={path}
              to={path ? `/app/p/${id}/${path}` : `/app/p/${id}`}
              end
              className={({ isActive }) => cx("relative flex items-center gap-1.5 whitespace-nowrap rounded-xl px-3 py-2 text-[13.5px] font-medium transition-colors", isActive ? "text-ink-950" : "text-white/60 hover:text-white")}
            >
              {({ isActive }) => (
                <>
                  {isActive && (
                    <motion.span layoutId="person-tab" className={cx("absolute inset-0 rounded-xl bg-gradient-to-r shadow-lg", a.tile)}
                      style={{ boxShadow: `0 8px 24px -8px ${a.glow}` }} transition={{ type: "spring", stiffness: 500, damping: 38 }} />
                  )}
                  <Icon size={15} className="relative" />
                  <span className="relative">{label}</span>
                </>
              )}
            </NavLink>
          ))}
        </div>
      </nav>

      <div className="mt-6">
        <Outlet context={p} />
      </div>
    </div>
  );
}

function SeeAll({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link to={to} className="flex items-center gap-0.5 rounded-full px-2.5 py-1 text-[12.5px] text-white/50 transition-colors hover:bg-white/10 hover:text-white">
      {children} <ChevronRight size={14} />
    </Link>
  );
}

// ---------------------------------------------------------------- today's medicines

const partOfDay = (slot: string) => {
  const h = Number(slot.slice(0, 2));
  return h < 12 ? ["🌅", "bg-amber-400/15 text-amber-200"] : h < 17 ? ["☀️", "bg-sky-400/15 text-sky-200"] : h < 20 ? ["🌇", "bg-orange-400/15 text-orange-200"] : ["🌙", "bg-indigo-400/20 text-indigo-200"];
};

export function TodaysDoses({ id, canWrite, emptyAction }: { id: string; canWrite: boolean; emptyAction?: ReactNode }) {
  const today = isoToday();
  const doses = useDoses(id, today);
  const log = useLogDose(id);
  if (doses.isLoading) return <Skeleton className="h-24" />;
  const list = doses.data ?? [];
  if (!list.length) return <CardEmpty emoji="💊" text="No medicines scheduled today." action={emptyAction} />;
  const taken = list.filter((d) => d.status === "taken").length;
  const settled = list.filter((d) => d.status === "taken" || d.status === "skipped").length;
  const allDone = settled === list.length;
  return (
    <div>
      <div className="mb-4">
        <div className="mb-1.5 flex items-center justify-between text-[12.5px]">
          <span className="text-white/55">{taken} of {list.length} taken</span>
          <AnimatePresence>
            {allDone && (
              <motion.span initial={{ scale: 0, rotate: -20 }} animate={{ scale: 1, rotate: 0 }} className="font-semibold text-teal-300">
                All done for today 🎉
              </motion.span>
            )}
          </AnimatePresence>
        </div>
        <ProgressBar value={taken / list.length} accent="violet" />
      </div>
      <ul className="space-y-2">
        {list.map((d, i) => {
          const done = d.status === "taken" || d.status === "skipped";
          const [emoji, chip] = partOfDay(d.slot);
          return (
            <motion.li
              key={d.medication_id + d.slot}
              initial={{ opacity: 0, x: -10 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: i * 0.05, ease: EASE }}
              className={cx("flex items-center gap-3 rounded-2xl px-3 py-2.5 transition-colors", d.status === "taken" ? "bg-teal-400/[0.08]" : "bg-white/[0.04]")}
            >
              <span className={cx("shrink-0 rounded-full px-2.5 py-1 text-[12px] font-medium tabular-nums", chip)}>{emoji} {slotLabel(d.slot)}</span>
              <div className="min-w-0 flex-1">
                <div className={cx("truncate text-[14.5px] font-medium", done && "text-white/40 line-through")}>{d.name} {d.dose && <span className="font-normal text-white/45">· {d.dose}</span>}</div>
                {d.instructions && <div className="truncate text-[12px] text-white/40">{d.instructions}</div>}
              </div>
              {d.status === "missed" && <Badge tone="rose">missed</Badge>}
              {d.status === "skipped" && <Badge>skipped</Badge>}
              {d.status === "taken" ? (
                <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 500, damping: 15 }}
                  className="grid h-9 w-9 place-items-center rounded-full bg-gradient-to-br from-teal-300 to-emerald-500 text-ink-950 shadow-[0_0_18px_rgba(94,234,212,0.5)]">
                  <Check size={17} strokeWidth={3} />
                </motion.span>
              ) : (
                canWrite && !done && (
                  <div className="flex gap-1">
                    <button aria-label={`Skip ${d.name}`} onClick={() => log.mutate({ medicationId: d.medication_id, body: { scheduled_on: today, slot: d.slot, status: "skipped" } })}
                      className="grid h-9 w-9 place-items-center rounded-full text-white/40 hover:bg-white/10 hover:text-white">
                      <X size={16} />
                    </button>
                    <motion.button whileTap={{ scale: 0.85 }} aria-label={`Mark ${d.name} taken`}
                      onClick={() => log.mutate({ medicationId: d.medication_id, body: { scheduled_on: today, slot: d.slot, status: "taken" } }, { onSuccess: () => toast.success(`${d.name} marked as taken`) })}
                      className="grid h-9 w-9 place-items-center rounded-full border-2 border-teal-300/60 text-teal-300 transition-colors hover:bg-teal-300 hover:text-ink-950">
                      <Check size={17} strokeWidth={2.5} />
                    </motion.button>
                  </div>
                )
              )}
            </motion.li>
          );
        })}
      </ul>
    </div>
  );
}

// ---------------------------------------------------------------- coming up

const KIND_EMOJI: Record<string, string> = { checkup: "🩺", test: "🧪", dental: "🦷", eye: "👁️", specialist: "👩‍⚕️", other: "📌" };

function ComingUp({ id, canWrite, emptyAction }: { id: string; canWrite: boolean; emptyAction?: ReactNode }) {
  const appts = useAppointments(id);
  const done = useCompleteAppointment(id);
  const update = useUpdateAppointment(id);
  if (appts.isLoading) return <Skeleton className="h-28" />;
  const list = (appts.data ?? []).slice(0, 4);
  if (!list.length) return <CardEmpty emoji="🗓️" text="Nothing scheduled. Recommended check-ups appear here automatically." action={emptyAction} />;
  const today = isoToday();
  const soon = new Date(Date.now() + 7 * 864e5).toISOString().slice(0, 10);
  return (
    <ul className="space-y-2">
      {list.map((a, i) => (
        <motion.li key={a.id} initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.05, ease: EASE }}
          className="flex flex-wrap items-center gap-3 rounded-2xl bg-white/[0.04] px-3 py-2.5">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white/[0.07] text-lg">{KIND_EMOJI[a.kind] ?? "📌"}</span>
          <div className="min-w-0 flex-1">
            <div className="truncate text-[14.5px] font-medium">{a.title}</div>
            <div className="mt-1 flex flex-wrap items-center gap-2">
              <DateChip
                value={a.due_on}
                tone={a.due_on < today ? "overdue" : a.due_on <= soon ? "soon" : "neutral"}
                editable={canWrite}
                label={`Change date for ${a.title}`}
                onChange={(due_on) => update.mutateAsync({ appointmentId: a.id, body: { due_on } }).then(() => toast.success(`Moved to ${shortDate(due_on)}`))}
              />
              <span className="text-[12px] text-white/40">{relativeHint(a.due_on)}{a.recurrence_months ? ` · every ${a.recurrence_months} mo` : ""}</span>
            </div>
          </div>
          {canWrite && (
            <Button size="sm" variant="secondary" icon={<Check size={14} />} loading={done.isPending && done.variables === a.id}
              onClick={() => done.mutate(a.id, { onSuccess: () => toast.success("Marked as done", { description: a.recurrence_months ? "The next one is scheduled automatically." : undefined }) })}>
              Done
            </Button>
          )}
        </motion.li>
      ))}
    </ul>
  );
}

// ---------------------------------------------------------------- vaccines

function Vaccines({ id, canWrite, name }: { id: string; canWrite: boolean; name: string }) {
  const vax = useVaccinations(id);
  const given = useMarkVaccineGiven(id);
  const plan = usePlanVaccine(id);
  const catchUp = useCatchUpVaccines(id);
  if (vax.isLoading) return <Skeleton className="h-28" />;
  const all = vax.data ?? [];
  if (!all.length) return <CardEmpty emoji="💉" text="No vaccine schedule. Adults can track vaccines as appointments." />;
  const done = all.filter((v) => v.status === "given" || v.status === "done_before").length;
  const overdue = all.filter((v) => v.status === "overdue");
  const pending = all.filter((v) => v.status === "due" || v.status === "overdue").slice(0, 3);
  const next = all.find((v) => v.status === "upcoming");
  const pct = done / all.length;
  return (
    <div>
      <div className="flex items-center gap-5">
        <ProgressRing value={pct} accent="apricot" size={84}>
          <div className="text-[19px] font-bold leading-none tabular-nums">{Math.round(pct * 100)}%</div>
        </ProgressRing>
        <div>
          <div className="text-[26px] font-bold leading-none tabular-nums">{done}<span className="text-[18px] font-medium text-white/35"> / {all.length}</span></div>
          <div className="mt-1 text-[13px] text-white/50">doses done</div>
          {next && pending.length === 0 && <div className="mt-1.5 text-[12.5px] text-amber-200/80">Next: {next.vaccine} on {shortDate(next.due_on)}</div>}
        </div>
      </div>

      {overdue.length >= 3 && canWrite && (
        <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}
          className="mt-4 rounded-2xl border border-amber-300/25 bg-gradient-to-r from-amber-400/15 to-rose-500/10 p-3.5">
          <p className="text-[13.5px] text-amber-100">
            <b>{overdue.length} past doses</b> have no record. If {name} already had them, mark them done in one go. You can add exact dates later from the vaccine card.
          </p>
          <Button size="sm" className="mt-2.5" loading={catchUp.isPending} icon={<Check size={14} />}
            onClick={() => catchUp.mutate(undefined, { onSuccess: () => toast.success("Past vaccines marked as done") })}>
            These were all given
          </Button>
        </motion.div>
      )}

      {pending.length > 0 ? (
        <ul className="mt-4 space-y-2">
          {pending.map((v) => (
            <li key={v.id} className="flex flex-wrap items-center gap-3 rounded-2xl bg-white/[0.04] px-3 py-2.5">
              <div className="min-w-0 flex-1">
                <div className="truncate text-[14.5px] font-medium">{v.vaccine} <span className="font-normal text-white/45">· dose {v.dose}</span></div>
                <div className="mt-1 flex flex-wrap items-center gap-2">
                  <DateChip value={v.due_on} tone={v.status === "overdue" ? "overdue" : "soon"} editable={canWrite} label={`Plan ${v.vaccine}`}
                    onChange={(due_on) => plan.mutateAsync({ vaccinationId: v.id, due_on }).then(() => toast.success(`${v.vaccine} planned for ${shortDate(due_on)}`))} />
                  <span className="text-[12px] text-white/40">{v.status === "overdue" ? `was due ${relativeHint(v.due_on)}` : relativeHint(v.due_on)}</span>
                </div>
              </div>
              {canWrite && (
                <Button size="sm" variant="secondary" loading={given.isPending && given.variables?.vaccinationId === v.id}
                  onClick={() => given.mutate({ vaccinationId: v.id, given_on: isoToday() }, { onSuccess: () => toast.success(`${v.vaccine} recorded as given today`) })}>
                  Given today
                </Button>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-4 inline-flex items-center gap-2 rounded-full bg-teal-400/15 px-3 py-1.5 text-[13.5px] font-medium text-teal-200">✓ Up to date</p>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- latest results

function LatestResults({ id, emptyAction }: { id: string; emptyAction?: ReactNode }) {
  const labs = useLabs(id);
  const latest = useMemo(() => {
    const seen = new Map<string, NonNullable<typeof labs.data>[number]>();
    for (const l of labs.data ?? []) if (!seen.has(l.test_name)) seen.set(l.test_name, l);
    return [...seen.values()].slice(0, 6);
  }, [labs.data]);
  if (labs.isLoading) return <Skeleton className="h-28" />;
  if (!latest.length) return <CardEmpty emoji="🧪" text="No lab results yet. Snap a report and the AI reads it for you." action={emptyAction} />;
  return (
    <div className="grid grid-cols-2 gap-2">
      {latest.map((l, i) => {
        const tone = l.flag === "low" ? "from-rose-500/20 text-rose-200" : l.flag === "high" ? "from-amber-400/20 text-amber-200" : "from-teal-400/15 text-white";
        return (
          <motion.div key={l.id} initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: i * 0.05, ease: EASE }}
            className={cx("rounded-2xl bg-gradient-to-br to-transparent p-3", tone)}>
            <div className="truncate text-[12px] text-white/55">{l.test_name}</div>
            <div className="mt-1 flex items-baseline gap-1">
              <span className="text-[22px] font-bold tabular-nums">{l.value}</span>
              <span className="text-[11.5px] text-white/45">{l.unit}</span>
              {l.flag && <span className="ml-auto text-[11.5px] font-semibold">{l.flag === "low" ? "↓ low" : "↑ high"}</span>}
            </div>
            <div className="text-[11px] text-white/35">{shortDate(l.taken_on)}</div>
          </motion.div>
        );
      })}
    </div>
  );
}

// ---------------------------------------------------------------- overview

export function PersonOverview() {
  const p = usePerson();
  const canWrite = canEdit(p);
  const base = `/app/p/${p.id}`;
  const go = (to: string, label: string) => canWrite && <Link to={to}><Button size="sm" variant="secondary" icon={<Plus size={14} />}>{label}</Button></Link>;
  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <AccentCard accent="violet" index={0} className="p-5 sm:p-6">
        <SectionTitle accent="violet" icon={<Pill size={18} />} title="Today's medicines" action={<SeeAll to={`${base}/medicines`}>All medicines</SeeAll>} />
        <TodaysDoses id={p.id} canWrite={canWrite || p.role === "self"} emptyAction={go(`${base}/medicines`, "Add a medicine")} />
      </AccentCard>
      <AccentCard accent="sky" index={1} className="p-5 sm:p-6">
        <SectionTitle accent="sky" icon={<CalendarCheck size={18} />} title="Coming up" action={<SeeAll to={`${base}/schedule`}>Schedule</SeeAll>} />
        <ComingUp id={p.id} canWrite={canWrite} emptyAction={go(`${base}/schedule`, "Add appointment")} />
      </AccentCard>
      <AccentCard accent="apricot" index={2} className="p-5 sm:p-6">
        <SectionTitle accent="apricot" icon={<Syringe size={18} />} title="Vaccines" action={<SeeAll to={`${base}/schedule`}>Vaccine card</SeeAll>} />
        <Vaccines id={p.id} canWrite={canWrite} name={firstName(p.display_name)} />
      </AccentCard>
      <AccentCard accent="teal" index={3} className="p-5 sm:p-6">
        <SectionTitle accent="teal" icon={<TestTube2 size={18} />} title="Latest results" action={<SeeAll to={`${base}/reports`}>Reports</SeeAll>} />
        <LatestResults id={p.id} emptyAction={go(`${base}/reports`, "Upload a report")} />
      </AccentCard>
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
