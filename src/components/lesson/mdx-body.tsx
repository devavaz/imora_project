import { isValidElement, type ReactNode } from "react";
import { MDXRemote } from "next-mdx-remote/rsc";
import remarkGfm from "remark-gfm";
import {
  Callout,
  Flow,
  Steps,
  Step,
  Compare,
  Do,
  Dont,
  BandScale,
  KeyTerm,
  Figure,
  type CalloutType,
} from "@/components/lesson/blocks";
import { MarkBudget, Trace, bookComponents } from "@/components/book/blocks";
import type { ChapterCorpus } from "@/data/books/types";

/**
 * The one MDX renderer — sanitizer, element map, and the component that
 * compiles a body.
 *
 * Server-only (`next-mdx-remote/rsc`), but the compiled output is a plain
 * ReactNode, so a server page can render `<LessonBody>` and pass the result
 * into a client shell as a prop. That is how both readers work today:
 * `/courses/**` hands it to LessonShell, `/grammar` hands it to the stage.
 *
 * It lives here rather than in either route because the two must not drift —
 * a `<Callout>` has to mean the same thing in a course lesson and a
 * curriculum lesson, or authors are writing against two dialects of one
 * format.
 */

// Only these JSX components are allowed through; any other "<Tag" (or stray "<")
// is escaped so generated content can never break MDX compilation.
// `Worked`, `Trace` and `Problems` are the book blocks (src/components/book).
// They are allowed through for every body, not only a chapter's: a tag that
// parses on one surface and is escaped on another is two dialects of one
// format, which is the thing this module exists to prevent. An unresolved
// citation renders as plain prose — see `bookComponents`.
const ALLOWED = new Set(["Callout", "Flow", "Steps", "Step", "Compare", "Do", "Dont", "BandScale", "KeyTerm", "Figure", "Worked", "Trace", "Problems", "MarkBudget"]);
// Container components that need a matching close tag. (Flow/BandScale/Figure are
// self-closing and aren't balanced here.)
const CONTAINER_RE = /<(\/?)(Callout|Steps|Step|Compare|Do|Dont|KeyTerm|Worked|Trace)\b([^>]*)>/g;

// Generated prose sometimes mentions a component inline — e.g. "the <Do> example"
// — leaving a lone opener with no closer, which crashes the MDX parser. Walk a
// per-tag stack and escape ONLY the genuinely unmatched openers/closers, so
// well-formed pairs (a real <Compare><Do>…</Do></Compare>) still render.
function escapeOrphanContainers(t: string): string {
  const stacks: Record<string, number[]> = {};
  const orphans: number[] = [];
  let m: RegExpExecArray | null;
  CONTAINER_RE.lastIndex = 0;
  while ((m = CONTAINER_RE.exec(t)) !== null) {
    const [, slash, name, rest] = m;
    if (/\/\s*$/.test(rest)) continue; // self-closing <Tag … /> — already balanced
    const stack = (stacks[name] ??= []);
    if (slash === "/") {
      if (stack.length) stack.pop();
      else orphans.push(m.index); // closer with no opener
    } else {
      stack.push(m.index);
    }
  }
  for (const name in stacks) orphans.push(...stacks[name]); // openers with no closer
  // Escape right-to-left so earlier offsets stay valid.
  for (const off of orphans.sort((a, b) => b - a)) {
    t = `${t.slice(0, off)}&lt;${t.slice(off + 1)}`;
  }
  return t;
}

export function sanitizeMdx(s: string): string {
  let t = s.replace(/^```(mdx|markdown|md)?\s*/i, "").replace(/```\s*$/i, "");
  t = t.replace(/\{/g, "\\{").replace(/\}/g, "\\}");
  t = escapeOrphanContainers(t);
  t = t.replace(/<(\/?)([A-Za-z][\w-]*)/g, (m, slash, name) => (ALLOWED.has(name) ? m : `&lt;${slash}${name}`));
  t = t.replace(/<(?![A-Za-z/])/g, "&lt;");
  return t;
}

// Flatten React children to text (for detecting blockquote callout type).
function nodeText(node: ReactNode): string {
  if (node == null || node === false) return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(nodeText).join("");
  if (isValidElement(node)) return nodeText((node.props as { children?: ReactNode }).children);
  return "";
}

