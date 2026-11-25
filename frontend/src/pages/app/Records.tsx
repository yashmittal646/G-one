import { AnimatePresence, motion } from "motion/react";
import { AlertTriangle, Bandage, Bone, ClipboardList, Dna, HeartPulse, type LucideIcon, Pencil, Plus, Thermometer, Trash2 } from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { ApiError, type Schemas } from "../../api/client";
import { type RecordKind, useDeleteRecord, useRecords, useSaveRecord } from "../../api/queries";
import { useAddFamilyHistory, useDeleteFamilyHistory, useFamilyConditions, useFamilyHistory } from "../../api/queries3";
import { Badge, Button, Card, cx, EmptyState, Field, Input, Modal, Select, Skeleton } from "../../components/app/ui";
import { firstName, isoToday, shortDate } from "../../lib/format";
import { canEdit, usePerson } from "./Person";
import { ask } from "../../components/app/ask";

type Rec = Schemas["RecordOut"];

const KINDS: { kind: RecordKind; label: string; Icon: LucideIcon; hint: string }[] = [
  { kind: "allergy", label: "Allergies", Icon: AlertTriangle, hint: "Medicines, foods, insects…" },
  { kind: "condition", label: "Long-term conditions", Icon: HeartPulse, hint: "Asthma, diabetes, thyroid…" },
  { kind: "illness", label: "Illnesses", Icon: Thermometer, hint: "Fevers, infections, chickenpox…" },
  { kind: "surgery", label: "Surgeries & procedures", Icon: Bandage, hint: "Operations, stitches…" },
  { kind: "injury", label: "Injuries", Icon: Bone, hint: "Fractures, sprains, burns…" },
];

type Form = { kind: RecordKind; title: string; started_on: string; ended_on: string; severity: string; notes: string };

function RecordModal({ open, onClose, editing, defaultKind }: { open: boolean; onClose: () => void; editing: Rec | null; defaultKind: RecordKind }) {
  const p = usePerson();
  const save = useSaveRecord(p.id);
  const [error, setError] = useState<string | null>(null);
  const { register, handleSubmit, formState, watch } = useForm<Form>({
    values: editing
      ? { kind: editing.kind, title: editing.title, started_on: editing.started_on ?? "", ended_on: editing.ended_on ?? "", severity: editing.severity ?? "", notes: editing.notes ?? "" }
      : { kind: defaultKind, title: "", started_on: "", ended_on: "", severity: "", notes: "" },
  });
  const kind = watch("kind");

  const onSubmit = handleSubmit(async (f) => {
    setError(null);
    if (f.started_on && f.ended_on && f.ended_on < f.started_on) return setError("The end date is before the start date.");
    try {
      await save.mutateAsync({
        recordId: editing?.id,
        body: { kind: f.kind, title: f.title.trim(), started_on: f.started_on || null, ended_on: f.ended_on || null, severity: f.severity || null, notes: f.notes.trim() || null },
      });
      toast.success(editing ? "Record updated" : "Record added");
      onClose();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : String(e));
    }
  });

  return (
    <Modal open={open} onClose={onClose} title={editing ? "Edit record" : `Add to ${firstName(p.display_name)}'s history`}>
      <form onSubmit={onSubmit} className="space-y-5" noValidate>
        <Field label="Type" htmlFor="r-kind">
          <Select id="r-kind" {...register("kind")}>
            {KINDS.map((k) => (
              <option key={k.kind} value={k.kind}>{k.label}</option>
            ))}
          </Select>
        </Field>
        <Field label={kind === "allergy" ? "Allergic to" : "What was it?"} htmlFor="r-title" error={formState.errors.title?.message} hint={KINDS.find((k) => k.kind === kind)?.hint}>
          <Input id="r-title" placeholder={kind === "allergy" ? "Penicillin" : "Chickenpox"} invalid={!!formState.errors.title} {...register("title", { required: "Give it a name" })} />
        </Field>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label={kind === "allergy" ? "Noticed on" : "Started"} htmlFor="r-start" hint="Optional">
            <Input id="r-start" type="date" max={isoToday()} {...register("started_on")} />
          </Field>
          {kind !== "allergy" && (
            <Field label="Ended / resolved" htmlFor="r-end" hint="Leave empty if ongoing">
              <Input id="r-end" type="date" max={isoToday()} {...register("ended_on")} />
            </Field>
          )}
        </div>
        <Field label="Severity" htmlFor="r-sev" hint="Optional">
          <Select id="r-sev" {...register("severity")}>
            <option value="">Not set</option>
            <option value="mild">Mild</option>
            <option value="moderate">Moderate</option>
            <option value="severe">Severe</option>
          </Select>
        </Field>
        <Field label="Notes" htmlFor="r-notes" hint="Reaction, treatment, hospital…">
          <textarea id="r-notes" rows={3} className="w-full rounded-2xl border hairline bg-white/[0.04] px-4 py-3 text-[15px] outline-none focus:border-violet/60" {...register("notes")} />
        </Field>
        {error && <p role="alert" className="rounded-2xl bg-rose/10 px-4 py-3 text-[13.5px] text-rose">{error}</p>}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
          <Button type="submit" loading={save.isPending}>{editing ? "Save" : "Add record"}</Button>
        </div>
      </form>
    </Modal>
  );
}

