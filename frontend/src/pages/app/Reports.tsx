import { AnimatePresence, motion } from "motion/react";
import { Camera, Check, FileImage, FileText, LineChart, Plus, Sparkles, Trash2, Upload, X } from "lucide-react";
import { type ChangeEvent, type DragEvent, useEffect, useMemo, useRef, useState } from "react";
import { Area, CartesianGrid, ComposedChart, Line, ReferenceArea, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { toast } from "sonner";
import { ApiError, type Schemas, tokenStore } from "../../api/client";
import {
  type DocumentOut,
  type LabResult,
  type PrescriptionDraft,
  useConfirmLabs,
  useDeleteDocument,
  useDeleteLab,
  useDocumentBlob,
  useDocuments,
  useExtractDocument,
  useLabSeries,
  useLabTests,
  useSaveLab,
  useUnconfirmedLabs,
  useUploadDocument,
} from "../../api/queries";
import { Badge, Button, Card, cx, EmptyState, Field, Input, Modal, Segmented, Skeleton } from "../../components/app/ui";
import { firstName, isoToday, shortDate } from "../../lib/format";
import { PrescriptionModal } from "./Medicines";
import { canEdit, usePerson } from "./Person";
import { ask } from "../../components/app/ask";

const ACCEPT = "application/pdf,image/jpeg,image/png,image/webp";
const KIND_LABEL: Record<Schemas["DocumentKind"], string> = { report: "Lab report", prescription: "Prescription", scan: "Scan / X-ray", other: "Other" };

// ---------------------------------------------------------------- Upload + AI read

const READING_STEPS = ["Reading the page…", "Finding test names and values…", "Checking units and reference ranges…", "Almost there…"];

function ScanningOverlay() {
  const [step, setStep] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setStep((s) => Math.min(s + 1, READING_STEPS.length - 1)), 2600);
    return () => clearInterval(t);
  }, []);
  return (
    <div className="absolute inset-0 grid place-items-center overflow-hidden rounded-[20px] bg-ink-950/60 backdrop-blur-[2px]">
      <motion.div
        className="absolute inset-x-0 h-24 bg-gradient-to-b from-transparent via-teal/40 to-transparent"
        animate={{ top: ["-25%", "100%"] }}
        transition={{ duration: 1.8, repeat: Infinity, ease: "easeInOut" }}
      />
      <div className="relative flex items-center gap-2 rounded-full glass px-4 py-2 text-[13.5px]">
        <Sparkles size={15} className="animate-pulse text-teal" />
        <AnimatePresence mode="wait">
          <motion.span key={step} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }}>
            {READING_STEPS[step]}
          </motion.span>
        </AnimatePresence>
      </div>
    </div>
  );
}

