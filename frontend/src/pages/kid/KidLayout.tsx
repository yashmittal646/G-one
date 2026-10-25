import { AnimatePresence, motion } from "motion/react";
import { BookOpen, Home, Lock, MessageCircleHeart, Sparkles, UserRound } from "lucide-react";
import { type FormEvent, type ReactNode, useCallback, useMemo, useState } from "react";
import { Navigate, NavLink, Outlet, useLocation, useNavigate } from "react-router";
import { ApiError, type Profile } from "../../api/client";
import { useMe, useProfile } from "../../api/queries";
import { type WordCard, useEnglish, useExitKidMode, useSetPreferences } from "../../api/queries5";
import { ShaderBackground } from "../../components/ShaderBackground";
import { cx } from "../../components/app/ui";
import { useAuthActions, useSession } from "../../lib/auth";
import { firstName } from "../../lib/format";
import { useSpeech } from "../../lib/speech";
import { WordSheet } from "./Glossary";
import { type Kid, KidContext, useKid } from "./KidContext";
import { isTeen, MASCOTS, mascotOf } from "./mascots";

const EASE = [0.16, 1, 0.3, 1] as const;

/** Which profile this child window is for: the child session's own, or a teen's own login. */
function useKidProfileId(): { id?: string; loading: boolean } {
  const session = useSession();
  const me = useMe(session?.kind === "user"); // a child session has no account of its own
  if (session?.kind === "child") return { id: session.sub, loading: false };
  return { id: me.data?.own_profile_id ?? undefined, loading: me.isLoading };
}

export function KidLayout() {
  const session = useSession();
  const location = useLocation();
  const { id, loading } = useKidProfileId();
  const profile = useProfile(id ?? "");

  if (!session) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  if (loading || (id && profile.isLoading)) return <div className="kid-little kid-bg min-h-svh" />;
  if (!id || !profile.data || profile.data.window !== "child") return <Navigate to="/app" replace />;
  return <KidShell p={profile.data} kidMode={session.kind === "child"} />;
}

function KidShell({ p, kidMode }: { p: Profile; kidMode: boolean }) {
  const teen = isTeen(p.age);
  const english = useEnglish(p.id);
  const speech = useSpeech();
  const [word, setWord] = useState<WordCard | null>(null);
  const [locked, setLocked] = useState(false);
  const openWord = useCallback((w: WordCard) => setWord(w), []);
  const kid: Kid = useMemo(
    () => ({ p, teen, mascot: mascotOf(p.mascot, teen), kidMode, english: english.data, speech, openWord }),
    [p, teen, kidMode, english.data, speech, openWord],
  );
  const location = useLocation();

  return (
    <KidContext.Provider value={kid}>
      <div className={cx("min-h-svh", teen ? "kid-teen grain" : "kid-little kid-bg")}>
        {teen && (
          <>
            <ShaderBackground />
            <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 bg-[radial-gradient(ellipse_at_top,rgba(6,6,12,0.2),rgba(6,6,12,0.75)_60%)]" />
          </>
        )}
        {!p.mascot ? (
          <BuddyPicker />
        ) : (
          <>
            <header className="mx-auto flex max-w-3xl items-center justify-between px-5 pt-5">
              <NavLink to="/kid/me" className="flex items-center gap-3" aria-label="My buddy and settings">
                <span className="grid h-11 w-11 place-items-center rounded-2xl text-[24px] shadow-sm" style={{ background: `${kid.mascot.color}33` }}>{kid.mascot.emoji}</span>
                <span className="text-[15px] font-semibold">{kid.mascot.name}</span>
              </NavLink>
              {kidMode && (
                <button onClick={() => setLocked(true)} className="k-card flex h-10 items-center gap-2 rounded-full px-4 text-[13px] font-medium">
                  <Lock size={14} /> Grown-ups
                </button>
              )}
            </header>
            <motion.main
              key={location.pathname.split("/").slice(0, 3).join("/")}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, ease: EASE }}
              className="mx-auto max-w-3xl px-5 pb-32 pt-6"
            >
              <Outlet />
            </motion.main>
            <KidNav />
          </>
        )}
        <WordSheet word={word} onClose={() => setWord(null)} />
        <GrownUpGate open={locked} onClose={() => setLocked(false)} p={p} />
      </div>
    </KidContext.Provider>
  );
}

function KidNav() {
  const { mascot } = useKid();
  const items: [string, string, ReactNode, boolean?][] = [
    ["/kid", "Home", <Home size={21} key="h" />, true],
    ["/kid/learn", "Learn", <BookOpen size={21} key="l" />],
    ["/kid/words", "Words", <Sparkles size={21} key="w" />],
    ["/kid/buddy", mascot.name, <MessageCircleHeart size={21} key="b" />],
    ["/kid/me", "Me", <UserRound size={21} key="m" />],
  ];
  return (
    <nav className="k-card fixed inset-x-3 bottom-3 z-40 mx-auto grid max-w-md grid-cols-5 rounded-[26px] p-1.5" aria-label="Child window">
      {items.map(([to, label, icon, end]) => (
        <NavLink key={to} to={to} end={end}
          className={({ isActive }) => cx("relative flex flex-col items-center gap-0.5 rounded-[20px] py-2 text-[11px] font-medium transition-colors", isActive ? "" : "k-muted")}>
          {({ isActive }) => (
            <>
              {isActive && <motion.span layoutId="kid-tab" className="k-soft absolute inset-0 rounded-[20px]" transition={{ type: "spring", stiffness: 500, damping: 38 }} />}
              <span className="relative">{icon}</span>
              <span className="relative max-w-full truncate px-1">{label}</span>
            </>
          )}
        </NavLink>
      ))}
    </nav>
  );
}

