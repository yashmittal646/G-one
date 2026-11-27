import { differenceInCalendarDays, parseISO } from "date-fns";
import { AnimatePresence, motion } from "motion/react";
import { CalendarCheck2, Check, ChevronDown, MapPin, Pencil, Phone, Plus, RefreshCw, SkipForward, Stethoscope, Syringe, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { ApiError, type Appointment, type Schemas } from "../../api/client";
import { useMarkVaccineGiven, useVaccinations } from "../../api/queries";
import {
  type Provider,
  type Vaccination,
  useAllAppointments,
  usePlanVaccine,
  useDeleteAppointment,
  useDeleteProvider,
  useProviders,
  useSaveAppointment,
  useSaveProvider,
  useSeedVaccines,
  useSyncAppointments,
  useUpdateAppointment,
} from "../../api/queries3";
import { Badge, Button, Card, cx, EmptyState, Field, Input, Modal, Select, Skeleton } from "../../components/app/ui";
import { dueLabel, firstName, isoToday, shortDate } from "../../lib/format";
import { canEdit, KIND_ICON, usePerson } from "./Person";
import { DateChip, relativeHint } from "../../components/app/fancy";
import { ask } from "../../components/app/ask";

const KINDS: Schemas["AppointmentKind"][] = ["checkup", "test", "dental", "eye", "specialist", "other"];

// ---------------------------------------------------------------- appointment modal

type ApptForm = { kind: Schemas["AppointmentKind"]; title: string; due_on: string; recurrence_months: string; provider_id: string; notes: string };

function AppointmentModal({ open, onClose, editing, providers }: { open: boolean; onClose: () => void; editing: Appointment | null; providers: Provider[] }) {
  const p = usePerson();
  const save = useSaveAppointment(p.id);
  const [error, setError] = useState<string | null>(null);
  const { register, handleSubmit, formState } = useForm<ApptForm>({
    values: {
      kind: editing?.kind ?? "checkup",
      title: editing?.title ?? "",
      due_on: editing?.due_on ?? isoToday(),
      recurrence_months: editing?.recurrence_months?.toString() ?? "",
      provider_id: editing?.provider_id ?? "",
      notes: editing?.notes ?? "",
    },
  });
  const onSubmit = handleSubmit(async (f) => {
    setError(null);
    try {
      await save.mutateAsync({
        appointmentId: editing?.id,
        body: {
          kind: f.kind,
          title: f.title.trim(),
          due_on: f.due_on,
          recurrence_months: f.recurrence_months ? Number(f.recurrence_months) : null,
          provider_id: f.provider_id || null,
          notes: f.notes.trim() || null,
        },
      });
      toast.success(editing ? "Appointment updated" : "Appointment added");
      onClose();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : String(e));
    }
  });
  return (
    <Modal open={open} onClose={onClose} title={editing ? "Edit appointment" : "Add an appointment"}>
      <form onSubmit={onSubmit} className="space-y-5" noValidate>
        <div className="grid gap-5 sm:grid-cols-[1fr_1.6fr]">
          <Field label="Type" htmlFor="a-kind">
            <Select id="a-kind" {...register("kind")}>
              {KINDS.map((k) => (
                <option key={k} value={k}>{k[0].toUpperCase() + k.slice(1)}</option>
              ))}
            </Select>
          </Field>
          <Field label="What" htmlFor="a-title" error={formState.errors.title?.message}>
            <Input id="a-title" placeholder="Paediatrician follow-up" invalid={!!formState.errors.title} {...register("title", { required: "Give it a title" })} />
          </Field>
        </div>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Date" htmlFor="a-date"><Input id="a-date" type="date" {...register("due_on", { required: true })} /></Field>
          <Field label="Repeats" htmlFor="a-rec">
            <Select id="a-rec" {...register("recurrence_months")}>
              <option value="">Doesn't repeat</option>
              <option value="1">Every month</option>
              <option value="3">Every 3 months</option>
              <option value="6">Every 6 months</option>
              <option value="12">Every year</option>
              <option value="24">Every 2 years</option>
            </Select>
          </Field>
        </div>
        <Field label="With" htmlFor="a-prov" hint={providers.length ? undefined : "Add doctors to the care team below to pick them here."}>
          <Select id="a-prov" {...register("provider_id")}>
            <option value="">Not set</option>
            {providers.map((pr) => <option key={pr.id} value={pr.id}>{pr.name}{pr.specialty ? ` · ${pr.specialty}` : ""}</option>)}
          </Select>
        </Field>
        <Field label="Notes" htmlFor="a-notes"><Input id="a-notes" placeholder="Bring last report, fasting from 10pm…" {...register("notes")} /></Field>
        {error && <p role="alert" className="rounded-2xl bg-rose/10 px-4 py-3 text-[13.5px] text-rose">{error}</p>}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
          <Button type="submit" loading={save.isPending}>{editing ? "Save" : "Add appointment"}</Button>
        </div>
      </form>
    </Modal>
  );
}

