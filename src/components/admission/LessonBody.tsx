"use client";

import { useMemo } from "react";
import { Check, Info, Quote, Timer, X } from "lucide-react";
import type { AdmissionLessonBlock } from "@/data/admission/packages";
import { lessonActionItemIndex, planItemKey } from "@/lib/admission/plan-items";
import { useAdmissionPlan } from "@/lib/admission/plan-client";

/**
 * Renders the reading half of an admission lesson.
 *
 * The block union in `data/admission/packages` is closed, so this switch is
 * total — no MDX, no sanitizer, no `dangerouslySetInnerHTML`.
 *
 * **`checklist` items and `task` steps are real checkboxes.** They were drawn
 * as boxes from the first version and could never be ticked: an `aria-hidden`
 * span that looked like a control, beside a right pane asking the reader to
 * write the same list out again by hand. The library already contains the work
 * — 255 checklists and 266 tasks across 25 countries — so the thing to build
 * was not another blank field but a tick on what was already written. State
 * lives in `lib/admission/plan-client` (device first, account second) and is
 * counted by `LessonSteps` in the working pane beside this article.
 */
export function LessonBody({
  blocks,
  accent,
  packageSlug,
  lessonSlug,
}: {
  blocks: AdmissionLessonBlock[];
  accent: string;
  /**
   * Which lesson this is. Both are needed to key a tick; without them the
   * checklists render exactly as they used to — inert — which is what a
   * preview or a paywalled empty body should do.
   */
  packageSlug?: string;
  lessonSlug?: string;
}) {
  const { isTicked, toggle } = useAdmissionPlan();
  // Ids come from the item text, so they only change when the lesson does.
  const ids = useMemo(() => lessonActionItemIndex(blocks), [blocks]);
  const interactive = Boolean(packageSlug && lessonSlug);

  /** The tick key for one item, or null where this body is not tickable. */
  const keyFor = (blockIndex: number, itemIndex: number): string | null => {
    if (!interactive) return null;
    const id = ids.get(`${blockIndex}:${itemIndex}`);
    return id ? planItemKey(packageSlug!, lessonSlug!, id) : null;
  };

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

          // The reader's to-dos, and a record of the ones they have done.
          case "checklist":
            return (
              <ul key={i} className="grid gap-1 rounded-xl border border-border bg-surface p-3">
                {block.items.map((item, j) => (
                  <ChecklistRow
                    key={j}
                    text={item}
                    accent={accent}
                    itemKey={keyFor(i, j)}
                    ticked={(k) => isTicked(k)}
                    onToggle={toggle}
                  />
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
                <ol className="mt-3 space-y-0.5">
                  {block.steps.map((step, j) => (
                    <TaskStepRow
                      key={j}
                      step={step}
                      number={j + 1}
                      accent={accent}
                      itemKey={keyFor(i, j)}
                      ticked={(k) => isTicked(k)}
                      onToggle={toggle}
                    />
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

/**
 * One checklist line.
 *
 * The whole row is the control, not just the box: these are read on a phone in
 * a narrow pane, and a 16px target beside tappable-looking text is the classic
 * way to make a checklist feel broken. `role="checkbox"` rather than a real
 * `<input>` because the box is drawn, and a native control styled out of
 * existence loses its own focus ring on the way.
 *
 * `itemKey` is null when the lesson is not tickable (no slugs — a preview, or a
 * body the paywall emptied); the row then renders as the inert box it always
 * was rather than offering a control that would silently do nothing.
 */
function ChecklistRow({
  text,
  accent,
  itemKey,
  ticked,
  onToggle,
}: {
  text: string;
  accent: string;
  itemKey: string | null;
  ticked: (key: string) => boolean;
  onToggle: (key: string, done: boolean) => void;
}) {
  const done = itemKey ? ticked(itemKey) : false;

  if (!itemKey) {
    return (
      <li className="flex items-start gap-2.5 px-1.5 py-1.5">
        <span
          aria-hidden
          className="mt-0.5 size-4 shrink-0 rounded-[5px] border bg-background"
          style={{ borderColor: `color-mix(in oklab, ${accent} 45%, var(--color-border))` }}
        />
        <span className="text-[13px] leading-relaxed text-foreground/85">{text}</span>
      </li>
    );
  }

  return (
    <li>
      <button
        type="button"
        role="checkbox"
        aria-checked={done}
        onClick={() => onToggle(itemKey, !done)}
        className="flex w-full items-start gap-2.5 rounded-lg px-1.5 py-1.5 text-left transition-colors hover:bg-background/70 focus-visible:outline-none focus-visible:ring-2"
        style={{ "--tw-ring-color": `color-mix(in oklab, ${accent} 45%, transparent)` } as React.CSSProperties}
      >
        <span
          aria-hidden
          className="mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-[5px] border transition-colors"
          style={{
            borderColor: done ? accent : `color-mix(in oklab, ${accent} 45%, var(--color-border))`,
            backgroundColor: done ? accent : "var(--color-background)",
          }}
        >
          {done ? <Check size={11} strokeWidth={3.5} className="text-white" /> : null}
        </span>
        <span
          className={`text-[13px] leading-relaxed transition-colors ${
            done ? "text-muted-foreground line-through" : "text-foreground/85"
          }`}
        >
          {text}
        </span>
      </button>
    </li>
  );
}

/**
 * One numbered step of a task block.
 *
 * The number badge doubles as the tick — the step is already indexed, and
 * adding a checkbox beside the numeral would mark the same line twice. Long
 * steps are dimmed rather than struck through: a struck three-line instruction
 * is hard to re-read, and a reader often does re-read the one they just did.
 */
function TaskStepRow({
  step,
  number,
  accent,
  itemKey,
  ticked,
  onToggle,
}: {
  step: string;
  number: number;
  accent: string;
  itemKey: string | null;
  ticked: (key: string) => boolean;
  onToggle: (key: string, done: boolean) => void;
}) {
  const done = itemKey ? ticked(itemKey) : false;

  const badge = (
    <span
      aria-hidden
      className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full text-[10px] font-black transition-colors"
      style={{
        backgroundColor: done ? accent : `color-mix(in oklab, ${accent} 14%, transparent)`,
        color: done ? "#fff" : accent,
      }}
    >
      {done ? <Check size={11} strokeWidth={3.5} /> : number}
    </span>
  );

  if (!itemKey) {
    return (
      <li className="flex gap-3 px-1.5 py-1.5">
        {badge}
        <span className="text-[14px] leading-relaxed text-foreground/85">{step}</span>
      </li>
    );
  }

  return (
    <li>
      <button
        type="button"
        role="checkbox"
        aria-checked={done}
        onClick={() => onToggle(itemKey, !done)}
        className="flex w-full gap-3 rounded-lg px-1.5 py-1.5 text-left transition-colors hover:bg-surface focus-visible:outline-none focus-visible:ring-2"
        style={{ "--tw-ring-color": `color-mix(in oklab, ${accent} 45%, transparent)` } as React.CSSProperties}
      >
        {badge}
        <span
          className={`text-[14px] leading-relaxed transition-colors ${
            done ? "text-muted-foreground" : "text-foreground/85"
          }`}
        >
          {step}
        </span>
      </button>
    </li>
  );
}
