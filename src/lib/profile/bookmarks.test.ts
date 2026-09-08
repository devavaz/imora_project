import { describe, expect, it } from "vitest";
import { BookmarkInputError, parseBookmarkId, parseBookmarkInput, readBookmarks } from "./bookmarks";

describe("bookmark boundary", () => {
  it("preserves numeric and string IDs and the API's optional-field defaults", () => {
    expect(parseBookmarkInput({ question_id: 42 }, "now")).toEqual({
      id: 42, subject: "General", question: "Question #42", difficulty: "Medium", bookmarked_at: "now",
    });
    expect(parseBookmarkInput({ question_id: "reading:42", subject: "Reading", question: "Which answer?", difficulty: "Hard" }, "now"))
      .toEqual({ id: "reading:42", subject: "Reading", question: "Which answer?", difficulty: "Hard", bookmarked_at: "now" });
  });

  it.each([null, [], {}, { question_id: {} }, { question_id: true }, { question_id: 0 }, { question_id: Infinity }, { question_id: " " }, { question_id: "a", question: {} }, { question_id: "a", subject: "a".repeat(201) }])
    ("rejects malformed input before persistence: %j", (input) => {
      expect(() => parseBookmarkInput(input)).toThrow(BookmarkInputError);
    });

  it("accepts IDs from DELETE query parameters and rejects empty/oversized values", () => {
    expect(parseBookmarkId("42")).toBe("42");
    for (const id of [null, "", " ", "x".repeat(401)]) {
      expect(() => parseBookmarkId(id)).toThrow(BookmarkInputError);
    }
  });

  it("does not partially decode corrupt storage and accidentally erase entries on a later delete", () => {
    const valid = parseBookmarkInput({ question_id: "a" });
    expect(readBookmarks(undefined)).toEqual([]);
    expect(readBookmarks([valid])).toEqual([valid]);
    expect(() => readBookmarks([valid, { id: "broken" }])).toThrow("Invalid stored bookmark");
    expect(() => readBookmarks({})).toThrow("Invalid stored bookmarks");
  });
});
