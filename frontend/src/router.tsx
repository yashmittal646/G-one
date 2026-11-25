import { lazy, Suspense, type ReactNode } from "react";
import { createBrowserRouter, Navigate, useLocation } from "react-router";
import { homeFor, useSession } from "./lib/auth";
import { ErrorPage, NotFoundPage, Root } from "./pages/Root";
import { Skeleton } from "./components/app/ui";

// Every page loads on demand, so the first visit downloads only what it shows.
const AppLayout = lazy(() => import("./pages/app/AppLayout").then((m) => ({ default: m.AppLayout })));
const FamilyPage = lazy(() => import("./pages/app/AppLayout").then((m) => ({ default: m.FamilyPage })));
const HomePage = lazy(() => import("./pages/app/Home"));
const MedicinesPage = lazy(() => import("./pages/app/Medicines"));
const PersonLayout = lazy(() => import("./pages/app/Person").then((m) => ({ default: m.PersonLayout })));
const PersonOverview = lazy(() => import("./pages/app/Person").then((m) => ({ default: m.PersonOverview })));
const RecordsPage = lazy(() => import("./pages/app/Records"));
const SchedulePage = lazy(() => import("./pages/app/Schedule"));
const TimelinePage = lazy(() => import("./pages/app/Timeline"));
const KidLayout = lazy(() => import("./pages/kid/KidLayout").then((m) => ({ default: m.KidLayout })));
const KidHome = lazy(() => import("./pages/kid/KidHome"));
const LoginPage = lazy(() => import("./pages/auth/AuthPages").then((m) => ({ default: m.LoginPage })));
const SignupPage = lazy(() => import("./pages/auth/AuthPages").then((m) => ({ default: m.SignupPage })));
const ClaimPage = lazy(() => import("./pages/auth/AuthPages").then((m) => ({ default: m.ClaimPage })));
const ForgotPasswordPage = lazy(() => import("./pages/auth/ResetPages").then((m) => ({ default: m.ForgotPasswordPage })));
const ResetPasswordPage = lazy(() => import("./pages/auth/ResetPages").then((m) => ({ default: m.ResetPasswordPage })));
const VerifyEmailPage = lazy(() => import("./pages/auth/ResetPages").then((m) => ({ default: m.VerifyEmailPage })));
const UnsubscribePage = lazy(() => import("./pages/auth/ResetPages").then((m) => ({ default: m.UnsubscribePage })));
const PrivacyPage = lazy(() => import("./pages/legal/Legal").then((m) => ({ default: m.PrivacyPage })));
const TermsPage = lazy(() => import("./pages/legal/Legal").then((m) => ({ default: m.TermsPage })));
const HelpPage = lazy(() => import("./pages/legal/Legal").then((m) => ({ default: m.HelpPage })));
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
const TeenSettingsPage = lazy(() => import("./pages/app/Settings").then((m) => ({ default: m.TeenSettingsPage })));
const EmergencyPage = lazy(() => import("./pages/Emergency"));
const KidGames = lazy(() => import("./pages/kid/Games"));
const KidGame = lazy(() => import("./pages/kid/Games").then((m) => ({ default: m.GamePage })));

/** Logged-in visitors skip login/signup and go straight to their space. */
function GuestOnly({ children }: { children: ReactNode }) {
  const session = useSession();
  const from = (useLocation().state as { from?: string } | null)?.from;
  if (!session) return children;
  // Back to the page they were on when the session ended (only ever one of our own pages).
  const back = session.kind === "user" && from && /^\/(app|kid|account)(\/|$)/.test(from) ? from : homeFor(session);
  return <Navigate to={back} replace />;
}

export const router = createBrowserRouter([
  {
    element: <Root />,
    errorElement: <ErrorPage />,
    children: [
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
      { path: "/forgot-password", element: <ForgotPasswordPage /> },
      { path: "/reset-password", element: <ResetPasswordPage /> },
      { path: "/account", element: <TeenSettingsPage /> },
      { path: "/unsubscribe", element: <UnsubscribePage /> },
      { path: "/privacy", element: <PrivacyPage /> },
      { path: "/terms", element: <TermsPage /> },
      { path: "/help", element: <HelpPage /> },
      { path: "/verify-email", element: <VerifyEmailPage /> },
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
      { path: "*", element: <NotFoundPage /> },
    ],
  },
]);
