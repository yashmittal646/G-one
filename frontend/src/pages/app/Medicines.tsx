import { differenceInCalendarDays, parseISO } from "date-fns";
import { AnimatePresence, motion } from "motion/react";
import { AlertTriangle, CalendarPlus, ChevronDown, FileText, Pencil, Pill, Plus, Square, Trash2, X } from "lucide-react";
import { useState } from "react";
import { useFieldArray, useForm } from "react-hook-form";
import { toast } from "sonner";
import { ApiError } from "../../api/client";
import {
  type Medication,
  type PrescriptionDraft,
  useAddPrescription,
  useAdherence,
  useAllergyCheck,
  useDeleteMedication,
  useDeletePrescription,
  useMedications,
  usePrescriptions,
  useSaveMedication,
  useScheduleFromPrescription,
  useStopMedication,
} from "../../api/queries";
import { Badge, Button, Card, cx, EmptyState, Field, Input, Modal, Skeleton } from "../../components/app/ui";
import { firstName, isoToday, shortDate, slotLabel } from "../../lib/format";
import { useDebounced } from "../../lib/useDebounced";
import { canEdit, TodaysDoses, usePerson } from "./Person";
import { ask } from "../../components/app/ask";

// ---------------------------------------------------------------- shared bits

function AllergyWarning({ profileId, name }: { profileId: string; name: string }) {
  const debounced = useDebounced(name, 450);
  const check = useAllergyCheck(profileId, debounced);
  const warnings = check.data?.warnings ?? [];
  return (
    <AnimatePresence>
      {warnings.length > 0 && (
        <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden">
          <div role="alert" className="mt-2 flex gap-2.5 rounded-2xl border border-rose/30 bg-rose/10 px-3.5 py-3 text-[13px] text-rose">
            <AlertTriangle size={16} className="mt-0.5 shrink-0" />
            <div>{warnings.map((w) => <p key={w}>{w}</p>)}</div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

const SLOTS = [
  ["08:00", "Morning", "🌅"],
  ["14:00", "Afternoon", "☀️"],
  ["18:00", "Evening", "🌇"],
  ["21:00", "Night", "🌙"],
] as const;

function daysLeft(m: Medication) {
  if (!m.end_on) return null;
  return differenceInCalendarDays(parseISO(m.end_on), new Date()) + 1;
}

// ---------------------------------------------------------------- Medicine modal

type MedForm = { name: string; dose: string; start_on: string; end_on: string; instructions: string };

function MedicationModal({ open, onClose, editing }: { open: boolean; onClose: () => void; editing: Medication | null }) {
  const p = usePerson();
  const save = useSaveMedication(p.id);
  const [times, setTimes] = useState<string[]>(editing?.times ?? ["08:00"]);
  const [custom, setCustom] = useState("");
  const [error, setError] = useState<string | null>(null);
  const { register, handleSubmit, watch, formState, setValue } = useForm<MedForm>({
    values: {
      name: editing?.name ?? "",
      dose: editing?.dose ?? "",
      start_on: editing?.start_on ?? isoToday(),
      end_on: editing?.end_on ?? "",
      instructions: editing?.instructions ?? "",
    },
  });
  const name = watch("name");
  const asNeeded = times.length === 0;
  const toggle = (t: string) => setTimes((cur) => (cur.includes(t) ? cur.filter((x) => x !== t) : [...cur, t].sort()));

  const onSubmit = handleSubmit(async (f) => {
    setError(null);
    if (f.end_on && f.end_on < f.start_on) return setError("The end date is before the start date.");
    try {
      await save.mutateAsync({
        medicationId: editing?.id,
        body: {
          name: f.name.trim(),
          dose: f.dose.trim() || null,
          times,
          start_on: f.start_on,
          end_on: f.end_on || null,
          instructions: f.instructions.trim() || null,
          prescription_id: editing?.prescription_id ?? null,
        },
      });
      toast.success(editing ? "Medicine updated" : `${f.name} added to ${firstName(p.display_name)}'s medicines`);
      onClose();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : String(e));
    }
  });

  return (
    <Modal open={open} onClose={onClose} title={editing ? "Edit medicine" : "Add a medicine"}>
      <form onSubmit={onSubmit} className="space-y-5" noValidate>
        <div>
          <Field label="Medicine" htmlFor="med-name" error={formState.errors.name?.message}>
            <Input id="med-name" placeholder="e.g. Iron syrup, Dolo 650" invalid={!!formState.errors.name} {...register("name", { required: "Name the medicine" })} />
          </Field>
          <AllergyWarning profileId={p.id} name={name} />
        </div>
        <Field label="Dose" htmlFor="med-dose" hint="e.g. 5 ml, 1 tablet, 250 mg">
          <Input id="med-dose" {...register("dose")} />
        </Field>
        <Field label="When">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {SLOTS.map(([t, label, emoji]) => (
              <button
                type="button"
                key={t}
                onClick={() => toggle(t)}
                aria-pressed={times.includes(t)}
                className={cx(
                  "rounded-2xl border px-3 py-2.5 text-left text-[13px] transition-all",
                  times.includes(t) ? "border-violet/60 bg-violet/15" : "hairline bg-white/[0.03] hover:bg-white/[0.06]",
                )}
              >
                <div>{emoji} {label}</div>
                <div className="text-[11.5px] text-white/45">{slotLabel(t)}</div>
              </button>
            ))}
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            {times.filter((t) => !SLOTS.some(([s]) => s === t)).map((t) => (
              <Badge key={t} tone="violet">
                {slotLabel(t)}
                <button type="button" aria-label={`Remove ${t}`} onClick={() => toggle(t)}><X size={11} /></button>
              </Badge>
            ))}
            <input type="time" value={custom} onChange={(e) => setCustom(e.target.value)} className="h-9 rounded-xl border hairline bg-white/[0.04] px-2 text-[13px] [color-scheme:dark]" aria-label="Custom time" />
            <Button type="button" size="sm" variant="secondary" disabled={!custom} onClick={() => { if (!times.includes(custom)) toggle(custom); setCustom(""); }}>Add time</Button>
            <button type="button" onClick={() => setTimes(asNeeded ? ["08:00"] : [])} className={cx("ml-auto rounded-full px-3 py-1.5 text-[12.5px]", asNeeded ? "bg-apricot/20 text-apricot" : "text-white/50 hover:text-white")}>
              {asNeeded ? "✓ Only when needed (SOS)" : "Only when needed (SOS)"}
            </button>
          </div>
        </Field>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Start" htmlFor="med-start">
            <Input id="med-start" type="date" {...register("start_on", { required: true })} />
          </Field>
          <Field label="Until" htmlFor="med-end" hint="Leave empty if ongoing">
            <Input id="med-end" type="date" {...register("end_on")} />
          </Field>
        </div>
        <Field label="Instructions" htmlFor="med-ins">
          <Input id="med-ins" placeholder="After food" {...register("instructions")} />
          <div className="mt-2 flex flex-wrap gap-1.5">
            {["After food", "Before food", "With water", "At bedtime", "Shake well"].map((s) => (
              <button type="button" key={s} onClick={() => setValue("instructions", s)} className="rounded-full bg-white/[0.05] px-2.5 py-1 text-[12px] text-white/60 hover:bg-white/10 hover:text-white">
                {s}
              </button>
            ))}
          </div>
        </Field>
        {error && <p role="alert" className="rounded-2xl bg-rose/10 px-4 py-3 text-[13.5px] text-rose">{error}</p>}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
          <Button type="submit" loading={save.isPending}>{editing ? "Save" : "Add medicine"}</Button>
        </div>
      </form>
    </Modal>
  );
}

// ---------------------------------------------------------------- Prescription modal (also used for AI-read prescriptions)

type RxForm = {
  prescribed_on: string;
  doctor_name: string;
  diagnosis: string;
  medications: { name: string; dose: string; frequency: string; days: string }[];
  schedule: boolean;
};

export function PrescriptionModal({ open, onClose, draft }: { open: boolean; onClose: () => void; draft?: PrescriptionDraft | null }) {
  const p = usePerson();
  const add = useAddPrescription(p.id);
  const [error, setError] = useState<string | null>(null);
  const { register, handleSubmit, control, formState } = useForm<RxForm>({
    values: {
      prescribed_on: draft?.prescribed_on ?? isoToday(),
      doctor_name: draft?.doctor_name ?? "",
      diagnosis: draft?.diagnosis ?? "",
      medications: draft?.medications.length
        ? draft.medications.map((m) => ({ name: m.name, dose: m.dose ?? "", frequency: m.frequency ?? "", days: m.days?.toString() ?? "" }))
        : [{ name: "", dose: "", frequency: "", days: "" }],
      schedule: true,
    },
  });
  const meds = useFieldArray({ control, name: "medications" });

  const onSubmit = handleSubmit(async (f) => {
    setError(null);
    const medications = f.medications
      .filter((m) => m.name.trim())
      .map((m) => ({ name: m.name.trim(), dose: m.dose.trim() || null, frequency: m.frequency.trim() || null, days: m.days ? Number(m.days) : null }));
    try {
      const rx = await add.mutateAsync({
        body: { prescribed_on: f.prescribed_on, doctor_name: f.doctor_name.trim() || null, diagnosis: f.diagnosis.trim() || null, medications, document_id: draft?.document_id ?? null },
        schedule: f.schedule,
      });
      toast.success("Prescription saved", { description: f.schedule && medications.length ? "Daily doses are now on the checklist." : undefined });
      // Allergy conflicts must not be missed: keep them on screen until dismissed.
      rx.warnings?.forEach((w) => toast.warning(w, { duration: Infinity }));
      onClose();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : String(e));
    }
  });

  return (
    <Modal open={open} onClose={onClose} title={draft ? "Check what the AI read" : "Add a prescription"} wide>
      <form onSubmit={onSubmit} className="space-y-5" noValidate>
        {draft && (
          <p className="rounded-2xl bg-violet/10 px-4 py-3 text-[13.5px] text-violet">
            Read from the uploaded prescription. Please check every medicine and dose before saving, especially handwriting.
          </p>
        )}
        <div className="grid gap-5 sm:grid-cols-3">
          <Field label="Date" htmlFor="rx-date">
            <Input id="rx-date" type="date" max={isoToday()} {...register("prescribed_on", { required: true })} />
          </Field>
          <Field label="Doctor" htmlFor="rx-doc">
            <Input id="rx-doc" placeholder="Dr. Kulkarni" {...register("doctor_name")} />
          </Field>
          <Field label="For (diagnosis)" htmlFor="rx-dx">
            <Input id="rx-dx" placeholder="Throat infection" {...register("diagnosis")} />
          </Field>
        </div>

        <div>
          <div className="mb-2 flex items-center justify-between">
            <span className="text-[13px] font-medium text-white/70">Medicines</span>
            <span className="text-[12px] text-white/40">Frequency like 1-0-1, BD, TDS, HS or SOS</span>
          </div>
          <div className="space-y-2">
            {meds.fields.map((f, i) => (
              <motion.div key={f.id} layout initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="grid grid-cols-[1fr_auto] gap-2 rounded-2xl bg-white/[0.03] p-2 sm:grid-cols-[2fr_1fr_1fr_80px_auto]">
                <Input aria-label="Medicine name" placeholder="Medicine" className="h-11 max-sm:col-span-1" {...register(`medications.${i}.name`)} />
                <button type="button" aria-label="Remove medicine" onClick={() => meds.remove(i)} className="grid h-11 w-11 place-items-center rounded-xl text-white/40 hover:bg-white/10 hover:text-white sm:order-last">
                  <X size={16} />
                </button>
                <Input aria-label="Dose" placeholder="Dose" className="h-11" {...register(`medications.${i}.dose`)} />
                <Input aria-label="Frequency" placeholder="1-0-1" className="h-11" {...register(`medications.${i}.frequency`)} />
                <Input aria-label="Days" placeholder="Days" type="number" min={1} className="h-11" {...register(`medications.${i}.days`)} />
              </motion.div>
            ))}
          </div>
          <Button type="button" variant="ghost" size="sm" className="mt-2" icon={<Plus size={14} />} onClick={() => meds.append({ name: "", dose: "", frequency: "", days: "" })}>
            Add medicine
          </Button>
        </div>

        <label className="flex cursor-pointer items-start gap-3 rounded-2xl border hairline bg-white/[0.03] p-4">
          <input type="checkbox" className="mt-0.5 h-4.5 w-4.5 accent-violet" {...register("schedule")} />
          <span className="text-[14px] leading-snug">
            <span className="font-medium">Add to the daily dose checklist</span>
            <span className="block text-white/50">We'll turn the frequency into dose times and remind you each day.</span>
          </span>
        </label>
        {formState.errors.prescribed_on && <p className="text-[13px] text-rose">Pick a date</p>}
        {error && <p role="alert" className="rounded-2xl bg-rose/10 px-4 py-3 text-[13.5px] text-rose">{error}</p>}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
          <Button type="submit" loading={add.isPending}>Save prescription</Button>
        </div>
      </form>
    </Modal>
  );
}

// ---------------------------------------------------------------- Page

function MedCard({ m, editable, onEdit }: { m: Medication; editable: boolean; onEdit: () => void }) {
  const p = usePerson();
  const stop = useStopMedication(p.id);
  const left = daysLeft(m);
  return (
    <motion.div layout initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, scale: 0.97 }}>
      <Card className="group h-full p-4">
        <div className="flex items-start gap-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-violet/15 text-violet"><Pill size={18} /></span>
          <div className="min-w-0 flex-1">
            <div className="font-medium">{m.name} {m.dose && <span className="text-white/45">· {m.dose}</span>}</div>
            <div className="mt-1.5 flex flex-wrap gap-1">
              {m.times.length ? m.times.map((t) => <Badge key={t}>{slotLabel(t)}</Badge>) : <Badge tone="apricot">as needed</Badge>}
            </div>
            <div className="mt-2 text-[12.5px] text-white/45">
              {m.instructions && <>{m.instructions} · </>}
              {left === null ? "ongoing" : left <= 0 ? "ends today" : `${left} day${left === 1 ? "" : "s"} left`}
              {m.prescription_id && " · from prescription"}
            </div>
          </div>
          {editable && (
            <div className="flex gap-0.5 opacity-60 transition-opacity group-hover:opacity-100">
              <button aria-label={`Edit ${m.name}`} onClick={onEdit} className="grid h-8 w-8 place-items-center rounded-full hover:bg-white/10"><Pencil size={14} /></button>
              <button
                aria-label={`Stop ${m.name}`}
                title="Stop this medicine"
                onClick={async () => (await ask(`Stop ${m.name}? It moves to past medicines.`)) && stop.mutate(m.id, { onSuccess: () => toast(`${m.name} stopped`) })}
                className="grid h-8 w-8 place-items-center rounded-full text-apricot hover:bg-apricot/10"
              >
                <Square size={13} />
              </button>
            </div>
          )}
        </div>
      </Card>
    </motion.div>
  );
}

