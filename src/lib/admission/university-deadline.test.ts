import { describe, expect, it } from "vitest";

import {
  applyDeadlineOverride,
  compareByDeadline,
  deadlineView,
  isPastDeadline,
  rollForward,
  sameSite,
  siteHost,
  todayIso,
  validateDeadlineEdit,
  withNextDeadline,
} from "./university-deadline";

const base = {
  website: "https://www.tum.de/en/",
  today: "2026-09-16",
};

describe("sameSite", () => {
  /**
   * These are the cases `scripts/admission/uni-schema.mjs` cares about, and
   * the reason this module exists as a second copy is written in its header.
   * The last one is the whole point: a hostname that merely *contains* the
   * university's domain is an agency, not the university.
   */
  it("treats www and the bare host as one site", () => {
    expect(sameSite("www.tum.de", "tum.de")).toBe(true);
    expect(sameSite("tum.de", "www.tum.de")).toBe(true);
  });

  it("accepts a subdomain of the university", () => {
    expect(sameSite("admissions.tum.de", "tum.de")).toBe(true);
  });

  it("rejects a host that only ends with the domain as a substring", () => {
    expect(sameSite("tum.de.agency.uz", "tum.de")).toBe(false);
    expect(sameSite("nottum.de", "tum.de")).toBe(false);
  });

  it("is case-insensitive", () => {
    expect(sameSite("WWW.TUM.DE", "tum.de")).toBe(true);
  });
});

describe("siteHost", () => {
  it("reads the host out of a record's website", () => {
    expect(siteHost("https://www.tum.de/en/study")).toBe("www.tum.de");
  });

  it("returns null rather than throwing on junk", () => {
    expect(siteHost("not a url")).toBeNull();
  });
});

describe("validateDeadlineEdit", () => {
  const ok = (over: Partial<Parameters<typeof validateDeadlineEdit>[0]> = {}) =>
    validateDeadlineEdit({
      deadline: "2027-03-01",
      sourceUrl: "https://www.tum.de/en/studies/application/",
      ...base,
      ...over,
    });

  it("accepts a future date cited on the university's own site", () => {
    const r = ok();
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.value.deadline).toBe("2027-03-01");
      expect(r.value.sourceUrl).toBe("https://www.tum.de/en/studies/application/");
    }
  });

  it("accepts a subdomain of the university", () => {
    expect(ok({ sourceUrl: "https://admissions.tum.de/dates" }).ok).toBe(true);
  });

  /** The feature's reason for existing: it must not be able to create one. */
  it("refuses a deadline that has already passed", () => {
    const r = ok({ deadline: "2026-09-15" });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toContain("already passed");
  });

  it("accepts today itself — a deadline expires at the end of its own day", () => {
    expect(ok({ deadline: "2026-09-16" }).ok).toBe(true);
  });

  it("refuses a well-shaped string that is not a real date", () => {
    const r = ok({ deadline: "2027-02-31" });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toContain("not a real date");
  });

  it("refuses the wrong date shape", () => {
    expect(ok({ deadline: "1 March 2027" }).ok).toBe(false);
    expect(ok({ deadline: "2027-3-1" }).ok).toBe(false);
    expect(ok({ deadline: 20270301 }).ok).toBe(false);
  });

  it("requires a source", () => {
    expect(ok({ sourceUrl: "" }).ok).toBe(false);
    expect(ok({ sourceUrl: "   " }).ok).toBe(false);
    expect(ok({ sourceUrl: undefined }).ok).toBe(false);
  });

  it("refuses a source on anyone else's domain", () => {
    const r = ok({ sourceUrl: "https://studyabroad.example.com/tum-deadlines" });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toContain("tum.de");
  });

  it("refuses a lookalike host", () => {
    expect(ok({ sourceUrl: "https://tum.de.agency.uz/dates" }).ok).toBe(false);
  });

  it("refuses a non-https source", () => {
    const r = ok({ sourceUrl: "http://www.tum.de/dates" });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toContain("https");
  });

  it("refuses when the record has no usable website to check against", () => {
    expect(ok({ website: "" }).ok).toBe(false);
  });
});

