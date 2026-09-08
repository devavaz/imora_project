import "server-only";

import { FIELDS, fieldJobsBare } from "@/data/kasb/it";
import type { Bilingual, JobKind } from "@/data/kasb/layout";

import { shortlistIds, type IntentMap } from "./intent-core";

/**
 * The shortlist, resolved from bare job ids to something a card can draw.
 *
 * This runs on the server and nowhere else. The marks are 823 ids at most and
 * a name lives beside the coordinates that place its plate, so resolving one
 * means the whole corpus — ~115KB of field modules with every researched
 * answer merged in. A dashboard card that imported that to print three job
 * titles would put the career map inside `/home`'s bundle, which is the same
 * mistake the vocabulary corpus made before it moved behind an API route.
 */

export type ShortlistEntry = {
  id: string;
  name: Bilingual;
  kind: JobKind;
  fieldSlug: string;
  /** Chrome, so English at every language — same rule as the rail. */
  fieldLabel: string;
  href: string;
  intent: "goal" | "interested";
};

type IndexEntry = Omit<ShortlistEntry, "intent">;

let index: Map<string, IndexEntry> | null = null;

/**
 * Built once per instance and held. Job ids are unique across all 52 fields
 * (`kasb.test.ts` is where that stays true), so a bare id is enough to find
 * both the job and the field it belongs to.
 */
function jobIndex(): Map<string, IndexEntry> {
  if (index) return index;
  const built = new Map<string, IndexEntry>();
  for (const field of FIELDS) {
    for (const job of fieldJobsBare(field.slug)) {
      built.set(job.id, {
        id: job.id,
        name: job.name,
        kind: job.kind,
        fieldSlug: field.slug,
        fieldLabel: field.label,
        href: `/kasb/${field.slug}/${job.id}`,
      });
    }
  }
  index = built;
  return built;
}

/**
 * Goals first, then merely-interesting, and an id the corpus no longer carries
 * is dropped rather than drawn as a dead row — a job can be renamed or a field
 * reshaped, and the reader's saved mark outlives neither.
 */
export function resolveShortlist(intents: IntentMap, limit = 12): ShortlistEntry[] {
  const byId = jobIndex();
  const out: ShortlistEntry[] = [];
  for (const id of shortlistIds(intents)) {
    const entry = byId.get(id);
    if (!entry) continue;
    out.push({ ...entry, intent: intents[id] === "goal" ? "goal" : "interested" });
    if (out.length >= limit) break;
  }
  return out;
}

/** How many marks the reader has, before the display limit trims them. */
export function shortlistCount(intents: IntentMap): number {
  const byId = jobIndex();
  return shortlistIds(intents).filter((id) => byId.has(id)).length;
}