function Adherence({ id }: { id: string }) {
  const data = useAdherence(id);
  const rows = (data.data ?? []).filter((a) => a.scheduled > 0);
  if (data.isLoading) return <Skeleton className="h-24" />;
  if (!rows.length) return <p className="text-[14px] text-white/45">Adherence appears once doses have been due.</p>;
  return (
    <ul className="space-y-3.5">
      {rows.map((a) => {
        const pct = a.adherence_pct ?? 0;
        const tone = pct >= 80 ? "bg-teal" : pct >= 50 ? "bg-apricot" : "bg-rose";
        return (
          <li key={a.medication_id}>
            <div className="mb-1.5 flex justify-between text-[13px]">
              <span>{a.name}</span>
              <span className="tabular-nums text-white/55">{Math.round(pct)}% · {a.taken}/{a.scheduled}{a.missed > 0 && <span className="text-rose"> · {a.missed} missed</span>}</span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-white/[0.07]">
              <motion.div className={cx("h-full rounded-full", tone)} initial={{ width: 0 }} animate={{ width: `${pct}%` }} transition={{ duration: 1, ease: [0.16, 1, 0.3, 1] }} />
            </div>
          </li>
        );
      })}
    </ul>
  );
}

export default function MedicinesPage() {
  const p = usePerson();
  const meds = useMedications(p.id);
  const rxs = usePrescriptions(p.id);
  const schedule = useScheduleFromPrescription(p.id);
  const delRx = useDeletePrescription(p.id);
  const delMed = useDeleteMedication(p.id);
  const editable = canEdit(p);
  const [medModal, setMedModal] = useState<{ open: boolean; editing: Medication | null }>({ open: false, editing: null });
  const [rxOpen, setRxOpen] = useState(false);
  const [showPast, setShowPast] = useState(false);

  const all = meds.data ?? [];
  const active = all.filter((m) => m.active);
  const upcoming = all.filter((m) => !m.active && !m.stopped && m.start_on > isoToday());
  const past = all.filter((m) => !m.active && !upcoming.includes(m));
  const scheduledRx = new Set(all.map((m) => m.prescription_id).filter(Boolean));

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <p className="text-[15px] text-white/55">Medicines, dose times and prescriptions for {firstName(p.display_name)}.</p>
        {editable && (
          <div className="flex gap-2">
            <Button variant="secondary" icon={<FileText size={16} />} onClick={() => setRxOpen(true)}>Add prescription</Button>
            <Button icon={<Plus size={16} />} onClick={() => setMedModal({ open: true, editing: null })}>Add medicine</Button>
          </div>
        )}
      </div>

      <div className="grid gap-5 lg:grid-cols-[1.25fr_1fr]">
        <div className="space-y-5">
          <Card className="p-5 sm:p-6">
            <h2 className="mb-4 font-semibold">Today</h2>
            <TodaysDoses id={p.id} canWrite={editable} />
          </Card>

          <div>
            <h2 className="mb-3 font-semibold">Current medicines <span className="text-white/35">{active.length}</span></h2>
            {meds.isLoading ? (
              <Skeleton className="h-24" />
            ) : active.length === 0 ? (
              <EmptyState icon={<Pill size={22} />} title="No current medicines" body="Add one, or save a prescription and its doses appear here automatically." />
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                <AnimatePresence>{active.map((m) => <MedCard key={m.id} m={m} editable={editable} onEdit={() => setMedModal({ open: true, editing: m })} />)}</AnimatePresence>
              </div>
            )}
            {upcoming.length > 0 && (
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                {upcoming.map((m) => <MedCard key={m.id} m={m} editable={editable} onEdit={() => setMedModal({ open: true, editing: m })} />)}
              </div>
            )}
          </div>

          {past.length > 0 && (
            <div>
              <button onClick={() => setShowPast((s) => !s)} className="flex items-center gap-1.5 text-[14px] text-white/55 hover:text-white">
                <ChevronDown size={16} className={cx("transition-transform", showPast && "rotate-180")} /> Past medicines ({past.length})
              </button>
              <AnimatePresence>
                {showPast && (
                  <motion.ul initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="mt-3 space-y-2 overflow-hidden">
                    {past.map((m) => (
                      <li key={m.id} className="flex items-center gap-3 rounded-2xl bg-white/[0.03] px-4 py-2.5 text-[14px]">
                        <span className="flex-1">{m.name} {m.dose && <span className="text-white/40">· {m.dose}</span>}</span>
                        <span className="text-[12.5px] text-white/40">{shortDate(m.start_on)}{m.end_on && ` → ${shortDate(m.end_on)}`}</span>
                        {editable && (
                          <button aria-label={`Delete ${m.name}`} onClick={async () => (await ask(`Delete ${m.name} and its dose history?`)) && delMed.mutate(m.id)} className="text-rose/70 hover:text-rose">
                            <Trash2 size={14} />
                          </button>
                        )}
                      </li>
                    ))}
                  </motion.ul>
                )}
              </AnimatePresence>
            </div>
          )}
        </div>

        <div className="space-y-5">
          <Card className="p-5 sm:p-6">
            <h2 className="mb-4 font-semibold">Last 30 days</h2>
            <Adherence id={p.id} />
          </Card>

          <Card className="p-5 sm:p-6">
            <h2 className="mb-4 font-semibold">Prescriptions</h2>
            {rxs.isLoading ? (
              <Skeleton className="h-24" />
            ) : !rxs.data?.length ? (
              <p className="text-[14px] text-white/45">No prescriptions yet. Upload a photo from Reports & labs and the AI will read it.</p>
            ) : (
              <ul className="space-y-3">
                {rxs.data.map((rx) => (
                  <li key={rx.id} className="rounded-2xl bg-white/[0.03] p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-medium">{rx.diagnosis || "Prescription"}</div>
                        <div className="text-[12.5px] text-white/45">{shortDate(rx.prescribed_on)}{rx.doctor_name && ` · ${rx.doctor_name}`}</div>
                      </div>
                      {editable && (
                        <button aria-label="Delete prescription" onClick={async () => (await ask("Delete this prescription? Its medicines stay in the list.")) && delRx.mutate(rx.id)} className="text-white/35 hover:text-rose">
                          <Trash2 size={14} />
                        </button>
                      )}
                    </div>
                    {rx.medications?.length ? (
                      <ul className="mt-2.5 space-y-1 text-[13px] text-white/65">
                        {rx.medications.map((m, i) => (
                          <li key={i}>• {m.name}{m.dose && ` ${m.dose}`}{m.frequency && <span className="text-white/40"> · {m.frequency}</span>}{m.days && <span className="text-white/40"> · {m.days} days</span>}</li>
                        ))}
                      </ul>
                    ) : null}
                    {editable && !!rx.medications?.length && !scheduledRx.has(rx.id) && (
                      <Button size="sm" variant="secondary" className="mt-3" icon={<CalendarPlus size={14} />} loading={schedule.isPending && schedule.variables === rx.id}
                        onClick={() => schedule.mutate(rx.id, { onSuccess: () => toast.success("Added to the daily checklist") })}>
                        Create dose schedule
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>

      <MedicationModal key={medModal.editing?.id ?? "new"} open={medModal.open} editing={medModal.editing} onClose={() => setMedModal({ open: false, editing: null })} />
      <PrescriptionModal open={rxOpen} onClose={() => setRxOpen(false)} />
    </div>
  );
}