describe("isPastDeadline", () => {
  it("compares as calendar days, not instants", () => {
    expect(isPastDeadline("2026-09-15", "2026-09-16")).toBe(true);
    expect(isPastDeadline("2026-09-16", "2026-09-16")).toBe(false);
    expect(isPastDeadline("2026-09-17", "2026-09-16")).toBe(false);
  });
});

describe("todayIso", () => {
  it("is the corpus's own date shape", () => {
    expect(todayIso(new Date("2026-09-16T23:59:59Z"))).toBe("2026-09-16");
  });
});

describe("applyDeadlineOverride", () => {
  const row = {
    deadline: "2026-09-15",
    sources: [
      { fields: ["band", "deadline", "language"], title: "Admissions", url: "https://u.edu/a", checked: "2026-03-01" },
      { fields: ["deadline"], title: "Key dates", url: "https://u.edu/dates", checked: "2026-03-01" },
      { fields: ["tuition"], title: "Fees", url: "https://u.edu/fees", checked: "2026-03-01" },
    ],
  };
  const override = { deadline: "2027-03-15", sourceUrl: "https://u.edu/new", checked: "2026-09-16" };

  it("replaces the date", () => {
    expect(applyDeadlineOverride(row, override).deadline).toBe("2027-03-15");
  });

  /**
   * The point of the whole exercise. A Sources list that still pointed at the
   * page the *old* date came from would be a citation that no longer backs its
   * own figure, which is worse than none.
   */
  it("leaves exactly one deadline citation, and it is the new one", () => {
    const out = applyDeadlineOverride(row, override);
    const cites = (out.sources ?? []).filter((s) => s.fields.includes("deadline"));
    expect(cites).toHaveLength(1);
    expect(cites[0].url).toBe("https://u.edu/new");
    expect(cites[0].checked).toBe("2026-09-16");
  });

  it("keeps a multi-field source, minus its deadline claim", () => {
    const out = applyDeadlineOverride(row, override);
    const admissions = (out.sources ?? []).find((s) => s.url === "https://u.edu/a");
    expect(admissions?.fields).toEqual(["band", "language"]);
  });

  it("drops a source that was cited only for the deadline", () => {
    const out = applyDeadlineOverride(row, override);
    expect((out.sources ?? []).some((s) => s.url === "https://u.edu/dates")).toBe(false);
  });

  it("leaves unrelated citations alone", () => {
    const out = applyDeadlineOverride(row, override);
    expect((out.sources ?? []).find((s) => s.url === "https://u.edu/fees")?.fields).toEqual(["tuition"]);
  });

  it("does not touch the row when the date is unchanged", () => {
    const same = applyDeadlineOverride(row, { ...override, deadline: row.deadline });
    expect(same).toBe(row);
  });

  it("does not mutate the row it was given", () => {
    applyDeadlineOverride(row, override);
    expect(row.deadline).toBe("2026-09-15");
    expect(row.sources[0].fields).toEqual(["band", "deadline", "language"]);
  });
});

describe("compareByDeadline", () => {
  const today = "2026-09-16";
  const u = (name: string, deadline: string) => ({ name, deadline });

  /** The defect: expired rows led the one view that answers "what can I catch?". */
  it("puts every expired row below every live one", () => {
    const rows = [
      u("Gone soonest", "2026-01-01"),
      u("Live later", "2027-06-01"),
      u("Gone yesterday", "2026-09-15"),
      u("Live sooner", "2026-10-01"),
    ];
    expect([...rows].sort((a, b) => compareByDeadline(a, b, today)).map((r) => r.name)).toEqual([
      "Live sooner",
      "Live later",
      "Gone soonest",
      "Gone yesterday",
    ]);
  });

  it("orders live rows by date, soonest first", () => {
    const rows = [u("B", "2027-06-01"), u("A", "2026-10-01")];
    expect([...rows].sort((a, b) => compareByDeadline(a, b, today))[0].name).toBe("A");
  });

  it("falls back to name when two share a date", () => {
    const rows = [u("Zeta", "2027-01-01"), u("Alpha", "2027-01-01")];
    expect([...rows].sort((a, b) => compareByDeadline(a, b, today))[0].name).toBe("Alpha");
  });

  it("counts today as live, so it sorts ahead of yesterday's", () => {
    const rows = [u("Yesterday", "2026-09-15"), u("Today", "2026-09-16")];
    expect([...rows].sort((a, b) => compareByDeadline(a, b, today))[0].name).toBe("Today");
  });
});

