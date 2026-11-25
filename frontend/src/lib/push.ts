/** Phone and desktop notifications for this browser. */
import { tokenStore } from "../api/client";

export const pushSupported = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

/** iPhones only allow notifications for sites added to the home screen. */
export const needsHomeScreen = () => /iPhone|iPad/.test(navigator.userAgent) && !window.matchMedia("(display-mode: standalone)").matches;

export async function currentSubscription() {
  if (!pushSupported()) return null;
  const reg = await navigator.serviceWorker.getRegistration("/");
  return (await reg?.pushManager.getSubscription()) ?? null;
}

const bytes = (key: string) => Uint8Array.from(atob(key.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));

/** Asks permission (must follow a tap) and returns what the server needs. */
export async function subscribe(key: string) {
  if ((await Notification.requestPermission()) !== "granted") throw new Error("Notifications are blocked for this site. Allow them in your browser's site settings, then try again.");
  await navigator.serviceWorker.register("/sw.js");
  const reg = await navigator.serviceWorker.ready;
  await (await reg.pushManager.getSubscription())?.unsubscribe();
  const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(key) });
  const { p256dh, auth } = sub.toJSON().keys ?? {};
  if (!p256dh || !auth) throw new Error("This browser can't receive notifications.");
  return { endpoint: sub.endpoint, p256dh, auth };
}

/** On a deliberate log-out: end the session on the server and stop this device's notifications. Never blocks leaving. */
export function forgetDevice() {
  const session = tokenStore.get();
  if (session?.kind !== "user") return;
  const post = (path: string, body?: unknown) =>
    fetch(`/api${path}`, {
      method: "POST",
      keepalive: true,
      headers: { Authorization: `Bearer ${session.token}`, "Content-Type": "application/json" },
      body: body ? JSON.stringify(body) : undefined,
    }).catch(() => undefined);
  void (async () => {
    const sub = await currentSubscription().catch(() => null);
    if (sub) {
      await post("/reminders/push/remove", { endpoint: sub.endpoint });
      await sub.unsubscribe().catch(() => undefined);
    }
    await post("/auth/logout");
  })();
}
