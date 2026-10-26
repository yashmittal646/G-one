import createClient, { type Middleware } from "openapi-fetch";
import type { components, paths } from "./schema";

export type Schemas = components["schemas"];
export type Profile = Schemas["ProfileOut"];
export type DashboardCard = Schemas["DashboardCard"];
export type Appointment = Schemas["AppointmentOut"];

// ---------------------------------------------------------------- token storage

const TOKEN_KEY = "lifelong.token";

export type Session = { token: string; kind: "user" | "child"; sub: string; exp: number };

function decode(token: string): Session | null {
  try {
    const payload = JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
    if (payload.exp * 1000 < Date.now()) return null;
    return { token, kind: payload.kind, sub: payload.sub, exp: payload.exp };
  } catch {
    return null;
  }
}

export const tokenStore = {
  get(): Session | null {
    try {
      const t = localStorage.getItem(TOKEN_KEY);
      return t ? decode(t) : null;
    } catch {
      return null;
    }
  },
  set(token: string) {
    try {
      localStorage.setItem(TOKEN_KEY, token);
    } catch {
      /* private mode - session lasts until reload */
    }
    listeners.forEach((l) => l());
  },
  clear() {
    try {
      localStorage.removeItem(TOKEN_KEY);
    } catch {
      /* ignore */
    }
    listeners.forEach((l) => l());
  },
  subscribe(l: () => void) {
    listeners.add(l);
    return () => listeners.delete(l);
  },
};
const listeners = new Set<() => void>();

// ---------------------------------------------------------------- client

const auth: Middleware = {
  onRequest({ request }) {
    const s = tokenStore.get();
    if (s) request.headers.set("Authorization", `Bearer ${s.token}`);
    return request;
  },
  onResponse({ response }) {
    // Expired or revoked (e.g. password changed elsewhere): drop the session; the router redirects to login.
    if (response.status === 401 && tokenStore.get()) tokenStore.clear();
    return response;
  },
};

export const api = createClient<paths>({ baseUrl: "/api" });
api.use(auth);

// ---------------------------------------------------------------- errors

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

/** FastAPI errors are either {detail: "text"} or {detail: [{loc, msg}]} (validation). */
function messageOf(error: unknown): string {
  const detail = (error as { detail?: unknown })?.detail;
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail) && detail[0]?.msg) {
    const field = detail[0].loc?.at(-1);
    return field ? `${String(field).replace(/_/g, " ")}: ${detail[0].msg}` : detail[0].msg;
  }
  return "Something went wrong. Please try again.";
}

/** Unwrap an openapi-fetch result: returns data or throws a readable ApiError. */
export async function call<T>(p: Promise<{ data?: T; error?: unknown; response: Response }>): Promise<T> {
  let result;
  try {
    result = await p;
  } catch {
    throw new ApiError("Can't reach the server. Is the backend running?", 0);
  }
  // 502-504 come from the dev proxy (or a hosting gateway) when the backend itself is down.
  if ([502, 503, 504].includes(result.response.status) && typeof (result.error as { detail?: unknown })?.detail !== "string")
    throw new ApiError("Can't reach the server right now. Please make sure the backend is running, then try again.", result.response.status);
  if (result.error !== undefined || !result.response.ok) throw new ApiError(messageOf(result.error), result.response.status);
  return result.data as T;
}
