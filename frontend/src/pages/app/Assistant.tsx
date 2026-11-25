import { format, isToday, isYesterday, parseISO } from "date-fns";
import { AnimatePresence, motion } from "motion/react";
import {
  ArrowUp,
  Check,
  ClipboardList,
  Copy,
  FileText,
  LifeBuoy,
  Lock,
  MessagesSquare,
  Pencil,
  Plus,
  Printer,
  RotateCcw,
  Sparkles,
  Square,
  Trash2,
} from "lucide-react";
import { type KeyboardEvent, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router";
import { toast } from "sonner";
import { ApiError, type Profile } from "../../api/client";
import { useAppointments } from "../../api/queries";
import {
  type ChatMessage,
  type Safety,
  streamReply,
  useAfterReply,
  useConversations,
  useDeleteConversation,
  useMessages,
  useRenameConversation,
  useStartConversation,
  useVisitBrief,
  type VisitBrief,
} from "../../api/queries4";
import { LogoMark, Wordmark } from "../../components/Logo";
import { Markdown } from "../../components/app/Markdown";
import { Button, cx, EmptyState, Field, Input, Modal, Skeleton } from "../../components/app/ui";
import { firstName } from "../../lib/format";
import { usePerson } from "./Person";

const EASE = [0.16, 1, 0.3, 1] as const;

function starters(p: Profile): string[] {
  const n = firstName(p.display_name);
  const he = p.sex === "male" ? "his" : p.sex === "female" ? "her" : "their";
  if (p.role === "self")
    return [
      "Explain my latest lab results in simple words",
      "Are any of my medicines a problem with my allergies?",
      "What check-ups should someone my age get?",
      "Help me prepare questions for my next doctor visit",
    ];
  if (p.age < 3)
    return [
      `Is ${n}'s vaccine schedule on track?`,
      `What milestones are normal at ${p.age === 0 ? "this age" : `${p.age} years`}?`,
      `${n} has a mild fever. When should I see a doctor?`,
      "How do I give medicine to a toddler who refuses it?",
    ];
  return [
    `Explain ${n}'s latest lab results`,
    `What should I ask at ${n}'s next check-up?`,
    `How much sleep does a ${p.age}-year-old need?`,
    p.age >= 8 ? `How do I talk to ${n} about puberty and ${he} changing body?` : `Is ${n}'s vaccine schedule on track?`,
  ];
}

const dayLabel = (iso: string) => {
  const d = parseISO(iso);
  return isToday(d) ? "Today" : isYesterday(d) ? "Yesterday" : format(d, "d MMM");
};

// ---------------------------------------------------------------- conversation list

function ConversationList({ p, active, onPick }: { p: Profile; active: string | null; onPick: (id: string | null) => void }) {
  const convs = useConversations(p.id);
  const rename = useRenameConversation(p.id);
  const remove = useDeleteConversation(p.id);
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState("");

  const save = (cid: string) => {
    const title = draft.trim();
    setEditing(null);
    if (title) rename.mutate({ cid, title });
  };

  return (
    <div>
      <Button variant="secondary" className="w-full" icon={<Plus size={16} />} onClick={() => onPick(null)}>New chat</Button>
      <div className="label mt-7 px-1">Recent</div>
      <div className="mt-2 space-y-0.5">
        {convs.isLoading && [0, 1, 2].map((i) => <Skeleton key={i} className="h-11" />)}
        {convs.data?.length === 0 && <p className="px-1 py-2 text-[13px] text-white/35">Your chats will appear here.</p>}
        {convs.data?.map((c) => (
          <div key={c.id} className={cx("group relative flex items-center rounded-xl transition-colors", active === c.id ? "bg-white/[0.07]" : "hover:bg-white/[0.035]")}>
            {editing === c.id ? (
              <input
                autoFocus
                value={draft}
                maxLength={120}
                onChange={(e) => setDraft(e.target.value)}
                onBlur={() => save(c.id)}
                onKeyDown={(e) => (e.key === "Enter" ? save(c.id) : e.key === "Escape" && setEditing(null))}
                aria-label="Chat name"
                className="m-1 h-9 w-full rounded-lg border border-white/20 bg-white/[0.05] px-2.5 text-[13.5px] outline-none"
              />
            ) : (
              <>
                <button onClick={() => onPick(c.id)} className="min-w-0 flex-1 px-3 py-2.5 text-left">
                  <div className={cx("truncate text-[13.5px]", active === c.id ? "text-white" : "text-white/70")}>{c.title || "New chat"}</div>
                  <div className="text-[11.5px] text-white/35">{dayLabel(c.created_at)}</div>
                </button>
                <div className="flex shrink-0 pr-1.5 opacity-100 transition-opacity lg:opacity-0 lg:group-hover:opacity-100 lg:group-focus-within:opacity-100">
                  <button aria-label={`Rename ${c.title || "chat"}`} onClick={() => { setDraft(c.title); setEditing(c.id); }}
                    className="grid h-7 w-7 place-items-center rounded-full text-white/40 hover:bg-white/10 hover:text-white">
                    <Pencil size={13} />
                  </button>
                  <button aria-label={`Delete ${c.title || "chat"}`}
                    onClick={() => remove.mutate(c.id, { onSuccess: () => { if (active === c.id) onPick(null); toast.success("Chat deleted"); } })}
                    className="grid h-7 w-7 place-items-center rounded-full text-white/40 hover:bg-white/10 hover:text-rose">
                    <Trash2 size={13} />
                  </button>
                </div>
              </>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- messages

function CopyButton({ text }: { text: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      aria-label="Copy answer"
      onClick={() => navigator.clipboard.writeText(text).then(() => { setDone(true); setTimeout(() => setDone(false), 1500); })}
      className="inline-flex items-center gap-1.5 rounded-full px-2 py-1 text-[12px] text-white/35 transition-colors hover:bg-white/[0.06] hover:text-white"
    >
      {done ? <Check size={12} /> : <Copy size={12} />} {done ? "Copied" : "Copy"}
    </button>
  );
}

function Bubble({ m, streaming }: { m: Pick<ChatMessage, "role" | "content">; streaming?: boolean }) {
  if (m.role === "user")
    return (
      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, ease: EASE }} className="flex justify-end">
        <div className="max-w-[85%] whitespace-pre-wrap rounded-[22px] rounded-br-md border hairline bg-white/[0.07] px-4 py-2.5 text-[15px] leading-relaxed">{m.content}</div>
      </motion.div>
    );
  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, ease: EASE }} className="flex gap-3.5">
      <LogoMark className="mt-0.5 h-7 w-7 shrink-0" />
      <div className="min-w-0 flex-1">
        {m.content ? (
          <Markdown text={m.content} />
        ) : (
          <div className="flex h-7 items-center gap-1" aria-label="Thinking">
            {[0, 1, 2].map((i) => (
              <motion.span key={i} className="h-1.5 w-1.5 rounded-full bg-white/50" animate={{ opacity: [0.25, 1, 0.25] }} transition={{ duration: 1.1, repeat: Infinity, delay: i * 0.18 }} />
            ))}
          </div>
        )}
        {streaming && m.content && <span className="ml-0.5 inline-block h-4 w-[2px] translate-y-0.5 animate-pulse bg-white/60" />}
        {!streaming && m.content && <div className="-ml-2 mt-2"><CopyButton text={m.content} /></div>}
      </div>
    </motion.div>
  );
}

function SafetyCard({ safety }: { safety: NonNullable<Safety> }) {
  return (
    <div className="ml-10 rounded-2xl border border-teal/25 bg-teal/[0.05] p-4 text-[14px] leading-relaxed text-white/75">
      <div className="mb-1 flex items-center gap-2 font-medium text-teal"><LifeBuoy size={15} /> You don't have to handle this alone</div>
      {safety.helplines}
    </div>
  );
}

// ---------------------------------------------------------------- chat panel

type Pending = { user: string; reply: string; failed?: string; stopped?: boolean };

function Chat({ p, cid, setCid }: { p: Profile; cid: string | null; setCid: (id: string | null) => void }) {
  const msgs = useMessages(cid);
  const start = useStartConversation(p.id);
  const afterReply = useAfterReply(p.id);
  const [text, setText] = useState("");
  const [pending, setPending] = useState<Pending | null>(null);
  const [safety, setSafety] = useState<Safety>(null);
  const abort = useRef<AbortController | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  const busy = !!pending && !pending.failed && !pending.stopped;

  // Switching chats clears the in-flight state - except when the switch is the chat we just created for this message.
  const created = useRef<string | null>(null);
  const current = useRef(cid);
  current.current = cid;
  useEffect(() => {
    if (cid && cid === created.current) return;
    abort.current?.abort();
    setPending(null);
    setSafety(null);
  }, [cid]);
  useEffect(() => () => abort.current?.abort(), []);

  // Stay pinned to the newest message while it streams.
  useLayoutEffect(() => {
    const el = scroller.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [msgs.data, pending]);

  // Auto-grow the composer up to ~8 lines.
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 200)}px`;
  }, [text]);

  async function send(message: string) {
    message = message.trim();
    if (!message || busy) return;
    setText("");
    setSafety(null);
    setPending({ user: message, reply: "" });
    let id = cid;
    try {
      if (!id) {
        id = (await start.mutateAsync()).id;
        created.current = id;
        setCid(id);
      }
      const ctrl = new AbortController();
      abort.current = ctrl;
      const s = await streamReply(id, message, (t) => setPending((cur) => cur && { ...cur, reply: cur.reply + t }), ctrl.signal);
      setSafety(s);
      await afterReply(id);
      setPending(null);
    } catch (e) {
      if ((e as Error).name === "AbortError") {
        if (current.current !== id) return; // aborted because they switched to another chat
        // Stopped: the server saves the partial answer once it notices the disconnect, so give it a moment.
        setPending((cur) => cur && { ...cur, stopped: true });
        await new Promise((r) => setTimeout(r, 800));
        if (id) await afterReply(id);
        setPending(null);
        return;
      }
      setPending((cur) => cur && { ...cur, failed: e instanceof ApiError ? e.message : String(e) });
    } finally {
      abort.current = null;
    }
  }

  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      send(text);
    }
  };

  const history = msgs.data ?? [];
  const empty = !cid || (history.length === 0 && !pending);
  const who = p.role === "self" ? "you" : firstName(p.display_name);

  return (
    <div className="flex h-[calc(100svh-15rem)] min-h-[520px] flex-col lg:h-[calc(100svh-19rem)]">
      <div ref={scroller} className="flex-1 overflow-y-auto overscroll-contain px-1 [scrollbar-width:thin]">
        {empty && !pending ? (
          <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.8, ease: EASE }} className="mx-auto flex h-full max-w-2xl flex-col justify-center py-10">
            <div className="label">AI assistant</div>
            <h2 className="mt-3 text-[clamp(1.9rem,4vw,2.8rem)] font-semibold leading-[1.05] tracking-[-0.04em]">
              Ask anything about <span className="font-serif font-normal italic text-gradient">{who}</span>.
            </h2>
            <p className="mt-4 max-w-lg text-[15px] leading-relaxed text-white/50">
              Answers use {p.role === "self" ? "your" : `${firstName(p.display_name)}'s`} records, medicines, allergies and results. It helps you understand and prepare, it doesn't replace a doctor.
            </p>
            <div className="mt-8 grid gap-2 sm:grid-cols-2">
              {starters(p).map((s, i) => (
                <motion.button
                  key={s}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.15 + i * 0.05, duration: 0.6, ease: EASE }}
                  onClick={() => send(s)}
                  className="rounded-2xl border hairline bg-white/[0.025] px-4 py-3.5 text-left text-[14px] text-white/70 transition-colors hover:border-white/20 hover:bg-white/[0.05] hover:text-white"
                >
                  {s}
                </motion.button>
              ))}
            </div>
          </motion.div>
        ) : (
          <div className="mx-auto max-w-2xl space-y-7 py-6">
            {msgs.isLoading && <Skeleton className="h-24" />}
            {history.map((m, i) => <Bubble key={i} m={m} />)}
            {pending && (
              <>
                <Bubble m={{ role: "user", content: pending.user }} />
                {pending.failed ? (
                  <div className="ml-10 flex flex-wrap items-center gap-3 rounded-2xl border border-rose/25 px-4 py-3 text-[14px] text-white/70">
                    <span className="flex-1">{pending.failed}</span>
                    <Button size="sm" variant="secondary" icon={<RotateCcw size={14} />} onClick={() => { const m = pending.user; setPending(null); send(m); }}>Try again</Button>
                  </div>
                ) : (
                  <Bubble m={{ role: "assistant", content: pending.reply }} streaming={!pending.stopped} />
                )}
              </>
            )}
            {safety && <SafetyCard safety={safety} />}
          </div>
        )}
      </div>

      <div className="mx-auto w-full max-w-2xl pt-3">
        <div className="flex items-end gap-2 rounded-[26px] border hairline bg-white/[0.045] p-2 pl-4 backdrop-blur-xl transition-colors focus-within:border-white/20">
          <textarea
            ref={box}
            rows={1}
            value={text}
            maxLength={4000}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={onKey}
            placeholder={`Ask about ${who}…`}
            aria-label="Message"
            className="max-h-[200px] flex-1 resize-none bg-transparent py-2 text-[15px] leading-relaxed text-white outline-none placeholder:text-white/30"
          />
          {busy ? (
            <button onClick={() => abort.current?.abort()} aria-label="Stop" className="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-white/20 text-white/80 hover:bg-white/10">
              <Square size={13} fill="currentColor" />
            </button>
          ) : (
            <button onClick={() => send(text)} disabled={!text.trim()} aria-label="Send"
              className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-white text-ink-950 transition-opacity disabled:opacity-25">
              <ArrowUp size={18} strokeWidth={2.4} />
            </button>
          )}
        </div>
        <p className="mt-2.5 text-center text-[11.5px] text-white/30">Can make mistakes and is not a doctor. In an emergency call 112.</p>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- visit brief

