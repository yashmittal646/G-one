import { format, parseISO } from "date-fns";
import { AnimatePresence, motion } from "motion/react";
import { CalendarHeart, Check, EyeOff, Eye, Lock, LogOut, Settings } from "lucide-react";
import { type ReactNode, useState } from "react";
import { useNavigate } from "react-router";
import { toast } from "sonner";
import { useCycle, useEndPeriod, useLogPeriod, usePrivacy, useSetPreferences, useSetPrivacy } from "../../api/queries5";
import { Wordmark } from "../../components/Logo";
import { cx, Skeleton } from "../../components/app/ui";
import { useAuthActions } from "../../lib/auth";
import { firstName, isoToday } from "../../lib/format";
import { LANGUAGES } from "../app/AddMember";
import { KCard, KLabel, KTitle } from "./kit";
import { useKid } from "./KidContext";
import { DISLIKES, interestOf, paletteOf } from "./personal";
import { BuddyGrid, ColourGrid, LovesGrid, NotForMeGrid } from "./Setup";

export default function MePage() {
  const { p, stage, kidMode } = useKid();
  const { signOut } = useAuthActions();
  const navigate = useNavigate();
  const showCycle = p.sex === "female" && p.age >= 9;

  return (
    <div className="space-y-4">
      <KTitle>{stage.togetherMode ? `${firstName(p.display_name)}'s space` : firstName(p.display_name)}</KTitle>
      {stage.togetherMode && <p className="k-muted -mt-2 text-[15px] font-bold">For grown-ups: choose what {firstName(p.display_name)} sees. Tap Games or Home below to play.</p>}
      <MySpace />
      <Language />
      {showCycle && <Periods />}
      {stage.reads && <Privacy showCycle={showCycle} />}

      {!kidMode && (
        <button onClick={() => navigate("/account")} className="k-btn k-btn-quiet flex h-14 w-full items-center justify-center gap-2 rounded-full text-[15px] font-extrabold">
          <Settings size={17} /> Account settings
        </button>
      )}
      {!kidMode && (
        <button onClick={() => { signOut(); navigate("/login", { replace: true }); }} className="k-btn k-btn-quiet flex h-14 w-full items-center justify-center gap-2 rounded-full text-[15px] font-extrabold">
          <LogOut size={17} /> Log out
        </button>
      )}
      <div className="flex justify-center pt-4 opacity-60"><Wordmark mark="h-5 w-5" accent="currentColor" className="text-[14px]" /></div>
    </div>
  );
}

type Editing = "buddy" | "loves" | "nope" | "colour" | null;

/** Buddy, loves, not-for-me and colour: everything that makes the window theirs, editable any time. */
function MySpace() {
  const { p, mascot, loves } = useKid();
  const save = useSetPreferences(p.id);
  const [editing, setEditing] = useState<Editing>(null);
  const [mascotKey, setMascotKey] = useState(p.mascot ?? null);
  const [lovesKeys, setLovesKeys] = useState(p.interests ?? []);
  const [nope, setNope] = useState(p.dislikes ?? []);
  const [colour, setColour] = useState(p.kid_color ?? null);
  const nopeLabels = nope.map((k) => DISLIKES.find((d) => d.key === k) ?? interestOf(k)).filter((x) => !!x);

  const done = () => {
    const body =
      editing === "buddy" ? { mascot: mascotKey ?? undefined }
        : editing === "loves" ? { interests: lovesKeys }
          : editing === "nope" ? { dislikes: nope }
            : { kid_color: colour ?? undefined };
    save.mutate(body, { onSuccess: () => { setEditing(null); toast.success("Saved!"); } });
  };

  const Row = ({ label, value, onEdit }: { label: string; value: ReactNode; onEdit: () => void }) => (
    <button onClick={onEdit} className="k-tile flex w-full items-center gap-3 px-4 py-3.5 text-left">
      <span className="min-w-0 flex-1">
        <span className="k-faint block text-[11.5px] font-extrabold uppercase tracking-[0.08em]">{label}</span>
        <span className="mt-0.5 block truncate text-[16px] font-extrabold">{value}</span>
      </span>
      <span className="k-accent text-[14px] font-extrabold">Change</span>
    </button>
  );

  if (editing)
    return (
      <KCard>
        <KLabel>{{ buddy: "My buddy", loves: "Things I love", nope: "Not for me", colour: "My colour" }[editing]}</KLabel>
        {editing === "buddy" && <BuddyGrid value={mascotKey} onChange={setMascotKey} />}
        {editing === "loves" && <LovesGrid value={lovesKeys} onChange={setLovesKeys} />}
        {editing === "nope" && <NotForMeGrid value={nope} loves={lovesKeys} onChange={setNope} />}
        {editing === "colour" && <ColourGrid value={colour} onChange={setColour} />}
        <div className="mt-5 flex gap-2">
          <button onClick={() => setEditing(null)} className="k-btn k-btn-quiet h-12 flex-1 rounded-full text-[15px] font-bold">Cancel</button>
          <button onClick={done} disabled={save.isPending} className="k-btn h-12 flex-1 rounded-full text-[15px] font-extrabold">{save.isPending ? "Saving…" : "Save"}</button>
        </div>
      </KCard>
    );

  return (
    <KCard>
      <KLabel>Make it mine</KLabel>
      <div className="space-y-2">
        <Row label="Buddy" value={<>{mascot.emoji} {mascot.name}</>} onEdit={() => setEditing("buddy")} />
        <Row label="I love" value={loves.length ? loves.map((l) => `${l.emoji} ${l.label}`).join("  ") : "Pick some things!"} onEdit={() => setEditing("loves")} />
        <Row label="Not for me" value={nopeLabels.length ? nopeLabels.map((l) => `${l!.emoji} ${l!.label}`).join("  ") : "Nothing"} onEdit={() => setEditing("nope")} />
        <Row label="Colour" value={<span className="inline-flex items-center gap-2"><span className="h-5 w-5 rounded-full border-2 border-[var(--k-ink)]" style={{ background: paletteOf(p.kid_color).swatch }} />{paletteOf(p.kid_color).label}</span>} onEdit={() => setEditing("colour")} />
      </div>
    </KCard>
  );
}

