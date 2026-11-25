/** `if (await ask("Delete this?"))` - a confirmation dialog in the app's own style instead of the browser's. */
import { useSyncExternalStore } from "react";
import { Button, Modal } from "./ui";

type Question = { text: string; action: string; answer: (ok: boolean) => void };

let current: Question | null = null;
const listeners = new Set<() => void>();
const set = (q: Question | null) => {
  current = q;
  listeners.forEach((l) => l());
};

/** Resolves true if they confirm. `action` is the button label, e.g. "Delete" (guessed from the text if left out). */
export function ask(text: string, action = /^(\w+)/.exec(text)?.[1] ?? "OK"): Promise<boolean> {
  current?.answer(false);
  return new Promise((resolve) => set({ text, action, answer: (ok) => { set(null); resolve(ok); } }));
}

export function AskHost() {
  const q = useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, () => current);
  return (
    <Modal open={!!q} onClose={() => q?.answer(false)} title="Are you sure?">
      <p className="text-[15px] leading-relaxed text-white/65">{q?.text}</p>
      <div className="mt-7 flex justify-end gap-2">
        <Button variant="ghost" onClick={() => q?.answer(false)}>Cancel</Button>
        <Button variant="danger" onClick={() => q?.answer(true)}>{q?.action}</Button>
      </div>
    </Modal>
  );
}
