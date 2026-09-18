import { describe, expect, it } from "vitest";

import type { AdmissionLessonBlock } from "@/data/admission/packages";
import {
  lessonActionItems,
  parsePlanItemKey,
  planItemKey,
} from "./plan-items";

const checklist = (...items: string[]): AdmissionLessonBlock => ({ kind: "checklist", items });
const task = (title: string, ...steps: string[]): AdmissionLessonBlock => ({
  kind: "task",
  title,
  steps,
});
const prose: AdmissionLessonBlock = { kind: "paragraph", text: "Ignored." };

describe("lessonActionItems", () => {
  it("takes checklist items and task steps, and nothing else", () => {
    const items = lessonActionItems([
      prose,
      checklist("Universitaly’da ro’yxatdan o’ting", "DoV so’rang"),
      { kind: "list", items: ["not a to-do"] },
      task("Bugungi ish", "Kodice fiscale oling"),
    ]);
    expect(items.map((i) => i.text)).toEqual([
      "Universitaly’da ro’yxatdan o’ting",
      "DoV so’rang",
      "Kodice fiscale oling",
    ]);
    expect(items.map((i) => i.kind)).toEqual(["checklist", "checklist", "task"]);
    expect(items[2].group).toBe("Bugungi ish");
  });

  it("keeps an id when the blocks around it move", () => {
    const item = checklist("Pasport muddatini tekshiring");
    const before = lessonActionItems([prose, item, task("Ish", "A")]);
    const after = lessonActionItems([task("Ish", "A"), prose, item]);
    const find = (list: ReturnType<typeof lessonActionItems>) =>
      list.find((i) => i.text === "Pasport muddatini tekshiring")!.id;
    expect(find(after)).toBe(find(before));
  });

  it("keeps an id through whitespace and case edits, but not a reword", () => {
    const id = (text: string) => lessonActionItems([checklist(text)])[0].id;
    // Reflowing or re-capitalising a step does not change what it asks for, so
    // a reader's tick survives both.
    expect(id("  DoV so’rang  ")).toBe(id("DoV so’rang"));
    expect(id("DoV  so’rang")).toBe(id("dov so’rang"));
    // Changing the words does change it — and the tick drops, which is the
    // honest answer: this is not the step they did.
    expect(id("DoV so’rang")).not.toBe(id("CIMEA so’rang"));
  });

  it("separates two items that say the same thing", () => {
    const items = lessonActionItems([checklist("Ha"), task("Ish", "Ha")]);
    expect(items[0].id).not.toBe(items[1].id);
    expect(items[1].id).toMatch(/~2$/);
  });

  it("drops blank items rather than giving them a key", () => {
    expect(lessonActionItems([checklist("  ", "Real")]).map((i) => i.text)).toEqual(["Real"]);
  });

  it("records where each item sits, skipping blocks that contribute none", () => {
    const blocks = [prose, checklist("A", "B"), task("T", "C")];
    const items = lessonActionItems(blocks);
    // The paragraph occupies block 0 and contributes nothing, so the first
    // item is the checklist's — positions are the block's, not the item's
    // rank in the flat list.
    expect(items.map((i) => `${i.blockIndex}:${i.itemIndex}`)).toEqual(["1:0", "1:1", "2:0"]);
  });

  it("groups a task's steps under its title and leaves a checklist ungrouped", () => {
    // What the working pane draws its headings from: a task's steps arrive
    // there as a flat run and the title is the only thing saying what they are
    // for, now that the article no longer prints them under it.
    const items = lessonActionItems([checklist("A"), task("Open the portal", "C", "D")]);
    expect(items.map((i) => i.group)).toEqual([undefined, "Open the portal", "Open the portal"]);
  });
});

describe("planItemKey", () => {
  it("round-trips", () => {
    const key = planItemKey("italy", "visa-and-permesso", "abc1234");
    expect(parsePlanItemKey(key)).toEqual({
      packageSlug: "italy",
      lessonSlug: "visa-and-permesso",
      id: "abc1234",
    });
  });

  it("accepts a de-duplicated id", () => {
    expect(parsePlanItemKey("italy/x#abc1234~2")?.id).toBe("abc1234~2");
  });

  it("rejects anything that would write outside its own map", () => {
    // A dot is a path separator in the document patcher, so a key carrying one
    // would silently split into two levels of map.
    for (const bad of [
      "italy/x#ab.cd",
      "ita.ly/x#abcd",
      "italy/x",
      "/x#abcd",
      "italy//x#abcd",
      "ITALY/x#abcd",
      "italy/x#",
      42,
      null,
      undefined,
    ]) {
      expect(parsePlanItemKey(bad)).toBeNull();
    }
  });

  it("never produces a key its own parser rejects", () => {
    const items = lessonActionItems([checklist("Ha", "Ha", "Ha"), task("T", "Ha")]);
    for (const item of items) {
      expect(parsePlanItemKey(planItemKey("south-korea", "topik-and-language", item.id))).not.toBeNull();
    }
  });
});
