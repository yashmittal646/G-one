import { motion } from "motion/react";
import { Home, LogOut, Plus, Settings, UserRound, Users } from "lucide-react";
import { createContext, type ReactNode, Suspense, useContext, useEffect, useState } from "react";
import { Navigate, NavLink, Outlet, useLocation, useNavigate } from "react-router";
import { useMe, useProfiles } from "../../api/queries";
import { Wordmark } from "../../components/Logo";
import { Avatar, cx, Skeleton } from "../../components/app/ui";
import { returnTo, useAuthActions, useSession } from "../../lib/auth";
import { firstName } from "../../lib/format";
import { ShaderBackground } from "../../components/ShaderBackground";
import { AddMemberModal } from "./AddMember";
import { ThemeToggle } from "../../components/ThemeToggle";
import { LanguageMenu } from "../../components/LanguageMenu";

/** Lets any page open the "add a child" dialog. */
const AddMemberContext = createContext<() => void>(() => {});
export const useOpenAddMember = () => useContext(AddMemberContext);

/** The landing page's aurora shader, dimmed so dense content stays readable - one visual world across the product. */
function AppBackground() {
  return (
    <>
      <ShaderBackground />
      {/* A tinted veil over the aurora (colours per theme live in index.css under html.in-app). */}
      <div aria-hidden className="app-veil pointer-events-none fixed inset-0 -z-10" />
    </>
  );
}

export function AppLayout() {
  useEffect(() => {
    document.documentElement.classList.add("in-app");
    return () => document.documentElement.classList.remove("in-app");
  }, []);
  const session = useSession();
  const location = useLocation();
  const navigate = useNavigate();
  const { signOut } = useAuthActions();
  const me = useMe();
  const profiles = useProfiles();
  const [adding, setAdding] = useState(false);

  if (!session) return <Navigate to="/login" replace state={returnTo(location.pathname)} />;
  if (session.kind === "child") return <Navigate to="/kid" replace />;

  const list = profiles.data ?? [];
  // A teen with their own login (and no one else to look after) lives in the child window.
  const ownIsTeen = list.length === 1 && list[0].role === "self" && list[0].window === "child";
  if (ownIsTeen) return <Navigate to={location.pathname === "/app/settings" ? "/account" : "/kid"} replace />;

  const logout = () => {
    signOut();
    navigate("/login", { replace: true });
  };

  return (
    <AddMemberContext.Provider value={() => setAdding(true)}>
      <AppBackground />
      <div className="grain min-h-svh lg:grid lg:grid-cols-[272px_1fr]">
        {/* ---------- Sidebar (desktop) */}
        <aside className="app-side sticky top-0 hidden h-svh flex-col border-r hairline p-5 backdrop-blur-xl lg:flex">
          <div className="flex items-center justify-between">
            <NavLink to="/app" className="flex items-center gap-2.5 px-2 font-semibold">
              <Wordmark />
            </NavLink>
            <div className="flex items-center">
              <LanguageMenu />
              <ThemeToggle className="h-8 w-8" />
            </div>
          </div>

          <nav className="mt-8 space-y-1">
            <SideLink to="/app" end icon={<Home size={18} />}>Home</SideLink>
            <SideLink to="/app/settings" icon={<Settings size={18} />}>Settings</SideLink>
          </nav>

          <div className="label mt-8 px-2">Family</div>
          <div className="mt-2 flex-1 space-y-1 overflow-y-auto">
            {profiles.isLoading && [0, 1].map((i) => <Skeleton key={i} className="h-12" />)}
            {list.map((p) => (
              <NavLink
                key={p.id}
                to={`/app/p/${p.id}`}
                className={({ isActive }) =>
                  cx("relative flex items-center gap-3 rounded-2xl px-2.5 py-2 transition-colors", isActive ? "text-white" : "text-white/75 hover:bg-white/[0.035]")
                }
              >
                {({ isActive }) => (
                  <>
                    {isActive && (
                      <motion.span
                        layoutId="side-active"
                        className="absolute inset-0 rounded-2xl border border-white/[0.08] bg-white/[0.06]"
                        transition={{ type: "spring", stiffness: 500, damping: 40 }}
                      />
                    )}
                    <span className="relative"><Avatar name={p.display_name} emoji={p.avatar} size={34} /></span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[14px] font-medium">{p.role === "self" ? `${firstName(p.display_name)} (you)` : p.display_name}</span>
                      <span className="block text-[12px] text-white/40">{p.age} {p.age === 1 ? "year" : "years"}</span>
                    </span>
                  </>
                )}
              </NavLink>
            ))}
            <button onClick={() => setAdding(true)} className="flex w-full items-center gap-3 rounded-2xl px-2.5 py-2 text-[14px] text-white/55 transition-colors hover:bg-white/[0.04] hover:text-white">
              <span className="grid h-[34px] w-[34px] place-items-center rounded-full border border-dashed border-white/25">
                <Plus size={16} />
              </span>
              Add a child
            </button>
          </div>

          <div className="mt-4 flex items-center gap-3 rounded-2xl border hairline bg-white/[0.03] p-3">
            <Avatar name={me.data?.full_name ?? "?"} size={34} seed={me.data?.id ?? "me"} />
            <div className="min-w-0 flex-1">
              <div className="truncate text-[13.5px] font-medium">{me.data?.full_name ?? "…"}</div>
              <div className="truncate text-[12px] text-white/40">{me.data?.email}</div>
            </div>
            <button onClick={logout} aria-label="Log out" title="Log out" className="grid h-8 w-8 place-items-center rounded-full text-white/50 hover:bg-white/10 hover:text-white">
              <LogOut size={16} />
            </button>
          </div>
        </aside>

        {/* ---------- Content */}
        <div className="min-w-0">
          <header className="app-side sticky top-0 z-30 flex items-center justify-between border-b hairline bg-ink-950/70 px-5 py-3 backdrop-blur-xl lg:hidden">
            <NavLink to="/app" className="flex items-center gap-2 font-semibold">
              <Wordmark mark="h-6 w-6" />
            </NavLink>
            <div className="flex items-center gap-2">
              <LanguageMenu />
              <ThemeToggle className="h-8 w-8" />
              <button onClick={logout} className="text-[13px] text-white/55">Log out</button>
            </div>
          </header>

          <motion.main
            key={location.pathname.split("/").slice(0, 4).join("/")}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
            className="mx-auto w-full max-w-6xl px-5 pb-32 pt-8 sm:px-8 lg:pb-16 lg:pt-12"
          >
            <Suspense fallback={<Skeleton className="h-96 rounded-[24px]" />}>
              <Outlet />
            </Suspense>
          </motion.main>
        </div>
      </div>

      {/* ---------- Bottom tabs (mobile) */}
      <nav className="app-side fixed inset-x-3 bottom-3 z-40 grid grid-cols-4 rounded-3xl border hairline bg-ink-900/85 p-1.5 backdrop-blur-xl lg:hidden">
        <TabLink to="/app" end icon={<Home size={20} />} label="Home" />
        <TabLink to="/app/family" icon={<Users size={20} />} label="Family" />
        <button onClick={() => setAdding(true)} className="flex flex-col items-center gap-0.5 rounded-2xl py-2 text-[11px] text-white/55">
          <Plus size={20} /> Add child
        </button>
        <TabLink to="/app/settings" icon={<Settings size={20} />} label="Settings" />
      </nav>

      <AddMemberModal open={adding} onClose={() => setAdding(false)} />
    </AddMemberContext.Provider>
  );
}

