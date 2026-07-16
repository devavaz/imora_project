import { describe, expect, it } from "vitest";
import { bulletsFromCueCard, isPart2, part2ToCueCard } from "./from-cambridge";

describe("bulletsFromCueCard", () => {
  it("parses You should say lines", () => {
    const bullets = bulletsFromCueCard(
      "Describe a time when you met someone who you became good friends with.",
      `Describe a time when you met someone who you became good friends with.
You should say:
who you met
when and where you met this person
what you thought about this person when you first met
and explain why you think you became good friends with this person.`,
    );
    expect(bullets.length).toBeGreaterThanOrEqual(3);
    expect(bullets.some((b) => /who you met/i.test(b))).toBe(true);
  });
});

describe("part2ToCueCard", () => {
  it("builds id and source from book meta", () => {
    const card = part2ToCueCard(
      {
        topic: "Describe some food or drink that you learned to prepare.",
        cueCard:
          "You should say:\nwhat food or drink you learned to prepare\nwhen and where you learned\nhow you learned\nand explain how you felt",
        questions: [],
      },
      { bookId: "cambridge-18", testNumber: 1, bookTitle: "Cambridge IELTS 18 Academic" },
    );
    expect(card).not.toBeNull();
    expect(card!.id).toBe("cambridge-18__test-1__p2");
    expect(card!.source).toContain("Test 1");
    expect(card!.bullets.length).toBeGreaterThanOrEqual(3);
  });

  it("skips empty parts", () => {
    expect(part2ToCueCard({ topic: "", questions: [] }, { bookId: "x", testNumber: 1 })).toBeNull();
  });
});

describe("isPart2", () => {
  it("uses number field", () => {
    expect(isPart2({ number: 2 }, 0)).toBe(true);
    expect(isPart2({ number: 1 }, 0)).toBe(false);
  });
  it("uses cueCard when number missing", () => {
    expect(isPart2({ cueCard: "You should say: …" }, 0)).toBe(true);
  });
});