// ---------------------------------------------------------------- appointment list

function ApptRow({ a, providers, editable, onEdit }: { a: Appointment; providers: Provider[]; editable: boolean; onEdit: () => void }) {
  const p = usePerson();
  const update = useUpdateAppointment(p.id);
  const del = useDeleteAppointment(p.id);
  const provider = providers.find((x) => x.id === a.provider_id);
  const overdue = a.due_on < isoToday();
  const soon = !overdue && a.due_on <= new Date(Date.now() + 7 * 864e5).toISOString().slice(0, 10);

  const setStatus = (status: "done" | "skipped") =>
    update.mutate(
      { appointmentId: a.id, body: { status } },
      { onSuccess: () => toast.success(status === "done" ? "Marked as done" : "Skipped", { description: a.recurrence_months ? "The next one is scheduled automatically." : undefined }) },
    );

  return (
    <motion.li layout initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, x: 20 }} className="group rounded-2xl border hairline bg-white/[0.025] px-4 py-3 transition-colors hover:bg-white/[0.045]">
      <div className="flex flex-wrap items-center gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full border hairline text-white/50">{KIND_ICON[a.kind]}</span>
        <div className="min-w-0 flex-1">
          <div className="font-medium">{a.title}</div>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-[12.5px] text-white/45">
            <DateChip value={a.due_on} tone={overdue ? "overdue" : soon ? "soon" : "neutral"} editable={editable} label={`Change date for ${a.title}`}
              onChange={(due_on) => update.mutateAsync({ appointmentId: a.id, body: { due_on } }).then(() => toast.success(`Moved to ${shortDate(due_on)}`))} />
            <span>
              {relativeHint(a.due_on)}
              {a.recurrence_months ? ` · every ${a.recurrence_months} mo` : ""}
              {provider && ` · ${provider.name}`}
            </span>
          </div>
          {a.notes && <div className="mt-1 text-[12.5px] text-white/55">{a.notes}</div>}
        </div>
        {editable && (
          <div className="flex w-full items-center justify-end gap-1 sm:w-auto">
            <Button size="sm" variant="secondary" icon={<Check size={14} />} loading={update.isPending && update.variables?.body.status === "done"} onClick={() => setStatus("done")}>Done</Button>
            <button aria-label="Skip" title="Skip this one" onClick={() => setStatus("skipped")} className="grid h-9 w-9 place-items-center rounded-full text-white/50 hover:bg-white/10 hover:text-white"><SkipForward size={15} /></button>
            <button aria-label="Edit" title="Edit" onClick={onEdit} className="grid h-9 w-9 place-items-center rounded-full text-white/50 hover:bg-white/10 hover:text-white"><Pencil size={14} /></button>
            {!a.rule_key && (
              <button aria-label="Delete" title="Delete" onClick={async () => (await ask(`Delete "${a.title}"?`)) && del.mutate(a.id)} className="grid h-9 w-9 place-items-center rounded-full text-rose/70 hover:bg-rose/10"><Trash2 size={14} /></button>
            )}
          </div>
        )}
      </div>
    </motion.li>
  );
}

