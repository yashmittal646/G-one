import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useSyncExternalStore } from "react";
import { type Session, tokenStore } from "../api/client";

/** Current session (re-renders on login / logout / 401). */
export function useSession(): Session | null {
  return useSyncExternalStore(tokenStore.subscribe, () => tokenStore.get()?.token ?? null) ? tokenStore.get() : null;
}

export function useAuthActions() {
  const qc = useQueryClient();
  const signIn = useCallback(
    (token: string) => {
      qc.clear(); // never show the previous person's cached data
      tokenStore.set(token);
    },
    [qc],
  );
  const signOut = useCallback(() => {
    tokenStore.clear();
    qc.clear();
  }, [qc]);
  return { signIn, signOut };
}

/** Where a session belongs: parents/adults in /app, children (child session) in /kid. */
export function homeFor(session: Session | null) {
  if (!session) return "/login";
  return session.kind === "child" ? "/kid" : "/app";
}
