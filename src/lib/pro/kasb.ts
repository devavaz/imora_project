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
 * all 51 fields' dossiers and citations. One import of `FIELDS` for a list of
 * slugs would ship every field's research to every visitor.
 */
import { FIELDS } from "@/data/kasb/fields";
import { isFreeKasbField, selectFreeKasbFields } from "@/lib/pro/access";

/** Field slugs open to everyone, in the hub's own order. */
export const FREE_KASB_FIELD_SLUGS: ReadonlySet<string> = selectFreeKasbFields(
  FIELDS.map((f) => f.slug),
);

/** Whether this field's map and job readings are free for everyone. */
export function isKasbFieldFree(slug: string): boolean {
  return isFreeKasbField(FREE_KASB_FIELD_SLUGS, slug);
}
