import "@fontsource-variable/inter-tight";
import "@fontsource-variable/nunito";
import "@fontsource/instrument-serif/400.css";
import "@fontsource/instrument-serif/400-italic.css";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { RouterProvider } from "react-router";
import { Toaster } from "sonner";
import { ApiError } from "./api/client";
import "./index.css";
import { initLanguage } from "./lib/i18n";
import { router } from "./router";
import { useTheme } from "./lib/appearance";

function ThemedToaster() {
  const theme = useTheme();
  return <Toaster theme={theme} position="top-center" toastOptions={{ className: "!rounded-2xl !border-white/10 !bg-ink-900/95 !backdrop-blur-xl" }} />;
}

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      // Don't retry "not allowed" / "not found"; do retry network blips.
      retry: (count, err) => count < 2 && !(err instanceof ApiError && err.status >= 400 && err.status < 500),
    },
  },
});

initLanguage();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
      <ThemedToaster />
    </QueryClientProvider>
  </StrictMode>,
);
