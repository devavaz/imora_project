/**
 * Career-map Pro gate.
 *
 * The free set is a pure function of the field catalogue, so it is the same
 * on the server and in the browser and needs no session to compute — which is
 * what lets `/kasb/<field>` and `/kasb/<field>/<job>` stay statically
 * generated while still knowing which of them are behind the paywall.
 *
 * Imported by client components, so it reads `data/kasb/fields` and **not**
 * the `it.ts` barrel: that barrel pulls `content.ts`, which statically imports
 * all 55 fields' dossiers and citations. One import of `FIELDS` for a list of
 * slugs would ship every field's research to every visitor.
 */
import { FIELDS } from "@/data/kasb/fields";
import { isFreeKasbField, selectFreeKasbFields } from "@/lib/pro/access";

/**
 * The field slugs open to everyone — **named**, not taken from the hub's order.
 *
 * These were `FIELDS.slice(0, 1)`, which made "which field leads the hub" and
 * "which field is free" the same decision without saying so. Reordering the
 * catalogue for a product reason — putting `ai` first, which is a page-one
 * question about what a school-leaver should look at — then silently moved the
 * paywall onto it and put `it` behind it. Two decisions, two places.
 *
 * `it` is the free one because it is the field most readers arrive for, so the
 * sample is the one they wanted. `selectFreeKasbFields` still applies
 * `FREE_KASB_FIELDS` as the cap, and `free-sets.test.ts` fails if this list and
 * that count disagree.
 */
const FREE_FIELD_SLUGS = ["it"] as const;

export const FREE_KASB_FIELD_SLUGS: ReadonlySet<string> =
  selectFreeKasbFields(FREE_FIELD_SLUGS);

/** Whether this field's map and job readings are free for everyone. */
export function isKasbFieldFree(slug: string): boolean {
  return isFreeKasbField(FREE_KASB_FIELD_SLUGS, slug);
}
