/**
 * Interface language. The screens are written in English; this swaps the words on screen for the chosen language
 * as they appear, so no screen needs changing and English stays exactly as written.
 *
 * - Only text the app itself shows is translated (it's looked up in the language file). People's own entries
 *   (names, notes) aren't in the file, so they stay as typed.
 * - Mark anything that must never change with data-no-translate.
 * - Dictionaries are loaded only when that language is picked.
 */
import { useSyncExternalStore } from "react";

export const LANGUAGES = [
  ["en", "English", "English"],
  ["hi", "हिन्दी", "Hindi"],
  ["bn", "বাংলা", "Bengali"],
  ["ta", "தமிழ்", "Tamil"],
  ["te", "తెలుగు", "Telugu"],
  ["kn", "ಕನ್ನಡ", "Kannada"],
] as const;
export type Lang = (typeof LANGUAGES)[number][0];

const KEY = "g-one.lang";
const ATTRS = ["placeholder", "aria-label", "title", "alt"] as const;
const SKIP = new Set(["SCRIPT", "STYLE", "TEXTAREA", "CODE", "PRE", "NOSCRIPT"]);

type Dict = { text: Record<string, string>; patterns: [RegExp, string][] };
let lang: Lang = "en";
let dict: Dict | null = null;
const listeners = new Set<() => void>();
// The English each node or attribute had, and what we wrote: if React changes it, the new English is picked up.
const original = new WeakMap<Node, string>();
const written = new WeakMap<Node, string>();
const originalAttr = new WeakMap<Element, Record<string, string>>();
const writtenAttr = new WeakMap<Element, Record<string, string>>();
const missing = new Set<string>();
const unitNodes = new WeakSet<Node>(); // pieces of a sentence with no whole-sentence entry: not reported one by one
const collect = (() => {
  try {
    return localStorage.getItem("g-one.i18n.collect") === "1";
  } catch {
    return false;
  }
})();

function read(): Lang {
  try {
    const v = localStorage.getItem(KEY);
    return (LANGUAGES.some(([k]) => k === v) ? v : "en") as Lang;
  } catch {
    return "en";
  }
}

const loaders: Record<Exclude<Lang, "en">, () => Promise<{ default: Record<string, string> }>> = {
  hi: () => import("../i18n/hi.json"),
  bn: () => import("../i18n/bn.json"),
  ta: () => import("../i18n/ta.json"),
  te: () => import("../i18n/te.json"),
  kn: () => import("../i18n/kn.json"),
};