function Appointments({ providers }: { providers: Provider[] }) {
  const p = usePerson();
  const editable = canEdit(p);
  const all = useAllAppointments(p.id);
  const sync = useSyncAppointments(p.id);
  const [modal, setModal] = useState<{ open: boolean; editing: Appointment | null }>({ open: false, editing: null });
  const [showPast, setShowPast] = useState(false);

  const groups = useMemo(() => {
    const list = all.data ?? [];
    const upcoming = list.filter((a) => a.status === "upcoming").sort((a, b) => a.due_on.localeCompare(b.due_on));
    const today = isoToday();
    const in30 = new Date(Date.now() + 30 * 864e5).toISOString().slice(0, 10);
    return {
      overdue: upcoming.filter((a) => a.due_on < today),
      soon: upcoming.filter((a) => a.due_on >= today && a.due_on <= in30),
      later: upcoming.filter((a) => a.due_on > in30),
      past: list.filter((a) => a.status !== "upcoming").sort((a, b) => b.due_on.localeCompare(a.due_on)),
    };
  }, [all.data]);

  const section = (title: string, items: Appointment[], tone?: string) =>
    items.length > 0 && (
      <div>
        <h3 className={cx("mb-2 text-[12px] font-medium uppercase tracking-[0.16em]", tone ?? "text-white/40")}>{title} · {items.length}</h3>
        <ul className="space-y-2">
          <AnimatePresence initial={false}>
            {items.map((a) => <ApptRow key={a.id} a={a} providers={providers} editable={editable} onEdit={() => setModal({ open: true, editing: a })} />)}
          </AnimatePresence>
        </ul>
      </div>
    );

  return (
    <Card className="p-5 sm:p-6">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 font-semibold"><Stethoscope size={17} className="text-white/45" /> Check-ups & appointments</h2>
        {editable && (
          <div className="flex gap-2">
            <Button size="sm" variant="ghost" icon={<RefreshCw size={14} className={sync.isPending ? "animate-spin" : ""} />}
              onClick={() => sync.mutate(undefined, { onSuccess: () => toast.success("Recommended check-ups are up to date") })}>
              Refresh recommended
            </Button>
            <Button size="sm" aria-label="Add appointment" icon={<Plus size={14} />} onClick={() => setModal({ open: true, editing: null })}>Add</Button>
          </div>
        )}
      </div>
      {all.isLoading ? (
        <Skeleton className="h-40" />
      ) : groups.overdue.length + groups.soon.length + groups.later.length === 0 ? (
        <EmptyState icon={<CalendarCheck2 size={22} />} title="Nothing scheduled" body="Recommended check-ups for this age appear automatically. You can also add your own." />
      ) : (
        <div className="space-y-6">
          {section("Overdue", groups.overdue, "text-rose")}
          {section("Next 30 days", groups.soon, "text-apricot")}
          {section("Later", groups.later)}
        </div>
      )}
      {groups.past.length > 0 && (
        <div className="mt-6">
          <button onClick={() => setShowPast((s) => !s)} className="flex items-center gap-1.5 text-[13.5px] text-white/50 hover:text-white">
            <ChevronDown size={15} className={cx("transition-transform", showPast && "rotate-180")} /> History ({groups.past.length})
          </button>
          <AnimatePresence>
            {showPast && (
              <motion.ul initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="mt-2 space-y-1 overflow-hidden">
                {groups.past.map((a) => (
                  <li key={a.id} className="flex items-center gap-3 rounded-xl px-3 py-2 text-[13.5px] text-white/60">
                    <span className="text-white/35">{KIND_ICON[a.kind]}</span>
                    <span className="flex-1">{a.title}</span>
                    <Badge tone={a.status === "done" ? "teal" : "neutral"}>{a.status}</Badge>
                    <span className="text-white/40">{shortDate(a.due_on)}</span>
                  </li>
                ))}
              </motion.ul>
            )}
          </AnimatePresence>
        </div>
      )}
      <AppointmentModal key={modal.editing?.id ?? "new"} open={modal.open} editing={modal.editing} providers={providers} onClose={() => setModal({ open: false, editing: null })} />
    </Card>
  );
}

// ---------------------------------------------------------------- vaccine card

const AGE_GROUPS: [number, string][] = [
  [14, "At birth"], [56, "6 weeks"], [84, "10 weeks"], [120, "14 weeks"], [300, "6–9 months"], [600, "12–18 months"], [2500, "4–6 years"], [Infinity, "9–10 years"],
];

