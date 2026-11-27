/** What wraps every page: tab titles, scroll position, the offline notice, and the error / not-found screens. */
import { AnimatePresence, motion } from "motion/react";
import { RotateCcw, WifiOff } from "lucide-react";
import { type ReactNode, Suspense, useEffect, useSyncExternalStore } from "react";
import { isRouteErrorResponse, Link, Outlet, useLocation, useRouteError } from "react-router";
import { AskHost } from "../components/app/ask";
import { LogoMark } from "../components/Logo";

const TITLES: [RegExp, string][] = [
  [/^\/login/, "Log in"],
  [/^\/signup/, "Create your account"],
  [/^\/claim/, "Set up your login"],
  [/^\/forgot-password/, "Forgot password"],
  [/^\/reset-password/, "Choose a new password"],
  [/^\/verify-email/, "Confirm your email"],
  [/^\/account/, "Account settings"],
  [/^\/unsubscribe/, "Stop reminder emails"],
  [/^\/privacy/, "Privacy policy"],
  [/^\/terms/, "Terms of use"],
  [/^\/help/, "Help"],
  [/^\/emergency\//, "Emergency health card"],
  [/^\/kid\/learn/, "Learn"],
  [/^\/kid\/games/, "Games"],
  [/^\/kid\/words/, "Words"],
  [/^\/kid/, "My space"],
  [/^\/app\/family/, "Family"],
  [/^\/app\/settings/, "Account settings"],
  [/\/records$/, "Records"],
  [/\/reports$/, "Reports & labs"],
  [/\/medicines$/, "Medicines"],
  [/\/health$/, "Vitals & growth"],
  [/\/schedule$/, "Check-ups & vaccines"],
  [/\/timeline$/, "Timeline"],
  [/\/assistant$/, "AI assistant"],
  [/^\/app\/p\/[^/]+\/settings$/, "Settings"],
  [/^\/app\/p\//, "Overview"],
  [/^\/app/, "Home"],
];

const online = {
  subscribe(l: () => void) {
    window.addEventListener("online", l);
    window.addEventListener("offline", l);
    return () => {
      window.removeEventListener("online", l);
      window.removeEventListener("offline", l);
    };
  },
  get: () => navigator.onLine,
};

function OfflineBanner() {
  const isOnline = useSyncExternalStore(online.subscribe, online.get, () => true);
  return (
    <AnimatePresence>
      {!isOnline && (
        <motion.div role="status" initial={{ y: -60 }} animate={{ y: 0 }} exit={{ y: -60 }}
          className="fixed inset-x-0 top-0 z-[90] flex items-center justify-center gap-2 bg-apricot px-4 py-2 text-[13.5px] font-medium text-ink-950">
          <WifiOff size={15} /> You're offline. Changes can't be saved until you reconnect.
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function Root() {
  const { pathname } = useLocation();
  useEffect(() => {
    const title = TITLES.find(([re]) => re.test(pathname))?.[1];
    document.title = title ? `${title} · G-one` : "G-one - health that grows with you";
  }, [pathname]);
  // New page, new scroll position. A person's tabs count as one page so switching tabs doesn't jump.
  const page = pathname.split("/").slice(0, 4).join("/");
  useEffect(() => {
    window.scrollTo(0, 0); // braces matter: newer Chrome returns a promise here, and an effect may not
  }, [page]);
  return (
    <>
      <OfflineBanner />
      <Suspense fallback={<div className="min-h-svh" />}>
        <Outlet />
      </Suspense>
      <AskHost />
    </>
  );
}

function Screen({ code, title, body, children }: { code: string; title: ReactNode; body: string; children?: ReactNode }) {
  return (
    <div className="grid min-h-svh place-items-center bg-[radial-gradient(ellipse_at_top,var(--color-glow),var(--color-ink-950)_70%)] px-6 text-center text-white">
      <div className="max-w-md">
        <LogoMark className="mx-auto h-11 w-11" />
        <p className="label mt-8">{code}</p>
        <h1 className="mt-3 text-[clamp(2rem,6vw,3rem)] font-semibold leading-[1.05] tracking-[-0.04em]">{title}</h1>
        <p className="mt-4 text-[15.5px] leading-relaxed text-white/55">{body}</p>
        <div className="mt-8 flex flex-wrap justify-center gap-2">
          {children}
          <Link to="/" reloadDocument className="inline-flex h-11 items-center rounded-full border hairline bg-white/[0.05] px-5 text-[14.5px] font-medium hover:bg-white/[0.09]">Go home</Link>
        </div>
      </div>
    </div>
  );
}

export function NotFoundPage() {
  useEffect(() => {
    document.title = "Page not found · G-one";
  }, []);
  return <Screen code="404" title={<>This page doesn't <span className="font-serif font-normal italic">exist</span></>} body="The link may be old or mistyped." />;
}

export function ErrorPage() {
  const error = useRouteError();
  const message = error instanceof Error ? error.message : "";
  // After a new version is deployed, an open tab may ask for files that are gone. One reload fixes it.
  const stale = /dynamically imported module|Importing a module script failed|error loading dynamically/i.test(message);
  useEffect(() => {
    console.error(error);
    if (!stale) return;
    try {
      const last = Number(sessionStorage.getItem("lifelong.reloaded") ?? 0);
      if (Date.now() - last > 30_000) {
        sessionStorage.setItem("lifelong.reloaded", String(Date.now()));
        location.reload();
      }
    } catch {
      /* storage blocked: the button below still works */
    }
  }, [error, stale]);

  if (isRouteErrorResponse(error) && error.status === 404) return <NotFoundPage />;
  return (
    <Screen code="Something broke" title={<>That wasn't <span className="font-serif font-normal italic">supposed</span> to happen</>}
      body={stale ? "A newer version of G-one is available. Reload to get it." : "Your saved records are safe. Try reloading the page."}>
      <button onClick={() => location.reload()} className="inline-flex h-11 items-center gap-2 rounded-full bg-white px-5 text-[14.5px] font-medium text-ink-950">
        <RotateCcw size={15} /> Reload
      </button>
    </Screen>
  );
}
