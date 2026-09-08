/**
 * The action items inside an admission lesson, and the stable ids they are
 * ticked by.
 *
 * Every lesson already carries the work: `checklist` blocks and the numbered
 * `steps` of a `task` block. Together that is 255 checklists and 266 tasks
 * across the library — a real, authored to-do list per country that used to
 * render as text nobody could tick, beside an empty note pad asking the reader
 * to write their own. This module is what turns the first into the second's
 * replacement.
 *
 * **Pure and content-free on purpose.** `LessonBody` computes ids in the
 * browser from the blocks it was handed; the API route and the plan page
 * compute the same ids on the server from `bodies.ts`. Importing that module is
 * 4.2MB (see its header), so the shared half must not touch it — only the
 * `AdmissionLessonBlock` *type*, which erases at build.
 *
 * ## Why the id is a hash of the text, not a position
 *
 * A key has to survive an edit to the lesson, because a reader's ticks outlive
 * the day the lesson was written. Of the two things that change, reordering and
 * inserting blocks is routine and rewording an item is rare — an index survives
 * neither, a text hash survives both. When an item genuinely is reworded its
 * tick drops, which is the honest outcome: the step is not the step they did.
 */

import type { AdmissionLessonBlock } from "@/data/admission/packages";

/** One tickable step. */
export interface PlanActionItem {
  /** Stable within its lesson — see the module note. */
  id: string;
  text: string;
  kind: "checklist" | "task";
  /** A task block's title; checklists are ungrouped. */
  group?: string;
  /** Where it sits in the body — how `LessonBody` finds an item's id again. */
  blockIndex: number;
  itemIndex: number;
}

/**
 * FNV-1a, 32-bit. Small, dependency-free and stable across Node and the
 * browser, which a `crypto.subtle` digest is not (it is async, and this runs
 * inside render).
 */
function hash(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    // The 32-bit FNV prime, as shifts: `h * 16777619` overflows a double's
    // integer range and starts rounding, which is not a hash any more.
    h = (h + ((h << 1) + (h << 4) + (h << 7) + (h << 8) + (h << 24))) >>> 0;
  }
  return h.toString(36).padStart(7, "0");
}

/**
 * Whitespace and case are not part of what a step *says*, so normalising them
 * out keeps a tick through a reflow or a capitalisation fix.
 */
function normalize(text: string): string {
  return text.trim().replace(/\s+/g, " ").toLowerCase();
}

/**
 * Every action item in one lesson, in reading order.
 *
 * Two items that normalise identically — a short "Ha" answered twice — would
 * hash to one id and tick together, so repeats take a `~n` suffix. The order is
 * the body's, so the suffix a given item gets is deterministic everywhere.
 */
export function lessonActionItems(blocks: AdmissionLessonBlock[]): PlanActionItem[] {
  const items: PlanActionItem[] = [];
  const seen = new Map<string, number>();

  const push = (
    text: string,
    kind: PlanActionItem["kind"],
    blockIndex: number,
    itemIndex: number,
    group?: string,
  ) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    const base = hash(normalize(trimmed));
    const n = (seen.get(base) ?? 0) + 1;
    seen.set(base, n);
    items.push({
      id: n === 1 ? base : `${base}~${n}`,
      text: trimmed,
      kind,
      group,
      blockIndex,
      itemIndex,
    });
  };

  blocks.forEach((block, b) => {
    if (block.kind === "checklist") {
      block.items.forEach((item, i) => push(item, "checklist", b, i));
    } else if (block.kind === "task") {
      block.steps.forEach((step, i) => push(step, "task", b, i, block.title));
    }
  });
  return items;
}

/**
 * `"<blockIndex>:<itemIndex>"` → id, for a renderer walking the blocks rather
 * than the flat list. Built from the same walk, so the two can never disagree
 * about which item a `~2` suffix belongs to.
 */
export function lessonActionItemIndex(blocks: AdmissionLessonBlock[]): Map<string, string> {
  const map = new Map<string, string>();
  for (const item of lessonActionItems(blocks)) {
    map.set(`${item.blockIndex}:${item.itemIndex}`, item.id);
  }
  return map;
}

/** How many things this lesson asks the reader to do. */
export function countLessonActions(blocks: AdmissionLessonBlock[]): number {
  return lessonActionItems(blocks).length;
}

/**
 * `italy/apply-through-universitaly#1a2b3c4`.
 *
 * Stored as a *dotted path* into the plan document's `items` map (`items.<key>`
 * — see `lib/db/patch`), so a key must never contain a `.` or it silently
 * splits into two levels of map. Slugs are kebab-case and the id is base36, so
 * none can; `parsePlanItemKey` rejects anything that does.
 */
export function planItemKey(packageSlug: string, lessonSlug: string, id: string): string {
  return `${packageSlug}/${lessonSlug}#${id}`;
}

const KEY_RE = /^([a-z0-9-]{1,64})\/([a-z0-9-]{1,96})#([a-z0-9]{1,12}(?:~\d{1,2})?)$/;

export interface ParsedPlanItemKey {
  packageSlug: string;
  lessonSlug: string;
  id: string;
}

/** Null for anything that is not a key this app writes. */
export function parsePlanItemKey(key: unknown): ParsedPlanItemKey | null {
  if (typeof key !== "string") return null;
  const m = KEY_RE.exec(key);
  return m ? { packageSlug: m[1], lessonSlug: m[2], id: m[3] } : null;
}