const STAMP: Record<string, string> = {
  given: "border-teal/40 bg-teal/10 text-teal",
  done_before: "border-teal/30 bg-transparent text-teal/80 border-dashed",
  due: "border-apricot/45 bg-apricot/[0.06] text-apricot",
  overdue: "border-rose/30 bg-transparent text-rose/90",
  upcoming: "border-white/10 bg-white/[0.03] text-white/50",
};

function VaccineDoseModal({ v, onClose }: { v: Vaccination | null; onClose: () => void }) {
  const p = usePerson();
  const given = useMarkVaccineGiven(p.id);
  const plan = usePlanVaccine(p.id);
  const [date, setDate] = useState(isoToday());
  if (!v) return null;
  const pending = v.status !== "given" && v.status !== "done_before";
  return (
    <Modal open={!!v} onClose={onClose} title={`${v.vaccine} · dose ${v.dose}`}>
      <div className="space-y-5">
        <div className="rounded-2xl bg-white/[0.04] p-4 text-[14px] text-white/70">
          {v.status === "given" && <>Given on <b>{shortDate(v.given_on!)}</b>. You can correct the date below.</>}
          {v.status === "done_before" && <>Marked as done before {firstName(p.display_name)} joined. Add the real date if you have the vaccine card.</>}
          {v.status === "overdue" && <>Was due on {shortDate(v.due_on)}. Talk to the paediatrician about catching up.</>}
          {v.status === "due" && <>Due {dueLabel(v.due_on).toLowerCase()} ({shortDate(v.due_on)}).</>}
          {v.status === "upcoming" && <>Scheduled for {shortDate(v.due_on)}.</>}
        </div>
        {canEdit(p) && pending && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border hairline bg-white/[0.03] p-3.5">
            <div>
              <div className="text-[13.5px] font-medium">Planned for</div>
              <div className="text-[12px] text-white/50">Move it to match the paediatrician's appointment</div>
            </div>
            <DateChip value={v.due_on} tone={v.status === "overdue" ? "overdue" : "soon"} label={`Plan ${v.vaccine}`}
              onChange={(due_on) => plan.mutateAsync({ vaccinationId: v.id, due_on }).then(() => { toast.success(`${v.vaccine} planned for ${shortDate(due_on)}`); onClose(); })} />
          </div>
        )}
        {canEdit(p) && (
          <>
            <Field label={pending ? "Already given? Date given" : "Date given"} htmlFor="vx-date">
              <Input id="vx-date" type="date" max={isoToday()} value={date} onChange={(e) => setDate(e.target.value)} />
            </Field>
            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={onClose}>Cancel</Button>
              <Button loading={given.isPending} onClick={() => given.mutate({ vaccinationId: v.id, given_on: date }, { onSuccess: () => { toast.success(`${v.vaccine} recorded`); onClose(); } })}>
                Save date
              </Button>
            </div>
          </>
        )}
      </div>
    </Modal>
  );
}

