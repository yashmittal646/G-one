import { motion } from "motion/react";
import { Activity, HeartPulse, Plus, Ruler, Sparkles, Thermometer, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import { CartesianGrid, Legend, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { toast } from "sonner";
import { ApiError } from "../../api/client";
import {
  type Vital,
  type VitalKind,
  useAddGrowth,
  useAddPuberty,
  useAddVital,
  useDeleteGrowth,
  useDeletePuberty,
  useDeleteSymptom,
  useDeleteVital,
  useGrowth,
  usePuberty,
  useSaveSymptom,
  useSymptoms,
  useVitals,
} from "../../api/queries3";
import { Badge, Button, Card, cx, EmptyState, Field, Input, Modal, Segmented, Select, Skeleton } from "../../components/app/ui";
import { firstName, isoToday, shortDate } from "../../lib/format";
import { canEdit, usePerson } from "./Person";

const EASE = [0.16, 1, 0.3, 1] as const;
const tooltipStyle = { background: "color-mix(in srgb, var(--color-ink-800) 96%, transparent)", border: "1px solid color-mix(in srgb, var(--color-white) 10%, transparent)", borderRadius: 14, color: "var(--color-white)" };
const axis = { stroke: "color-mix(in srgb, var(--color-white) 35%, transparent)", fontSize: 12, tickLine: false, axisLine: false } as const;

// ---------------------------------------------------------------- vitals

const VITALS: { kind: VitalKind; label: string; short: string; emoji: string; normal?: [number, number] }[] = [
  { kind: "blood_pressure", label: "Blood pressure", short: "BP", emoji: "🩸" },
  { kind: "heart_rate", label: "Pulse", short: "Pulse", emoji: "💓" },
  { kind: "temperature", label: "Temperature", short: "Temp", emoji: "🌡️", normal: [36.1, 37.5] },
  { kind: "spo2", label: "Oxygen (SpO₂)", short: "SpO₂", emoji: "🫁", normal: [95, 100] },
  { kind: "sugar_fasting", label: "Sugar (fasting)", short: "Sugar F", emoji: "🍬", normal: [70, 99] },
  { kind: "sugar_post_meal", label: "Sugar (after meal)", short: "Sugar PP", emoji: "🍛", normal: [70, 139] },
  { kind: "sugar_random", label: "Sugar (random)", short: "Sugar R", emoji: "🎲", normal: [70, 199] },
  { kind: "weight", label: "Weight", short: "Weight", emoji: "⚖️" },
];

const FLAG_TONE: Record<string, "rose" | "apricot" | "teal" | "violet"> = { urgent: "rose", high: "rose", elevated: "apricot", low: "violet" };
const cToF = (c: number) => +(c * 9 / 5 + 32).toFixed(1);

function fmt(v: Vital) {
  if (v.kind === "blood_pressure") return `${v.value}/${v.value2}`;
  if (v.kind === "temperature") return `${cToF(v.value)}°F`;
  return `${v.value}`;
}

function VitalModal({ open, onClose, initialKind }: { open: boolean; onClose: () => void; initialKind: VitalKind }) {
  const p = usePerson();
  const add = useAddVital(p.id);
  const [kind, setKind] = useState<VitalKind>(initialKind);
  const [v1, setV1] = useState("");
  const [v2, setV2] = useState("");
  const [tempUnit, setTempUnit] = useState<"F" | "C">("F");
  const [when, setWhen] = useState(() => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16));
  const [notes, setNotes] = useState("");
  const bp = kind === "blood_pressure";
  const valid = v1 !== "" && !Number.isNaN(+v1) && (!bp || (v2 !== "" && !Number.isNaN(+v2)));

  const submit = async () => {
    let value = +v1;
    if (kind === "temperature" && tempUnit === "F") value = +((value - 32) * 5 / 9).toFixed(2);
    try {
      const r = await add.mutateAsync({ kind, value, value2: bp ? +v2 : null, measured_at: new Date(when).toISOString(), notes: notes.trim() || null });
      const label = VITALS.find((x) => x.kind === kind)!.label;
      if (r.flag === "urgent") toast.error(`${label} needs urgent attention`, { description: "If unwell, call 112 or go to the nearest hospital.", duration: Infinity });
      else if (r.flag) toast.warning(`${label} is ${r.flag}`, { description: "Keep an eye on it and mention it to the doctor." });
      else toast.success(`${label} saved. In the normal range.`);
      onClose();
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : String(e));
    }
  };

  return (
    <Modal open={open} onClose={onClose} title="Log a reading">
      <div className="space-y-5">
        <Field label="What" htmlFor="vt-kind">
          <Select id="vt-kind" value={kind} onChange={(e) => setKind(e.target.value as VitalKind)}>
            {VITALS.map((x) => <option key={x.kind} value={x.kind}>{x.emoji} {x.label}</option>)}
          </Select>
        </Field>
        {bp ? (
          <div className="grid grid-cols-2 gap-4">
            <Field label="Systolic (top)" htmlFor="vt-1"><Input id="vt-1" inputMode="numeric" placeholder="120" value={v1} onChange={(e) => setV1(e.target.value)} /></Field>
            <Field label="Diastolic (bottom)" htmlFor="vt-2"><Input id="vt-2" inputMode="numeric" placeholder="80" value={v2} onChange={(e) => setV2(e.target.value)} /></Field>
          </div>
        ) : (
          <div className="grid grid-cols-[1fr_auto] items-end gap-3">
            <Field label="Reading" htmlFor="vt-1">
              <Input id="vt-1" inputMode="decimal" placeholder={kind === "temperature" ? (tempUnit === "F" ? "98.6" : "37.0") : ""} value={v1} onChange={(e) => setV1(e.target.value)} />
            </Field>
            {kind === "temperature" ? (
              <div className="w-32"><Segmented name="temp-unit" value={tempUnit} onChange={setTempUnit} options={[{ value: "F", label: "°F" }, { value: "C", label: "°C" }]} /></div>
            ) : (
              <span className="pb-3.5 text-[14px] text-white/45">{kind === "heart_rate" ? "bpm" : kind === "spo2" ? "%" : kind === "weight" ? "kg" : "mg/dL"}</span>
            )}
          </div>
        )}
        <Field label="When" htmlFor="vt-when"><Input id="vt-when" type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} /></Field>
        <Field label="Notes" htmlFor="vt-notes"><Input id="vt-notes" placeholder="After exercise, felt dizzy…" value={notes} onChange={(e) => setNotes(e.target.value)} /></Field>
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button disabled={!valid} loading={add.isPending} onClick={submit}>Save reading</Button>
        </div>
      </div>
    </Modal>
  );
}