function UploadPanel({ onDraft, compact }: { onDraft: (d: PrescriptionDraft) => void; compact: boolean }) {
  const p = usePerson();
  const upload = useUploadDocument(p.id);
  const extract = useExtractDocument(p.id);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [kind, setKind] = useState<Schemas["DocumentKind"]>("report");
  const [title, setTitle] = useState("");
  const [date, setDate] = useState(isoToday());
  const [dragging, setDragging] = useState(false);
  const browse = useRef<HTMLInputElement>(null);
  const camera = useRef<HTMLInputElement>(null);

  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  const pick = (f: File | undefined) => {
    if (!f) return;
    if (!ACCEPT.split(",").includes(f.type)) return toast.error("Please choose a PDF, JPG, PNG or WEBP file.");
    if (f.size > 15 * 1024 * 1024) return toast.error("That file is over 15 MB.");
    setFile(f);
    setPreview(f.type.startsWith("image/") ? URL.createObjectURL(f) : null);
    setTitle(f.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").slice(0, 60));
    if (/rx|prescription|presc/i.test(f.name)) setKind("prescription");
  };
  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setDragging(false);
    pick(e.dataTransfer.files[0]);
  };
  const reset = () => {
    setFile(null);
    setPreview(null);
    setTitle("");
    setKind("report");
  };

  const busy = upload.isPending || extract.isPending;
  const submit = async () => {
    if (!file) return;
    try {
      const doc = await upload.mutateAsync({ file, kind, title: title.trim() || KIND_LABEL[kind], document_date: date || undefined });
      if (kind !== "report" && kind !== "prescription") {
        toast.success("Document saved");
        return reset();
      }
      const result = await extract.mutateAsync(doc.id);
      if (result.kind === "report") {
        showWarnings(result.warnings);
        toast.success(result.results.length ? `Found ${result.results.length} values. Please check them below.` : "No numeric results found on this page.");
      } else {
        showWarnings(result.warnings);
        onDraft(result.draft);
      }
      reset();
    } catch (e) {
      const msg = e instanceof ApiError ? e.message : String(e);
      // Upload worked but the AI didn't: the file is still saved and can be read later.
      toast.error(upload.isSuccess ? "Saved, but the AI couldn't read it right now" : "Upload failed", { description: msg });
      if (upload.isSuccess) reset();
    }
  };

  // Once there's data, the empty drop zone shrinks to a slim bar so the graphs stay above the fold.
  const slim = compact && !file;

  return (
    <Card className={slim ? "p-3 sm:p-3.5" : "p-5 sm:p-6"}>
      {!slim && <h2 className="mb-4 flex items-center gap-2 font-semibold"><Upload size={17} className="text-teal" /> Add a report or prescription</h2>}
      <input ref={browse} type="file" accept={ACCEPT} className="hidden" onChange={(e) => pick(e.target.files?.[0])} />
      <input ref={camera} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => pick(e.target.files?.[0])} />

      <AnimatePresence mode="wait" initial={false}>
        {slim ? (
          <motion.div
            key="slim"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
            onDragLeave={() => setDragging(false)}
            onDrop={onDrop}
            className={cx("flex flex-wrap items-center gap-3 rounded-2xl border border-dashed px-3 py-2 transition-colors", dragging ? "border-teal bg-teal/[0.06]" : "border-white/12")}
          >
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-teal/10 text-teal"><Upload size={16} /></span>
            <span className="flex-1 text-[14px] text-white/60">
              <span className="sm:hidden">New report</span>
              <span className="hidden sm:inline">Drop a new lab report or prescription here. The AI reads it for you.</span>
            </span>
            <Button variant="secondary" size="sm" icon={<Upload size={14} />} onClick={() => browse.current?.click()}>
              <span className="hidden sm:inline">Choose file</span><span className="sm:hidden">File</span>
            </Button>
            <Button variant="secondary" size="sm" icon={<Camera size={14} />} onClick={() => camera.current?.click()}>Photo</Button>
          </motion.div>
        ) : !file ? (
          <motion.div
            key="drop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
            onDragLeave={() => setDragging(false)}
            onDrop={onDrop}
            className={cx(
              "flex flex-col items-center rounded-[20px] border-2 border-dashed px-6 py-10 text-center transition-colors",
              dragging ? "border-teal bg-teal/[0.06]" : "border-white/12",
            )}
          >
            <motion.div animate={{ y: dragging ? -6 : 0 }} className="grid h-14 w-14 place-items-center rounded-2xl bg-teal/10 text-teal">
              <FileImage size={26} />
            </motion.div>
            <p className="mt-4 font-medium">Drop a lab report or prescription here</p>
            <p className="mt-1 text-[13.5px] text-white/45">PDF or photo, up to 15 MB. The AI reads it on your laptop.</p>
            <div className="mt-5 flex flex-wrap justify-center gap-2">
              <Button variant="secondary" size="sm" icon={<Upload size={14} />} onClick={() => browse.current?.click()}>Choose file</Button>
              <Button variant="secondary" size="sm" icon={<Camera size={14} />} onClick={() => camera.current?.click()}>Take a photo</Button>
            </div>
          </motion.div>
        ) : (
          <motion.div key="form" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="grid gap-5 sm:grid-cols-[180px_1fr]">
            <div className="relative aspect-[3/4] overflow-hidden rounded-[20px] bg-white/[0.04]">
              {preview ? <img src={preview} alt="Preview" className="h-full w-full object-cover" /> : (
                <div className="grid h-full place-items-center text-white/40"><div className="text-center"><FileText size={40} className="mx-auto" /><div className="mt-2 text-[12px]">PDF</div></div></div>
              )}
              {extract.isPending && <ScanningOverlay />}
            </div>
            <div className="space-y-4">
              <Field label="What is it?">
                <Segmented name="doc-kind" value={kind} onChange={setKind}
                  options={[{ value: "report", label: "Lab report" }, { value: "prescription", label: "Prescription" }, { value: "scan", label: "Scan" }, { value: "other", label: "Other" }]} />
              </Field>
              <div className="grid gap-4 sm:grid-cols-[1.6fr_1fr]">
                <Field label="Title" htmlFor="doc-title"><Input id="doc-title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="CBC, September" /></Field>
                <Field label="Date" htmlFor="doc-date"><Input id="doc-date" type="date" max={isoToday()} value={date} onChange={(e) => setDate(e.target.value)} /></Field>
              </div>
              <p className="text-[12.5px] text-white/45">
                {kind === "report" ? "The AI will read every value. You'll check them before they're saved to graphs."
                  : kind === "prescription" ? "The AI will read the medicines. You'll check them before saving."
                  : "Saved to documents (no AI reading for this type)."}
              </p>
              <div className="flex gap-2">
                <Button onClick={submit} loading={busy} icon={kind === "report" || kind === "prescription" ? <Sparkles size={15} /> : <Upload size={15} />}>
                  {extract.isPending ? "Reading…" : upload.isPending ? "Uploading…" : kind === "report" || kind === "prescription" ? "Upload & read" : "Upload"}
                </Button>
                <Button variant="ghost" onClick={reset} disabled={busy}>Cancel</Button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </Card>
  );
}

/** Something about the document looks wrong: stays until dismissed, because the person must check the values. */
const showWarnings = (warnings: string[] = []) => warnings.forEach((w) => toast.warning("Please check carefully", { description: w, duration: Infinity, closeButton: true }));

// ---------------------------------------------------------------- Review AI-extracted values

type Row = { test_name: string; value: string; unit: string; ref_low: string; ref_high: string; taken_on: string };
const toRow = (l: LabResult): Row => ({
  test_name: l.test_name, value: String(l.value), unit: l.unit ?? "",
  ref_low: l.ref_low?.toString() ?? "", ref_high: l.ref_high?.toString() ?? "", taken_on: l.taken_on,
});
const num = (s: string) => (s.trim() === "" ? null : Number(s));

function ReviewPanel() {
  const p = usePerson();
  const pending = useUnconfirmedLabs(p.id);
  const save = useSaveLab(p.id);
  const confirmLabs = useConfirmLabs(p.id);
  const del = useDeleteLab(p.id);
  const [rows, setRows] = useState<Record<string, Row>>({});
  const [busy, setBusy] = useState(false);

  const labs = pending.data ?? [];
  useEffect(() => {
    setRows((cur) => Object.fromEntries(labs.map((l) => [l.id, cur[l.id] ?? toRow(l)])));
  }, [labs]);

  if (!labs.length) return null;
  const edited = (l: LabResult) => JSON.stringify(rows[l.id]) !== JSON.stringify(toRow(l));
  const invalid = labs.some((l) => rows[l.id] && (Number.isNaN(num(rows[l.id].value)) || !rows[l.id].test_name.trim()));

  const confirmAll = async () => {
    setBusy(true);
    try {
      for (const l of labs.filter(edited)) {
        const r = rows[l.id];
        await save.mutateAsync({ labId: l.id, body: { test_name: r.test_name.trim(), value: num(r.value)!, unit: r.unit || null, ref_low: num(r.ref_low), ref_high: num(r.ref_high), taken_on: r.taken_on } });
      }
      await confirmLabs.mutateAsync(labs.map((l) => l.id));
      toast.success(`${labs.length} values saved to ${firstName(p.display_name)}'s graphs`);
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const set = (id: string, k: keyof Row, v: string) => setRows((cur) => ({ ...cur, [id]: { ...cur[id], [k]: v } }));
  const cell = "h-10 rounded-xl border hairline bg-white/[0.04] px-3 text-[14px] outline-none focus:border-violet/60 [color-scheme:dark]";

  return (
    <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
      <Card className="relative overflow-hidden border-violet/30 p-5 sm:p-6">
        <div className="absolute -right-16 -top-16 h-48 w-48 rounded-full bg-violet/20 blur-3xl" />
        <div className="relative mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 font-semibold"><Sparkles size={17} className="text-violet" /> Check what the AI read <Badge tone="violet">{labs.length}</Badge></h2>
            <p className="mt-1 text-[13.5px] text-white/50">Compare with the report and fix anything wrong. Values only reach the graphs after you confirm.</p>
          </div>
          <Button onClick={confirmAll} loading={busy} disabled={invalid} icon={<Check size={16} />}>Looks right, save all</Button>
        </div>
        <div className="relative -mx-1 overflow-x-auto px-1">
          <table className="w-full min-w-[720px] border-separate border-spacing-y-1.5 text-left">
            <thead className="text-[12px] text-white/45">
              <tr><th className="font-normal">Test</th><th className="font-normal">Value</th><th className="font-normal">Unit</th><th className="font-normal">Normal range</th><th className="font-normal">Date</th><th /></tr>
            </thead>
            <tbody>
              {labs.map((l) => {
                const r = rows[l.id];
                if (!r) return null;
                const v = num(r.value), lo = num(r.ref_low), hi = num(r.ref_high);
                const flag = v === null || Number.isNaN(v) ? null : lo !== null && v < lo ? "low" : hi !== null && v > hi ? "high" : null;
                return (
                  <tr key={l.id}>
                    <td className="pr-2"><input aria-label="Test name" className={cx(cell, "w-full")} value={r.test_name} onChange={(e) => set(l.id, "test_name", e.target.value)} /></td>
                    <td className="pr-2">
                      <div className="flex items-center gap-1.5">
                        <input aria-label="Value" inputMode="decimal" className={cx(cell, "w-24 font-semibold tabular-nums", flag === "low" && "text-rose", flag === "high" && "text-apricot")} value={r.value} onChange={(e) => set(l.id, "value", e.target.value)} />
                        {flag && <span className={cx("text-[11px]", flag === "low" ? "text-rose" : "text-apricot")}>{flag === "low" ? "↓" : "↑"}</span>}
                      </div>
                    </td>
                    <td className="pr-2"><input aria-label="Unit" className={cx(cell, "w-24")} value={r.unit} onChange={(e) => set(l.id, "unit", e.target.value)} /></td>
                    <td className="pr-2">
                      <div className="flex items-center gap-1">
                        <input aria-label="Range low" inputMode="decimal" className={cx(cell, "w-20")} value={r.ref_low} onChange={(e) => set(l.id, "ref_low", e.target.value)} />
                        <span className="text-white/30">–</span>
                        <input aria-label="Range high" inputMode="decimal" className={cx(cell, "w-20")} value={r.ref_high} onChange={(e) => set(l.id, "ref_high", e.target.value)} />
                      </div>
                    </td>
                    <td className="pr-2"><input aria-label="Date" type="date" className={cx(cell, "w-40")} value={r.taken_on} onChange={(e) => set(l.id, "taken_on", e.target.value)} /></td>
                    <td>
                      <button aria-label={`Discard ${r.test_name}`} onClick={() => del.mutate(l.id)} className="grid h-10 w-10 place-items-center rounded-xl text-white/40 hover:bg-rose/10 hover:text-rose"><X size={16} /></button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>
    </motion.div>
  );
}

// ---------------------------------------------------------------- Graphs

function TrendChart({ test }: { test: string }) {
  const p = usePerson();
  const series = useLabSeries(p.id, test);
  const del = useDeleteLab(p.id);
  const s = series.data;
  const data = useMemo(() => (s?.points ?? []).map((pt) => ({ ...pt, t: new Date(pt.taken_on).getTime() })), [s]);
  if (series.isLoading || !s) return <Skeleton className="h-72" />;

  const values = data.map((d) => d.value);
  const lo = Math.min(...values, s.ref_low ?? Infinity), hi = Math.max(...values, s.ref_high ?? -Infinity);
  const pad = (hi - lo || Math.abs(hi) || 1) * 0.15;
  // Round the axis to a "nice" step (1, 2 or 5 x 10^n) so ticks read 8, 10, 12… not 8.71, 10.7…
  const raw = (hi - lo + 2 * pad) / 4;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 5, 10].map((m) => m * mag).find((s) => s >= raw)!;
  const domain: [number, number] = [Math.floor((lo - pad) / step) * step, Math.ceil((hi + pad) / step) * step];
  const ticks = Array.from({ length: Math.round((domain[1] - domain[0]) / step) + 1 }, (_, i) => +(domain[0] + i * step).toFixed(6));
  const latest = data.at(-1)!;
  const prev = data.at(-2);
  const color = (f: string | null | undefined) => (f === "low" ? "var(--color-rose)" : f === "high" ? "var(--color-apricot)" : "var(--color-teal)");

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="text-[13px] text-white/50">{test}</div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-[34px] font-semibold tabular-nums leading-none" style={{ color: color(latest.flag) }}>{latest.value}</span>
            <span className="text-white/45">{s.unit}</span>
            {prev && (
              <span className="text-[13px] text-white/50">
                {latest.value > prev.value ? "▲" : latest.value < prev.value ? "▼" : "■"} from {prev.value}
              </span>
            )}
          </div>
        </div>
        {s.ref_low !== null || s.ref_high !== null ? (
          <Badge tone="teal">Normal {s.ref_low ?? "–"}–{s.ref_high ?? "–"} {s.unit}</Badge>
        ) : null}
      </div>

      {/* Recharts' own line animation occasionally left the line undrawn, so animate the container instead. */}
      <motion.div className="mt-5 h-64" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}>
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={data} margin={{ top: 10, right: 12, bottom: 0, left: -12 }}>
            <defs>
              <linearGradient id="lab-fill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="var(--color-violet)" stopOpacity={0.35} />
                <stop offset="1" stopColor="var(--color-violet)" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid stroke="color-mix(in srgb, var(--color-white) 6%, transparent)" vertical={false} />
            {(s.ref_low !== null || s.ref_high !== null) && (
              <ReferenceArea y1={s.ref_low ?? domain[0]} y2={s.ref_high ?? domain[1]} fill="var(--color-teal)" fillOpacity={0.08} stroke="var(--color-teal)" strokeOpacity={0.25} strokeDasharray="4 4" />
            )}
            <XAxis dataKey="t" type="number" scale="time" domain={["dataMin", "dataMax"]} tickFormatter={(t) => new Date(t).toLocaleDateString("en-IN", { month: "short", year: "2-digit" })}
              stroke="color-mix(in srgb, var(--color-white) 35%, transparent)" fontSize={12} tickLine={false} axisLine={false} padding={{ left: 20, right: 20 }} />
            <YAxis domain={domain} ticks={ticks} stroke="color-mix(in srgb, var(--color-white) 35%, transparent)" fontSize={12} tickLine={false} axisLine={false} tickFormatter={(v) => String(+Number(v).toFixed(2))} />
            <Tooltip
              cursor={{ stroke: "color-mix(in srgb, var(--color-white) 20%, transparent)" }}
              contentStyle={{ background: "color-mix(in srgb, var(--color-ink-800) 96%, transparent)", border: "1px solid color-mix(in srgb, var(--color-white) 10%, transparent)", borderRadius: 14, color: "var(--color-white)" }}
              labelFormatter={(t) => shortDate(new Date(Number(t)).toISOString().slice(0, 10))}
              formatter={(v) => [`${v} ${s.unit ?? ""}`, test]}
            />
            <Area type="monotone" dataKey="value" stroke="none" fill="url(#lab-fill)" isAnimationActive={false} />
            <Line type="monotone" dataKey="value" stroke="var(--color-violet)" strokeWidth={2.5} isAnimationActive={false}
              dot={(props) => {
                const { cx: x, cy: y, payload, index } = props as { cx: number; cy: number; payload: (typeof data)[number]; index: number };
                return <circle key={index} cx={x} cy={y} r={5.5} fill="var(--color-ink-900)" stroke={color(payload.flag)} strokeWidth={2.5} />;
              }}
              activeDot={{ r: 7 }}
            />
          </ComposedChart>
        </ResponsiveContainer>
      </motion.div>

      <ul className="mt-4 divide-y divide-white/[0.06] text-[14px]">
        {[...data].reverse().map((d) => (
          <li key={d.id} className="group flex items-center gap-3 py-2">
            <span className="w-28 text-white/50">{shortDate(d.taken_on)}</span>
            <span className="flex-1 font-medium tabular-nums" style={{ color: color(d.flag) }}>{d.value} <span className="font-normal text-white/40">{s.unit}</span></span>
            {d.flag && <Badge tone={d.flag === "low" ? "rose" : "apricot"}>{d.flag}</Badge>}
            {canEdit(p) && (
              <button aria-label={`Delete ${test} on ${d.taken_on}`} onClick={async () => (await ask("Delete this result?")) && del.mutate(d.id)}
                className="text-white/30 opacity-0 transition-opacity hover:text-rose focus-visible:opacity-100 group-hover:opacity-100">
                <Trash2 size={14} />
              </button>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

type ManualForm = { test_name: string; value: string; unit: string; ref_low: string; ref_high: string; taken_on: string };

function AddResultModal({ open, onClose, tests }: { open: boolean; onClose: () => void; tests: string[] }) {
  const p = usePerson();
  const save = useSaveLab(p.id);
  const [f, setF] = useState<ManualForm>({ test_name: "", value: "", unit: "", ref_low: "", ref_high: "", taken_on: isoToday() });
  const set = (k: keyof ManualForm) => (e: ChangeEvent<HTMLInputElement>) => setF((c) => ({ ...c, [k]: e.target.value }));
  const valid = f.test_name.trim() && f.value.trim() && !Number.isNaN(Number(f.value));
  const submit = async () => {
    try {
      await save.mutateAsync({ body: { test_name: f.test_name.trim(), value: Number(f.value), unit: f.unit || null, ref_low: num(f.ref_low), ref_high: num(f.ref_high), taken_on: f.taken_on } });
      toast.success(`${f.test_name} added`);
      setF({ test_name: "", value: "", unit: "", ref_low: "", ref_high: "", taken_on: isoToday() });
      onClose();
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : String(e));
    }
  };
  return (
    <Modal open={open} onClose={onClose} title="Add a result by hand">
      <div className="space-y-4">
        <Field label="Test" htmlFor="lab-name">
          <Input id="lab-name" list="lab-tests" placeholder="Haemoglobin" value={f.test_name} onChange={set("test_name")} />
          <datalist id="lab-tests">{tests.map((t) => <option key={t} value={t} />)}</datalist>
        </Field>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Value" htmlFor="lab-v"><Input id="lab-v" inputMode="decimal" value={f.value} onChange={set("value")} /></Field>
          <Field label="Unit" htmlFor="lab-u"><Input id="lab-u" placeholder="g/dL" value={f.unit} onChange={set("unit")} /></Field>
          <Field label="Normal from" htmlFor="lab-lo"><Input id="lab-lo" inputMode="decimal" value={f.ref_low} onChange={set("ref_low")} /></Field>
          <Field label="Normal to" htmlFor="lab-hi"><Input id="lab-hi" inputMode="decimal" value={f.ref_high} onChange={set("ref_high")} /></Field>
        </div>
        <Field label="Date" htmlFor="lab-d"><Input id="lab-d" type="date" max={isoToday()} value={f.taken_on} onChange={set("taken_on")} /></Field>
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button onClick={submit} disabled={!valid} loading={save.isPending}>Add result</Button>
        </div>
      </div>
    </Modal>
  );
}

// ---------------------------------------------------------------- Documents

function DocCard({ d, editable, onDraft }: { d: DocumentOut; editable: boolean; onDraft: (draft: PrescriptionDraft) => void }) {
  const p = usePerson();
  const isImage = d.content_type.startsWith("image/");
  const blob = useDocumentBlob(p.id, d.id, isImage);
  const del = useDeleteDocument(p.id);
  const extract = useExtractDocument(p.id);
  const canRead = (d.kind === "report" || d.kind === "prescription") && d.extraction_status !== "done";

  const open = async () => {
    // Files need the auth header, so fetch as a blob and open that.
    const tab = window.open("", "_blank"); // open synchronously so pop-up blockers allow it
    const r = await fetch(`/api/profiles/${p.id}/documents/${d.id}/file`, { headers: { Authorization: `Bearer ${tokenStore.get()?.token}` } });
    if (!r.ok || !tab) {
      tab?.close();
      return toast.error("Couldn't open the file");
    }
    tab.location.href = URL.createObjectURL(await r.blob());
  };
  const read = () =>
    extract.mutate(d.id, {
      onSuccess: (res) => (showWarnings(res.warnings), res.kind === "prescription" ? onDraft(res.draft) : toast.success(`Found ${res.results.length} values. Please check them above.`)),
      onError: (e) => toast.error("The AI couldn't read it right now", { description: e.message }),
    });

  return (
    <motion.div layout initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }}>
      <Card className="group overflow-hidden">
        <button onClick={open} className="relative block aspect-[4/3] w-full overflow-hidden bg-white/[0.03]" aria-label={`Open ${d.title}`}>
          {isImage && blob.data ? (
            <img src={blob.data} alt="" className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105" />
          ) : (
            <div className="grid h-full place-items-center text-white/30"><FileText size={36} /></div>
          )}
          {extract.isPending && <ScanningOverlay />}
        </button>
        <div className="p-3.5">
          <div className="truncate text-[14px] font-medium">{d.title}</div>
          <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[12px] text-white/45">
            <Badge>{KIND_LABEL[d.kind]}</Badge>
            {d.document_date && shortDate(d.document_date)}
            {d.extraction_status === "done" && <Badge tone="teal">AI read ✓</Badge>}
            {d.extraction_status === "failed" && <Badge tone="rose">AI failed</Badge>}
          </div>
          {editable && (
            <div className="mt-3 flex items-center gap-2">
              {canRead && <Button size="sm" variant="secondary" icon={<Sparkles size={13} />} loading={extract.isPending} onClick={read}>Read with AI</Button>}
              <button aria-label={`Delete ${d.title}`} onClick={async () => (await ask(`Delete "${d.title}"? Values already confirmed stay in the graphs.`)) && del.mutate(d.id)} className="ml-auto text-white/35 hover:text-rose">
                <Trash2 size={15} />
              </button>
            </div>
          )}
        </div>
      </Card>
    </motion.div>
  );
}

// ---------------------------------------------------------------- Page

export default function ReportsPage() {
  const p = usePerson();
  const editable = canEdit(p);
  const tests = useLabTests(p.id);
  const docs = useDocuments(p.id);
  const [selected, setSelected] = useState<string | null>(null);
  const [draft, setDraft] = useState<PrescriptionDraft | null>(null);
  const [adding, setAdding] = useState(false);

  const names = tests.data ?? [];
  const active = selected && names.includes(selected) ? selected : names[0] ?? null;

  return (
    <div className="space-y-5">
      {editable && <UploadPanel onDraft={setDraft} compact={names.length > 0 || !!docs.data?.length} />}
      <ReviewPanel />

      <Card className="p-5 sm:p-6">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-semibold">Results over time</h2>
          {editable && <Button size="sm" variant="ghost" icon={<Plus size={14} />} onClick={() => setAdding(true)}>Add result by hand</Button>}
        </div>
        {tests.isLoading ? (
          <Skeleton className="h-72" />
        ) : names.length === 0 ? (
          <EmptyState icon={<LineChart size={22} />} title="No results yet" body={`Upload ${firstName(p.display_name)}'s lab report above. Each test gets its own graph with the normal range.`} />
        ) : (
          <>
            <div className="-mx-1 mb-6 flex gap-1.5 overflow-x-auto px-1 pb-1 [scrollbar-width:none]">
              {names.map((t) => (
                <button key={t} onClick={() => setSelected(t)}
                  className={cx("whitespace-nowrap rounded-full px-3.5 py-1.5 text-[13px] transition-colors", t === active ? "bg-white text-ink-950" : "bg-white/[0.05] text-white/65 hover:bg-white/10 hover:text-white")}>
                  {t}
                </button>
              ))}
            </div>
            {active && <TrendChart key={active} test={active} />}
          </>
        )}
      </Card>

      <div>
        <h2 className="mb-3 font-semibold">Documents <span className="text-white/35">{docs.data?.length ?? ""}</span></h2>
        {docs.isLoading ? (
          <Skeleton className="h-40" />
        ) : !docs.data?.length ? (
          <p className="text-[14px] text-white/45">Uploaded reports, prescriptions and scans appear here.</p>
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            <AnimatePresence>{docs.data.map((d) => <DocCard key={d.id} d={d} editable={editable} onDraft={setDraft} />)}</AnimatePresence>
          </div>
        )}
      </div>

      <PrescriptionModal open={!!draft} draft={draft} onClose={() => setDraft(null)} />
      <AddResultModal open={adding} onClose={() => setAdding(false)} tests={names} />
    </div>
  );
}
