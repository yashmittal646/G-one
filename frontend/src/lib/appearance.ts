/** Light / dark appearance. The choice is remembered on this device; "system" follows the device setting. */
import { useSyncExternalStore } from "react";

export type ThemeChoice = "system" | "light" | "dark";
const KEY = "g-one.theme";
const listeners = new Set<() => void>();
const media = typeof window !== "undefined" ? window.matchMedia("(prefers-color-scheme: light)") : null;

function read(): ThemeChoice {
  try {
    const v = localStorage.getItem(KEY);
    return v === "light" || v === "dark" || v === "system" ? v : "dark";
  } catch {
    return "dark";
  }
}

const resolve = (c: ThemeChoice) => (c === "system" ? (media?.matches ? "light" : "dark") : c);

function apply() {
  const theme = resolve(read());
  const root = document.documentElement;
  root.dataset.theme = theme;
  root.style.colorScheme = theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", theme === "light" ? "#f4f1ea" : "#06060c");
  listeners.forEach((l) => l());
}

media?.addEventListener("change", () => read() === "system" && apply());

export function setTheme(choice: ThemeChoice) {
  try {
    localStorage.setItem(KEY, choice);
  } catch {
    /* private mode: still switches for this visit */
  }
  // A brief cross-fade instead of a hard flash.
  const root = document.documentElement;
  root.classList.add("theme-switching");
  apply();
  window.setTimeout(() => root.classList.remove("theme-switching"), 450);
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

/** What the person picked. */
export const useThemeChoice = () => useSyncExternalStore(subscribe, read, () => "dark" as ThemeChoice);
/** What is showing now. */
export const useTheme = (): "light" | "dark" =>
  useSyncExternalStore(subscribe, () => (document.documentElement.dataset.theme === "light" ? "light" : "dark"), () => "dark");