function VitalsSection() {
  const p = usePerson();
  const editable = canEdit(p);
  const vitals = useVitals(p.id);
  const del = useDeleteVital(p.id);
  const [selected, setSelected] = useState<VitalKind>("blood_pressure");
  const [logging, setLogging] = useState(false);

  const byKind = useMemo(() => {
    const m = new Map<VitalKind, Vital[]>();
    for (const v of vitals.data ?? []) m.set(v.kind, [...(m.get(v.kind) ?? []), v]);
    return m;
  }, [vitals.data]);
  // Show kinds that have data first; for children, hide adult-only sugar tiles unless used.
  const tiles = VITALS.filter((x) => byKind.has(x.kind) || !x.kind.startsWith("sugar") || p.window === "adult");
  const series = byKind.get(selected) ?? [];
  const meta = VITALS.find((x) => x.kind === selected)!;
  const data = series.map((v) => ({
    t: new Date(v.measured_at).getTime(),
    value: selected === "temperature" ? cToF(v.value) : v.value,
    value2: v.value2,
    flag: v.flag,
  }));
  const latest = series.at(-1);

  return (
    <Card className="p-5 sm:p-6">
      <div className="mb-5 flex items-center justify-between">
        <h2 className="flex items-center gap-2 font-semibold"><HeartPulse size={17} className="text-rose" /> Vitals</h2>
        {editable && <Button size="sm" icon={<Plus size={14} />} onClick={() => setLogging(true)}>Log reading</Button>}
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {tiles.map((x) => {
          const last = byKind.get(x.kind)?.at(-1);
          return (
            <button key={x.kind} onClick={() => setSelected(x.kind)}
              className={cx("rounded-2xl border p-3 text-left transition-all", selected === x.kind ? "border-white/25 bg-white/[0.08]" : "hairline bg-white/[0.02] hover:bg-white/[0.05]")}>
              <div className="flex items-center justify-between text-[12px] text-white/50"><span>{x.emoji} {x.short}</span>{last?.flag && <Badge tone={FLAG_TONE[last.flag]}>{last.flag}</Badge>}</div>
              <div className="mt-1.5 text-[19px] font-semibold tabular-nums">{last ? fmt(last) : <span className="text-white/25">-</span>}</div>
              <div className="text-[11px] text-white/35">{last ? shortDate(last.measured_at.slice(0, 10)) : "no readings"}</div>
            </button>
          );
        })}
      </div>

      <div className="mt-6">
        {vitals.isLoading ? <Skeleton className="h-56" /> : series.length === 0 ? (
          <EmptyState icon={meta.emoji} title={`No ${meta.label.toLowerCase()} readings`} body="Log home readings to see the trend and get gentle flags."
            action={editable && <Button size="sm" variant="secondary" onClick={() => setLogging(true)}>Log one</Button>} />
        ) : (
          <motion.div key={selected} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, ease: EASE }}>
            <div className="mb-2 flex items-baseline gap-2">
              <span className="text-[13px] text-white/50">{meta.label}</span>
              {latest && <span className="text-[13px] text-white/40">· latest {fmt(latest)} {latest.kind === "temperature" ? `(${latest.value}°C)` : latest.unit}</span>}
            </div>
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={data} margin={{ top: 8, right: 12, bottom: 0, left: -14 }}>
                  <CartesianGrid stroke="color-mix(in srgb, var(--color-white) 6%, transparent)" vertical={false} />
                  <XAxis dataKey="t" type="number" scale="time" domain={["dataMin", "dataMax"]} padding={{ left: 16, right: 16 }} {...axis}
                    tickFormatter={(t) => new Date(t).toLocaleDateString("en-IN", { day: "numeric", month: "short" })} />
                  <YAxis domain={["auto", "auto"]} {...axis} />
                  <Tooltip contentStyle={tooltipStyle} labelFormatter={(t) => new Date(Number(t)).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })} />
                  {selected === "blood_pressure" ? (
                    <>
                      <ReferenceLine y={120} stroke="var(--color-teal)" strokeDasharray="4 4" strokeOpacity={0.5} />
                      <ReferenceLine y={80} stroke="var(--color-teal)" strokeDasharray="4 4" strokeOpacity={0.5} />
                      <Line dataKey="value" name="Systolic" stroke="var(--color-rose)" strokeWidth={2.5} dot={{ r: 4 }} isAnimationActive={false} />
                      <Line dataKey="value2" name="Diastolic" stroke="var(--color-violet)" strokeWidth={2.5} dot={{ r: 4 }} isAnimationActive={false} />
                      <Legend wrapperStyle={{ fontSize: 12 }} />
                    </>
                  ) : (
                    <>
                      {meta.normal && <ReferenceLine y={selected === "temperature" ? cToF(meta.normal[1]) : meta.normal[1]} stroke="var(--color-teal)" strokeDasharray="4 4" strokeOpacity={0.5} />}
                      <Line dataKey="value" name={meta.label} stroke="var(--color-violet)" strokeWidth={2.5} isAnimationActive={false}
                        dot={(props) => {
                          const { cx: x, cy: y, payload, index } = props as { cx: number; cy: number; payload: (typeof data)[number]; index: number };
                          return <circle key={index} cx={x} cy={y} r={5} fill="var(--color-ink-900)" stroke={payload.flag ? "var(--color-rose)" : "var(--color-teal)"} strokeWidth={2.5} />;
                        }} />
                    </>
                  )}
                </LineChart>
              </ResponsiveContainer>
            </div>
            <ul className="mt-3 max-h-48 divide-y divide-white/[0.06] overflow-y-auto text-[13.5px]">
              {[...series].reverse().map((v) => (
                <li key={v.id} className="group flex items-center gap-3 py-2">
                  <span className="w-40 text-white/45">{new Date(v.measured_at).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}</span>
                  <span className="flex-1 font-medium tabular-nums">{fmt(v)} <span className="font-normal text-white/40">{v.kind === "temperature" ? `${v.value}°C` : v.unit}</span>{v.notes && <span className="ml-2 font-normal text-white/40">· {v.notes}</span>}</span>
                  {v.flag && <Badge tone={FLAG_TONE[v.flag]}>{v.flag}</Badge>}
                  {editable && <button aria-label="Delete reading" onClick={() => del.mutate(v.id)} className="text-white/30 opacity-0 hover:text-rose group-hover:opacity-100 focus-visible:opacity-100"><Trash2 size={14} /></button>}
                </li>
              ))}
            </ul>
          </motion.div>
        )}
      </div>
      <VitalModal key={selected + String(logging)} open={logging} initialKind={selected} onClose={() => setLogging(false)} />
    </Card>
  );
}

