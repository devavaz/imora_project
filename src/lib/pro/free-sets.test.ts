import { describe, expect, it } from "vitest";

import { FIELDS } from "@/data/kasb/fields";
import { FREE_KASB_FIELD_SLUGS, isKasbFieldFree } from "@/lib/pro/kasb";
import { CLUSTERS } from "@/data/majors/layout";
import { FREE_MAJOR_CLUSTER_SLUGS, isMajorClusterFree } from "@/lib/pro/majors";
import { FREE_KASB_FIELDS, FREE_MAJOR_CLUSTERS } from "@/lib/pro/access";

/**
 * The free sets are computed from the catalogues themselves, which is what
 * keeps them the same on the server and in the browser — and also what makes
 * them silently sensitive to a reorder. Both failure modes are total and
 * neither shows up as an error: a bad slice locks the whole career map, or
 * opens all fifty fields.
 */
describe("free career-map fields", () => {
  it("is `it`, whatever order the hub happens to be in", () => {
    // Named in `lib/pro/kasb.ts`, not sliced off the front of the catalogue —
    // so putting a new field first on the hub (as `ai` is now) is a layout
    // change and nothing more.
    expect([...FREE_KASB_FIELD_SLUGS]).toEqual(["it"]);
    expect(isKasbFieldFree("it")).toBe(true);
    expect(FIELDS[0].slug, "this test would pass trivially if `it` led").not.toBe("it");
  });

  it("names as many fields as FREE_KASB_FIELDS allows", () => {
    // The list says which, the constant says how many. If someone raises the
    // count and forgets the list — or the reverse — the gate quietly keeps the
    // old set.
    expect(FREE_KASB_FIELD_SLUGS.size).toBe(FREE_KASB_FIELDS);
  });

  it("only names fields that exist", () => {
    const slugs = new Set(FIELDS.map((f) => f.slug));
    for (const slug of FREE_KASB_FIELD_SLUGS) {
      expect(slugs, `free field "${slug}" is not in the catalogue`).toContain(slug);
    }
  });

  it("locks every other field", () => {
    const locked = FIELDS.filter((f) => !isKasbFieldFree(f.slug));
    expect(locked.length).toBe(FIELDS.length - 1);
  });
});

describe("free majors-map clusters", () => {
  it("keeps IT as the named free sample", () => {
    expect([...FREE_MAJOR_CLUSTER_SLUGS]).toEqual(["ict"]);
    expect(isMajorClusterFree("ict")).toBe(true);
  });

  it("opens exactly the configured number of real clusters", () => {
    expect(FREE_MAJOR_CLUSTER_SLUGS.size).toBe(FREE_MAJOR_CLUSTERS);
    const slugs = new Set(CLUSTERS.map((cluster) => cluster.slug));
    for (const slug of FREE_MAJOR_CLUSTER_SLUGS) expect(slugs).toContain(slug);
    expect(CLUSTERS.filter((cluster) => !isMajorClusterFree(cluster.slug))).toHaveLength(
      CLUSTERS.length - FREE_MAJOR_CLUSTERS,
    );
  });
});
