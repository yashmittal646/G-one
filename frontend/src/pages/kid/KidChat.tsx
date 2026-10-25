import { AnimatePresence, motion } from "motion/react";
import { ArrowUp, History, Lock, Phone, Plus, RotateCcw, Square } from "lucide-react";
import { type KeyboardEvent, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router";
import { ApiError } from "../../api/client";
import { type ChatMessage, type Safety, streamReply, useAfterReply, useConversations, useMessages, useStartConversation } from "../../api/queries4";
import { Markdown } from "../../components/app/Markdown";
import { cx } from "../../components/app/ui";
import { SpeakButton, useGlossWrap } from "./Glossary";
import { useKid } from "./KidContext";

const EASE = [0.16, 1, 0.3, 1] as const;

function starters(age: number): string[] {
  if (age <= 7) return ["Why do I get a fever?", "What are germs?", "Why do I need to sleep?", "What is a safe touch?"];
  if (age <= 12) return ["Why do I get pimples?", "What is puberty?", "How can I feel less nervous?", "Why should I eat vegetables?"];
  return ["Is it normal to feel stressed all the time?", "How much sleep do I really need?", "What changes happen in puberty?", "How do I talk to my parents about something awkward?"];
}

type Pending = { user: string; reply: string; failed?: string; stopped?: boolean };

export default function KidChat() {
  const { p, mascot, teen } = useKid();
  const [params, setParams] = useSearchParams();
  const cid = params.get("c");
  const convs = useConversations(p.id);
  const msgs = useMessages(cid);
  const start = useStartConversation(p.id);
  const afterReply = useAfterReply(p.id);
  const wrap = useGlossWrap();
  const [text, setText] = useState("");
  const [pending, setPending] = useState<Pending | null>(null);
  const [safety, setSafety] = useState<Safety>(null);
  const [history, setHistory] = useState(false);
  const abort = useRef<AbortController | null>(null);
  const created = useRef<string | null>(null);
  const current = useRef(cid);
  current.current = cid;
  const end = useRef<HTMLDivElement>(null);
  const busy = !!pending && !pending.failed && !pending.stopped;

  useEffect(() => {
    if (cid && cid === created.current) return;
    abort.current?.abort();
    setPending(null);
    setSafety(null);
  }, [cid]);
  useEffect(() => () => abort.current?.abort(), []);
  useLayoutEffect(() => {
    end.current?.scrollIntoView({ block: "end" });
  }, [msgs.data, pending, safety]);

  const pick = (id: string | null) => {
    setParams(id ? { c: id } : {}, { replace: true });
    setHistory(false);
  };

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
        pick(id);
      }
      const ctrl = new AbortController();
      abort.current = ctrl;
      const s = await streamReply(id, message, (t) => setPending((c) => c && { ...c, reply: c.reply + t }), ctrl.signal);
      setSafety(s);
      await afterReply(id);
      setPending(null);
    } catch (e) {
      if ((e as Error).name === "AbortError") {
        if (current.current !== id) return;
        setPending((c) => c && { ...c, stopped: true });
        await new Promise((r) => setTimeout(r, 800));
        if (id) await afterReply(id);
        setPending(null);
        return;
      }
      setPending((c) => c && { ...c, failed: e instanceof ApiError ? e.message : "I couldn't answer just now. Try again in a moment." });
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

  const list = msgs.data ?? [];
  const empty = (!cid || list.length === 0) && !pending;

  return (
    <div className="flex min-h-[calc(100svh-12rem)] flex-col">
      <div className="flex items-center justify-between gap-2">
        <p className="k-muted flex items-center gap-1.5 text-[13px]"><Lock size={13} /> Only you can see this chat</p>
        <div className="flex gap-2">
          {!!convs.data?.length && (
            <button onClick={() => setHistory((h) => !h)} className="k-card flex h-10 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-medium" aria-expanded={history}>
              <History size={15} /> Past chats
            </button>
          )}
          {!empty && <button onClick={() => pick(null)} className="k-card flex h-10 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-medium"><Plus size={15} /> New</button>}
        </div>
      </div>

      <AnimatePresence>
        {history && (
          <motion.ul initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="k-card mt-3 overflow-hidden rounded-[22px]">
            {convs.data?.slice(0, 10).map((c) => (
              <li key={c.id}>
                <button onClick={() => pick(c.id)} className={cx("w-full truncate px-4 py-3 text-left text-[14.5px]", c.id === cid && "k-soft font-semibold")}>{c.title || "Chat"}</button>
              </li>
            ))}
          </motion.ul>
        )}
      </AnimatePresence>

      <div className="flex-1 py-5">
        {empty ? (
          <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.7, ease: EASE }} className="text-center">
            <motion.div className="mx-auto grid h-24 w-24 place-items-center rounded-[30px] text-[54px]" style={{ background: `${mascot.color}33` }}
              animate={{ y: [0, -6, 0] }} transition={{ duration: 3, repeat: Infinity, ease: "easeInOut" }}>
              {mascot.emoji}
            </motion.div>
            <h1 className={cx("mt-5 text-[clamp(1.8rem,6vw,2.4rem)] leading-tight tracking-tight", teen ? "font-semibold" : "font-bold")}>
              {teen ? "What's on your mind?" : `Hi! I'm ${mascot.name}.`}
            </h1>
            <p className="k-muted mx-auto mt-2 max-w-sm text-[15.5px]">
              {teen ? "Ask anything about your body, health or feelings. No judgement, and it stays private." : "Ask me anything about your body, feelings or staying healthy!"}
            </p>
            <div className="mt-6 grid gap-2 sm:grid-cols-2">
              {starters(p.age).map((s) => (
                <motion.button key={s} whileTap={{ scale: 0.97 }} onClick={() => send(s)} className="k-card rounded-2xl px-4 py-3.5 text-left text-[15px] font-medium">{s}</motion.button>
              ))}
            </div>
          </motion.div>
        ) : (
          <div className="space-y-4">
            {list.map((m, i) => <Bubble key={i} m={m} id={`m-${i}`} wrap={wrap} />)}
            {pending && (
              <>
                <Bubble m={{ role: "user", content: pending.user }} id="pu" />
                {pending.failed ? (
                  <div className="k-card flex items-center gap-3 rounded-[22px] px-4 py-3 text-[14.5px]">
                    <span className="flex-1">{pending.failed}</span>
                    <button onClick={() => { const m = pending.user; setPending(null); send(m); }} className="k-btn flex h-10 items-center gap-1.5 rounded-full px-4 text-[13.5px] font-semibold"><RotateCcw size={14} /> Try again</button>
                  </div>
                ) : (
                  <Bubble m={{ role: "assistant", content: pending.reply }} id="pa" streaming={!pending.stopped} wrap={wrap} />
                )}
              </>
            )}
            {safety && <HelpCard />}
          </div>
        )}
        <div ref={end} />
      </div>

      <div className="sticky bottom-24 pt-2">
        <div className="k-card flex items-end gap-2 rounded-[28px] p-2 pl-4">
          <textarea
            rows={1}
            value={text}
            maxLength={2000}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={onKey}
            placeholder={`Ask ${mascot.name}…`}
            aria-label="Message"
            className="max-h-36 flex-1 resize-none bg-transparent py-2.5 text-[16px] leading-relaxed outline-none placeholder:text-[var(--k-faint)]"
          />
          {busy ? (
            <button onClick={() => abort.current?.abort()} aria-label="Stop" className="k-soft grid h-11 w-11 shrink-0 place-items-center rounded-full"><Square size={14} fill="currentColor" /></button>
          ) : (
            <button onClick={() => send(text)} disabled={!text.trim()} aria-label="Send" className="k-btn grid h-11 w-11 shrink-0 place-items-center rounded-full transition-opacity disabled:opacity-30">
              <ArrowUp size={19} strokeWidth={2.5} />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function Bubble({ m, id, streaming, wrap }: { m: Pick<ChatMessage, "role" | "content">; id: string; streaming?: boolean; wrap?: ReturnType<typeof useGlossWrap> }) {
  const { mascot } = useKid();
  if (m.role === "user")
    return (
      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="flex justify-end">
        <div className="k-btn max-w-[85%] whitespace-pre-wrap rounded-[24px] rounded-br-md px-4 py-3 text-[16px] leading-relaxed">{m.content}</div>
      </motion.div>
    );
  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="flex items-end gap-2.5">
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl text-[20px]" style={{ background: `${mascot.color}33` }}>{mascot.emoji}</span>
      <div className="k-card min-w-0 max-w-[88%] rounded-[24px] rounded-bl-md px-4 py-3">
        {m.content ? (
          <Markdown text={m.content} wrap={streaming ? undefined : wrap} className="text-[16px] leading-relaxed" strong="font-bold" />
        ) : (
          <div className="flex h-6 items-center gap-1" aria-label="Thinking">
            {[0, 1, 2].map((i) => <motion.span key={i} className="h-2 w-2 rounded-full bg-current opacity-40" animate={{ y: [0, -4, 0] }} transition={{ duration: 0.8, repeat: Infinity, delay: i * 0.15 }} />)}
          </div>
        )}
        {!streaming && m.content && <div className="mt-2 -mb-1"><SpeakButton id={id} text={m.content} label="Read it to me" className="h-9 w-9" /></div>}
      </div>
    </motion.div>
  );
}

/** Shown when the safety check flags a message: real numbers the child can tap to call. */
function HelpCard() {
  const lines: [string, string, string][] = [
    ["1098", "Childline", "free, any time, for children"],
    ["112", "Emergency", "if you're in danger right now"],
    ["14416", "Tele-MANAS", "free, to talk about feelings"],
  ];
  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="k-card rounded-[24px] p-5" role="note">
      <h2 className="text-[18px] font-bold">You don't have to deal with this alone 💛</h2>
      <p className="k-muted mt-1 text-[14.5px]">Tell a grown-up you trust, or call someone who helps children every day:</p>
      <div className="mt-3 space-y-2">
        {lines.map(([num, name, note]) => (
          <a key={num} href={`tel:${num}`} className="k-soft flex items-center gap-3 rounded-2xl px-4 py-3" aria-label={`Call ${name} on ${num}`}>
            <Phone size={18} className="k-accent" />
            <span className="flex-1"><span className="font-semibold">{name}</span> <span className="k-muted text-[13px]">· {note}</span></span>
            <span className="text-[18px] font-bold tabular-nums">{num}</span>
          </a>
        ))}
      </div>
    </motion.div>
  );
}
