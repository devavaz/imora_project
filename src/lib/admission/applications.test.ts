import { describe, expect, it } from "vitest";

import {
  addDays,
  balanceWarning,
  daysBetween,
  EMPTY_STATE,
  hasContent,
  MAX_APPLICATIONS,
  MAX_MESSAGE_LENGTH,
  MAX_MESSAGES,
  nextUnlock,
  previewReply,
  qualifyCount,
  sanitizeState,
  scheduleFor,
  tierFor,
  upcomingTasks,
  bestCareer,
  careersFor,
  semesterTuition,
  type CareerIndex,
} from "./applications";
import type { UniRow } from "./university-row";

function uni(over: Partial<UniRow> = {}): UniRow {
  return {
    id: "x-ba",
    name: "X",
    city: "C",
    country: "de",
    type: "public",
    level: "bachelor",
    band: 6.5,
    altProof: [],
    tuition: { usd: 10000, local: "€9,000" },
    scholarship: null,
    livingUsd: 1000,
    deadline: "2027-01-31",
    intake: "September",
    language: "English",
    acceptance: 40,
    programs: [],
    website: "https://x.example",
    ...over,
  };
}

describe("dates", () => {
  it("adds and counts calendar days across a month and a DST change", () => {
    expect(addDays("2027-03-01", -1)).toBe("2027-02-28");
    expect(addDays("2026-03-25", 10)).toBe("2026-04-04");
    expect(daysBetween("2026-10-20", "2026-11-05")).toBe(16);
    expect(daysBetween("2026-11-05", "2026-10-20")).toBe(-16);
  });
});

describe("tierFor", () => {
  it("is unknown without a band", () => {
    expect(tierFor(uni(), null)).toBe("unknown");
  });
  it("is a reach when short of the entry band", () => {
    expect(tierFor(uni({ band: 7 }), 6.5)).toBe("reach");
  });
  it("is a reach when very selective even if the band clears", () => {
    expect(tierFor(uni({ acceptance: 8 }), 8)).toBe("reach");
  });
  it("is safe with a full band spare, or half a band and open admission", () => {
    expect(tierFor(uni(), 7)).toBe("safe");
    expect(tierFor(uni(), 6.5)).toBe("match");
    expect(tierFor(uni({ acceptance: null }), 7)).toBe("match");
    expect(tierFor(uni({ acceptance: null }), 7.5)).toBe("safe");
  });
});

describe("band counts", () => {
  const list = [uni({ id: "a", band: 6 }), uni({ id: "b", band: 6.5 }), uni({ id: "c", band: 7 }), uni({ id: "d", band: 7 })];
  it("counts what the band clears", () => {
    expect(qualifyCount(list, 6.5)).toBe(2);
    expect(qualifyCount(list, null)).toBe(0);
  });
  it("names the next band that opens more", () => {
    expect(nextUnlock(list, 6.5)).toEqual({ band: 7, more: 2 });
    expect(nextUnlock(list, 7)).toBeNull();
  });
});

describe("schedule", () => {
  it("dates tasks back from the deadline and flags late ones", () => {
    const tasks = scheduleFor(uni(), { id: "x-ba", addedAt: "", tasks: { passport: "done" } }, "2026-12-15");
    const submit = tasks.find((t) => t.key === "submit")!;
    expect(submit.due).toBe("2027-01-28");
    expect(tasks.find((t) => t.key === "passport")!.late).toBe(false);
    expect(tasks.find((t) => t.key === "ielts")!.late).toBe(true);
  });

  it("leaves passed deadlines out of the upcoming list", () => {
    const pairs = [{ uni: uni({ deadline: "2026-01-01" }), app: { id: "x-ba", addedAt: "", tasks: {} } }];
    expect(upcomingTasks(pairs, "2026-09-23", 14)).toEqual([]);
  });
});

