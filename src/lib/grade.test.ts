import { describe, expect, it } from "vitest";

import { parseGradeJson } from "@/lib/grade";

/**
 * `grammarTags` was added to a prompt whose output cap is tight and whose
 * recovery path already existed. The field is last in the schema for one
 * reason, and this is where that reason is checked: a response cut short has
 * to cost the links, never a band.
 */
describe("parseGradeJson with grammarTags last", () => {
  const full =
    '{"criteria":[{"name":"Task Response","band":6.5,"comment":"c1"},' +
    '{"name":"Coherence and Cohesion","band":6,"comment":"c2"}],' +
    '"summary":"s","improvements":["a","b","c"],"grammarTags":["agreement","articles"]}';

  it("reads a complete response", () => {
    const parsed = parseGradeJson(full);
    expect((parsed.criteria as unknown[]).length).toBe(2);
    expect(parsed.grammarTags).toEqual(["agreement", "articles"]);
  });

  it("keeps every band when the cap lands inside grammarTags", () => {
    const cut = full.slice(0, full.indexOf('"grammarTags":[') + 20);
    const parsed = parseGradeJson(cut);
    const criteria = parsed.criteria as { band: number }[];
    expect(criteria.map((c) => c.band)).toEqual([6.5, 6]);
    expect(parsed.summary).toBe("s");
    expect(parsed.improvements).toEqual(["a", "b", "c"]);
  });

  it("keeps every band when the cap lands before grammarTags exists at all", () => {
    const cut = full.slice(0, full.indexOf('"grammarTags"'));
    const parsed = parseGradeJson(cut);
    expect((parsed.criteria as { band: number }[]).map((c) => c.band)).toEqual([6.5, 6]);
    // No tags is the correct outcome, not an error.
    expect(parsed.grammarTags).toBeUndefined();
  });

  it("still recovers a response cut mid-comment, as it did before", () => {
    const parsed = parseGradeJson(
      '{"criteria":[{"name":"Task Response","band":7,"comment":"the essay does not',
    );
    expect((parsed.criteria as { band: number }[])[0].band).toBe(7);
  });
});