function Language() {
  const { p, english } = useKid();
  const prefs = useSetPreferences(p.id);
  return (
    <KCard index={1}>
      <KLabel>Language at home</KLabel>
      <p className="k-muted mb-3 text-[14px]">Words and lessons show their meaning in this language too.</p>
      <div className="flex flex-wrap gap-2">
        {LANGUAGES.map(([code, label]) => {
          const on = (english?.home_language ?? p.home_language) === code;
          return (
            <button key={code} aria-pressed={on} disabled={prefs.isPending}
              onClick={() => prefs.mutate({ home_language: code }, { onSuccess: () => toast.success("Language saved") })}
              className={cx("h-10 rounded-full px-4 text-[14px] font-bold", on ? "k-btn" : "k-soft")}>
              {label}
            </button>
          );
        })}
      </div>
    </KCard>
  );
}

// ---------------------------------------------------------------- periods

function Periods() {
  const { p, stage } = useKid();
  const teen = stage.look === "calm";
  const cycle = useCycle(p.id);
  const log = useLogPeriod(p.id);
  const endIt = useEndPeriod(p.id);
  const [day, setDay] = useState(isoToday());
  if (cycle.isLoading) return <Skeleton className="h-40 rounded-[28px]" />;
  const c = cycle.data;
  const latest = c?.entries.at(-1);
  const ongoing = latest && !latest.end_on;
  const pretty = (d: string) => format(parseISO(d), "EEE, d MMM");

  return (
    <KCard index={2}>
      <KLabel icon={<CalendarHeart size={14} />}>My periods</KLabel>
      {!c?.entries.length ? (
        <p className="text-[15.5px] leading-relaxed">
          {teen ? "Track your period to see when the next one is likely." : "When your period comes, you can note the day here. It helps you know when the next one might come."}{" "}
          <span className="k-muted">It's private.</span>
        </p>
      ) : (
        <div className="grid grid-cols-2 gap-3">
          <div className="k-tile p-3">
            <div className="k-faint text-[11.5px] font-semibold uppercase tracking-[0.1em]">Last started</div>
            <div className="mt-1 text-[16px] font-semibold">{pretty(latest!.start_on)}</div>
          </div>
          <div className="k-tile p-3">
            <div className="k-faint text-[11.5px] font-semibold uppercase tracking-[0.1em]">Next, roughly</div>
            <div className="mt-1 text-[16px] font-semibold">{c.next_period_on ? pretty(c.next_period_on) : "Log 2 to see"}</div>
          </div>
        </div>
      )}
      {c?.notes.map((n) => <p key={n} className="k-muted mt-3 text-[13.5px] leading-relaxed">{n}</p>)}

      <div className="mt-4 flex flex-wrap items-center gap-2">
        {ongoing ? (
          <button disabled={endIt.isPending}
            onClick={() => endIt.mutate({ entryId: latest!.id, body: { start_on: latest!.start_on, end_on: isoToday(), flow: latest!.flow, symptoms: latest!.symptoms } }, { onSuccess: () => toast.success("Saved") })}
            className="k-btn flex h-11 items-center gap-2 rounded-full px-5 text-[14.5px] font-semibold">
            <Check size={16} /> My period ended today
          </button>
        ) : (
          <>
            <input type="date" value={day} max={isoToday()} onChange={(e) => setDay(e.target.value)} aria-label="Day it started"
              className="k-soft h-11 rounded-full px-4 text-[14.5px] font-bold outline-none" />
            <button disabled={log.isPending || !day} onClick={() => log.mutate({ start_on: day, symptoms: [] }, { onSuccess: () => toast.success("Period noted") })}
              className="k-btn h-11 rounded-full px-5 text-[14.5px] font-semibold">
              My period started
            </button>
          </>
        )}
      </div>
    </KCard>
  );
}