describe("balanceWarning", () => {
  it("warns about an all-reach list", () => {
    expect(balanceWarning(["reach", "reach", "match"])).toMatch(/none are safe/);
  });
  it("stays quiet on a balanced or tiny list", () => {
    expect(balanceWarning(["reach", "match", "safe"])).toBeNull();
    expect(balanceWarning(["reach", "reach"])).toBeNull();
  });
});

describe("careers", () => {
  const index: CareerIndex = {
    "0613": {
      majors: [{ id: "software-engineering", name: "Software engineering" }],
      jobs: [
        { id: "a", name: "Developer", href: "/job/it/a", pay: { de: 4000, us: 9000 } },
        { id: "b", name: "Data scientist", href: "/job/ai/b", pay: { de: 4800 } },
      ],
    },
    "0412": { majors: [{ id: "finance", name: "Finance" }], jobs: [{ id: "c", name: "Analyst", href: "/job/moliya/c", pay: { de: 3500 } }] },
  };
  const tum = uni({
    programs: [{ name: "Finance", isced: "0412" }, { name: "Informatics", isced: "0613" }, { name: "Philosophy" }],
  });

  it("ranks programmes by the best pay in the university's own country", () => {
    const list = careersFor(tum, index);
    expect(list.map((p) => p.name)).toEqual(["Informatics", "Finance", "Philosophy"]);
    expect(list[0].top).toEqual({ name: "Data scientist", href: "/job/ai/b", usd: 4800 });
    expect(list[2]).toEqual({ name: "Philosophy", major: null, top: null });
  });

  it("never reads another country's pay", () => {
    expect(bestCareer(uni({ country: "fr", programs: [{ name: "X", isced: "0613" }] }), index)).toBeNull();
    expect(bestCareer(tum, index)?.usd).toBe(4800);
  });

  it("halves annual tuition for a semester", () => {
    expect(semesterTuition(uni({ tuition: { usd: 14143, local: "x" } }))).toBe(7072);
  });
});

describe("sanitizeState", () => {
  it("drops junk, duplicates and anything past the cap", () => {
    const apps = Array.from({ length: 14 }, (_, i) => ({ id: `u${i}`, tasks: { essay: "done", bogus: "done" } }));
    const s = sanitizeState({ apps: [{ id: "u0" }, ...apps], band: 6.3, messages: [{ nope: 1 }] });
    expect(s.apps).toHaveLength(MAX_APPLICATIONS);
    expect(s.apps[0].tasks).toEqual({});
    expect(s.apps[1].tasks).toEqual({ essay: "done" });
    expect(s.band).toBe(6.5);
    expect(s.messages).toEqual([]);
    expect(s.at).toBeNull();
  });

  it("keeps the stamp and trims the mentor thread to its newest messages", () => {
    const messages = Array.from({ length: MAX_MESSAGES + 5 }, (_, i) => ({
      id: `m${i}`,
      thread: "general",
      from: "me",
      text: i === MAX_MESSAGES + 4 ? "x".repeat(MAX_MESSAGE_LENGTH + 10) : "hi",
      at: "2026-09-23T10:00:00.000Z",
    }));
    const s = sanitizeState({ apps: [], band: null, messages, at: "2026-09-23T10:00:00.000Z" });
    expect(s.at).toBe("2026-09-23T10:00:00.000Z");
    expect(s.messages).toHaveLength(MAX_MESSAGES);
    expect(s.messages[0].id).toBe("m5");
    expect(s.messages.at(-1)!.text).toHaveLength(MAX_MESSAGE_LENGTH);
  });
});

describe("hasContent", () => {
  it("counts a band alone as something to keep", () => {
    expect(hasContent(EMPTY_STATE)).toBe(false);
    expect(hasContent({ ...EMPTY_STATE, band: 6 })).toBe(true);
  });
});

describe("previewReply", () => {
  it("answers a recommendation letter as a recommendation, not an essay", () => {
    expect(previewReply("Who should write my recommendation letter?")).toMatch(/teachers/);
    expect(previewReply("Can you read my motivation letter?")).toMatch(/draft/);
  });
});
