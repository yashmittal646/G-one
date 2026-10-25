import { lazy, Suspense, type ReactNode } from "react";
import { createBrowserRouter, Navigate } from "react-router";
import { homeFor, useSession } from "./lib/auth";
import { ClaimPage, LoginPage, SignupPage } from "./pages/auth/AuthPages";
import { AppLayout, FamilyPage } from "./pages/app/AppLayout";
import HomePage from "./pages/app/Home";
import MedicinesPage from "./pages/app/Medicines";
import { ComingSoon, PersonLayout, PersonOverview } from "./pages/app/Person";
import RecordsPage from "./pages/app/Records";
import SchedulePage from "./pages/app/Schedule";
import TimelinePage from "./pages/app/Timeline";
import { Skeleton } from "./components/app/ui";

// Heavy pages load on demand: the landing page (WebGL, scroll effects) and reports (charts).
const Landing = lazy(() => import("./pages/Landing"));
const ReportsPage = lazy(() => import("./pages/app/Reports"));
const HealthPage = lazy(() => import("./pages/app/Health"));
const AssistantPage = lazy(() => import("./pages/app/Assistant"));

/** Logged-in visitors skip login/signup and go straight to their space. */
function GuestOnly({ children }: { children: ReactNode }) {
  const session = useSession();
  return session ? <Navigate to={homeFor(session)} replace /> : children;
}

function KidPlaceholder() {
  return (
    <div className="grid min-h-svh place-items-center bg-[linear-gradient(160deg,#ffe8cc,#ffd1dc_60%,#e9d5ff)] p-6 text-center text-[#3b1d3a]">
      <div>
        <div className="text-6xl">🦊</div>
        <h1 className="mt-4 text-2xl font-bold">The child window is coming soon!</h1>
        <p className="mt-2 opacity-70">Being built in phase 5.</p>
      </div>
    </div>
  );
}

export const router = createBrowserRouter([
  {
    path: "/",
    element: (
      <Suspense fallback={<div className="min-h-svh bg-ink-950" />}>
        <Landing />
      </Suspense>
    ),
  },
  { path: "/login", element: <GuestOnly><LoginPage /></GuestOnly> },
  { path: "/signup", element: <GuestOnly><SignupPage /></GuestOnly> },
  { path: "/claim", element: <GuestOnly><ClaimPage /></GuestOnly> },
  { path: "/kid/*", element: <KidPlaceholder /> },
  {
    path: "/app",
    element: <AppLayout />,
    children: [
      { index: true, element: <HomePage /> },
      { path: "family", element: <FamilyPage /> },
      {
        path: "p/:id",
        element: <PersonLayout />,
        children: [
          { index: true, element: <PersonOverview /> },
          { path: "records", element: <RecordsPage /> },
          { path: "reports", element: <Suspense fallback={<Skeleton className="h-96" />}><ReportsPage /></Suspense> },
          { path: "medicines", element: <MedicinesPage /> },
          { path: "health", element: <Suspense fallback={<Skeleton className="h-96" />}><HealthPage /></Suspense> },
          { path: "schedule", element: <SchedulePage /> },
          { path: "timeline", element: <TimelinePage /> },
          { path: "assistant", element: <Suspense fallback={<Skeleton className="h-96" />}><AssistantPage /></Suspense> },
          { path: "settings", element: <ComingSoon title="Settings" phase={6} /> },
        ],
      },
    ],
  },
  { path: "*", element: <Navigate to="/" replace /> },
]);
