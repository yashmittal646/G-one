import { AnimatePresence, motion } from "motion/react";
import {
  Activity,
  AlertTriangle,
  Baby,
  Bot,
  CalendarCheck,
  CalendarCheck2,
  Check,
  ChevronRight,
  ClipboardList,
  Construction,
  Droplet,
  Eye,
  EyeOff,
  FileUp,
  FlaskConical,
  History,
  KeyRound,
  LayoutGrid,
  Lock,
  Pill,
  Pencil,
  Pin,
  Plus,
  SearchX,
  Settings,
  Smile,
  Sparkles,
  Stethoscope,
  Syringe,
  TestTube2,
  UserRoundCog,
  X,
} from "lucide-react";
import { type ReactNode, useMemo, useState } from "react";
import { format, parseISO } from "date-fns";
import { Link, NavLink, Outlet, useNavigate, useOutletContext, useParams } from "react-router";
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
import { useClaimCode, useStartKidMode } from "../../api/queries5";
import { useAuthActions } from "../../lib/auth";
import { AccentCard, CardEmpty, DateChip, ProgressBar, ProgressRing, relativeHint, SectionTitle } from "../../components/app/fancy";
import { Avatar, Badge, Button, cx, EmptyState, Modal, Skeleton } from "../../components/app/ui";
import { firstName, isoToday, shortDate, slotLabel } from "../../lib/format";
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

// ---------------------------------------------------------------- hero + tabs

function Fact({ children, tone }: { children: ReactNode; tone?: string }) {
  return <span className={cx("inline-flex items-center gap-1.5 rounded-full border hairline px-3 py-1 text-[13px]", tone ?? "text-white/65")}>{children}</span>;
}

function Hero({ p }: { p: Profile }) {
  const allergies = useAllergies(p.id);
  const [editing, setEditing] = useState(false);
  const base = `/app/p/${p.id}`;
  const actions: [string, string, ReactNode][] = [
    [`${base}/reports`, "Upload report", <FileUp key="r" size={15} />],
    [`${base}/medicines`, "Medicines", <Pill key="m" size={15} />],
    [`${base}/health`, "Log vitals", <Activity key="v" size={15} />],
    [`${base}/assistant`, "Ask AI", <Sparkles key="a" size={15} />],
  ];
  const kicker = p.role === "self" ? "Your health" : p.window === "child" ? "Growing up" : "Family member";
  return (
    <motion.header initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.9, ease: EASE }}>
      <div className="flex flex-wrap items-end gap-x-6 gap-y-5">
        <Avatar name={p.display_name} emoji={p.avatar} size={84} />
        <div className="min-w-0 flex-1">
          <div className="label">{kicker}</div>
          <div className="mt-2 flex items-start gap-3">
            <h1 className="min-w-0 break-words text-[clamp(2.2rem,5vw,3.6rem)] font-semibold leading-[1.02] tracking-[-0.04em]">{p.display_name}</h1>
            {canEdit(p) && (
              <button onClick={() => setEditing(true)} aria-label="Edit profile" title="Edit name, avatar, blood group"
                className="mt-2 grid h-9 w-9 shrink-0 place-items-center rounded-full border hairline text-white/50 transition-colors hover:border-white/25 hover:text-white">
                <Pencil size={14} />
              </button>
            )}
          </div>
        </div>
      </div>

      <div className="mt-6 flex flex-wrap items-center gap-2">
        <Fact>{p.age} {p.age === 1 ? "year" : "years"} · {p.sex}</Fact>
        {p.blood_group && <Fact><Droplet size={13} className="text-rose" /> {p.blood_group}</Fact>}
        {p.role === "guardian" && <Fact><UserRoundCog size={13} className="text-white/40" /> You're a guardian</Fact>}
        {p.role === "grantee" && <Fact>Shared with you</Fact>}
        {p.window === "child" && p.has_own_login && <Fact>Has own login</Fact>}
        {allergies.data?.map((al) => (
          <Fact key={al.id} tone="border-apricot/30 text-apricot"><AlertTriangle size={13} /> {al.title}</Fact>
        ))}
      </div>

      {canEdit(p) && (
        <div className="mt-6 flex flex-wrap gap-2">
          {p.role === "guardian" && p.window === "child" && <ChildAccess p={p} />}
          {actions.map(([to, label, icon], i) => (
            <motion.div key={to} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 + i * 0.05, ease: EASE, duration: 0.6 }}>
              <Link to={to} className={cx(
                "inline-flex h-10 items-center gap-2 rounded-full px-4 text-[13.5px] font-medium transition-colors",
                i === 0 ? "bg-white text-ink-950 hover:bg-white/90" : "border hairline bg-white/[0.04] text-white/80 hover:bg-white/[0.09] hover:text-white",
              )}>
                {icon}
                {label}
              </Link>
            </motion.div>
          ))}
        </div>
      )}
      <EditProfileModal key={p.id + String(editing)} p={p} open={editing} onClose={() => setEditing(false)} />
    </motion.header>
  );
}