function calloutTypeFor(text: string): CalloutType {
  const t = text.trim().toLowerCase();
  if (/^(note|remember|key)\b/.test(t)) return "note";
  if (/^(warning|caution|avoid|common mistake|mistake|don'?t|pitfall)\b/.test(t)) return "warning";
  if (/^(example|e\.?g\.?|for example)\b/.test(t)) return "example";
  return "tip";
}

/**
 * The reading scale, and the only one a lesson body uses.
 *
 * This codebase had twenty sizes in play (8, 9, 9.5, 10, 10.5, 11, 11.5, 12,
 * 12.5, 13, 13.5, 14, 14.5, 15, 15.5, 16, 17, 19, 26, 28), which is a list,
 * not a scale. This is the scale, and every reading surface uses it:
 *
 *   h2   18  ·  h3   16  ·  body/li  15  ·  table/aside  14  ·  label  12
 *
 * The headings are deliberately quiet. A 20px `h2` over 15px prose is a 1.33
 * jump, and a body carrying several short headings — a job's six questions,
 * a lesson's four rules — reads as a stack of announcements at that ratio.
 * At 18 the heading is still unmistakably a heading and the page settles down.
 * Weight does the rest of the work: every level here is bold against prose
 * that is not.
 */
export const mdxComponents = {
  h1: (p: React.HTMLAttributes<HTMLHeadingElement>) => <h2 className="mt-8 mb-3 text-lg font-bold text-foreground" {...p} />,
  h2: (p: React.HTMLAttributes<HTMLHeadingElement>) => <h2 className="mt-8 mb-3 text-lg font-bold text-foreground" {...p} />,
  h3: (p: React.HTMLAttributes<HTMLHeadingElement>) => <h3 className="mt-6 mb-2 text-base font-bold text-foreground" {...p} />,
  p: (p: React.HTMLAttributes<HTMLParagraphElement>) => <p className="mb-3 text-[15px] leading-relaxed text-foreground/80" {...p} />,
  ul: (p: React.HTMLAttributes<HTMLUListElement>) => <ul className="mb-4 mt-3 space-y-2" {...p} />,
  ol: (p: React.OlHTMLAttributes<HTMLOListElement>) => <ol className="mb-4 mt-3 list-decimal space-y-2 pl-5" {...p} />,
  li: (p: React.LiHTMLAttributes<HTMLLIElement>) => <li className="text-[15px] leading-relaxed text-foreground/80 marker:text-amber-400" {...p} />,
  strong: (p: React.HTMLAttributes<HTMLElement>) => <strong className="font-bold text-foreground" {...p} />,
  blockquote: (p: React.HTMLAttributes<HTMLQuoteElement>) => (
    <Callout type={calloutTypeFor(nodeText(p.children))}>{p.children}</Callout>
  ),
  // Lesson visual components (usable in MDX).
  Callout,
  Flow,
  Steps,
  Step,
  Compare,
  Do,
  Dont,
  BandScale,
  KeyTerm,
  Figure,
  // Book blocks that need no corpus. `Worked` and `Problems` do, so they are
  // added per chapter by `bookComponents` inside `LessonBody`.
  Trace,
  MarkBudget,
  table: (p: React.HTMLAttributes<HTMLTableElement>) => (
    <div className="my-5 overflow-x-auto rounded-xl border border-border">
      <table className="w-full min-w-[28rem] border-collapse text-left text-sm leading-snug" {...p} />
    </div>
  ),
  thead: (p: React.HTMLAttributes<HTMLTableSectionElement>) => (
    <thead className="bg-secondary/50" {...p} />
  ),
  tbody: (p: React.HTMLAttributes<HTMLTableSectionElement>) => <tbody {...p} />,
  tr: (p: React.HTMLAttributes<HTMLTableRowElement>) => (
    <tr className="border-b border-border/60 last:border-0" {...p} />
  ),
  th: (p: React.HTMLAttributes<HTMLTableCellElement>) => (
    <th className="px-3 py-2.5 align-top font-bold text-foreground" {...p} />
  ),
  td: (p: React.HTMLAttributes<HTMLTableCellElement>) => (
    <td className="px-3 py-2.5 align-top text-foreground/80" {...p} />
  ),
  hr: () => <hr className="my-8 border-border/60" />,
  a: (p: React.AnchorHTMLAttributes<HTMLAnchorElement>) => <a className="font-medium text-primary hover:underline" {...p} />,
};

/**
 * Compile one MDX body. `source` is raw authored text — sanitized here, so no
 * caller has to remember to do it.
 */
export function LessonBody({ source, corpus }: { source: string; corpus?: ChapterCorpus }) {
  // A chapter's cited items reach `<Worked>` by closing over the snapshot,
  // not as props: MDX props are authored text, and an author cannot type a
  // passage into one. `corpus` is absent for every ordinary lesson, and the
  // map is then exactly what it always was.
  const components = corpus ? { ...mdxComponents, ...bookComponents(corpus) } : mdxComponents;
  return (
    <MDXRemote
      source={sanitizeMdx(source)}
      components={components}
      options={{ mdxOptions: { remarkPlugins: [remarkGfm] } }}
    />
  );
}
