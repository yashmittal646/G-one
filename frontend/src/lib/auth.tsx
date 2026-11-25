import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useSyncExternalStore } from "react";
import { type Session, tokenStore } from "../api/client";
import { forgetDevice } from "./push";

/** Current session (re-renders on login / logout / 401). */
export function useSession(): Session | null {
  return useSyncExternalStore(tokenStore.subscribe, () => tokenStore.get()?.token ?? null) ? tokenStore.get() : null;
}

let signedOutOnPurpose = false;

/** Router state for the login page: where to return to after an interrupted session. Nothing after a deliberate
 * log-out, so the next person on this device isn't sent to the previous person's page. */
export const returnTo = (path: string) => (signedOutOnPurpose ? undefined : { from: path });

export function useAuthActions() {
  const qc = useQueryClient();
  const signIn = useCallback(
    (token: string) => {
      qc.clear(); // never show the previous person's cached data
      signedOutOnPurpose = false;
      tokenStore.set(token);
    },
    [qc],
  );
  const signOut = useCallback(() => {
    signedOutOnPurpose = true;
    forgetDevice();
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