// ---------------------------------------------------------------- growth

function GrowthSection() {
  const p = usePerson();
  const editable = canEdit(p);
  const growth = useGrowth(p.id);
  const add = useAddGrowth(p.id);
  const del = useDeleteGrowth(p.id);
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ measured_on: isoToday(), height_cm: "", weight_kg: "", head: "" });
  const rows = growth.data ?? [];
  const latest = rows.at(-1);
  const data = rows.map((g) => ({ t: new Date(g.measured_on).getTime(), height: g.height_cm, weight: g.weight_kg }));
  const showHead = p.age < 3;

  const submit = async () => {
    const num = (s: string) => (s.trim() ? Number(s) : null);
    if (!f.height_cm && !f.weight_kg) return toast.error("Add a height or a weight");
    try {
      await add.mutateAsync({ measured_on: f.measured_on, height_cm: num(f.height_cm), weight_kg: num(f.weight_kg), head_circumference_cm: num(f.head) });
      toast.success("Measurement saved");
      setF({ measured_on: isoToday(), height_cm: "", weight_kg: "", head: "" });
      setOpen(false);
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : String(e));
    }
  };

  return (
    <Card className="p-5 sm:p-6">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="flex items-center gap-2 font-semibold"><Ruler size={17} className="text-teal" /> Growth</h2>
        {editable && <Button size="sm" variant="ghost" icon={<Plus size={14} />} onClick={() => setOpen(true)}>Measure</Button>}
      </div>
      {growth.isLoading ? <Skeleton className="h-48" /> : rows.length === 0 ? (
        <p className="text-[14px] text-white/45">Add height and weight from check-ups to see {firstName(p.display_name)} grow.</p>
      ) : (
        <>
          <div className="grid grid-cols-3 gap-2">
            {[["Height", latest?.height_cm, "cm"], ["Weight", latest?.weight_kg, "kg"], ["BMI", latest?.bmi, ""]].map(([label, value, unit]) => (
              <div key={label as string} className="rounded-2xl bg-white/[0.04] p-3">
                <div className="text-[12px] text-white/45">{label}</div>
                <div className="text-[19px] font-semibold tabular-nums">{value ?? "-"} <span className="text-[12px] font-normal text-white/40">{unit}</span></div>
              </div>
            ))}
          </div>
          {data.length > 1 && (
            <div className="mt-4 h-48">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={data} margin={{ top: 8, right: 0, bottom: 0, left: -14 }}>
                  <CartesianGrid stroke="color-mix(in srgb, var(--color-white) 6%, transparent)" vertical={false} />
                  <XAxis dataKey="t" type="number" scale="time" domain={["dataMin", "dataMax"]} {...axis} tickFormatter={(t) => new Date(t).toLocaleDateString("en-IN", { month: "short", year: "2-digit" })} />
                  <YAxis yAxisId="h" {...axis} domain={["auto", "auto"]} />
                  <YAxis yAxisId="w" orientation="right" {...axis} domain={["auto", "auto"]} />
                  <Tooltip contentStyle={tooltipStyle} labelFormatter={(t) => shortDate(new Date(Number(t)).toISOString().slice(0, 10))} />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Line yAxisId="h" dataKey="height" name="Height (cm)" stroke="var(--color-teal)" strokeWidth={2.5} dot={{ r: 3.5 }} connectNulls isAnimationActive={false} />
                  <Line yAxisId="w" dataKey="weight" name="Weight (kg)" stroke="var(--color-apricot)" strokeWidth={2.5} dot={{ r: 3.5 }} connectNulls isAnimationActive={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
          <ul className="mt-3 space-y-1 text-[13px]">
            {[...rows].reverse().slice(0, 5).map((g) => (
              <li key={g.id} className="group flex items-center gap-3 text-white/60">
                <span className="w-28 text-white/40">{shortDate(g.measured_on)}</span>
                <span className="flex-1">{[g.height_cm && `${g.height_cm} cm`, g.weight_kg && `${g.weight_kg} kg`, g.head_circumference_cm && `head ${g.head_circumference_cm} cm`].filter(Boolean).join(" · ")}</span>
                {editable && <button aria-label="Delete measurement" onClick={() => del.mutate(g.id)} className="opacity-0 hover:text-rose group-hover:opacity-100"><Trash2 size={13} /></button>}
              </li>
            ))}
          </ul>
          {p.window === "child" && <p className="mt-3 text-[12px] text-white/35">WHO percentile curves will appear here once the official WHO growth tables are added.</p>}
        </>
      )}
      <Modal open={open} onClose={() => setOpen(false)} title="Add a measurement">
        <div className="space-y-4">
          <Field label="Date" htmlFor="g-date"><Input id="g-date" type="date" max={isoToday()} value={f.measured_on} onChange={(e) => setF({ ...f, measured_on: e.target.value })} /></Field>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Height (cm)" htmlFor="g-h"><Input id="g-h" inputMode="decimal" value={f.height_cm} onChange={(e) => setF({ ...f, height_cm: e.target.value })} /></Field>
            <Field label="Weight (kg)" htmlFor="g-w"><Input id="g-w" inputMode="decimal" value={f.weight_kg} onChange={(e) => setF({ ...f, weight_kg: e.target.value })} /></Field>
          </div>
          {showHead && <Field label="Head circumference (cm)" htmlFor="g-hc"><Input id="g-hc" inputMode="decimal" value={f.head} onChange={(e) => setF({ ...f, head: e.target.value })} /></Field>}
          <div className="flex justify-end gap-2"><Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button><Button loading={add.isPending} onClick={submit}>Save</Button></div>
        </div>
      </Modal>
    </Card>
  );
}

// ---------------------------------------------------------------- puberty

const MILESTONES = [
  { value: "onset", label: "Puberty started", emoji: "🌱", hint: "First signs, e.g. breast buds or testicle growth" },
  { value: "growth_spurt", label: "Growth spurt", emoji: "📏", hint: "Growing fast" },
  { value: "first_period", label: "First period", emoji: "🌸", hint: "", sex: "female" },
  { value: "voice_change", label: "Voice changing", emoji: "🎙️", hint: "", sex: "male" },
  { value: "other", label: "Other change", emoji: "✨", hint: "" },
];

function PubertySection() {
  const p = usePerson();
  const editable = canEdit(p);
  const events = usePuberty(p.id);
  const add = useAddPuberty(p.id);
  const del = useDeletePuberty(p.id);
  const options = MILESTONES.filter((m) => !m.sex || m.sex === p.sex || p.sex === "other");
  const [f, setF] = useState({ milestone: "onset", occurred_on: isoToday(), notes: "" });
  const list = events.data ?? [];
  const hasOnset = list.some((e) => e.milestone === "onset");

  const submit = () =>
    add.mutate(
      { milestone: f.milestone, occurred_on: f.occurred_on, notes: f.notes.trim() || null },
      {
        onSuccess: () => {
          toast.success("Milestone saved", { description: f.milestone === "onset" ? `New puberty lessons unlock in ${firstName(p.display_name)}'s window.` : undefined });
          setF({ ...f, notes: "" });
        },
        onError: (e) => toast.error(e.message),
      },
    );

  return (
    <Card className="p-5 sm:p-6">
      <h2 className="mb-1 flex items-center gap-2 font-semibold"><Sparkles size={17} className="text-apricot" /> Growing up</h2>
      <p className="mb-4 text-[13px] text-white/45">
        {hasOnset ? "Puberty lessons are unlocked in the child window." : "Recording when puberty starts unlocks age-right lessons in the child window."}
      </p>
      {list.length > 0 && (
        <ol className="relative mb-5 space-y-3 border-l border-white/10 pl-5">
          {list.map((e) => {
            const m = MILESTONES.find((x) => x.value === e.milestone);
            return (
              <li key={e.id} className="group relative">
                <span className="absolute -left-[31px] top-0.5 grid h-5 w-5 place-items-center rounded-full bg-ink-900 text-[12px] ring-1 ring-white/15">{m?.emoji}</span>
                <div className="flex items-center gap-2">
                  <span className="font-medium">{m?.label ?? e.milestone}</span>
                  <span className="text-[12.5px] text-white/40">{shortDate(e.occurred_on)}</span>
                  {editable && <button aria-label="Delete milestone" onClick={() => del.mutate(e.id)} className="ml-auto text-white/30 opacity-0 hover:text-rose group-hover:opacity-100"><Trash2 size={13} /></button>}
                </div>
                {e.notes && <p className="text-[12.5px] text-white/50">{e.notes}</p>}
              </li>
            );
          })}
        </ol>
      )}
      {editable && (
        <div className="space-y-3 rounded-2xl bg-white/[0.03] p-3.5">
          <div className="grid gap-3 sm:grid-cols-[1.3fr_1fr]">
            <Select aria-label="Milestone" value={f.milestone} onChange={(e) => setF({ ...f, milestone: e.target.value })} className="h-11">
              {options.map((m) => <option key={m.value} value={m.value}>{m.emoji} {m.label}</option>)}
            </Select>
            <Input aria-label="Date" type="date" max={isoToday()} value={f.occurred_on} onChange={(e) => setF({ ...f, occurred_on: e.target.value })} className="h-11" />
          </div>
          <div className="flex gap-2">
            <Input aria-label="Notes" placeholder="Notes (optional)" value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} className="h-11" />
            <Button aria-label="Add milestone" onClick={submit} loading={add.isPending}>Add</Button>
          </div>
        </div>
      )}
    </Card>
  );
}

// ---------------------------------------------------------------- symptoms

const QUICK = ["Fever", "Cough", "Cold", "Headache", "Stomach ache", "Vomiting", "Loose motions", "Rash", "Tiredness", "Sore throat"];
const FACES = ["🙂", "😐", "😕", "😣", "😫"];

function SymptomsSection() {
  const p = usePerson();
  const editable = canEdit(p);
  const symptoms = useSymptoms(p.id);
  const save = useSaveSymptom(p.id);
  const del = useDeleteSymptom(p.id);
  const [f, setF] = useState({ symptom: "", severity: 2, started_on: isoToday(), notes: "" });
  const [adding, setAdding] = useState(false);
  const list = symptoms.data ?? [];
  const ongoing = list.filter((s) => !s.ended_on);
  const past = list.filter((s) => s.ended_on).slice(0, 6);

  const submit = () =>
    save.mutate(
      { body: { symptom: f.symptom.trim(), severity: f.severity, started_on: f.started_on, notes: f.notes.trim() || null } },
      { onSuccess: () => { toast.success("Symptom logged"); setAdding(false); setF({ symptom: "", severity: 2, started_on: isoToday(), notes: "" }); }, onError: (e) => toast.error(e.message) },
    );

  return (
    <Card className="p-5 sm:p-6">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="flex items-center gap-2 font-semibold"><Thermometer size={17} className="text-violet" /> Symptom diary</h2>
        {editable && !adding && <Button size="sm" variant="ghost" aria-label="Log a symptom" icon={<Plus size={14} />} onClick={() => setAdding(true)}>Log</Button>}
      </div>
      {adding && (
        <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} className="mb-4 space-y-3 overflow-hidden rounded-2xl bg-white/[0.03] p-3.5">
          <div className="flex flex-wrap gap-1.5">
            {QUICK.map((q) => (
              <button key={q} onClick={() => setF({ ...f, symptom: q })} className={cx("rounded-full px-2.5 py-1 text-[12.5px]", f.symptom === q ? "bg-white text-ink-950" : "bg-white/[0.06] text-white/65 hover:bg-white/10")}>{q}</button>
            ))}
          </div>
          <Input aria-label="Symptom" placeholder="Or type a symptom" value={f.symptom} onChange={(e) => setF({ ...f, symptom: e.target.value })} className="h-11" />
          <div>
            <div className="mb-1.5 text-[12.5px] text-white/50">How bad? {FACES[f.severity - 1]} {f.severity}/5</div>
            <div className="flex gap-1.5">
              {FACES.map((face, i) => (
                <button key={i} aria-label={`Severity ${i + 1}`} onClick={() => setF({ ...f, severity: i + 1 })}
                  className={cx("grid h-11 flex-1 place-items-center rounded-xl text-xl transition-all", f.severity === i + 1 ? "scale-105 bg-white/15 ring-2 ring-violet" : "bg-white/[0.04]")}>
                  {face}
                </button>
              ))}
            </div>
          </div>
          <div className="grid gap-2 sm:grid-cols-[180px_1fr]">
            <Input aria-label="Started" type="date" max={isoToday()} value={f.started_on} onChange={(e) => setF({ ...f, started_on: e.target.value })} className="h-11" />
            <Input aria-label="Notes" placeholder="Notes (optional)" value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} className="h-11" />
          </div>
          <div className="flex justify-end gap-2"><Button size="sm" variant="ghost" onClick={() => setAdding(false)}>Cancel</Button><Button size="sm" disabled={!f.symptom.trim()} loading={save.isPending} onClick={submit}>Save</Button></div>
        </motion.div>
      )}
      {symptoms.isLoading ? <Skeleton className="h-20" /> : list.length === 0 && !adding ? (
        <p className="text-[14px] text-white/45">Log symptoms as they happen. The doctor-visit brief uses them.</p>
      ) : (
        <>
          {ongoing.map((s) => (
            <div key={s.id} className="mb-2 flex items-center gap-3 rounded-2xl bg-white/[0.03] px-3.5 py-2.5">
              <span className="text-xl">{FACES[s.severity - 1]}</span>
              <div className="min-w-0 flex-1">
                <div className="font-medium">{s.symptom} <Badge tone="violet">ongoing</Badge></div>
                <div className="text-[12.5px] text-white/45">since {shortDate(s.started_on)}{s.notes && ` · ${s.notes}`}</div>
              </div>
              {editable && (
                <Button size="sm" variant="secondary" onClick={() => save.mutate({ symptomId: s.id, body: { symptom: s.symptom, severity: s.severity, started_on: s.started_on, ended_on: isoToday(), notes: s.notes } }, { onSuccess: () => toast.success("Glad they're better!") })}>
                  Better today
                </Button>
              )}
            </div>
          ))}
          {past.length > 0 && (
            <ul className="mt-3 space-y-1 text-[13px] text-white/55">
              {past.map((s) => (
                <li key={s.id} className="group flex items-center gap-2">
                  <span>{FACES[s.severity - 1]}</span><span className="flex-1">{s.symptom}</span>
                  <span className="text-white/35">{shortDate(s.started_on)} → {shortDate(s.ended_on!)}</span>
                  {editable && <button aria-label="Delete" onClick={() => del.mutate(s.id)} className="opacity-0 hover:text-rose group-hover:opacity-100"><Trash2 size={13} /></button>}
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </Card>
  );
}

export default function HealthPage() {
  const p = usePerson();
  const showPuberty = p.window === "child" && p.age >= 7;
  return (
    <div className="grid gap-5 xl:grid-cols-[1.4fr_1fr]">
      <div className="space-y-5">
        <VitalsSection />
        <SymptomsSection />
      </div>
      <div className="space-y-5">
        <GrowthSection />
        {showPuberty && <PubertySection />}
        {!showPuberty && p.window === "child" && (
          <Card className="flex items-center gap-3 p-5 text-[13.5px] text-white/50"><Activity size={16} /> Puberty milestones appear from age 7.</Card>
        )}
      </div>
    </div>
  );
}
