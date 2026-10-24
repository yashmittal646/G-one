import { motion } from "motion/react";
import { Home, LogOut, Plus, UserRound, Users } from "lucide-react";
import { createContext, type ReactNode, useContext, useState } from "react";
import { Navigate, NavLink, Outlet, useLocation, useNavigate } from "react-router";
import { useMe, useProfiles } from "../../api/queries";
import { LogoMark } from "../../components/Logo";
import { Avatar, cx, Skeleton } from "../../components/app/ui";
import { useAuthActions, useSession } from "../../lib/auth";
import { firstName } from "../../lib/format";
import { ACCENTS, personAccent } from "../../lib/theme";
import { AddMemberModal } from "./AddMember";

/** Lets any page open the "add a child" dialog. */
const AddMemberContext = createContext<() => void>(() => {});
export const useOpenAddMember = () => useContext(AddMemberContext);

/** Living aurora behind the app: blurred colour fields drifting slowly (pure CSS transforms, cheap on the GPU). */
function AppBackground() {
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-[#07061a]">
      <div className="absolute -left-48 -top-48 h-[640px] w-[640px] rounded-full bg-violet-600/30 blur-[130px] [animation:drift_26s_ease-in-out_infinite] will-change-transform" />
      <div className="absolute -right-40 top-[18%] h-[560px] w-[560px] rounded-full bg-cyan-500/20 blur-[130px] [animation:drift_32s_ease-in-out_infinite_reverse] will-change-transform" />
      <div className="absolute bottom-[-260px] left-[22%] h-[600px] w-[600px] rounded-full bg-fuchsia-600/20 blur-[140px] [animation:drift_38s_ease-in-out_infinite] will-change-transform" />
      <div className="absolute bottom-[10%] right-[8%] h-[360px] w-[360px] rounded-full bg-amber-400/10 blur-[120px] [animation:drift_30s_ease-in-out_infinite_reverse] will-change-transform" />
      {/* faint dotted grid gives the glass something to refract */}
      <div className="absolute inset-0 opacity-[0.35] [background-image:radial-gradient(rgba(255,255,255,0.07)_1px,transparent_1px)] [background-size:28px_28px] [mask-image:radial-gradient(ellipse_at_center,black_30%,transparent_75%)]" />
    </div>
  );
}

export function AppLayout() {
  const session = useSession();
  const location = useLocation();
  const navigate = useNavigate();
  const { signOut } = useAuthActions();
  const me = useMe();
  const profiles = useProfiles();
  const [adding, setAdding] = useState(false);

  if (!session) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  if (session.kind === "child") return <Navigate to="/kid" replace />;

  const list = profiles.data ?? [];
  // A teen with their own login (and no one else to look after) lives in the child window.
  const ownIsTeen = list.length === 1 && list[0].role === "self" && list[0].window === "child";
  if (ownIsTeen) return <Navigate to="/kid" replace />;

  const logout = () => {
    signOut();
    navigate("/login", { replace: true });
  };

  return (
    <AddMemberContext.Provider value={() => setAdding(true)}>
      <AppBackground />
      <div className="min-h-svh lg:grid lg:grid-cols-[272px_1fr]">
        {/* ---------- Sidebar (desktop) */}
        <aside className="sticky top-0 hidden h-svh flex-col border-r hairline bg-white/[0.015] p-5 backdrop-blur-xl lg:flex">
          <NavLink to="/app" className="flex items-center gap-2.5 px-2 font-semibold">
            <LogoMark /> Lifelong
          </NavLink>

          <nav className="mt-8 space-y-1">
            <SideLink to="/app" end icon={<Home size={18} />}>Home</SideLink>
          </nav>

          <div className="mt-8 px-2 text-[11px] font-medium uppercase tracking-[0.18em] text-white/35">Family</div>
          <div className="mt-2 flex-1 space-y-1 overflow-y-auto">
            {profiles.isLoading && [0, 1].map((i) => <Skeleton key={i} className="h-12" />)}
            {list.map((p) => (
              <NavLink
                key={p.id}
                to={`/app/p/${p.id}`}
                className={({ isActive }) =>
                  cx("relative flex items-center gap-3 rounded-2xl px-2.5 py-2 transition-colors", isActive ? "bg-white/[0.08]" : "hover:bg-white/[0.04]")
                }
              >
                {({ isActive }) => (
                  <>
                    {isActive && (
                      <motion.span
                        layoutId="side-active"
                        className={cx("absolute left-0 top-2 bottom-2 w-1 rounded-full bg-gradient-to-b", ACCENTS[personAccent(p.id)].tile)}
                        transition={{ type: "spring", stiffness: 500, damping: 40 }}
                      />
                    )}
                    <Avatar name={p.display_name} emoji={p.avatar} size={36} seed={p.id} glow={isActive} />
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
          <header className="sticky top-0 z-30 flex items-center justify-between border-b hairline bg-ink-950/70 px-5 py-3 backdrop-blur-xl lg:hidden">
            <NavLink to="/app" className="flex items-center gap-2 font-semibold">
              <LogoMark className="h-6 w-6" /> Lifelong
            </NavLink>
            <button onClick={logout} className="text-[13px] text-white/55">Log out</button>
          </header>

          <motion.main
            key={location.pathname.split("/").slice(0, 4).join("/")}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
            className="mx-auto w-full max-w-6xl px-5 pb-32 pt-8 sm:px-8 lg:pb-16 lg:pt-12"
          >
            <Outlet />
          </motion.main>
        </div>
      </div>

      {/* ---------- Bottom tabs (mobile) */}
      <nav className="fixed inset-x-3 bottom-3 z-40 grid grid-cols-3 rounded-3xl border hairline bg-ink-900/85 p-1.5 backdrop-blur-xl lg:hidden">
        <TabLink to="/app" end icon={<Home size={20} />} label="Home" />
        <TabLink to="/app/family" icon={<Users size={20} />} label="Family" />
        <button onClick={() => setAdding(true)} className="flex flex-col items-center gap-0.5 rounded-2xl py-2 text-[11px] text-white/55">
          <Plus size={20} /> Add child
        </button>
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
      <h1 className="mb-6 text-[28px] font-semibold tracking-tight">Family</h1>
      <div className="space-y-2">
        {profiles.data?.map((p) => (
          <NavLink key={p.id} to={`/app/p/${p.id}`} className="flex items-center gap-3 rounded-2xl glass p-3.5">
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
