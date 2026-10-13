import { describe, expect, it } from "vitest";
import { resolveBlankNumbers } from "./blank-resolve";

const numbers = (context: string, range: [number, number]) =>
  resolveBlankNumbers(context, range).blanks.map((b) => b.qNum);

describe("resolveBlankNumbers — several boxes for one question", () => {
  it("joins gaps linked by and / or / a comma", () => {
    expect(numbers("33_____ and _____", [33, 34])).toEqual([33, 33]);
    expect(numbers("5_____ , _____ and _____", [5, 6])).toEqual([5, 5, 5]);
  });

  it("joins gaps linked by 'to' (from 7_____ to _____)", () => {
    expect(numbers("from 7_____ to _____", [7, 8])).toEqual([7, 7]);
  });

  it("joins gaps with one printed word before the connector", () => {
    expect(numbers("21_____ whales and _____ whales", [21, 22])).toEqual([21, 21]);
  });

  it("joins the two halves of an email address around @", () => {
    expect(numbers("Email address: 10_____ @ _____ .com", [4, 10])).toEqual([10, 10]);
  });

  it("keeps separate questions apart", () => {
    expect(numbers("1_____ 2_____ 3_____", [1, 3])).toEqual([1, 2, 3]);
    expect(numbers("15 Scarecrow _____\n16 Maze _____", [15, 16])).toEqual([15, 16]);
    expect(numbers("the 8_____ is wider and the 9_____", [8, 9])).toEqual([8, 9]);
  });
});
