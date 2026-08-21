import { describe, expect, it } from "vitest";
import { FieldValue } from "./field-value";
import { applyDocumentUpdates } from "./patch";

describe("applyDocumentUpdates", () => {
  it("replaces the document when merge is false", () => {
    const next = applyDocumentUpdates({ xp: 10, keep: true }, { xp: 1 }, { merge: false });
    expect(next).toEqual({ xp: 1 });
  });

  it("merges top-level keys without deep-merging objects", () => {
    const next = applyDocumentUpdates(
      { a: { b: 1 }, xp: 1 },
      { a: { c: 2 } },
      { merge: true },
    );
    expect(next).toEqual({ a: { c: 2 }, xp: 1 });
  });

  it("increments missing numbers from zero", () => {
    const next = applyDocumentUpdates({}, { xp: FieldValue.increment(5) }, { merge: true });
    expect(next).toEqual({ xp: 5 });
  });

  it("increments existing numbers", () => {
    const next = applyDocumentUpdates(
      { xp: 10 },
      { xp: FieldValue.increment(3) },
      { merge: true },
    );
    expect(next).toEqual({ xp: 13 });
  });

  it("arrayUnions unique values", () => {
    const next = applyDocumentUpdates(
      { ids: ["a"] },
      { ids: FieldValue.arrayUnion("a", "b") },
      { merge: true },
    );
    expect(next).toEqual({ ids: ["a", "b"] });
  });

  it("deletes dotted paths", () => {
    const next = applyDocumentUpdates(
      { words: { hello: 1, world: 2 } },
      { "words.hello": FieldValue.delete() },
      { merge: true },
    );
    expect(next).toEqual({ words: { world: 2 } });
  });

  it("sets nested dotted paths", () => {
    const next = applyDocumentUpdates(
      {},
      { "meta.teacherUid": "abc" },
      { merge: true },
    );
    expect(next).toEqual({ meta: { teacherUid: "abc" } });
  });

  it("writes server timestamps as ISO strings", () => {
    const next = applyDocumentUpdates(
      {},
      { updatedAt: FieldValue.serverTimestamp() },
      { merge: true },
    );
    expect(typeof next.updatedAt).toBe("string");
    expect(Number.isNaN(Date.parse(String(next.updatedAt)))).toBe(false);
  });
});
