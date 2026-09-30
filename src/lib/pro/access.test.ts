import { describe, expect, it } from "vitest";
import {
  bookCategory,
  canAccess,
  isFreeKasbField,
  isFreeVocabGame,
  selectFreeKasbFields,
  courseAccessKey,
  isFreeByIndex,
  isFreeCourse,
  isFreeTestPack,
  isFreeVocabCard,
  isFreeVocabDeck,
  hasAdmissionAccess,
  isFreeAdmissionLesson,
  packKey,
  parsePackFromPath,
  selectFreeCourseKeys,
  selectFreeDrillIds,
  selectFreePodcastIds,
  selectFreeTestPacks,
} from "./access";

describe("bookCategory", () => {
  it("maps book ids to catalog tabs", () => {
    expect(bookCategory("cambridge-18")).toBe("cambridge");
    expect(bookCategory("zim-1")).toBe("trainer");
    expect(bookCategory("gold-1")).toBe("extra");
    expect(bookCategory("real-ielts-trainer")).toBe("past-papers");
    expect(bookCategory("road-to-ielts-reading")).toBe("extra");
    expect(bookCategory("lee-actual-rw")).toBe("extra");
  });
});

describe("selectFreeTestPacks", () => {
  it("picks one pack per category in catalog order", () => {
    const free = selectFreeTestPacks([
      { bookId: "cambridge-1", testNumber: 1 },
      { bookId: "cambridge-1", testNumber: 2 },
      { bookId: "cambridge-2", testNumber: 1 },
      { bookId: "zim-1", testNumber: 1 },
      { bookId: "zim-1", testNumber: 2 },
      { bookId: "gold-1", testNumber: 1 },
      { bookId: "real-ielts-trainer", testNumber: 1 },
    ]);

    expect(free).toEqual(
      new Set([
        "cambridge-1/test-1",
        "zim-1/test-1",
        "gold-1/test-1",
        "real-ielts-trainer/test-1",
      ]),
    );
    expect(isFreeTestPack(free, "cambridge-1", 1)).toBe(true);
    expect(isFreeTestPack(free, "cambridge-1", 2)).toBe(false);
    expect(isFreeTestPack(free, "cambridge-2", 1)).toBe(false);
  });
});

describe("parsePackFromPath", () => {
  it("parses source keys and R2 audio paths", () => {
    expect(parsePackFromPath("cambridge-18/test-1")).toEqual({
      bookId: "cambridge-18",
      testNumber: 1,
    });
    expect(
      parsePackFromPath("cambridge/cambridge-18/test-1/listening-section-1.mp3"),
    ).toEqual({ bookId: "cambridge-18", testNumber: 1 });
    expect(
      parsePackFromPath("/cambridge/zim-1/test-2/foo.mp3"),
    ).toEqual({ bookId: "zim-1", testNumber: 2 });
    expect(parsePackFromPath("not-a-pack")).toBeNull();
  });
});

describe("drill + vocab free slots", () => {
  it("frees the first drill id only", () => {
    const free = selectFreeDrillIds(["a", "b", "c"]);
    expect(free).toEqual(new Set(["a"]));
    expect(isFreeByIndex(0)).toBe(true);
    expect(isFreeByIndex(1)).toBe(false);
  });

  it("frees the first vocab card only", () => {
    expect(isFreeVocabCard(0)).toBe(true);
    expect(isFreeVocabCard(1)).toBe(false);
  });

  it("frees the Essential and My words decks", () => {
    expect(isFreeVocabDeck("saved")).toBe(true);
    expect(isFreeVocabDeck("mine")).toBe(true);
    expect(isFreeVocabDeck("awl-1")).toBe(false);
  });

});

describe("selectFreePodcastIds", () => {
  it("picks one episode per show in catalog order", () => {
    const free = selectFreePodcastIds([
      { id: "6min-new", show: "6min" },
      { id: "6min-old", show: "6min" },
      { id: "news-new", show: "news" },
      { id: "work-new", show: "work" },
      { id: "news-old", show: "news" },
    ]);
    expect(free).toEqual(new Set(["6min-new", "news-new", "work-new"]));
  });
});

describe("hasAdmissionAccess", () => {
  const future = "2099-01-01T00:00:00.000Z";
  it("allows every active Pro plan", () => {
    for (const proPlan of ["1month", "3month", "6month", "invite-trial", "invite-reward"]) {
      expect(hasAdmissionAccess({ isPro: true, proPlan, proExpiresAt: future }), proPlan).toBe(true);
    }
    expect(hasAdmissionAccess({ isPro: true, proPlan: "lifetime" })).toBe(true);
    expect(hasAdmissionAccess({ isPro: true })).toBe(true);
  });
  it("denies free and expired accounts", () => {
    expect(hasAdmissionAccess({ isPro: false })).toBe(false);
    expect(
      hasAdmissionAccess({ isPro: true, proPlan: "6month", proExpiresAt: "2020-01-01T00:00:00.000Z" }),
    ).toBe(false);
    expect(hasAdmissionAccess(null)).toBe(false);
  });
});

describe("isFreeAdmissionLesson", () => {
  it("opens the first two foundation lessons only", () => {
    expect(isFreeAdmissionLesson("foundation", 0)).toBe(true);
    expect(isFreeAdmissionLesson("foundation", 1)).toBe(true);
    expect(isFreeAdmissionLesson("foundation", 2)).toBe(false);
    expect(isFreeAdmissionLesson("italy", 0)).toBe(false);
  });
});

describe("canAccess", () => {
  it("allows pro always, free content for free users", () => {
    expect(canAccess(true, false)).toBe(true);
    expect(canAccess(false, true)).toBe(true);
    expect(canAccess(false, false)).toBe(false);
  });
});

describe("selectFreeCourseKeys", () => {
  it("picks one course per skill", () => {
    const free = selectFreeCourseKeys([
      {
        key: "listening",
        courses: [{ slug: "list-a" }, { slug: "list-b" }],
      },
      {
        key: "reading",
        courses: [{ slug: "read-a" }, { slug: "read-b" }],
      },
    ]);
    expect(free).toEqual(
      new Set(["listening/list-a", "reading/read-a"]),
    );
    expect(isFreeCourse(free, "listening", "list-a")).toBe(true);
    expect(isFreeCourse(free, "listening", "list-b")).toBe(false);
    expect(courseAccessKey("writing", "w1")).toBe("writing/w1");
  });
});

describe("packKey", () => {
  it("formats consistently", () => {
    expect(packKey("cambridge-1", 3)).toBe("cambridge-1/test-3");
  });
});


describe("selectFreeKasbFields", () => {
  it("frees the head of the catalogue and nothing else", () => {
    const free = selectFreeKasbFields(["it", "moliya", "tibbiyot"]);
    expect(free).toEqual(new Set(["it"]));
    expect(isFreeKasbField(free, "it")).toBe(true);
    expect(isFreeKasbField(free, "moliya")).toBe(false);
  });

  it("frees nothing at a limit of zero, and never more than it has", () => {
    expect(selectFreeKasbFields(["it", "moliya"], 0)).toEqual(new Set());
    expect(selectFreeKasbFields(["it"], 5)).toEqual(new Set(["it"]));
  });
});

describe("isFreeVocabGame", () => {
  it("opens Match and nothing else", () => {
    expect(isFreeVocabGame("match")).toBe(true);
    for (const game of ["speed", "memory", "true-false", "collocations"]) {
      expect(isFreeVocabGame(game)).toBe(false);
    }
  });
});

