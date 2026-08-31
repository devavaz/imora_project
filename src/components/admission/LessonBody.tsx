import { Check, Info, Quote, Timer, X } from "lucide-react";
import type { AdmissionLessonBlock } from "@/data/admission/packages";

/**
 * Renders the reading half of an admission lesson.
 *
 * The block union in `data/admission/packages` is closed, so this switch is
 * total — no MDX, no sanitizer, no `dangerouslySetInnerHTML`.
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

          // Boxes stay empty: these are the reader's to-dos, not a record of
          // what they've already done.
          case "checklist":
            return (
              <ul key={i} className="grid gap-2 rounded-xl border border-border bg-surface p-4">
                {block.items.map((item, j) => (
                  <li key={j} className="flex items-start gap-2.5">
                    <span
                      aria-hidden
                      className="mt-0.5 size-4 shrink-0 rounded-[5px] border bg-background"
                      style={{
                        borderColor: `color-mix(in oklab, ${accent} 45%, var(--color-border))`,
                      }}
                    />
                    <span className="text-[13px] leading-relaxed text-foreground/85">{item}</span>
                  </li>
                ))}
              </ul>
            );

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
                  <Info size={13} strokeWidth={2.5} aria-hidden />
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
                        <Check size={13} strokeWidth={3} aria-hidden />
                      ) : (
                        <X size={13} strokeWidth={3} aria-hidden />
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
                      <Timer size={12} strokeWidth={2.5} aria-hidden />
                      {block.minutes} daq
                    </span>
                  ) : null}
                </div>
                <ol className="mt-3 space-y-2">
                  {block.steps.map((step, j) => (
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
                      <span className="text-[14px] leading-relaxed text-foreground/85">
                        {step}
                      </span>
                    </li>
                  ))}
                </ol>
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
                <Quote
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