function VaccineCard() {
  const p = usePerson();
  const vax = useVaccinations(p.id);
  const seed = useSeedVaccines(p.id);
  const [open, setOpen] = useState<Vaccination | null>(null);

  const groups = useMemo(() => {
    const dob = parseISO(p.dob);
    const out = new Map<string, Vaccination[]>();
    for (const v of vax.data ?? []) {
      const days = differenceInCalendarDays(parseISO(v.due_on), dob);
      const label = AGE_GROUPS.find(([max]) => days < max)![1];
      out.set(label, [...(out.get(label) ?? []), v]);
    }
    return [...out.entries()];
  }, [vax.data, p.dob]);

  const all = vax.data ?? [];
  const done = all.filter((v) => v.status === "given" || v.status === "done_before").length;
  const attention = all.filter((v) => v.status === "due" || v.status === "overdue").length;

  return (
    <Card className="p-5 sm:p-6">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <svg viewBox="0 0 36 36" className="h-14 w-14 -rotate-90">
            <circle cx="18" cy="18" r="15" fill="none" stroke="color-mix(in srgb, var(--color-white) 8%, transparent)" strokeWidth="3.5" />
            <motion.circle cx="18" cy="18" r="15" fill="none" stroke="var(--color-teal)" strokeWidth="3.5" strokeLinecap="round"
              initial={{ pathLength: 0 }} animate={{ pathLength: all.length ? done / all.length : 0 }} transition={{ duration: 1.3, ease: [0.16, 1, 0.3, 1] }} />
          </svg>
          <div>
            <h2 className="font-semibold">Vaccine card</h2>
            <p className="text-[13px] text-white/50">{done} of {all.length} doses done{attention > 0 && <span className="text-apricot"> · {attention} need attention</span>} · IAP schedule</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2 text-[11.5px]">
          {[["given", "Given"], ["done_before", "Done before joining"], ["due", "Due"], ["overdue", "Overdue"], ["upcoming", "Upcoming"]].map(([k, label]) => (
            <span key={k} className={cx("rounded-full border px-2 py-0.5", STAMP[k])}>{label}</span>
          ))}
        </div>
      </div>

      {vax.isLoading ? (
        <Skeleton className="h-48" />
      ) : all.length === 0 ? (
        <EmptyState icon={<Syringe size={22} />} title="No vaccine schedule" body={p.window === "child" ? "Load the Indian (IAP) childhood schedule." : "Adult vaccines can be tracked as appointments."}
          action={p.window === "child" && canEdit(p) && <Button onClick={() => seed.mutate()} loading={seed.isPending}>Load IAP schedule</Button>} />
      ) : (
        <div className="space-y-5">
          {groups.map(([label, items], gi) => (
            <motion.div key={label} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: gi * 0.05 }} className="grid gap-3 sm:grid-cols-[120px_1fr]">
              <div className="pt-1.5 text-[12.5px] font-medium text-white/45">{label}</div>
              <div className="flex flex-wrap gap-2">
                {items.map((v) => (
                  <motion.button
                    key={v.id}
                    whileHover={{ y: -2 }}
                    whileTap={{ scale: 0.96 }}
                    onClick={() => setOpen(v)}
                    className={cx("rounded-xl border px-3 py-1.5 text-left text-[12.5px] transition-colors", STAMP[v.status] ?? STAMP.upcoming)}
                    aria-label={`${v.vaccine} dose ${v.dose}: ${v.status.replace("_", " ")}`}
                  >
                    <div className="font-medium">{v.vaccine}</div>
                    <div className="text-[11px] opacity-75">
                      {v.dose.startsWith("Booster") ? v.dose : `dose ${v.dose}`}
                      {v.given_on && ` · ${shortDate(v.given_on)}`}
                    </div>
                  </motion.button>
                ))}
              </div>
            </motion.div>
          ))}
        </div>
      )}
      <VaccineDoseModal key={open?.id ?? "none"} v={open} onClose={() => setOpen(null)} />
    </Card>
  );
}

// ---------------------------------------------------------------- care team

type ProvForm = { name: string; specialty: string; clinic: string; phone: string; address: string; notes: string };

function ProviderModal({ open, onClose, editing }: { open: boolean; onClose: () => void; editing: Provider | null }) {
  const p = usePerson();
  const save = useSaveProvider(p.id);
  const { register, handleSubmit, formState } = useForm<ProvForm>({
    values: { name: editing?.name ?? "", specialty: editing?.specialty ?? "", clinic: editing?.clinic ?? "", phone: editing?.phone ?? "", address: editing?.address ?? "", notes: editing?.notes ?? "" },
  });
  const onSubmit = handleSubmit(async (f) => {
    const clean = (s: string) => s.trim() || null;
    try {
      await save.mutateAsync({ providerId: editing?.id, body: { name: f.name.trim(), specialty: clean(f.specialty), clinic: clean(f.clinic), phone: clean(f.phone), address: clean(f.address), notes: clean(f.notes) } });
      toast.success(editing ? "Saved" : `${f.name} added to the care team`);
      onClose();
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : String(e));
    }
  });
  return (
    <Modal open={open} onClose={onClose} title={editing ? "Edit doctor or clinic" : "Add to care team"}>
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        <Field label="Name" htmlFor="pv-name" error={formState.errors.name?.message}>
          <Input id="pv-name" placeholder="Dr. Meera Kulkarni" invalid={!!formState.errors.name} {...register("name", { required: "Add a name" })} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Speciality" htmlFor="pv-spec">
            <Input id="pv-spec" list="specialties" placeholder="Paediatrician" {...register("specialty")} />
            <datalist id="specialties">{["Paediatrician", "Family doctor", "Dentist", "Eye doctor", "Gynaecologist", "Dermatologist", "ENT", "Diagnostic lab"].map((s) => <option key={s} value={s} />)}</datalist>
          </Field>
          <Field label="Phone" htmlFor="pv-phone"><Input id="pv-phone" type="tel" placeholder="+91 98…" {...register("phone")} /></Field>
        </div>
        <Field label="Clinic / hospital" htmlFor="pv-clinic"><Input id="pv-clinic" {...register("clinic")} /></Field>
        <Field label="Address" htmlFor="pv-addr"><Input id="pv-addr" {...register("address")} /></Field>
        <div className="flex justify-end gap-2 pt-1">
          <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
          <Button type="submit" loading={save.isPending}>{editing ? "Save" : "Add"}</Button>
        </div>
      </form>
    </Modal>
  );
}

