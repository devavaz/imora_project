import { describe, expect, it } from "vitest";
import type { Round } from "@/data/drills/productive/deal";
import type { TaskTypeContent } from "@/data/drills/productive/session";
import { freeWritingContent, freeWritingSampleIds, freeWritingTopicIds } from "./writing";

const topic = (id: string): Round => ({
  id,
  title: id,
  visual: { kind: "prompt", text: id },
  exercises: [{} as Round["exercises"][number]],
  skill: false,
});
const language: Round = { id: "lang", title: "Language", exercises: [{} as Round["exercises"][number]], skill: true };

describe("writing freemium", () => {
  it("frees the first topic of a type, never the language round", () => {
    expect([...freeWritingTopicIds([language, topic("a"), topic("b")])]).toEqual(["a"]);
  });

  it("empties locked topics and keeps the free one and the language round whole", () => {
    const content = {
      rounds: [topic("a"), topic("b"), language],
      overviews: { a: {}, b: {} },
    } as unknown as TaskTypeContent;
    const free = freeWritingContent(content);
    const [a, b, lang] = free.rounds;
    expect(a!.exercises).toHaveLength(1);
    expect(a!.visual).toBeDefined();
    expect(b!.exercises).toHaveLength(0);
    expect(b!.visual).toBeUndefined();
    expect(b!.title).toBe("b");
    expect(lang!.exercises).toHaveLength(1);
    expect(Object.keys(free.overviews)).toEqual(["a"]);
  });

  it("frees the first marked sample of each type", () => {
    const ids = freeWritingSampleIds([
      { id: "s1", type: "opinion" },
      { id: "s2", type: "opinion" },
      { id: "s3", type: "discussion" },
    ]);
    expect([...ids]).toEqual(["s1", "s3"]);
  });
});