// ---------------------------------------------------------------- privacy

function Privacy({ showCycle }: { showCycle: boolean }) {
  const { p, stage } = useKid();
  const teen = stage.look === "calm";
  const privacy = usePrivacy(p.id);
  const set = useSetPrivacy(p.id);
  const [open, setOpen] = useState(false);
  const share = privacy.data;

  return (
    <KCard index={3}>
      <KLabel icon={<Lock size={14} />}>What my grown-ups can see</KLabel>
      <div className="grid gap-2 sm:grid-cols-2">
        <div className="k-tile p-3.5">
          <div className="flex items-center gap-1.5 text-[13px] font-semibold"><Eye size={14} /> They can see</div>
          <p className="k-muted mt-1 text-[13.5px] leading-relaxed">Medicines, check-ups, vaccines, reports, height and weight{teen ? "" : ", and which lessons you finished"}.</p>
        </div>
        <div className="k-tile p-3.5">
          <div className="flex items-center gap-1.5 text-[13px] font-semibold"><EyeOff size={14} /> Only you can see</div>
          <p className="k-muted mt-1 text-[13.5px] leading-relaxed">
            Your chats with your buddy{share?.share_mood_with_guardians ? "" : ", your moods"}{showCycle && !share?.share_cycle_with_guardians ? ", your periods" : ""} and your quiz answers.
          </p>
        </div>
      </div>

      <button onClick={() => setOpen((o) => !o)} className="k-accent mt-3 text-[14px] font-semibold" aria-expanded={open}>
        {open ? "Hide sharing choices" : "Choose what to share"}
      </button>
      <AnimatePresence>
        {open && share && (
          <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden">
            <div className="mt-3 space-y-2">
              <Toggle label="Share my moods with my grown-ups" hint="They'd see how you've been feeling, not what you said."
                on={share.share_mood_with_guardians} onChange={(v) => set.mutate({ share_mood_with_guardians: v })} />
              {showCycle && (
                <Toggle label="Share my period dates with my grown-ups" hint="Useful if you'd like help being ready for the next one."
                  on={share.share_cycle_with_guardians} onChange={(v) => set.mutate({ share_cycle_with_guardians: v })} />
              )}
              <p className="k-faint px-1 text-[12.5px]">Your chats are always private. Nobody else can read them.</p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </KCard>
  );
}

function Toggle({ label, hint, on, onChange }: { label: string; hint: string; on: boolean; onChange: (v: boolean) => void }) {
  return (
    <button role="switch" aria-checked={on} onClick={() => onChange(!on)} className="k-tile flex w-full items-center gap-3 p-3.5 text-left">
      <span className="flex-1">
        <span className="block text-[14.5px] font-semibold">{label}</span>
        <span className="k-muted block text-[12.5px]">{hint}</span>
      </span>
      <span className={cx("relative h-7 w-12 shrink-0 rounded-full transition-colors", on ? "bg-[var(--k-good)]" : "bg-[var(--k-line)]")}>
        <motion.span className="absolute top-1 h-5 w-5 rounded-full bg-white shadow" animate={{ left: on ? 24 : 4 }} transition={{ type: "spring", stiffness: 500, damping: 30 }} />
      </span>
    </button>
  );
}
