"use client";

import { useMemo } from "react";
import {
  Check,
  ListChecks,
} from "@phosphor-icons/react";

import type { AdmissionLessonBlock } from "@/data/admission/packages";
import { lessonActionItems, planItemKey } from "@/lib/admission/plan-items";
import { useAdmissionPlan } from "@/lib/admission/plan-client";

/**
 * This lesson's action items, in the working pane.
 *
 * `LessonChrome` gives every lesson a reading half and a working half, and a
 * course lesson puts its knowledge check in the working half. A package lesson
 * had nothing to put there but an empty note box — so the pane that is supposed
 * to be where you *do* something held the one thing most readers never touch,
 * while the actual work sat buried in the article beside it, several screens
 * down, drawn as boxes that could not be ticked.
 *
 * The steps are the package's answer to a quiz. They belong here.
 *
 * **This is the only place they are drawn.** They used to be rendered twice —
 * here as a tally and again inline in the article, tickable, sharing one tick
 * map — on the argument that the body's copy taught at the point of need. On
 * the page it read as one list printed twice: tick a box, meet it again a
 * screen later already ticked, and stop to work out whether it is the same
 * box. `LessonBody` now renders neither `checklist` nor a task's `steps`; what
 * stays there is the task *brief*, which is not a to-do.
 *
 * Which is why the groups below exist. A task's steps used to sit under the
 * task's own title in the article, and arriving here as a flat run they lost
 * the one thing that said what they were for. `lessonActionItems` already
 * carried `group` for exactly this and nothing had ever read it.
 *
 * This panel is now the only place a reader sees their steps. There used to be
 * a `/admission/plan` page underneath it that gathered every started package's
 * steps into one list; it is gone, so nothing here links out to a tally
 * elsewhere. The ticks themselves still live on the account
 * (`lib/admission/plan-client`), which is what the Telegram nudge reads.
 */
/**
 * Heading for the run a `checklist` block contributes. That block carries no
 * title of its own — its items are the lesson's work written back in the past
 * tense ("tekshirildi", "ochildi"), which is a confirmation pass, not a task.
 */
const CHECKLIST_LABEL = "Tekshiruv ro’yxati";

export function LessonSteps({
  blocks,
  packageSlug,
  lessonSlug,
  accent,
}: {
  blocks: AdmissionLessonBlock[];
  packageSlug: string;
  lessonSlug: string;
  accent: string;
}) {
  const { isTicked, toggle, loading } = useAdmissionPlan();
  const items = useMemo(() => lessonActionItems(blocks), [blocks]);

  // A body the paywall emptied, or a lesson that is pure reading. Rendering an
  // empty tracker would be worse than rendering none.
  if (items.length === 0) return null;

  const keys = items.map((item) => planItemKey(packageSlug, lessonSlug, item.id));
  const done = keys.filter((key) => isTicked(key)).length;
  const allDone = !loading && done === items.length;

  /**
   * Consecutive runs sharing a `group` — a task's steps under that task's
   * title, and the checklist under a label of its own, since the data gives it
   * no heading and a bare run after a headed one reads as an orphan.
   *
   * By runs rather than by key: the order here is the body's reading order,
   * and that is what makes a `~2` suffix land on the same repeat everywhere.
   * Bucketing by title would quietly reorder them.
   */
  const groups: { title: string; from: number; items: typeof items }[] = [];
  items.forEach((item, i) => {
    const title = item.group ?? CHECKLIST_LABEL;
    const last = groups[groups.length - 1];
    if (last && last.title === title) last.items.push(item);
    else groups.push({ title, from: i, items: [item] });
  });

  return (
    <section
      className={`rounded-2xl border border-border bg-card transition-opacity ${
        loading ? "pointer-events-none opacity-60" : ""
      }`}
      aria-label="Bu darsning qadamlari"
      aria-busy={loading || undefined}
    >
      <header className="flex items-center justify-between gap-2 border-b border-border/60 px-4 py-3">
        <h2 className="flex items-center gap-2 text-[13px] font-black tracking-tight text-foreground">
          <span
            className="flex size-6 shrink-0 items-center justify-center rounded-lg"
            style={{ backgroundColor: `color-mix(in oklab, ${accent} 14%, transparent)` }}
          >
            <ListChecks size={13} strokeWidth={2.5} style={{ color: accent }} aria-hidden />
          </span>
          Qadamlar
        </h2>
        {/* An unloaded tick map draws every box empty; "0/12" would state that
            as a fact and invite a reader to redo work they had already done. */}
        <span
          className="shrink-0 text-[11px] font-bold tabular-nums"
          style={{ color: allDone ? accent : undefined }}
        >
          {loading ? "…" : done}
          <span className={allDone ? "" : "text-muted-foreground"}>/{items.length}</span>
        </span>
      </header>

      {/* The pane is a fixed column on desktop and a tab on a phone; a long
          lesson's steps scroll inside the card rather than pushing the note pad
          off the bottom of either. */}
      <div className="max-h-[38vh] overflow-y-auto p-2">
        {groups.map((group) => (
          <section key={group.from} className="mt-2 first:mt-0">
            <h3 className="px-2 pb-1 text-[11px] font-black uppercase leading-snug tracking-wider text-muted">
              {group.title}
            </h3>
            <ul className="space-y-0.5">
              {group.items.map((item, j) => {
                const key = keys[group.from + j];
                const ticked = isTicked(key);
                return (
                  <li key={key}>
                    <button
                      type="button"
                      role="checkbox"
                      aria-checked={ticked}
                      onClick={() => toggle(key, !ticked)}
                      className="flex w-full items-start gap-2.5 rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-surface focus-visible:outline-none focus-visible:ring-2"
                      style={
                        {
                          "--tw-ring-color": `color-mix(in oklab, ${accent} 45%, transparent)`,
                        } as React.CSSProperties
                      }
                    >
                      <span
                        aria-hidden
                        className="mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-[5px] border transition-colors"
                        style={{
                          borderColor: ticked
                            ? accent
                            : `color-mix(in oklab, ${accent} 45%, var(--color-border))`,
                          backgroundColor: ticked ? accent : "var(--color-background)",
                        }}
                      >
                        {ticked ? <Check size={11} className="text-white" /> : null}
                      </span>
                      <span
                        className={`text-[12.5px] leading-relaxed transition-colors ${
                          ticked ? "text-muted-foreground line-through" : "text-foreground/85"
                        }`}
                      >
                        {item.text}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>

      {/* The one thing worth saying once every box is ticked. A footer that is
          empty the rest of the time would be a strip promising an action that
          never arrives, so it renders only then. */}
      {allDone && (
        <footer className="border-t border-border/60 px-4 py-2.5">
          <p className="text-[11px] font-semibold" style={{ color: accent }}>
            Bu darsning barcha qadamlari bajarildi.
          </p>
        </footer>
      )}
    </section>
  );
}