/** Entries with {0}, {1} are patterns for text with something in the middle ("{0} years"). */
function compile(raw: Record<string, string>): Dict {
  const text: Record<string, string> = {};
  const patterns: [RegExp, string][] = [];
  for (const [en, out] of Object.entries(raw)) {
    if (!out || en.startsWith("_")) continue;
    if (/\{\d\}/.test(en)) {
      const re = en.replace(/[.*+?^$()|[\]\\]/g, "\\$&").replace(/\\?\{(\d)\\?\}/g, "(?<v$1>.+?)");
      patterns.push([new RegExp(`^${re}$`), out]);
    } else text[en] = out;
  }
  return { text, patterns };
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function lookup(en: string, report = true): string | null {
  if (!dict) return null;
  const hit = dict.text[en];
  if (hit) return hit;
  for (const [re, out] of dict.patterns) {
    const m = re.exec(en);
    if (m) return out.replace(/\{(\d)\}/g, (_, i) => lookup(m.groups?.[`v${i}`] ?? "", false) ?? m.groups?.[`v${i}`] ?? "");
  }
  // "🌅 Morning", "· high", "Notes:" - translate the words, keep the symbols around them.
  const wrap = /^([^\p{L}\p{N}"“(]+)?(.*?)([:.!?…]+)?$/u.exec(en);
  if (wrap && (wrap[1] || wrap[3]) && wrap[2]) {
    const inner = dict.text[wrap[2]] ?? (wrap[2] !== en ? lookup(wrap[2], false) : null);
    if (inner) return `${wrap[1] ?? ""}${inner}${wrap[3] ?? ""}`;
  }
  // "10 years · male", "Next 30 days · 2": each part on its own.
  if (en.includes(" · ")) {
    const parts = en.split(" · ");
    const out = parts.map((p) => lookup(p, false));
    if (out.some(Boolean)) return parts.map((p, i) => out[i] ?? p).join(" · ");
  }
  // Dates like "Wed, 9 Dec" or "9 Dec 2026": swap only the month and day names.
  if (/^[\w ,.:·→-]+$/.test(en) && /\d/.test(en) && [...MONTHS, ...DAYS].some((w) => new RegExp(`\\b${w}`).test(en))) {
    return en.replace(/\b([A-Z][a-z]{2,8})\b/g, (w) => dict!.text[w] ?? dict!.text[w.slice(0, 3)] ?? w);
  }
  if (collect && report && /[A-Za-z]{2}/.test(en)) missing.add(en);
  return null;
}

function translateText(node: Text) {
  const now = node.nodeValue ?? "";
  if (written.get(node) !== now) original.set(node, now); // new English from the app
  const en = original.get(node) ?? now;
  const core = en.trim();
  let out = en;
  if (lang !== "en" && core) {
    const t = lookup(core, !unitNodes.has(node));
    if (t) out = en.replace(core, t);
  }
  if (out !== now) {
    written.set(node, out);
    node.nodeValue = out;
  } else written.set(node, now);
}

function translateAttrs(el: Element) {
  for (const a of ATTRS) {
    const now = el.getAttribute(a);
    if (now == null) continue;
    const orig = originalAttr.get(el) ?? {};
    const wrote = writtenAttr.get(el) ?? {};
    if (wrote[a] !== now) orig[a] = now;
    const en = orig[a] ?? now;
    const out = lang !== "en" ? lookup(en.trim()) ?? en : en;
    wrote[a] = out;
    originalAttr.set(el, orig);
    writtenAttr.set(el, wrote);
    if (out !== now) el.setAttribute(a, out);
  }
}

/** Text that React splits around a name ("Hi ", name, "!") is translated as one sentence, so word order can change. */
function translateUnit(nodes: Text[]): boolean {
  for (const n of nodes) {
    const now = n.nodeValue ?? "";
    if (written.get(n) !== now) original.set(n, now);
  }
  const en = nodes.map((n) => original.get(n) ?? "").join("");
  const core = en.trim();
  if (!core) return true;
  const t = lang === "en" ? null : lookup(core);
  if (!t) {
    // No whole-sentence entry: put the English back, then try each piece on its own.
    for (const n of nodes) {
      unitNodes.add(n);
      const back = original.get(n) ?? "";
      if (n.nodeValue !== back) n.nodeValue = back;
      written.set(n, back);
    }
    return false;
  }
  const out = en.replace(core, t);
  nodes.forEach((n, i) => {
    const v = i === 0 ? out : "";
    if (n.nodeValue !== v) n.nodeValue = v;
    written.set(n, v);
  });
  return true;
}

function translateElement(el: Element) {
  translateAttrs(el);
  const kids = [...el.childNodes];
  const texts = kids.filter((k): k is Text => k.nodeType === Node.TEXT_NODE);
  if (texts.length >= 2 && texts.length === kids.length && translateUnit(texts)) return true;
  return false;
}

function skipped(el: Element | null): boolean {
  for (let e = el; e; e = e.parentElement) {
    if (SKIP.has(e.tagName) || e.hasAttribute("data-no-translate") || (e as HTMLElement).isContentEditable) return true;
  }
  return false;
}

function walk(root: Node) {
  if (root.nodeType === Node.TEXT_NODE) {
    if (!skipped(root.parentElement)) translateText(root as Text);
    return;
  }
  if (!(root instanceof Element) || skipped(root)) return;
  const done = new Set<Node>();
  const visit = (el: Element) => {
    if (translateElement(el)) el.childNodes.forEach((c) => done.add(c));
  };
  visit(root);
  const it = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT, {
    acceptNode: (n) => (n instanceof Element && (SKIP.has(n.tagName) || n.hasAttribute("data-no-translate")) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
  });
  for (let n = it.nextNode(); n; n = it.nextNode()) {
    if (n.nodeType === Node.TEXT_NODE) {
      if (!done.has(n)) translateText(n as Text);
    } else visit(n as Element);
  }
}

let observer: MutationObserver | null = null;
function watch() {
  if (observer) return;
  // Runs before the browser paints, so English never flashes.
  observer = new MutationObserver((records) => {
    for (const r of records) {
      if (r.type === "characterData") {
        const parent = r.target.parentElement;
        if (parent && [...parent.childNodes].filter((c) => c.nodeType === Node.TEXT_NODE).length >= 2) walk(parent);
        else walk(r.target);
      }
      else if (r.type === "attributes") translateAttrs(r.target as Element);
      else r.addedNodes.forEach(walk);
    }
  });
  observer.observe(document.documentElement, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: [...ATTRS] });
}

async function apply(next: Lang) {
  lang = next;
  dict = next === "en" ? null : compile((await loaders[next]()).default);
  if (lang !== next) return; // picked again while loading
  document.documentElement.lang = next;
  watch();
  observer?.takeRecords();
  walk(document.body);
  observer?.takeRecords(); // our own changes
  listeners.forEach((l) => l());
}

export function setLanguage(next: Lang) {
  try {
    localStorage.setItem(KEY, next);
  } catch {
    /* private mode: still switches for this visit */
  }
  void apply(next);
}

/** Call once at start-up, before the app renders. */
export function initLanguage() {
  const saved = read();
  watch();
  if (saved !== "en") void apply(saved);
  if (collect) (window as unknown as { __i18nMissing: () => string[] }).__i18nMissing = () => [...missing];
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
export const useLanguage = () => useSyncExternalStore(subscribe, () => lang, () => "en" as Lang);
/** For code that builds text itself (e.g. the AI's language). */
export const currentLanguage = () => lang;
