import { format, parseISO } from "date-fns";
import { AnimatePresence, motion } from "motion/react";
import { CalendarHeart, Check, EyeOff, Eye, Lock, LogOut } from "lucide-react";
import { useState } from "react";
import { useNavigate } from "react-router";
import { toast } from "sonner";
import { useCycle, useEndPeriod, useLogPeriod, usePrivacy, useSetPreferences, useSetPrivacy } from "../../api/queries5";
import { cx, Skeleton } from "../../components/app/ui";
import { useAuthActions } from "../../lib/auth";
import { firstName, isoToday } from "../../lib/format";
import { LANGUAGES } from "../app/AddMember";
import { KCard, KLabel } from "./KidHome";
import { useKid } from "./KidContext";
import { BuddyPicker } from "./KidLayout";

export default function MePage() {
  const { p, mascot, teen, kidMode } = useKid();
  const [picking, setPicking] = useState(false);
  const { signOut } = useAuthActions();
  const navigate = useNavigate();
  const showCycle = p.sex === "female" && p.age >= 9;

  if (picking) return <BuddyPicker onDone={() => { setPicking(false); toast.success("New buddy!"); }} />;

  return (
    <div className="space-y-4">
      <h1 className={cx("text-[clamp(2rem,7vw,2.8rem)] leading-[1.05] tracking-tight", teen ? "font-semibold" : "font-bold")}>{firstName(p.display_name)}</h1>

      <KCard>
        <KLabel>My buddy</KLabel>
        <div className="flex items-center gap-4">
          <span className="grid h-16 w-16 place-items-center rounded-[22px] text-[36px]" style={{ background: `${mascot.color}33` }}>{mascot.emoji}</span>
          <div className="flex-1">
            <div className="text-[20px] font-semibold">{mascot.name}</div>
            <div className="k-muted text-[13.5px]">Helps you learn and answers your questions</div>
          </div>
          <button onClick={() => setPicking(true)} className="k-soft h-11 rounded-full px-4 text-[14px] font-semibold">Change</button>
        </div>
      </KCard>

      <Language />
      {showCycle && <Periods />}
      <Privacy showCycle={showCycle} />

      {!kidMode && (
        <button onClick={() => { signOut(); navigate("/login", { replace: true }); }} className="k-card flex h-14 w-full items-center justify-center gap-2 rounded-full text-[15px] font-semibold">
          <LogOut size={17} /> Log out
        </button>
      )}
    </div>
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
              className={cx("h-10 rounded-full px-4 text-[14px] font-medium transition-colors", on ? "k-btn" : "k-soft")}>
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
  const { p, teen } = useKid();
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
          <div className="k-soft rounded-2xl p-3">
            <div className="k-faint text-[11.5px] font-semibold uppercase tracking-[0.1em]">Last started</div>
            <div className="mt-1 text-[16px] font-semibold">{pretty(latest!.start_on)}</div>
          </div>
          <div className="k-soft rounded-2xl p-3">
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
              className="k-soft h-11 rounded-full px-4 text-[14.5px] outline-none [color-scheme:light] [.kid-teen_&]:[color-scheme:dark]" />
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
  const { p, teen } = useKid();
  const privacy = usePrivacy(p.id);
  const set = useSetPrivacy(p.id);
  const [open, setOpen] = useState(false);
  const share = privacy.data;

  return (
    <KCard index={3}>
      <KLabel icon={<Lock size={14} />}>What my grown-ups can see</KLabel>
      <div className="grid gap-2 sm:grid-cols-2">
        <div className="k-soft rounded-2xl p-3.5">
          <div className="flex items-center gap-1.5 text-[13px] font-semibold"><Eye size={14} /> They can see</div>
          <p className="k-muted mt-1 text-[13.5px] leading-relaxed">Medicines, check-ups, vaccines, reports, height and weight{teen ? "" : ", and which lessons you finished"}.</p>
        </div>
        <div className="k-soft rounded-2xl p-3.5">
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
    <button role="switch" aria-checked={on} onClick={() => onChange(!on)} className="k-soft flex w-full items-center gap-3 rounded-2xl p-3.5 text-left">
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