function SideLink({ to, end, icon, children }: { to: string; end?: boolean; icon: ReactNode; children: ReactNode }) {
  return (
    <NavLink
      to={to}
      end={end}
      className={({ isActive }) => cx("flex items-center gap-3 rounded-2xl px-3 py-2.5 text-[14.5px] transition-colors", isActive ? "bg-white/[0.08] text-white" : "text-white/60 hover:bg-white/[0.04] hover:text-white")}
    >
      {icon}
      {children}
    </NavLink>
  );
}

function TabLink({ to, end, icon, label }: { to: string; end?: boolean; icon: ReactNode; label: string }) {
  return (
    <NavLink to={to} end={end} className={({ isActive }) => cx("flex flex-col items-center gap-0.5 rounded-2xl py-2 text-[11px] transition-colors", isActive ? "bg-white/[0.09] text-white" : "text-white/55")}>
      {icon}
      {label}
    </NavLink>
  );
}

export function FamilyPage() {
  const profiles = useProfiles();
  const openAdd = useOpenAddMember();
  return (
    <div>
      <h1 className="mb-6 text-[clamp(1.9rem,4vw,2.6rem)] font-semibold tracking-[-0.035em]">Your <span className="font-serif font-normal italic text-gradient">family</span></h1>
      <div className="space-y-2">
        {profiles.data?.map((p) => (
          <NavLink key={p.id} to={`/app/p/${p.id}`} className="flex items-center gap-3 rounded-2xl accent-card p-3.5 transition-colors hover:bg-white/[0.05]">
            <Avatar name={p.display_name} emoji={p.avatar} seed={p.id} />
            <div className="flex-1">
              <div className="font-medium">{p.display_name}{p.role === "self" && " (you)"}</div>
              <div className="text-[13px] text-white/45">{p.age} years</div>
            </div>
            <UserRound size={16} className="text-white/30" />
          </NavLink>
        ))}
        <button onClick={openAdd} className="flex w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-white/20 p-4 text-white/60">
          <Plus size={16} /> Add a child
        </button>
      </div>
    </div>
  );
}