// ---------------------------------------------------------------- first visit: pick a buddy

export function BuddyPicker({ onDone }: { onDone?: () => void }) {
  const { p, teen } = useKid();
  const prefs = useSetPreferences(p.id);
  const [picked, setPicked] = useState(p.mascot ?? null);
  const list = teen ? [...MASCOTS.filter((m) => m.teen), ...MASCOTS.filter((m) => !m.teen)] : MASCOTS.filter((m) => !m.teen);
  const chosen = MASCOTS.find((m) => m.key === picked);

  return (
    <div className="mx-auto flex min-h-svh max-w-2xl flex-col justify-center px-5 py-10">
      <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.7, ease: EASE }}>
        <p className="k-muted text-[15px] font-medium">Hi {firstName(p.display_name)}!</p>
        <h1 className="mt-1 text-[clamp(2rem,6vw,3rem)] font-bold leading-[1.05] tracking-tight">
          {teen ? "Pick your guide" : "Pick your buddy!"}
        </h1>
        <p className="k-muted mt-3 max-w-md text-[16px] leading-relaxed">
          {teen
            ? "They'll answer your questions about your body, health and feelings. Only you can see what you ask."
            : "Your buddy helps you learn about your body, staying safe and new English words. You can change them any time."}
        </p>
      </motion.div>
      <div className="mt-8 grid grid-cols-3 gap-3 sm:grid-cols-4">
        {list.map((m, i) => (
          <motion.button
            key={m.key}
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ delay: 0.1 + i * 0.03, type: "spring", stiffness: 300, damping: 22 }}
            whileTap={{ scale: 0.94 }}
            onClick={() => setPicked(m.key)}
            aria-pressed={picked === m.key}
            className={cx("k-card flex flex-col items-center gap-1.5 rounded-[26px] py-4 transition-shadow", picked === m.key && "ring-[3px]")}
            style={picked === m.key ? { boxShadow: `0 0 0 3px ${m.color}` } : undefined}
          >
            <motion.span className="text-[42px] leading-none" animate={picked === m.key ? { rotate: [0, -10, 10, 0], scale: [1, 1.15, 1] } : {}} transition={{ duration: 0.6 }}>
              {m.emoji}
            </motion.span>
            <span className="text-[14px] font-semibold">{m.name}</span>
          </motion.button>
        ))}
      </div>
      <button
        disabled={!picked || prefs.isPending}
        onClick={() => picked && prefs.mutate({ mascot: picked }, { onSuccess: onDone })}
        className="k-btn mt-8 h-14 rounded-full text-[17px] font-semibold transition-opacity disabled:opacity-40"
      >
        {chosen ? `${chosen.name} it is!` : "Choose one"}
      </button>
    </div>
  );
}

// ---------------------------------------------------------------- the grown-up lock

function GrownUpGate({ open, onClose, p }: { open: boolean; onClose: () => void; p: Profile }) {
  const exit = useExitKidMode();
  const { signIn } = useAuthActions();
  const navigate = useNavigate();
  const [password, setPassword] = useState("");

  const submit = (e: FormEvent) => {
    e.preventDefault();
    exit.mutate(password, {
      onSuccess: ({ access_token }) => {
        signIn(access_token);
        navigate(`/app/p/${p.id}`, { replace: true });
      },
    });
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-[80] grid place-items-center p-5" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={onClose} />
          <motion.form
            onSubmit={submit}
            initial={{ y: 20, scale: 0.97 }}
            animate={{ y: 0, scale: 1 }}
            className="k-solid relative w-full max-w-sm rounded-[30px] p-6 shadow-2xl"
            role="dialog"
            aria-modal="true"
            aria-label="Grown-ups only"
          >
            <span className="k-soft grid h-12 w-12 place-items-center rounded-2xl"><Lock size={20} /></span>
            <h2 className="mt-4 text-[22px] font-bold tracking-tight">Grown-ups only</h2>
            <p className="k-muted mt-1 text-[14.5px] leading-relaxed">
              Type the password of the grown-up who opened {firstName(p.display_name)}'s window to go back.
            </p>
            <input
              type="password"
              autoFocus
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              aria-label="Grown-up's password"
              placeholder="Password"
              className="k-soft mt-5 h-12 w-full rounded-2xl px-4 text-[16px] outline-none ring-[var(--k-accent)] focus:ring-2"
            />
            {exit.isError && <p role="alert" className="mt-2 text-[13.5px] text-rose-600">{exit.error instanceof ApiError ? exit.error.message : "Something went wrong"}</p>}
            <div className="mt-5 flex gap-2">
              <button type="button" onClick={onClose} className="k-soft h-12 flex-1 rounded-full text-[15px] font-medium">Cancel</button>
              <button type="submit" disabled={!password || exit.isPending} className="k-btn h-12 flex-1 rounded-full text-[15px] font-semibold disabled:opacity-40">
                {exit.isPending ? "Checking…" : "Unlock"}
              </button>
            </div>
          </motion.form>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