function briefText(p: Profile, reason: string, b: VisitBrief) {
  const list = (t: string, xs: string[]) => (xs.length ? `\n${t}\n${xs.map((x) => `- ${x}`).join("\n")}\n` : "");
  return `Visit brief: ${p.display_name}, ${p.age} years${reason ? ` · ${reason}` : ""}\n\n${b.summary}\n` +
    list("Relevant history", b.relevant_history) + list("Questions to ask", b.questions_to_ask) + list("Bring along", b.bring_along);
}

function BriefSection({ title, items, numbered }: { title: string; items: string[]; numbered?: boolean }) {
  if (!items.length) return null;
  return (
    <section>
      <div className="label print:text-black/60">{title}</div>
      <ul className="mt-2.5 space-y-1.5 text-[14.5px] leading-relaxed text-white/75 print:text-black">
        {items.map((x, i) => (
          <li key={i} className="flex gap-2.5">
            {numbered ? <span className="w-4 shrink-0 text-right tabular-nums text-white/40 print:text-black/50">{i + 1}.</span> : <span className="mt-[0.6em] h-1 w-1 shrink-0 rounded-full bg-white/40 print:bg-black/50" />}
            <span>{x}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function VisitBriefModal({ p, open, onClose }: { p: Profile; open: boolean; onClose: () => void }) {
  const appts = useAppointments(p.id);
  const brief = useVisitBrief(p.id);
  const [reason, setReason] = useState("");
  const [showFacts, setShowFacts] = useState(false);
  const ideas = [...new Set((appts.data ?? []).slice(0, 3).map((a) => a.title))];
  const b = brief.data;

  return (
    <Modal open={open} onClose={onClose} title="Doctor visit brief" wide>
      {!b ? (
        <div className="space-y-5">
          <p className="text-[14.5px] leading-relaxed text-white/55">
            A one-page summary for the doctor: relevant history, current medicines and allergies, recent results, and good questions to ask. Built only from what's in {p.role === "self" ? "your" : `${firstName(p.display_name)}'s`} record.
          </p>
          <Field label="What's the visit for?" htmlFor="vb-reason" hint="Optional. For example: persistent cough, annual check-up">
            <Input id="vb-reason" value={reason} maxLength={200} onChange={(e) => setReason(e.target.value)} placeholder="General consultation" onKeyDown={(e) => e.key === "Enter" && brief.mutate(reason)} />
          </Field>
          {ideas.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {ideas.map((t) => (
                <button key={t} onClick={() => setReason(t)} className={cx("rounded-full border px-3 py-1 text-[13px] transition-colors", reason === t ? "border-white/40 text-white" : "hairline text-white/55 hover:text-white")}>{t}</button>
              ))}
            </div>
          )}
          {brief.isError && <p role="alert" className="text-[13.5px] text-rose">{brief.error.message}</p>}
          <div className="flex justify-end">
            <Button loading={brief.isPending} icon={<Sparkles size={16} />} onClick={() => brief.mutate(reason)}>
              {brief.isPending ? "Writing the brief…" : "Create brief"}
            </Button>
          </div>
        </div>
      ) : (
        <div>
          <div className="print-area space-y-6">
            <header className="border-b hairline pb-5 print:border-black/20">
              <div className="label print:text-black/60">Visit brief · {format(new Date(), "d MMM yyyy")}</div>
              <h3 className="mt-2 text-[24px] font-semibold tracking-[-0.03em] print:text-black">
                {p.display_name}<span className="font-normal text-white/40 print:text-black/50"> · {p.age} {p.age === 1 ? "year" : "years"}{p.blood_group ? ` · ${p.blood_group}` : ""}</span>
              </h3>
              {reason && <p className="mt-1 text-[14px] text-white/50 print:text-black/60">For: {reason}</p>}
            </header>
            <p className="text-[15px] leading-relaxed text-white/85 print:text-black">{b.summary}</p>
            <BriefSection title="Relevant history" items={b.relevant_history} />
            <BriefSection title="Questions to ask" items={b.questions_to_ask} numbered />
            <BriefSection title="Bring along" items={b.bring_along} />
            <span className="hidden text-black print:block"><Wordmark mark="h-4 w-4" accent="#0f9d8a" className="text-[13px]" /></span>
            <p className="hidden text-[11px] text-black/50 print:block">Prepared with G-one from the family's home health record. Please verify with the original reports.</p>
          </div>

          <button onClick={() => setShowFacts((s) => !s)} className="mt-6 inline-flex items-center gap-1.5 text-[13px] text-white/40 hover:text-white">
            <FileText size={13} /> {showFacts ? "Hide" : "Show"} the record this was based on
          </button>
          <AnimatePresence>
            {showFacts && (
              <motion.pre initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }}
                className="mt-3 max-h-64 overflow-auto whitespace-pre-wrap rounded-2xl border hairline bg-white/[0.03] p-4 font-sans text-[12.5px] leading-relaxed text-white/55">
                {b.facts}
              </motion.pre>
            )}
          </AnimatePresence>

          <div className="mt-6 flex flex-wrap justify-end gap-2">
            <Button variant="ghost" icon={<RotateCcw size={15} />} onClick={() => brief.reset()}>Start over</Button>
            <Button variant="secondary" icon={<Copy size={15} />} onClick={() => navigator.clipboard.writeText(briefText(p, reason, b)).then(() => toast.success("Brief copied"))}>Copy</Button>
            <Button icon={<Printer size={15} />} onClick={() => window.print()}>Print</Button>
          </div>
        </div>
      )}
    </Modal>
  );
}

// ---------------------------------------------------------------- page

export default function AssistantPage() {
  const p = usePerson();
  const [params, setParams] = useSearchParams();
  const cid = params.get("c");
  const [briefOpen, setBriefOpen] = useState(false);
  const [listOpen, setListOpen] = useState(false);
  const convs = useConversations(p.id);

  const setCid = (id: string | null) => {
    setParams(id ? { c: id } : {}, { replace: true });
    setListOpen(false);
  };

  if (p.role === "grantee")
    return <EmptyState icon={<Lock size={22} />} title="The assistant is private" body="Shared access covers records, not the AI assistant. Only guardians and the person themselves can chat." />;

  const privacy = p.role === "self" ? "Only you can see these chats." : `Only you can see these chats. Other guardians have their own, and ${firstName(p.display_name)}'s own chats stay private to them.`;

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <p className="flex items-center gap-2 text-[13px] text-white/40"><Lock size={13} /> {privacy}</p>
        <div className="flex gap-2">
          <Button size="sm" variant="secondary" className="lg:hidden" icon={<MessagesSquare size={15} />} onClick={() => setListOpen((o) => !o)}>
            Chats{convs.data?.length ? ` · ${convs.data.length}` : ""}
          </Button>
          <Button size="sm" icon={<ClipboardList size={15} />} onClick={() => setBriefOpen(true)}>Visit brief</Button>
        </div>
      </div>

      <AnimatePresence>
        {listOpen && (
          <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="mb-5 overflow-hidden lg:hidden">
            <div className="accent-card rounded-[24px] p-4"><ConversationList p={p} active={cid} onPick={setCid} /></div>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="grid gap-6 lg:grid-cols-[250px_1fr]">
        <aside className="hidden lg:block">
          <ConversationList p={p} active={cid} onPick={setCid} />
        </aside>
        <div className="accent-card min-w-0 rounded-[28px] p-4 sm:p-6">
          <Chat key={p.id} p={p} cid={cid} setCid={setCid} />
        </div>
      </div>

      <VisitBriefModal key={p.id} p={p} open={briefOpen} onClose={() => setBriefOpen(false)} />
    </div>
  );
}
