import { AnimatePresence, motion } from "motion/react";
import { BookOpen, Gamepad2, Home, Lock, MessageCircleHeart, Sparkles, UserRound } from "lucide-react";
import { type FormEvent, type ReactNode, useCallback, useMemo, useState } from "react";
import { Navigate, NavLink, Outlet, useLocation, useNavigate } from "react-router";
import { ApiError, type Profile } from "../../api/client";
import { useMe, useProfile } from "../../api/queries";
import { type WordCard, useEnglish, useExitKidMode } from "../../api/queries5";
import { cx } from "../../components/app/ui";
import { returnTo, useAuthActions, useSession } from "../../lib/auth";
import { firstName } from "../../lib/format";
import { tidyName } from "../../lib/theme";
import { useSpeech } from "../../lib/speech";
import { WordSheet } from "./Glossary";
import { type Kid, KidContext, useKid } from "./KidContext";
import { mascotOf } from "./mascots";
import { kidLook } from "./look";
import { interestOf, paletteStyle } from "./personal";
import { Setup } from "./Setup";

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

  if (!session) return <Navigate to="/login" replace state={returnTo(location.pathname)} />;
  if (loading || (id && profile.isLoading)) return <div data-no-translate className="kid min-h-svh" style={paletteStyle(null)} />;
  if (!id || !profile.data || profile.data.window !== "child") return <Navigate to="/app" replace />;
  return <KidShell p={{ ...profile.data, display_name: tidyName(profile.data.display_name) }} kidMode={session.kind === "child"} />;
}

function KidShell({ p, kidMode }: { p: Profile; kidMode: boolean }) {
  const { stage, classes, style, dark } = kidLook(p);
  const english = useEnglish(p.id);
  const speech = useSpeech();
  const [word, setWord] = useState<WordCard | null>(null);
  const [locked, setLocked] = useState(false);
  const openWord = useCallback((w: WordCard) => setWord(w), []);
  const kid: Kid = useMemo(
    () => ({
      p,
      stage,
      mascot: mascotOf(p.mascot, stage.look === "calm"),
      loves: (p.interests ?? []).map(interestOf).filter((i) => !!i),
      autoRead: stage.autoRead && !(p.dislikes ?? []).includes("loud"),
      kidMode,
      english: english.data,
      speech,
      openWord,
    }),
    [p, stage, kidMode, english.data, speech, openWord],
  );
  const location = useLocation();
  const needsSetup = !p.mascot || !p.kid_color;

  return (
    <KidContext.Provider value={kid}>
      <div data-no-translate className={cx(classes, "min-h-svh", dark && "[color-scheme:dark]")} style={style}>
        {needsSetup ? (
          <Setup />
        ) : (
          <>
            <header className="mx-auto flex max-w-3xl items-center justify-between px-5 pt-5">
              <NavLink to="/kid/me" className="flex items-center gap-3" aria-label="My buddy and settings">
                <span className="k-card grid h-12 w-12 place-items-center text-[26px]">{kid.mascot.emoji}</span>
                <span className="text-[16px] font-extrabold">{kid.mascot.name}</span>
              </NavLink>
              {kidMode && (
                <button onClick={() => setLocked(true)} className="k-btn k-btn-quiet flex h-10 items-center gap-2 rounded-full px-4 text-[13px] font-bold">
                  <Lock size={14} /> Grown-ups
                </button>
              )}
            </header>
            <motion.main
              key={location.pathname.split("/").slice(0, 3).join("/")}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, ease: EASE }}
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

/** The menu changes with age: toddlers get games, older children get lessons and the chat. */
function KidNav() {
  const { mascot, stage } = useKid();
  type Item = [string, string, ReactNode, boolean?];
  const home: Item = ["/kid", "Home", <Home size={22} key="h" />, true];
  const games: Item = ["/kid/games", "Games", <Gamepad2 size={22} key="g" />];
  const learn: Item = ["/kid/learn", stage.reads ? "Learn" : "Activities", <BookOpen size={22} key="l" />];
  const words: Item = ["/kid/words", "Words", <Sparkles size={22} key="w" />];
  const buddy: Item = ["/kid/buddy", mascot.name, <MessageCircleHeart size={22} key="b" />];
  const me: Item = ["/kid/me", "Me", <UserRound size={22} key="m" />];
  const items: Item[] =
    stage.key === "tot" ? [home, games, words, me]
      : stage.key === "little" ? [home, games, learn, words, buddy]
        : stage.key === "early" || stage.key === "middle" ? [home, learn, games, words, buddy]
          : [home, learn, words, buddy, me];
  return (
    <nav className="k-card fixed inset-x-3 bottom-3 z-40 mx-auto flex max-w-md p-1.5" aria-label="Child window">
      {items.map(([to, label, icon, end]) => (
        <NavLink key={to} to={to} end={end} className={({ isActive }) => cx("relative flex flex-1 flex-col items-center gap-0.5 rounded-[16px] py-2 text-[11.5px] font-bold", !isActive && "k-muted")}>
          {({ isActive }) => (
            <>
              {isActive && <motion.span layoutId="kid-tab" className="k-accent-bg absolute inset-0 rounded-[16px]" transition={{ type: "spring", stiffness: 500, damping: 38 }} />}
              <span className="relative">{icon}</span>
              <span className="relative max-w-full truncate px-1">{label}</span>
            </>
          )}
        </NavLink>
      ))}
    </nav>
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
          <div className="absolute inset-0 bg-black/45" onClick={onClose} />
          <motion.form onSubmit={submit} initial={{ y: 20 }} animate={{ y: 0 }} className="k-card relative w-full max-w-sm p-6" role="dialog" aria-modal="true" aria-label="Grown-ups only">
            <span className="k-tile grid h-12 w-12 place-items-center"><Lock size={20} /></span>
            <h2 className="mt-4 text-[22px] font-extrabold tracking-tight">Grown-ups only</h2>
            <p className="k-muted mt-1 text-[14.5px] font-semibold leading-relaxed">
              Type the password of the grown-up who opened {firstName(p.display_name)}'s space to go back.
            </p>
            <input
              type="password"
              autoFocus
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              aria-label="Grown-up's password"
              placeholder="Password"
              className="k-soft mt-5 h-12 w-full rounded-2xl border-2 border-transparent px-4 text-[16px] outline-none focus:border-[var(--k-ink)]"
            />
            {exit.isError && <p role="alert" className="k-bad mt-2 text-[13.5px] font-bold">{exit.error instanceof ApiError ? exit.error.message : "Something went wrong"}</p>}
            <div className="mt-5 flex gap-2">
              <button type="button" onClick={onClose} className="k-btn k-btn-quiet h-12 flex-1 rounded-full text-[15px] font-bold">Cancel</button>
              <button type="submit" disabled={!password || exit.isPending} className="k-btn h-12 flex-1 rounded-full text-[15px] font-extrabold disabled:opacity-40">
                {exit.isPending ? "Checking…" : "Unlock"}
              </button>
            </div>
          </motion.form>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