export default function RecordsPage() {
  const p = usePerson();
  const records = useRecords(p.id);
  const del = useDeleteRecord(p.id);
  const editable = canEdit(p);
  const [modal, setModal] = useState<{ open: boolean; editing: Rec | null; kind: RecordKind }>({ open: false, editing: null, kind: "illness" });

  const open = (kind: RecordKind, editing: Rec | null = null) => setModal({ open: true, editing, kind });

  if (records.isLoading) return <div className="space-y-4">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-28" />)}</div>;
  const all = records.data ?? [];

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <p className="text-[15px] text-white/55">Everything that's happened to {firstName(p.display_name)}'s health, in one place.</p>
        {editable && <Button icon={<Plus size={16} />} onClick={() => open("illness")}>Add record</Button>}
      </div>

      {all.length === 0 ? (
        <EmptyState
          icon={<ClipboardList size={22} />}
          title="No history yet"
          body="Start with allergies. They're shown on the emergency card and checked against every prescription."
          action={editable && <Button onClick={() => open("allergy")} icon={<Plus size={16} />}>Add an allergy</Button>}
        />
      ) : (
        <div className="grid gap-5 lg:grid-cols-2">
          {KINDS.map(({ kind, label, Icon }) => {
            const items = all.filter((r) => r.kind === kind);
            if (!items.length && kind !== "allergy") return null;
            return (
              <Card key={kind} className={cx("p-5", kind === "allergy" && "lg:col-span-2")}>
                <div className="mb-3 flex items-center justify-between">
                  <h2 className="flex items-center gap-2 font-semibold">
                    <Icon size={16} className="text-white/45" /> {label} <span className="text-white/35">{items.length}</span>
                  </h2>
                  {editable && (
                    <button onClick={() => open(kind)} aria-label={`Add ${label}`} className="grid h-8 w-8 place-items-center rounded-full text-white/50 hover:bg-white/10 hover:text-white">
                      <Plus size={16} />
                    </button>
                  )}
                </div>
                {items.length === 0 ? (
                  <p className="text-[14px] text-white/45">No known allergies recorded.</p>
                ) : (
                  <ul className={cx("gap-2", kind === "allergy" ? "grid sm:grid-cols-2 lg:grid-cols-3" : "space-y-2")}>
                    <AnimatePresence initial={false}>
                      {items.map((r) => {
                        const active = !r.ended_on;
                        return (
                          <motion.li
                            key={r.id}
                            layout
                            initial={{ opacity: 0, y: 6 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, scale: 0.96 }}
                            className="group flex items-start gap-3 rounded-2xl bg-white/[0.03] px-4 py-3"
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="font-medium">{r.title}</span>
                                {r.severity && <Badge tone={r.severity === "severe" ? "rose" : r.severity === "moderate" ? "apricot" : "neutral"}>{r.severity}</Badge>}
                                {kind !== "allergy" && (active ? <Badge tone="violet">ongoing</Badge> : <Badge>resolved</Badge>)}
                              </div>
                              <div className="mt-0.5 text-[12.5px] text-white/45">
                                {r.started_on ? shortDate(r.started_on) : "Date unknown"}
                                {r.ended_on && ` → ${shortDate(r.ended_on)}`}
                              </div>
                              {r.notes && <p className="mt-1.5 text-[13px] text-white/60">{r.notes}</p>}
                            </div>
                            {editable && (
                              <div className="flex gap-0.5 opacity-60 transition-opacity group-hover:opacity-100">
                                <button aria-label={`Edit ${r.title}`} onClick={() => open(r.kind, r)} className="grid h-8 w-8 place-items-center rounded-full hover:bg-white/10">
                                  <Pencil size={14} />
                                </button>
                                <button
                                  aria-label={`Delete ${r.title}`}
                                  onClick={async () => (await ask(`Delete "${r.title}"?`)) && del.mutate(r.id, { onSuccess: () => toast("Record deleted") })}
                                  className="grid h-8 w-8 place-items-center rounded-full text-rose/80 hover:bg-rose/10"
                                >
                                  <Trash2 size={14} />
                                </button>
                              </div>
                            )}
                          </motion.li>
                        );
                      })}
                    </AnimatePresence>
                  </ul>
                )}
              </Card>
            );
          })}
        </div>
      )}

      <FamilyHistory />

      <RecordModal open={modal.open} editing={modal.editing} defaultKind={modal.kind} onClose={() => setModal((m) => ({ ...m, open: false }))} />
    </div>
  );
}