function CareTeam({ providers, loading }: { providers: Provider[]; loading: boolean }) {
  const p = usePerson();
  const editable = canEdit(p);
  const del = useDeleteProvider(p.id);
  const [modal, setModal] = useState<{ open: boolean; editing: Provider | null }>({ open: false, editing: null });
  return (
    <Card className="p-5 sm:p-6">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="font-semibold">Care team</h2>
        {editable && <Button size="sm" variant="ghost" aria-label="Add doctor or clinic" icon={<Plus size={14} />} onClick={() => setModal({ open: true, editing: null })}>Add</Button>}
      </div>
      {loading ? (
        <Skeleton className="h-20" />
      ) : providers.length === 0 ? (
        <p className="text-[14px] text-white/45">Add the paediatrician, dentist and lab so they're one tap away (and appear on the emergency card).</p>
      ) : (
        <ul className="space-y-2">
          {providers.map((pr) => (
            <li key={pr.id} className="group flex items-start gap-3 rounded-2xl bg-white/[0.03] p-3.5">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full border hairline text-white/50"><Stethoscope size={17} /></span>
              <div className="min-w-0 flex-1">
                <div className="font-medium">{pr.name}</div>
                <div className="text-[12.5px] text-white/45">{[pr.specialty, pr.clinic].filter(Boolean).join(" · ")}</div>
                {pr.address && <div className="mt-0.5 flex items-center gap-1 text-[12px] text-white/40"><MapPin size={11} /> {pr.address}</div>}
              </div>
              {pr.phone && (
                <a href={`tel:${pr.phone.replace(/\s/g, "")}`} className="grid h-9 w-9 place-items-center rounded-full bg-teal/15 text-teal hover:bg-teal/25" aria-label={`Call ${pr.name}`}>
                  <Phone size={15} />
                </a>
              )}
              {editable && (
                <div className="flex opacity-60 transition-opacity group-hover:opacity-100">
                  <button aria-label={`Edit ${pr.name}`} onClick={() => setModal({ open: true, editing: pr })} className="grid h-9 w-9 place-items-center rounded-full hover:bg-white/10"><Pencil size={14} /></button>
                  <button aria-label={`Remove ${pr.name}`} onClick={async () => (await ask(`Remove ${pr.name}?`)) && del.mutate(pr.id)} className="grid h-9 w-9 place-items-center rounded-full text-rose/70 hover:bg-rose/10"><Trash2 size={14} /></button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      <ProviderModal key={modal.editing?.id ?? "new"} open={modal.open} editing={modal.editing} onClose={() => setModal({ open: false, editing: null })} />
    </Card>
  );
}

export default function SchedulePage() {
  const p = usePerson();
  const providers = useProviders(p.id);
  const list = providers.data ?? [];
  return (
    <div className="grid gap-5 xl:grid-cols-[1.35fr_1fr]">
      <div className="space-y-5">
        <Appointments providers={list} />
        <VaccineCard />
      </div>
      <div>
        <CareTeam providers={list} loading={providers.isLoading} />
      </div>
    </div>
  );
}