/** Under 14: hand the device over in kid mode. 14-17 without a login: a one-time code to create their own. */
function ChildAccess({ p }: { p: Profile }) {
  const startKid = useStartKidMode(p.id);
  const claim = useClaimCode(p.id);
  const { signIn } = useAuthActions();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const name = firstName(p.display_name);
  const under14 = p.age < 14;
  if (!under14 && p.has_own_login) return null;

  const pill = "inline-flex h-10 items-center gap-2 rounded-full border border-teal/30 bg-teal/[0.06] px-4 text-[13.5px] font-medium text-teal transition-colors hover:bg-teal/[0.12]";
  return (
    <>
      <motion.button initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15, ease: EASE, duration: 0.6 }}
        onClick={() => setOpen(true)} className={pill}>
        {under14 ? <><Baby size={15} /> Kid mode</> : <><KeyRound size={15} /> Own login</>}
      </motion.button>
      <Modal open={open} onClose={() => setOpen(false)} title={under14 ? `Hand the device to ${name}` : `${name}'s own login`}>
        {under14 ? (
          <div className="space-y-5">
            <p className="text-[14.5px] leading-relaxed text-white/60">
              Opens {name}'s child window on this device: lessons, word of the day, medicines to tick off, and a private chat with their buddy.
            </p>
            <ul className="space-y-2 text-[14px] text-white/70">
              <li className="flex gap-2.5"><Lock size={15} className="mt-0.5 shrink-0 text-white/40" /> To come back, you'll need your Lifelong password.</li>
              <li className="flex gap-2.5"><EyeOff size={15} className="mt-0.5 shrink-0 text-white/40" /> {name}'s chats stay private, even from you.</li>
            </ul>
            {startKid.isError && <p role="alert" className="text-[13.5px] text-rose">{startKid.error.message}</p>}
            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
              <Button loading={startKid.isPending} icon={<Baby size={16} />}
                onClick={() => startKid.mutate(undefined, { onSuccess: ({ access_token }) => { signIn(access_token); navigate("/kid", { replace: true }); } })}>
                Start kid mode
              </Button>
            </div>
          </div>
        ) : claim.data ? (
          <div className="space-y-5">
            <p className="text-[14.5px] leading-relaxed text-white/60">Give {name} this code. On the login page they tap <span className="text-white">"Set up your login"</span> and choose their own email and password.</p>
            <div className="rounded-2xl border hairline bg-white/[0.04] py-5 text-center font-mono text-[30px] font-semibold tracking-[0.2em]">{claim.data.code}</div>
            <p className="text-[13px] text-white/45">Works once, until {format(parseISO(claim.data.expires_at), "d MMM")}. After that, their chats, moods and periods are private to them; you keep seeing medicines, check-ups and reports until they turn 18.</p>
            <div className="flex justify-end"><Button onClick={() => setOpen(false)}>Done</Button></div>
          </div>
        ) : (
          <div className="space-y-5">
            <p className="text-[14.5px] leading-relaxed text-white/60">At 14, {name} can have their own private login. You'll get a one-time code to give them.</p>
            {claim.isError && <p role="alert" className="text-[13.5px] text-rose">{claim.error.message}</p>}
            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
              <Button loading={claim.isPending} icon={<KeyRound size={16} />} onClick={() => claim.mutate()}>Create code</Button>
            </div>
          </div>
        )}
      </Modal>
    </>
  );
}

