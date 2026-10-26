import { lazy, Suspense, type ReactNode } from "react";
import { createBrowserRouter, Navigate } from "react-router";
import { homeFor, useSession } from "./lib/auth";
import { ClaimPage, LoginPage, SignupPage } from "./pages/auth/AuthPages";
import { AppLayout, FamilyPage } from "./pages/app/AppLayout";
import KidHome from "./pages/kid/KidHome";
import { KidLayout } from "./pages/kid/KidLayout";
import HomePage from "./pages/app/Home";
import MedicinesPage from "./pages/app/Medicines";
import { PersonLayout, PersonOverview } from "./pages/app/Person";
import RecordsPage from "./pages/app/Records";
import SchedulePage from "./pages/app/Schedule";
import TimelinePage from "./pages/app/Timeline";
import { Skeleton } from "./components/app/ui";

// Heavy pages load on demand: the landing page (WebGL, scroll effects) and reports (charts).
const Landing = lazy(() => import("./pages/Landing"));
const ReportsPage = lazy(() => import("./pages/app/Reports"));
const HealthPage = lazy(() => import("./pages/app/Health"));
const AssistantPage = lazy(() => import("./pages/app/Assistant"));
const KidLearn = lazy(() => import("./pages/kid/Learn"));
const KidLesson = lazy(() => import("./pages/kid/Learn").then((m) => ({ default: m.LessonPage })));
const KidWords = lazy(() => import("./pages/kid/Words"));
const KidChat = lazy(() => import("./pages/kid/KidChat"));
const KidMe = lazy(() => import("./pages/kid/Me"));
const PersonSettingsPage = lazy(() => import("./pages/app/PersonSettings"));
const SettingsPage = lazy(() => import("./pages/app/Settings"));
const EmergencyPage = lazy(() => import("./pages/Emergency"));
const KidGames = lazy(() => import("./pages/kid/Games"));
const KidGame = lazy(() => import("./pages/kid/Games").then((m) => ({ default: m.GamePage })));

/** Logged-in visitors skip login/signup and go straight to their space. */
function GuestOnly({ children }: { children: ReactNode }) {
  const session = useSession();
  return session ? <Navigate to={homeFor(session)} replace /> : children;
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
  { path: "/emergency/:token", element: <Suspense fallback={null}><EmergencyPage /></Suspense> },
  {
    path: "/kid",
    element: <KidLayout />,
    children: [
      { index: true, element: <KidHome /> },
      { path: "learn", element: <Suspense fallback={null}><KidLearn /></Suspense> },
      { path: "learn/:slug", element: <Suspense fallback={null}><KidLesson /></Suspense> },
      { path: "words", element: <Suspense fallback={null}><KidWords /></Suspense> },
      { path: "buddy", element: <Suspense fallback={null}><KidChat /></Suspense> },
      { path: "me", element: <Suspense fallback={null}><KidMe /></Suspense> },
      { path: "games", element: <Suspense fallback={null}><KidGames /></Suspense> },
      { path: "games/:key", element: <Suspense fallback={null}><KidGame /></Suspense> },
      { path: "*", element: <Navigate to="/kid" replace /> },
    ],
  },
  {
    path: "/app",
    element: <AppLayout />,
    children: [
      { index: true, element: <HomePage /> },
      { path: "family", element: <FamilyPage /> },
      { path: "settings", element: <Suspense fallback={<Skeleton className="h-96" />}><SettingsPage /></Suspense> },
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
          { path: "settings", element: <Suspense fallback={<Skeleton className="h-96" />}><PersonSettingsPage /></Suspense> },
        ],
      },
    ],
  },
  { path: "*", element: <Navigate to="/" replace /> },
]);
