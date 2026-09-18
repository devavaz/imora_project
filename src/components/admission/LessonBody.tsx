"use client";

import {
  Check,
  Info,
  ListChecks,
  Quotes,
  Timer,
  X,
} from "@phosphor-icons/react";
import type { AdmissionLessonBlock } from "@/data/admission/packages";

/**
 * Renders the reading half of an admission lesson.
 *
 * The block union in `data/admission/packages` is closed, so this switch is
 * total — no MDX, no sanitizer, no `dangerouslySetInnerHTML`.
 *
 * **The reader's to-dos are not here. They live once, in the working pane.**
 * Both halves of the screen used to draw them: `LessonSteps` listed every
 * action item on the right *and* this body repeated the same 1,608 checklist
 * items and 1,534 task steps inline, tickable, sharing one tick map. That was
 * argued for as teaching-at-the-point-of-need, but on the page it reads as one
 * list printed twice — the reader ticks a box, then meets it again a screen
 * later already ticked, and has to work out whether it is the same box.
 *
 * So the split is by *kind of thing*, not by position:
 *
 * - `checklist` is nothing but to-dos, so the body renders none of it.
 * - `task` is a brief — a title, a time budget and the artefact the work should
 *   leave behind (`result`, present on all 318 of them). That is teaching and
 *   it stays. Only its `steps` move, and the block points at where they went.
 *
 * `case "checklist"` therefore stays in the switch, returning nothing:
 * `admission.test.ts` reads the cases out of this file and requires one per
 * union member, and "handled, deliberately silent" is the honest encoding of
 * that — dropping the case would read as an unimplemented kind.
 */