export function PersonLayout() {
  const { id = "" } = useParams();
  const profile = useProfile(id);

  if (profile.isLoading) return <Skeleton className="h-56 rounded-[32px]" />;
  if (profile.isError || !profile.data)
    return <EmptyState icon={<SearchX size={22} />} title="Can't open this profile" body={profile.error?.message} action={<Link to="/app"><Button variant="secondary">Back home</Button></Link>} />;

  const p = profile.data;
  return (
    <div>
      <Hero p={p} />

      {/* Underline tabs; scrolls sideways when narrow, the right edge fades to hint there's more. */}
      <nav className="-mx-5 mt-10 overflow-x-auto border-b hairline px-5 [scrollbar-width:none] [mask-image:linear-gradient(90deg,black_90%,transparent)] sm:mx-0 sm:px-0 lg:[mask-image:none]">
        <div className="flex w-max gap-1">
          {TABS.map(([path, label, Icon]) => (
            <NavLink
              key={path}
              to={path ? `/app/p/${id}/${path}` : `/app/p/${id}`}
              end
              className={({ isActive }) => cx("relative flex items-center gap-2 whitespace-nowrap px-3 pb-3.5 pt-1 text-[14px] transition-colors", isActive ? "text-white" : "text-white/45 hover:text-white/80")}
            >
              {({ isActive }) => (
                <>
                  <Icon size={15} className={isActive ? "text-white/80" : "text-white/35"} />
                  {label}
                  {isActive && (
                    <motion.span layoutId="person-tab" className="absolute inset-x-2 -bottom-px h-px bg-white" transition={{ type: "spring", stiffness: 500, damping: 40 }} />
                  )}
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

function SeeAll({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link to={to} className="flex items-center gap-0.5 rounded-full px-2.5 py-1 text-[12.5px] text-white/45 transition-colors hover:bg-white/[0.06] hover:text-white">
      {children} <ChevronRight size={14} />
    </Link>
  );
}

// ---------------------------------------------------------------- today's medicines

export function TodaysDoses({ id, canWrite, emptyAction }: { id: string; canWrite: boolean; emptyAction?: ReactNode }) {
  const today = isoToday();
  const doses = useDoses(id, today);
  const log = useLogDose(id);
  if (doses.isLoading) return <Skeleton className="h-24" />;
  const list = doses.data ?? [];
  if (!list.length) return <CardEmpty icon={<Pill size={18} />} text="No medicines scheduled today." action={emptyAction} />;
  const taken = list.filter((d) => d.status === "taken").length;
  const settled = list.filter((d) => d.status === "taken" || d.status === "skipped").length;
  const allDone = settled === list.length;
  return (
    <div>
      <div className="mb-3">
        <div className="mb-2 flex items-center justify-between text-[12.5px]">
          <span className="tabular-nums text-white/50">{taken} of {list.length} taken</span>
          <AnimatePresence>
            {allDone && (
              <motion.span initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} className="font-medium text-teal">
                All done for today
              </motion.span>
            )}
          </AnimatePresence>
        </div>
        <ProgressBar value={taken / list.length} />
      </div>
      <ul className="divide-y divide-white/[0.06]">
        {list.map((d, i) => {
          const done = d.status === "taken" || d.status === "skipped";
          return (
            <motion.li
              key={d.medication_id + d.slot}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.04, ease: EASE }}
              className="flex items-center gap-4 py-3"
            >
              <span className="w-[62px] shrink-0 text-[13px] tabular-nums text-white/45">{slotLabel(d.slot)}</span>
              <div className="min-w-0 flex-1">
                <div className={cx("truncate text-[14.5px] font-medium", done && "text-white/35 line-through decoration-white/25")}>{d.name} {d.dose && <span className="font-normal text-white/40">· {d.dose}</span>}</div>
                {d.instructions && <div className="truncate text-[12.5px] text-white/35">{d.instructions}</div>}
              </div>
              {d.status === "missed" && <Badge tone="rose">missed</Badge>}
              {d.status === "skipped" && <Badge>skipped</Badge>}
              {d.status === "taken" ? (
                <motion.span initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: "spring", stiffness: 500, damping: 22 }}
                  className="grid h-9 w-9 place-items-center rounded-full bg-teal/15 text-teal" aria-label="Taken">
                  <Check size={16} strokeWidth={2.5} />
                </motion.span>
              ) : (
                canWrite && !done && (
                  <div className="flex gap-1">
                    <button aria-label={`Skip ${d.name}`} onClick={() => log.mutate({ medicationId: d.medication_id, body: { scheduled_on: today, slot: d.slot, status: "skipped" } })}
                      className="grid h-9 w-9 place-items-center rounded-full text-white/35 hover:bg-white/10 hover:text-white">
                      <X size={16} />
                    </button>
                    <motion.button whileTap={{ scale: 0.9 }} aria-label={`Mark ${d.name} taken`}
                      onClick={() => log.mutate({ medicationId: d.medication_id, body: { scheduled_on: today, slot: d.slot, status: "taken" } }, { onSuccess: () => toast.success(`${d.name} marked as taken`) })}
                      className="grid h-9 w-9 place-items-center rounded-full border border-white/20 text-white/70 transition-colors hover:border-white hover:bg-white hover:text-ink-950">
                      <Check size={16} strokeWidth={2.5} />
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

export const KIND_ICON: Record<string, ReactNode> = {
  checkup: <Stethoscope size={16} />,
  test: <FlaskConical size={16} />,
  dental: <Smile size={16} />,
  eye: <Eye size={16} />,
  specialist: <UserRoundCog size={16} />,
  other: <Pin size={16} />,
};

function ComingUp({ id, canWrite, emptyAction }: { id: string; canWrite: boolean; emptyAction?: ReactNode }) {
  const appts = useAppointments(id);
  const done = useCompleteAppointment(id);
  const update = useUpdateAppointment(id);
  if (appts.isLoading) return <Skeleton className="h-28" />;
  const list = (appts.data ?? []).slice(0, 4);
  if (!list.length) return <CardEmpty icon={<CalendarCheck2 size={18} />} text="Nothing scheduled. Recommended check-ups appear here automatically." action={emptyAction} />;
  const today = isoToday();
  const soon = new Date(Date.now() + 7 * 864e5).toISOString().slice(0, 10);
  return (
    <ul className="divide-y divide-white/[0.06]">
      {list.map((a, i) => (
        <motion.li key={a.id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.04, ease: EASE }}
          className="flex flex-wrap items-center gap-3.5 py-3">
          <span className="mt-2 grid h-9 w-9 shrink-0 place-items-center rounded-full border hairline text-white/50">{KIND_ICON[a.kind] ?? KIND_ICON.other}</span>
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
              <span className="text-[12px] text-white/35">{relativeHint(a.due_on)}{a.recurrence_months ? ` · every ${a.recurrence_months} mo` : ""}</span>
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
  if (!all.length) return <CardEmpty icon={<Syringe size={18} />} text="No vaccine schedule. Adults can track vaccines as appointments." />;
  const done = all.filter((v) => v.status === "given" || v.status === "done_before").length;
  const overdue = all.filter((v) => v.status === "overdue");
  const pending = all.filter((v) => v.status === "due" || v.status === "overdue").slice(0, 3);
  const next = all.find((v) => v.status === "upcoming");
  const pct = done / all.length;
  return (
    <div>
      <div className="flex items-center gap-5">
        <ProgressRing value={pct} size={76}>
          <div className="text-[17px] font-semibold leading-none tabular-nums">{Math.round(pct * 100)}%</div>
        </ProgressRing>
        <div>
          <div className="text-[28px] font-semibold leading-none tracking-tight tabular-nums">{done}<span className="text-[18px] font-normal text-white/30"> / {all.length}</span></div>
          <div className="mt-1.5 text-[13px] text-white/45">doses done</div>
          {next && pending.length === 0 && <div className="mt-1 text-[12.5px] text-white/45">Next: {next.vaccine} on {shortDate(next.due_on)}</div>}
        </div>
      </div>

      {overdue.length >= 3 && canWrite && (
        <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="mt-5 rounded-2xl border border-apricot/20 bg-apricot/[0.05] p-4">
          <p className="text-[13.5px] leading-relaxed text-white/70">
            <span className="font-medium text-apricot">{overdue.length} past doses</span> have no record. If {name} already had them, mark them done in one go. You can add exact dates later from the vaccine card.
          </p>
          <Button size="sm" className="mt-3" loading={catchUp.isPending} icon={<Check size={14} />}
            onClick={() => catchUp.mutate(undefined, { onSuccess: () => toast.success("Past vaccines marked as done") })}>
            These were all given
          </Button>
        </motion.div>
      )}

      {pending.length > 0 ? (
        <ul className="mt-3 divide-y divide-white/[0.06]">
          {pending.map((v) => (
            <li key={v.id} className="flex flex-wrap items-center gap-3 py-3">
              <div className="min-w-0 flex-1">
                <div className="truncate text-[14.5px] font-medium">{v.vaccine} <span className="font-normal text-white/40">· dose {v.dose}</span></div>
                <div className="mt-1 flex flex-wrap items-center gap-2">
                  <DateChip value={v.due_on} tone={v.status === "overdue" ? "overdue" : "soon"} editable={canWrite} label={`Plan ${v.vaccine}`}
                    onChange={(due_on) => plan.mutateAsync({ vaccinationId: v.id, due_on }).then(() => toast.success(`${v.vaccine} planned for ${shortDate(due_on)}`))} />
                  <span className="text-[12px] text-white/35">{v.status === "overdue" ? `was due ${relativeHint(v.due_on)}` : relativeHint(v.due_on)}</span>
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
        <p className="mt-5 inline-flex items-center gap-2 text-[13.5px] text-teal"><Check size={15} /> Up to date</p>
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
  if (!latest.length) return <CardEmpty icon={<TestTube2 size={18} />} text="No lab results yet. Snap a report and the AI reads it for you." action={emptyAction} />;
  return (
    <div className="grid grid-cols-2 gap-x-6 gap-y-5">
      {latest.map((l, i) => (
        <motion.div key={l.id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.04, ease: EASE }} className="border-l hairline pl-4">
          <div className="truncate text-[12.5px] text-white/45">{l.test_name}</div>
          <div className="mt-1 flex items-baseline gap-1.5">
            <span className={cx("text-[24px] font-semibold tracking-tight tabular-nums", l.flag === "low" && "text-rose", l.flag === "high" && "text-apricot")}>{l.value}</span>
            <span className="text-[12px] text-white/40">{l.unit}</span>
          </div>
          <div className="mt-0.5 text-[11.5px] text-white/35">
            {shortDate(l.taken_on)}
            {l.flag && <span className={cx("ml-1.5 font-medium", l.flag === "low" ? "text-rose" : "text-apricot")}>{l.flag === "low" ? "· low" : "· high"}</span>}
          </div>
        </motion.div>
      ))}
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
      <AccentCard index={0} className="p-6 sm:p-7">
        <SectionTitle icon={<Pill size={16} />} title="Today's medicines" action={<SeeAll to={`${base}/medicines`}>All medicines</SeeAll>} />
        <TodaysDoses id={p.id} canWrite={canWrite || p.role === "self"} emptyAction={go(`${base}/medicines`, "Add a medicine")} />
      </AccentCard>
      <AccentCard index={1} className="p-6 sm:p-7">
        <SectionTitle icon={<CalendarCheck size={16} />} title="Coming up" action={<SeeAll to={`${base}/schedule`}>Schedule</SeeAll>} />
        <ComingUp id={p.id} canWrite={canWrite} emptyAction={go(`${base}/schedule`, "Add appointment")} />
      </AccentCard>
      <AccentCard index={2} className="p-6 sm:p-7">
        <SectionTitle icon={<Syringe size={16} />} title="Vaccines" action={<SeeAll to={`${base}/schedule`}>Vaccine card</SeeAll>} />
        <Vaccines id={p.id} canWrite={canWrite} name={firstName(p.display_name)} />
      </AccentCard>
      <AccentCard index={3} className="p-6 sm:p-7">
        <SectionTitle icon={<TestTube2 size={16} />} title="Latest results" action={<SeeAll to={`${base}/reports`}>Reports</SeeAll>} />
        <LatestResults id={p.id} emptyAction={go(`${base}/reports`, "Upload a report")} />
      </AccentCard>
    </div>
  );
}

export function ComingSoon({ title, phase, children }: { title: string; phase: number; children?: ReactNode }) {
  const p = usePerson();
  return (
    <EmptyState
      icon={<Construction size={22} />}
      title={`${title} for ${firstName(p.display_name)}`}
      body={`This page is being built in phase ${phase}. The backend for it is ready.`}
      action={children}
    />
  );
}