describe("rollForward", () => {
  it("keeps a date that is still ahead", () => {
    expect(rollForward("2026-11-01", "2026-09-16")).toBe("2026-11-01");
  });
  it("moves a passed date to the next year it has not happened in", () => {
    expect(rollForward("2026-01-15", "2026-09-16")).toBe("2027-01-15");
    expect(rollForward("2025-01-15", "2026-09-16")).toBe("2027-01-15");
  });
  it("lands 29 February on the 28th in a common year", () => {
    expect(rollForward("2024-02-29", "2026-09-16")).toBe("2027-02-28");
  });
});

describe("deadlineView", () => {
  const today = "2026-09-16";

  it("is open while the deadline is ahead", () => {
    expect(deadlineView({ deadline: "2027-01-15" }, today)).toMatchObject({
      state: "open",
      date: "2027-01-15",
    });
  });

  it("treats today as still open", () => {
    expect(deadlineView({ deadline: today }, today).state).toBe("open");
  });

  /** The ask: a passed one-intake deadline names next year's, not just "passed". */
  it("names the expected next-year date once the only round has passed", () => {
    expect(deadlineView({ deadline: "2026-01-15" }, today)).toMatchObject({
      state: "passed",
      passed: "2026-01-15",
      next: "2027-01-15",
    });
  });

  it("points at the nearest round still open, not the stored one", () => {
    const rounds = [
      { name: "Round 1", deadline: "2026-06-01" },
      { name: "Round 2", deadline: "2026-11-30" },
      { name: "Round 3", deadline: "2027-02-28" },
    ];
    expect(deadlineView({ deadline: "2026-06-01", rounds }, today)).toMatchObject({
      state: "open",
      date: "2026-11-30",
      round: "Round 2",
    });
  });

  it("carries the FIRST round forward when the whole cycle has closed", () => {
    const rounds = [
      { name: "Round 2", deadline: "2026-04-01" },
      { name: "Round 1", deadline: "2025-11-15" },
    ];
    expect(deadlineView({ deadline: "2026-04-01", rounds }, today)).toMatchObject({
      state: "passed",
      passed: "2026-04-01",
      next: "2026-11-15",
    });
  });
});

describe("applyDeadlineOverride with rounds", () => {
  it("drops the researched rounds along with their citation", () => {
    const row = {
      deadline: "2026-01-15",
      rounds: [{ name: "Main", deadline: "2026-01-15" }],
      sources: [],
    };
    const out = applyDeadlineOverride(row, {
      deadline: "2027-01-15",
      sourceUrl: "https://u.edu/d",
      checked: "2026-09-16",
    });
    expect(out.rounds).toBeUndefined();
    expect(deadlineView(out, "2026-09-16")).toMatchObject({ state: "open", date: "2027-01-15" });
  });
});

describe("withNextDeadline", () => {
  const today = "2026-09-16";

  it("leaves an open row untouched", () => {
    const row = { deadline: "2027-01-15" };
    expect(withNextDeadline(row, today)).toBe(row);
  });

  it("moves to the next open round without calling it expected", () => {
    const out = withNextDeadline(
      {
        deadline: "2026-06-01",
        rounds: [
          { name: "Round 1", deadline: "2026-06-01" },
          { name: "Round 2", deadline: "2026-11-30" },
        ],
      },
      today,
    );
    expect(out.deadline).toBe("2026-11-30");
    expect(out.deadlineExpected).toBeUndefined();
  });

  /** The board's ask: a closed cycle is planned against next year, and says so. */
  it("carries a closed cycle to next year and flags it expected", () => {
    const out = withNextDeadline({ deadline: "2026-01-15" }, today);
    expect(out).toMatchObject({ deadline: "2027-01-15", deadlineExpected: true });
  });
});