export function LessonBody({
  blocks,
  accent,
}: {
  blocks: AdmissionLessonBlock[];
  accent: string;
}) {
  return (
    <div className="space-y-4">
      {blocks.map((block, i) => {
        switch (block.kind) {
          case "heading":
            return (
              <h2
                key={i}
                className="pt-3 text-base font-bold tracking-tight text-foreground first:pt-0"
              >
                {block.text}
              </h2>
            );

          case "paragraph":
            return (
              <p key={i} className="text-[15px] leading-relaxed text-foreground/85">
                {block.text}
              </p>
            );

          case "list":
            return block.ordered ? (
              <ol key={i} className="space-y-2">
                {block.items.map((item, j) => (
                  <li key={j} className="flex gap-3">
                    <span
                      aria-hidden
                      className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full text-[10px] font-black"
                      style={{
                        backgroundColor: `color-mix(in oklab, ${accent} 14%, transparent)`,
                        color: accent,
                      }}
                    >
                      {j + 1}
                    </span>
                    <span className="text-[15px] leading-relaxed text-foreground/85">{item}</span>
                  </li>
                ))}
              </ol>
            ) : (
              <ul key={i} className="space-y-2">
                {block.items.map((item, j) => (
                  <li key={j} className="flex gap-3">
                    <span
                      aria-hidden
                      className="mt-[9px] size-1.5 shrink-0 rounded-full"
                      style={{ backgroundColor: accent }}
                    />
                    <span className="text-[15px] leading-relaxed text-foreground/85">{item}</span>
                  </li>
                ))}
              </ul>
            );

          // Handled, and deliberately silent — see the note at the top. A
          // checklist is to-dos and nothing else, so the working pane owns it
          // outright and the article does not repeat it.
          case "checklist":
            return null;

          case "callout":
            return (
              <aside
                key={i}
                className="rounded-xl border p-4"
                style={{
                  borderColor: `color-mix(in oklab, ${accent} 28%, var(--color-border))`,
                  backgroundColor: `color-mix(in oklab, ${accent} 7%, transparent)`,
                }}
              >
                <p
                  className="mb-1 flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider"
                  style={{ color: accent }}
                >
                  <Info size={13} aria-hidden />
                  {block.title || "Note"}
                </p>
                <p className="text-[14px] leading-relaxed text-foreground/85">{block.text}</p>
              </aside>
            );

          // Comparison tables are the point of several lessons (six countries,
          // one row each), and a lesson pane is narrow. The scroller is on the
          // table's own wrapper so the page body never scrolls sideways.
          case "table":
            return (
              <figure key={i} className="space-y-2">
                <div className="-mx-1 overflow-x-auto rounded-xl border border-border px-px">
                  <table className="w-full min-w-[520px] border-collapse text-left text-[13px]">
                    <thead>
                      <tr>
                        {block.head.map((cell, j) => (
                          <th
                            key={j}
                            scope="col"
                            className="border-b border-border bg-surface px-3 py-2.5 text-[11px] font-black uppercase tracking-wider text-muted"
                          >
                            {cell}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {block.rows.map((row, j) => (
                        <tr key={j} className="border-b border-border/60 last:border-0">
                          {row.map((cell, k) => (
                            <td
                              key={k}
                              className={`px-3 py-2.5 align-top leading-relaxed ${
                                k === 0
                                  ? "font-semibold text-foreground"
                                  : "text-foreground/80"
                              }`}
                            >
                              {cell}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {block.caption ? (
                  <figcaption className="text-[12px] leading-relaxed text-muted">
                    {block.caption}
                  </figcaption>
                ) : null}
              </figure>
            );

          case "stats":
            return (
              <div
                key={i}
                className="grid gap-2 sm:grid-cols-2"
                style={
                  block.items.length === 3
                    ? { gridTemplateColumns: "repeat(auto-fit, minmax(9rem, 1fr))" }
                    : undefined
                }
              >
                {block.items.map((stat, j) => (
                  <div
                    key={j}
                    className="rounded-xl border border-border bg-surface p-3.5"
                  >
                    <p
                      className="text-2xl font-black tabular-nums tracking-tight"
                      style={{ color: accent }}
                    >
                      {stat.value}
                    </p>
                    <p className="mt-1 text-[13px] font-semibold leading-snug text-foreground">
                      {stat.label}
                    </p>
                    {stat.note ? (
                      <p className="mt-1 text-[11px] leading-relaxed text-muted">{stat.note}</p>
                    ) : null}
                  </div>
                ))}
              </div>
            );

          // Deliberately not accent-coloured: right and wrong read faster in
          // green/red than in whatever colour the track happens to be.
          case "compare":
            return (
              <div key={i} className="grid gap-2 sm:grid-cols-2">
                {(
                  [
                    { title: block.doTitle, items: block.doItems, good: true },
                    { title: block.dontTitle, items: block.dontItems, good: false },
                  ] as const
                ).map((side, j) => (
                  <div
                    key={j}
                    className={`rounded-xl border p-3.5 ${
                      side.good
                        ? "border-emerald-600/25 bg-emerald-500/[0.06]"
                        : "border-rose-600/25 bg-rose-500/[0.06]"
                    }`}
                  >
                    <p
                      className={`flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider ${
                        side.good
                          ? "text-emerald-700 dark:text-emerald-400"
                          : "text-rose-700 dark:text-rose-400"
                      }`}
                    >
                      {side.good ? (
                        <Check size={13} aria-hidden />
                      ) : (
                        <X size={13} aria-hidden />
                      )}
                      {side.title}
                    </p>
                    <ul className="mt-2 space-y-1.5">
                      {side.items.map((item, k) => (
                        <li
                          key={k}
                          className="text-[13px] leading-relaxed text-foreground/85"
                        >
                          {item}
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            );

          // The block that makes the package practical: something to do with a
          // laptop open, and the artefact it should leave behind.
          case "task":
            return (
              <section
                key={i}
                className="rounded-xl border-2 border-dashed p-4"
                style={{
                  borderColor: `color-mix(in oklab, ${accent} 35%, var(--color-border))`,
                }}
              >
                <div className="flex items-start justify-between gap-3">
                  <p
                    className="text-[11px] font-black uppercase tracking-wider"
                    style={{ color: accent }}
                  >
                    {block.title}
                  </p>
                  {block.minutes ? (
                    <span className="flex flex-none items-center gap-1 text-[11px] font-bold tabular-nums text-muted">
                      <Timer size={12} aria-hidden />
                      {block.minutes} daq
                    </span>
                  ) : null}
                </div>
                {/* The steps themselves are in the working pane. This says so
                    by name rather than by direction: that pane is a column
                    beside the article on a desktop and a tab behind it on a
                    phone, so "on the right" would be wrong for half the
                    readers. */}
                <p className="mt-3 flex items-center gap-1.5 text-[13px] font-semibold text-muted">
                  <ListChecks size={14} style={{ color: accent }} aria-hidden />
                  {block.steps.length} qadam — «Qadamlar» ro’yxatida belgilanadi
                </p>
                {block.result ? (
                  <p className="mt-3 border-t border-border pt-3 text-[13px] leading-relaxed text-muted">
                    <span className="font-bold text-foreground">Natija: </span>
                    {block.result}
                  </p>
                ) : null}
              </section>
            );

          case "quote":
            return (
              <blockquote
                key={i}
                className="border-l-2 pl-4"
                style={{ borderColor: accent }}
              >
                <Quotes
                  size={14}
                  aria-hidden
                  className="mb-1.5 text-muted"
                  style={{ color: accent }}
                />
                <p className="text-[15px] italic leading-relaxed text-foreground/85">
                  {block.text}
                </p>
                {block.attribution ? (
                  <footer className="mt-1.5 text-[12px] font-semibold text-muted">
                    {block.attribution}
                  </footer>
                ) : null}
              </blockquote>
            );
        }
      })}
    </div>
  );
}
