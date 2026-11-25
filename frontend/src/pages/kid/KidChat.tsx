import { AnimatePresence, motion } from "motion/react";
import { ArrowUp, History, Lock, Mic, Phone, Plus, RotateCcw, Square } from "lucide-react";
import { type KeyboardEvent, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { ApiError } from "../../api/client";
import { type ChatMessage, type Safety, streamReply, useAfterReply, useConversations, useMessages, useStartConversation } from "../../api/queries4";
import { Markdown } from "../../components/app/Markdown";
import { cx } from "../../components/app/ui";
import { useListen } from "../../lib/speech";
import { SpeakButton, useGlossWrap } from "./Glossary";
import { type Kid, useKid } from "./KidContext";
import { KCard, KTitle } from "./kit";

/** Questions to start with: some from what they love, the rest fit their age. */
function starters({ p, loves }: Kid): string[] {
  const young = p.age <= 8;
  const fromLoves = loves.slice(0, 2).map((l) => (young ? l.ask.young : l.ask.older));
  const general =
    p.age <= 5 ? ["Why do I need to sleep?", "What are germs?", "Why do I brush my teeth?", "Why do I feel hot when I'm sick?"]
      : p.age <= 8 ? ["Why do I get a fever?", "What are germs?", "Why do I need to sleep?", "What is a safe touch?"]
        : p.age <= 12 ? ["Why do I get pimples?", "What is puberty?", "How can I feel less nervous?", "Why should I eat vegetables?"]
          : ["Is it normal to feel stressed all the time?", "How much sleep do I really need?", "What changes happen in puberty?", "How do I talk to my parents about something awkward?"];
  return [...fromLoves, ...general].slice(0, 4);
}

type Pending = { user: string; reply: string; failed?: string; stopped?: boolean };

export default function KidChat() {
  const kid = useKid();
  const { p, mascot, stage, speech, autoRead } = kid;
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
  const listen = useListen((heard) => send(heard));
  const canTalk = listen.supported && p.voice_input; // a grown-up turned it on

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

  if (stage.chat === "none")
    return (
      <KCard>
        <p className="text-[18px] font-extrabold">{mascot.name} can talk when {p.display_name.split(" ")[0]} is a bit bigger!</p>
        <Link to="/kid" className="k-btn mt-4 inline-flex h-12 items-center rounded-full px-6 font-extrabold">Let's play instead</Link>
      </KCard>
    );

  const pick = (id: string | null) => {
    setParams(id ? { c: id } : {}, { replace: true });
    setHistory(false);
  };

  async function send(message: string) {
    message = message.trim();
    if (!message || busy) return;
    setText("");
    setSafety(null);
    speech.stop();
    setPending({ user: message, reply: "" });
    let id = cid;
    let reply = "";
    try {
      if (!id) {
        id = (await start.mutateAsync()).id;
        created.current = id;
        pick(id);
      }
      const ctrl = new AbortController();
      abort.current = ctrl;
      const s = await streamReply(id, message, (t) => { reply += t; setPending((c) => c && { ...c, reply: c.reply + t }); }, ctrl.signal);
      setSafety(s);
      await afterReply(id);
      setPending(null);
      if (autoRead && reply) speech.speak(`auto-${Date.now()}`, reply); // little ones hear the answer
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
  const tapOnly = stage.chat === "tap";
  const calm = stage.look === "calm";

  return (
    <div className="flex min-h-[calc(100svh-12rem)] flex-col">
      <div className="flex items-center justify-between gap-2">
        <p className="k-muted flex items-center gap-1.5 text-[13px] font-bold"><Lock size={13} /> Only you can see this</p>
        <div className="flex gap-2">
          {!!convs.data?.length && !tapOnly && (
            <button onClick={() => setHistory((h) => !h)} className="k-btn k-btn-quiet flex h-10 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-bold" aria-expanded={history}>
              <History size={15} /> Past chats
            </button>
          )}
          {!empty && <button onClick={() => pick(null)} className="k-btn k-btn-quiet flex h-10 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-bold"><Plus size={15} /> New</button>}
        </div>
      </div>

      <AnimatePresence>
        {history && (
          <motion.ul initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="k-card mt-3 overflow-hidden">
            {convs.data?.slice(0, 10).map((c) => (
              <li key={c.id}>
                <button onClick={() => pick(c.id)} className={cx("w-full truncate px-4 py-3 text-left text-[14.5px] font-semibold", c.id === cid && "k-soft font-extrabold")}>{c.title || "Chat"}</button>
              </li>
            ))}
          </motion.ul>
        )}
      </AnimatePresence>

      <div className="flex-1 py-5">
        {empty ? (
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="text-center">
            <div className="k-card mx-auto grid h-24 w-24 place-items-center text-[54px]">{mascot.emoji}</div>
            <div className="mt-5"><KTitle>{calm ? "What's on your mind?" : `Hi! I'm ${mascot.name}.`}</KTitle></div>
            <p className="k-muted mx-auto mt-2 max-w-sm text-[15.5px] font-semibold">
              {calm ? "Ask anything about your body, health or feelings. It stays private." : tapOnly ? (canTalk ? "Tap a question, or press the big button and talk to me!" : "Tap a question and I'll answer!") : "Ask me anything about your body, feelings or staying healthy!"}
            </p>
            <div className={cx("mt-6 grid gap-3", !tapOnly && "sm:grid-cols-2")}>
              {starters(kid).map((s) => (
                <motion.button key={s} whileTap={{ scale: 0.97 }} onClick={() => send(s)}
                  className={cx("k-card px-4 text-left font-bold", tapOnly ? "py-5 text-[18px]" : "py-3.5 text-[15px]")}>{s}</motion.button>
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
                  <div className="k-card flex items-center gap-3 px-4 py-3 text-[14.5px] font-semibold">
                    <span className="flex-1">{pending.failed}</span>
                    <button onClick={() => { const m = pending.user; setPending(null); send(m); }} className="k-btn flex h-10 items-center gap-1.5 rounded-full px-4 text-[13.5px] font-extrabold"><RotateCcw size={14} /> Try again</button>
                  </div>
                ) : (
                  <Bubble m={{ role: "assistant", content: pending.reply }} id="pa" streaming={!pending.stopped} wrap={wrap} />
                )}
              </>
            )}
            {safety && <HelpCard safety={safety} />}
            {!empty && tapOnly && !busy && (
              <div className="grid gap-2 pt-2">
                {starters(kid).slice(0, 3).map((s) => <button key={s} onClick={() => send(s)} className="k-card px-4 py-3.5 text-left text-[16px] font-bold">{s}</button>)}
              </div>
            )}
          </div>
        )}
        <div ref={end} />
      </div>

      <div className="sticky bottom-24 pt-2">
        {listen.listening && <p className="k-card mb-2 px-4 py-2.5 text-center text-[15px] font-bold">{listen.heard || "Listening…"}</p>}
        {tapOnly ? (
          canTalk && (
            <button onClick={listen.listening ? listen.stop : listen.start} disabled={busy}
              className={cx("k-btn mx-auto flex h-16 w-full max-w-xs items-center justify-center gap-2 rounded-full text-[18px] font-extrabold disabled:opacity-40", listen.listening && "animate-pulse")}>
              <Mic size={22} /> {listen.listening ? "I'm listening…" : "Talk to me"}
            </button>
          )
        ) : (
          <div className="k-card flex items-end gap-2 rounded-[26px] p-2 pl-4">
            <textarea rows={1} value={text} maxLength={2000} onChange={(e) => setText(e.target.value)} onKeyDown={onKey} placeholder={`Ask ${mascot.name}…`} aria-label="Message"
              className="max-h-36 flex-1 resize-none bg-transparent py-2.5 text-[16px] font-semibold leading-relaxed outline-none placeholder:text-[var(--k-faint)]" />
            {stage.mic && canTalk && !busy && (
              <button onClick={listen.listening ? listen.stop : listen.start} aria-label={listen.listening ? "Stop listening" : "Talk instead"}
                className={cx("grid h-11 w-11 shrink-0 place-items-center rounded-full", listen.listening ? "k-accent-bg animate-pulse" : "k-soft")}>
                <Mic size={19} />
              </button>
            )}
            {busy ? (
              <button onClick={() => abort.current?.abort()} aria-label="Stop" className="k-soft grid h-11 w-11 shrink-0 place-items-center rounded-full"><Square size={14} fill="currentColor" /></button>
            ) : (
              <button onClick={() => send(text)} disabled={!text.trim()} aria-label="Send" className="k-btn grid h-11 w-11 shrink-0 place-items-center rounded-full disabled:opacity-30">
                <ArrowUp size={19} strokeWidth={2.8} />
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function Bubble({ m, id, streaming, wrap }: { m: Pick<ChatMessage, "role" | "content">; id: string; streaming?: boolean; wrap?: ReturnType<typeof useGlossWrap> }) {
  const { mascot } = useKid();
  if (m.role === "user")
    return (
      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="flex justify-end">
        <div className="k-accent-bg max-w-[85%] whitespace-pre-wrap rounded-[22px] rounded-br-md px-4 py-3 text-[16px] font-bold leading-relaxed" style={{ border: "var(--k-border)" }}>{m.content}</div>
      </motion.div>
    );
  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="flex items-end gap-2.5">
      <span className="k-tile grid h-10 w-10 shrink-0 place-items-center text-[22px]">{mascot.emoji}</span>
      <div className="k-card min-w-0 max-w-[88%] rounded-bl-md px-4 py-3">
        {m.content ? (
          <Markdown text={m.content} wrap={streaming ? undefined : wrap} className="text-[16px] font-semibold leading-relaxed" strong="font-extrabold" />
        ) : (
          <div className="flex h-6 items-center gap-1" aria-label="Thinking">
            {[0, 1, 2].map((i) => <motion.span key={i} className="h-2 w-2 rounded-full bg-current opacity-40" animate={{ y: [0, -4, 0] }} transition={{ duration: 0.8, repeat: Infinity, delay: i * 0.15 }} />)}
          </div>
        )}
        {!streaming && m.content && <div className="-mb-1 mt-2"><SpeakButton id={id} text={m.content} label="Read it to me" className="h-9 w-9" /></div>}
      </div>
    </motion.div>
  );
}

/** Shown when the safety check flags a message. The steps here are fixed (not from the AI), so they're always right. */
const STEPS: Record<string, string[]> = {
  online: ["🚫 Don't send any pictures.", "✋ Stop replying, then block and report them.", "💬 Keep the messages and show a grown-up you trust."],
  abuse: ["💛 It is not your fault.", "🗣️ Tell a grown-up you trust, who isn't the person hurting you."],
  bullying: ["💛 It is not your fault. Nobody deserves this.", "🏫 Tell a teacher and a grown-up at home."],
  self_harm: ["💛 You matter, and these feelings can get better.", "🗣️ Tell a grown-up you trust today."],
  emergency: ["🚨 Get a grown-up right now, or call 112."],
};

function HelpCard({ safety }: { safety: NonNullable<Safety> }) {
  const steps = [...(safety.online || safety.category === "online_grooming" ? STEPS.online : []), ...(STEPS[safety.category] ?? [])];
  const lines: [string, string, string][] = [
    ["1098", "Childline", "free, any time, for children"],
    ["112", "Emergency", "if you're in danger right now"],
    ["14416", "Tele-MANAS", "free, to talk about feelings"],
  ];
  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="k-card p-5" role="note">
      <h2 className="text-[18px] font-extrabold">You don't have to deal with this alone 💛</h2>
      {steps.length > 0 && (
        <ul className="mt-3 space-y-1.5">
          {steps.map((s) => <li key={s} className="text-[15.5px] font-bold">{s}</li>)}
        </ul>
      )}
      <p className="k-muted mt-3 text-[14.5px] font-semibold">You can also call someone who helps children every day:</p>
      <div className="mt-3 space-y-2">
        {lines.map(([num, name, note]) => (
          <a key={num} href={`tel:${num}`} className="k-tile flex items-center gap-3 px-4 py-3" aria-label={`Call ${name} on ${num}`}>
            <Phone size={18} className="k-accent" />
            <span className="flex-1"><span className="font-extrabold">{name}</span> <span className="k-muted text-[13px] font-semibold">· {note}</span></span>
            <span className="text-[18px] font-extrabold tabular-nums">{num}</span>
          </a>
        ))}
      </div>
    </motion.div>
  );
}
