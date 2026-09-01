import { describe, expect, it } from "vitest";
import { NEWS, getNewsPost, type NewsPost } from "@/data/news";
import {
  UNREAD_WINDOW_DAYS,
  formatNewsDate,
  isRecent,
  parseNewsDay,
  unreadPosts,
} from "./news-core";

const DAY_MS = 86_400_000;
const NOW = Date.parse("2026-09-01T12:00:00.000Z");

function post(overrides: Partial<NewsPost> = {}): NewsPost {
  return {
    id: "p",
    date: "2026-09-01",
    category: "feature",
    title: "Title",
    body: "Body",
    ...overrides,
  };
}

describe("the NEWS list", () => {
  it("is newest first", () => {
    const days = NEWS.map((p) => parseNewsDay(p.date));
    expect(days.every((d) => !Number.isNaN(d))).toBe(true);
    expect([...days].sort((a, b) => b - a)).toEqual(days);
  });

  it("has unique ids", () => {
    expect(new Set(NEWS.map((p) => p.id)).size).toBe(NEWS.length);
  });

  it("links only to in-app paths", () => {
    for (const p of NEWS) {
      if (p.href) expect(p.href, p.id).toMatch(/^\//);
    }
  });

  it("has ids that are safe as a URL segment", () => {
    // Ids are the permalink (/news/<id>) as well as the read-state key.
    for (const p of NEWS) expect(p.id, p.id).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
  });

  it("gives every gallery screen a label and a caption", () => {
    for (const p of NEWS) {
      for (const s of p.screens ?? []) {
        expect(s.label.length, `${p.id} label`).toBeGreaterThan(0);
        expect(s.caption.length, `${p.id}/${s.label} caption`).toBeGreaterThan(0);
        // A screenshot that is named must be one this build actually ships.
        if (s.src) expect(s.src, `${p.id}/${s.label}`).toMatch(/^\//);
      }
    }
  });
});

describe("getNewsPost", () => {
  it("finds a post by id", () => {
    expect(getNewsPost(NEWS[0].id)).toBe(NEWS[0]);
  });

  it("returns undefined for an unknown id", () => {
    expect(getNewsPost("no-such-post")).toBeUndefined();
  });
});

describe("parseNewsDay", () => {
  it("reads a plain calendar day as UTC midnight", () => {
    expect(parseNewsDay("2026-08-25")).toBe(Date.UTC(2026, 7, 25));
  });

  it("rejects anything that is not YYYY-MM-DD", () => {
    expect(parseNewsDay("2026-08-25T00:00:00Z")).toBeNaN();
    expect(parseNewsDay("25/08/2026")).toBeNaN();
  });
});

describe("formatNewsDate", () => {
  it("formats without a locale so SSR and client agree", () => {
    expect(formatNewsDate("2026-08-25")).toBe("25 August 2026");
    expect(formatNewsDate("2026-01-05")).toBe("5 January 2026");
  });

  it("passes a malformed date through untouched", () => {
    expect(formatNewsDate("soon")).toBe("soon");
  });
});

describe("isRecent", () => {
  it("counts today and the edge of the window", () => {
    expect(isRecent("2026-09-01", NOW)).toBe(true);
    expect(isRecent("2026-08-03", NOW)).toBe(true);
  });

  it("drops anything older than the window", () => {
    const old = new Date(NOW - (UNREAD_WINDOW_DAYS + 2) * DAY_MS)
      .toISOString()
      .slice(0, 10);
    expect(isRecent(old, NOW)).toBe(false);
  });
});

describe("unreadPosts", () => {
  const recent = post({ id: "recent", date: "2026-08-28" });
  const older = post({ id: "older", date: "2026-06-01" });

  it("counts recent posts a device has not seen", () => {
    expect(unreadPosts([recent, older], [], NOW)).toEqual([recent]);
  });

  it("stops counting a post once its id is seen", () => {
    expect(unreadPosts([recent, older], ["recent"], NOW)).toEqual([]);
  });

  it("never counts the archive, seen or not", () => {
    expect(unreadPosts([older], [], NOW)).toEqual([]);
  });

  it("keeps same-day posts independent", () => {
    const a = post({ id: "a", date: "2026-08-30" });
    const b = post({ id: "b", date: "2026-08-30" });
    expect(unreadPosts([a, b], ["a"], NOW)).toEqual([b]);
  });
});