// ---------------------------------------------------------------- family history

const CONDITION_LABEL: Record<string, string> = {
  diabetes: "Diabetes", heart_disease: "Heart disease", high_bp: "High blood pressure", high_cholesterol: "High cholesterol",
  stroke: "Stroke", breast_cancer: "Breast cancer", ovarian_cancer: "Ovarian cancer", colon_cancer: "Colon cancer",
  prostate_cancer: "Prostate cancer", thyroid: "Thyroid problems", osteoporosis: "Osteoporosis", asthma: "Asthma",
  allergies: "Allergies", kidney_disease: "Kidney disease", mental_health: "Mental health condition", glaucoma: "Glaucoma", other: "Other",
};
const RELATIONS = ["Mother", "Father", "Sister", "Brother", "Maternal grandmother", "Maternal grandfather", "Paternal grandmother", "Paternal grandfather", "Aunt", "Uncle"];

function FamilyHistory() {
  const p = usePerson();
  const editable = canEdit(p);
  const list = useFamilyHistory(p.id);
  const conditions = useFamilyConditions(p.id);
  const add = useAddFamilyHistory(p.id);
  const del = useDeleteFamilyHistory(p.id);
  const [f, setF] = useState({ relation: "Mother", condition: "diabetes", age: "" });

  const submit = () =>
    add.mutate(
      { relation: f.relation, condition: f.condition, age_at_diagnosis: f.age ? Number(f.age) : null },
      {
        onSuccess: () => {
          toast.success("Family history saved", { description: "Check-ups are re-checked: some screenings may now start earlier." });
          setF({ ...f, age: "" });
        },
        onError: (e) => toast.error(e.message),
      },
    );

  return (
    <Card className="mt-5 p-5 sm:p-6">
      <h2 className="flex items-center gap-2 font-semibold"><Dna size={16} className="text-white/45" /> Family history</h2>
      <p className="mt-1 text-[13.5px] text-white/50">Conditions in close family. Some move recommended screenings earlier, e.g. diabetes in a parent means sugar tests from 20.</p>
      {list.isLoading ? (
        <Skeleton className="mt-4 h-16" />
      ) : (
        <ul className="mt-4 flex flex-wrap gap-2">
          {(list.data ?? []).map((e) => (
            <li key={e.id} className="group flex items-center gap-2 rounded-full bg-white/[0.05] py-1.5 pl-3.5 pr-2 text-[13.5px]">
              <span className="text-white/55">{e.relation}</span>
              <span className="font-medium">{CONDITION_LABEL[e.condition] ?? e.condition}</span>
              {e.age_at_diagnosis && <span className="text-white/40">at {e.age_at_diagnosis}</span>}
              {editable && (
                <button aria-label={`Remove ${e.relation} ${e.condition}`} onClick={() => del.mutate(e.id)} className="grid h-6 w-6 place-items-center rounded-full text-white/35 hover:bg-white/10 hover:text-rose">
                  <Trash2 size={12} />
                </button>
              )}
            </li>
          ))}
          {!list.data?.length && <li className="text-[14px] text-white/40">Nothing added yet.</li>}
        </ul>
      )}
      {editable && (
        <div className="mt-4 grid gap-2 sm:grid-cols-[1fr_1.2fr_110px_auto]">
          <Select aria-label="Relative" value={f.relation} onChange={(e) => setF({ ...f, relation: e.target.value })} className="h-11">
            {RELATIONS.map((r) => <option key={r}>{r}</option>)}
          </Select>
          <Select aria-label="Condition" value={f.condition} onChange={(e) => setF({ ...f, condition: e.target.value })} className="h-11">
            {(conditions.data ?? Object.keys(CONDITION_LABEL)).map((c) => <option key={c} value={c}>{CONDITION_LABEL[c] ?? c}</option>)}
          </Select>
          <Input aria-label="Age at diagnosis" placeholder="Age" inputMode="numeric" value={f.age} onChange={(e) => setF({ ...f, age: e.target.value.replace(/\D/g, "") })} className="h-11" />
          <Button aria-label="Add family history" onClick={submit} loading={add.isPending} icon={<Plus size={15} />}>Add</Button>
        </div>
      )}
    </Card>
  );
}
