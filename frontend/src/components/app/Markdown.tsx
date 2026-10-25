/** Minimal, safe Markdown for assistant replies: paragraphs, headings, bullet/numbered lists, **bold**, *italic*, `code`.
 * Builds React nodes (never injects HTML), and copes with half-streamed text. */
import { Fragment, type ReactNode } from "react";

type Wrap = (text: string, key: string) => ReactNode;

function inline(text: string, wrap?: Wrap, strong = "font-semibold text-white"): ReactNode[] {
  const out: ReactNode[] = [];
  const plain = (t: string, key: string | number) => (wrap ? wrap(t, String(key)) : t);
  const re = /(\*\*[^*]+\*\*|__[^_]+__|\*[^*\s][^*]*\*|`[^`]+`)/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(plain(text.slice(last, m.index), `t${last}`));
    const t = m[0];
    if (t.startsWith("**") || t.startsWith("__")) out.push(<strong key={m.index} className={strong}>{plain(t.slice(2, -2), `b${m.index}`)}</strong>);
    else if (t.startsWith("`")) out.push(<code key={m.index} className="rounded bg-white/[0.08] px-1 py-0.5 text-[0.92em]">{t.slice(1, -1)}</code>);
    else out.push(<em key={m.index}>{t.slice(1, -1)}</em>);
    last = m.index + t.length;
  }
  if (last < text.length) out.push(plain(text.slice(last), `t${last}`));
  return out;
}

type Block = { kind: "p" | "h" | "ul" | "ol"; lines: string[] };

function blocks(src: string): Block[] {
  const out: Block[] = [];
  for (const raw of src.replace(/\r/g, "").split("\n")) {
    const line = raw.trimEnd();
    const bullet = /^\s*[-*•]\s+(.*)$/.exec(line);
    const num = /^\s*\d+[.)]\s+(.*)$/.exec(line);
    const head = /^#{1,4}\s+(.*)$/.exec(line);
    const prev = out.at(-1);
    if (!line.trim()) out.push({ kind: "p", lines: [] });
    else if (head) out.push({ kind: "h", lines: [head[1]] });
    else if (bullet) prev?.kind === "ul" ? prev.lines.push(bullet[1]) : out.push({ kind: "ul", lines: [bullet[1]] });
    else if (num) prev?.kind === "ol" ? prev.lines.push(num[1]) : out.push({ kind: "ol", lines: [num[1]] });
    else if (prev?.kind === "p" && prev.lines.length) prev.lines.push(line);
    else out.push({ kind: "p", lines: [line] });
  }
  return out.filter((b) => b.lines.length);
}

/** `wrap` lets the child window turn known words into tappable glossary words. */
export function Markdown({ text, className = "text-[15px] leading-relaxed text-white/80", strong, wrap }: {
  text: string;
  className?: string;
  strong?: string;
  wrap?: Wrap;
}) {
  const md = (t: string) => inline(t, wrap, strong);
  return (
    <div className={`space-y-3 ${className}`}>
      {blocks(text).map((b, i) => {
        if (b.kind === "h") return <h4 key={i} className={`pt-1 font-semibold ${strong ?? "text-white"}`}>{md(b.lines[0].replace(/\*\*/g, ""))}</h4>;
        if (b.kind === "ul")
          return (
            <ul key={i} className="space-y-1.5">
              {b.lines.map((l, j) => (
                <li key={j} className="flex gap-2.5">
                  <span className="mt-[0.6em] h-1 w-1 shrink-0 rounded-full bg-current opacity-40" />
                  <span>{md(l)}</span>
                </li>
              ))}
            </ul>
          );
        if (b.kind === "ol")
          return (
            <ol key={i} className="space-y-1.5">
              {b.lines.map((l, j) => (
                <li key={j} className="flex gap-2.5">
                  <span className="w-4 shrink-0 text-right tabular-nums opacity-50">{j + 1}.</span>
                  <span>{md(l)}</span>
                </li>
              ))}
            </ol>
          );
        return <p key={i}>{b.lines.map((l, j) => <Fragment key={j}>{j > 0 && <br />}{md(l)}</Fragment>)}</p>;
      })}
    </div>
  );
}
