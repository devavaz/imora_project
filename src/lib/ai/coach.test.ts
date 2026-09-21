import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { applyDocumentUpdates } from "@/lib/db/patch";
import type { SessionFingerprint } from "@/lib/aggregates";

// ── An in-memory `@/lib/db`, with the real merge semantics ─────────────────

const docs = new Map<string, Record<string, unknown>>();

function write(path: string, data: Record<string, unknown>, merge: boolean) {
  docs.set(path, applyDocumentUpdates(merge ? (docs.get(path) ?? null) : null, data, { merge }));
}
function snap(path: string) {
  const data = docs.get(path);
  // `{}` for a missing row, not `undefined` — that is what the real adapter
  // returns (`DocSnap.data()`, src/lib/db/store.ts), and a mock that hands
  // back `undefined` lets a caller test truthiness and pass here while
  // failing in production. It did: every first-ever coach note read `{}` as
  // "a row I may not touch" and nobody ever got one.
  return { exists: data !== undefined, data: () => (data ? structuredClone(data) : {}) };
}
function makeRef(path: string) {
  return {
    path,
    collection: (sub: string) => ({ doc: (id: string) => makeRef(`${path}/${sub}/${id}`) }),
    get: async () => snap(path),
    set: async (data: Record<string, unknown>, opts?: { merge?: boolean }) =>
      write(path, data, opts?.merge === true),
  };
}
type Ref = ReturnType<typeof makeRef>;

vi.mock("@/lib/db", async () => {
  const { FieldValue } = await import("@/lib/db/field-value");
  return {
    FieldValue,
    db: {
      collection: (c: string) => ({ doc: (id: string) => makeRef(`${c}/${id}`) }),
      runTransaction: async <T>(fn: (tx: unknown) => Promise<T>) =>
        fn({
          get: async (ref: Ref) => snap(ref.path),
          set: (ref: Ref, data: Record<string, unknown>, opts?: { merge?: boolean }) =>
            write(ref.path, data, opts?.merge === true),
          claim: async (ref: Ref, data: Record<string, unknown>) => {
            if (docs.has(ref.path)) return false;
            write(ref.path, data, false);
            return true;
          },
        }),
    },
  };
});

const r2Send = vi.fn(async () => ({}));
vi.mock("@/lib/r2", () => ({ getR2Client: () => ({ send: r2Send }), R2_BUCKET: "test-bucket" }));

const {
  pickFocus,
  spokenLabel,
  validateCoachNote,
  templateNote,
  isRecentlyActive,
  getOrCreateCoachNote,
  coachDocId,
} = await import("./coach");
const { ensureCoachAudio } = await import("./coach-audio");
const { buildStudentSnapshot, _clearSnapshotMemo } = await import("./context");
const { _resetThinkingMemo } = await import("./gemini");

// ── Fixtures ───────────────────────────────────────────────────────────────

const at = (day: string) => `${day}T09:00:00.000Z`;
const drill = (over: Partial<SessionFingerprint>): SessionFingerprint => ({
  module: "drill",
  skill: "reading",
  activity_type: "matching_headings",
  correct_count: 8,
  total_questions: 19,
  completed_at: at("2026-09-18"),
  ...over,
});
const SESSIONS: SessionFingerprint[] = [
  drill({}),
  drill({ activity_type: "true_false_not_given", correct_count: 14, total_questions: 20 }),
  { module: "reading", activity_type: "full", band_estimate: 5.5, completed_at: at("2026-09-10") },
  { module: "writing", band_estimate: 6, criteria: [{ name: "Task Response", band: 6 }], completed_at: at("2026-09-09") },
];
const PROFILE = {
  displayName: "Aziza Karimova",
  targetBand: 7,
  satTestDate: "2026-10-12",
  telegramTimezone: "Asia/Tashkent",
  last_active_date: "2026-09-18",
};
const DAY = "2026-09-19";
const NOW = new Date("2026-09-19T04:00:00Z"); // 09:00 in Tashkent

const snapshot = buildStudentSnapshot({ profile: PROFILE, sessions: SESSIONS, day: DAY });
const focus = pickFocus(snapshot)!;

const GOOD =
  "Aziza, your Matching Headings accuracy is 42% over 19 questions, your lowest reading type. Today, read each paragraph's first and last sentence before you look at the headings. You have 23 days until your exam.";

// ── Focus ──────────────────────────────────────────────────────────────────

describe("pickFocus", () => {
  it("follows the weakest skill to its weakest question type", () => {
    expect(focus).toMatchObject({
      kind: "type",
      skill: "reading",
      label: "Matching Headings",
      value: 42,
      unit: "%",
      sample: 19,
      href: "/drills/matching-headings",
    });
  });

  it("links a listening type to the listening side of the drill page", () => {
    const s = buildStudentSnapshot({
      profile: {},
      day: DAY,
      sessions: [
        drill({ skill: "listening", activity_type: "map_labeling", correct_count: 2, total_questions: 10 }),
        { module: "listening", activity_type: "full", band_estimate: 5, completed_at: at(DAY) },
      ],
    });
    expect(pickFocus(s)).toMatchObject({ href: "/drills/map-labeling?skill=listening", value: 20 });
  });

  it("names a writing criterion when writing is the weak skill", () => {
    const s = buildStudentSnapshot({
      profile: {},
      day: DAY,
      sessions: [
        {
          module: "writing",
          band_estimate: 5,
          criteria: [
            { name: "Coherence and Cohesion", band: 5.5 },
            { name: "Grammatical Range and Accuracy", band: 4.5 },
          ],
          completed_at: at(DAY),
        },
        { module: "reading", activity_type: "full", band_estimate: 7, completed_at: at(DAY) },
      ],
    });
    expect(pickFocus(s)).toMatchObject({
      kind: "criterion",
      label: "Grammatical Range and Accuracy",
      value: 4.5,
      href: "/drills/writing",
    });
  });

  it("has nothing to say to a student with no practice", () => {
    expect(pickFocus(buildStudentSnapshot({ profile: {}, sessions: [], day: DAY }))).toBeNull();
  });
});

// ── The check ──────────────────────────────────────────────────────────────

describe("validateCoachNote", () => {
  it("passes a note grounded in the student's numbers", () => {
    expect(validateCoachNote(GOOD, snapshot, focus)).toEqual({ ok: true, text: GOOD });
  });

  it("refuses a number the data does not hold", () => {
    const bad = GOOD.replace("23 days", "30 days");
    expect(validateCoachNote(bad, snapshot, focus)).toEqual({ ok: false, reason: "ungrounded number 30" });
  });

  it("refuses a note that skips the figure or the focus", () => {
    expect(validateCoachNote(GOOD.replace("42%", "low"), snapshot, focus).ok).toBe(false);
    expect(
      validateCoachNote(
        "Your reading is 42% right now. Practise every day. You have 23 days until your exam.",
        snapshot,
        focus,
      ),
    ).toEqual({ ok: false, reason: "does not name Matching Headings" });
  });

  it("refuses markup, links, emoji and length it cannot read aloud", () => {
    expect(validateCoachNote(`**${GOOD}**`, snapshot, focus).ok).toBe(false);
    expect(validateCoachNote(`${GOOD} See https://imora.uz.`, snapshot, focus).ok).toBe(false);
    expect(validateCoachNote(`${GOOD} 💪`, snapshot, focus).ok).toBe(false);
    expect(validateCoachNote(`${GOOD} ${GOOD} ${GOOD}`, snapshot, focus).ok).toBe(false);
  });

  it("refuses a name the student does not have — the model once made up \"Alex\"", () => {
    const anon = buildStudentSnapshot({ profile: {}, sessions: SESSIONS, day: DAY });
    const f = pickFocus(anon)!;
    expect(validateCoachNote(GOOD.replace("Aziza", "Alex"), anon, f)).toEqual({
      ok: false,
      reason: "addresses someone called Alex",
    });
    const midSentence = "It has been a while, Alex, and your Matching Headings accuracy is 42%. Read the first line of each paragraph.";
    expect(validateCoachNote(midSentence, anon, f).ok).toBe(false);
    // Their own name is fine however the profile spells its case; so is
    // "Today," opening a sentence.
    const lower = buildStudentSnapshot({ profile: { ...PROFILE, displayName: "aziza" }, sessions: SESSIONS, day: DAY });
    expect(validateCoachNote(GOOD, lower, pickFocus(lower)!).ok).toBe(true);
  });

  it("reads slash labels the way a person would say them", () => {
    expect(spokenLabel("Map / Plan Labelling")).toBe("Map and Plan Labelling");
    expect(spokenLabel("True / False / Not Given")).toBe("True, False, Not Given");
    expect(spokenLabel("Matching Headings")).toBe("Matching Headings");
  });

  it("does not read the focus label's own words as a name", () => {
    // `spokenLabel` writes "True, False, Not Given" so the voice does not say
    // "slash", which puts a capitalised word after a comma — and the vocative
    // check called "False" a person the note was addressing. Every note about
    // the two Not Given types was refused for it, and those students silently
    // got the template. Regression only: the shape of this note is ordinary.
    const s = buildStudentSnapshot({
      profile: PROFILE,
      sessions: [drill({ activity_type: "true_false_not_given", correct_count: 1, total_questions: 6 })],
      day: DAY,
    });
    const f = pickFocus(s)!;
    expect(f.label).toBe("True / False / Not Given");
    const note = `Aziza, you got ${f.value}% on True, False, Not Given across 6 questions. Underline every qualifier in the statement before you look at the paragraph.`;
    expect(validateCoachNote(note, s, f).ok).toBe(true);
    // The guard still holds for a name that is not theirs and not the label.
    expect(validateCoachNote(note.replace("Aziza", "Alex"), s, f).ok).toBe(false);
  });

  it("lets paper parts through — Task 2 is not a claim about the student", () => {
    const note = `${GOOD.slice(0, -1)}, and Writing Task 2 can wait until tomorrow.`;
    expect(validateCoachNote(note, snapshot, focus).ok).toBe(true);
  });
});

describe("templateNote", () => {
  it("always passes its own check", () => {
    const note = templateNote(snapshot, focus);
    expect(note.startsWith("Aziza, your Matching Headings accuracy is 42%")).toBe(true);
    expect(validateCoachNote(note, snapshot, focus).ok).toBe(true);
  });

  it("says plainly how long it has been", () => {
    const s = buildStudentSnapshot({ profile: {}, sessions: SESSIONS, day: "2026-09-25" });
    const f = pickFocus(s)!;
    const note = templateNote(s, f);
    expect(note.startsWith("It has been 7 days since your last practice.")).toBe(true);
    expect(validateCoachNote(note, s, f).ok).toBe(true);
  });
});

describe("isRecentlyActive", () => {
  it("counts an app open or a practice within the window", () => {
    expect(isRecentlyActive({ last_active_date: "2026-09-16" }, DAY, 3)).toBe(true);
    expect(isRecentlyActive({ last_seen_date: DAY }, DAY, 3)).toBe(true);
    expect(isRecentlyActive({ last_active_date: "2026-09-15" }, DAY, 3)).toBe(false);
    expect(isRecentlyActive({}, DAY, 3)).toBe(false);
  });
});

// ── The daily note: one model call, however many asks ──────────────────────

type ModelReply = { status?: number; note?: string; throws?: boolean };
let modelReplies: ModelReply[] = [];
let modelCalls = 0;
let ttsCalls = 0;

function pcmReply(seconds: number) {
  const pcm = Buffer.alloc(Math.round(seconds * 24000) * 2, 1);
  return new Response(
    JSON.stringify({
      candidates: [{ content: { parts: [{ inlineData: { mimeType: "audio/L16;codec=pcm;rate=24000", data: pcm.toString("base64") } }] } }],
      usageMetadata: { candidatesTokenCount: Math.round(seconds * 25) },
    }),
    { status: 200 },
  );
}

beforeEach(() => {
  docs.clear();
  _clearSnapshotMemo();
  _resetThinkingMemo();
  modelReplies = [];
  modelCalls = 0;
  ttsCalls = 0;
  r2Send.mockClear();
  process.env.GEMINI_API_KEY = "test-key";
  process.env.NEXT_PUBLIC_R2_PUBLIC_URL = "https://pub-test.r2.dev";
  delete process.env.COACH_DISABLED;
  docs.set("profiles/u1", PROFILE);
  docs.set("profiles/u1/aggregates/recent", { sessions: SESSIONS });
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init: RequestInit) => {
      if (String(url).includes("-tts:")) {
        ttsCalls++;
        const body = JSON.parse(String(init.body));
        const line: string = body.contents[0].parts[0].text.split("\n\n").pop();
        return pcmReply(line.split(" ").length / 2.5);
      }
      modelCalls++;
      const r = modelReplies.shift() ?? { note: GOOD };
      if (r.throws) throw new Error("network down");
      if (r.status && r.status !== 200) return new Response("busy", { status: r.status });
      return new Response(
        JSON.stringify({
          candidates: [{ content: { parts: [{ text: JSON.stringify({ note: r.note }) }] } }],
          usageMetadata: { promptTokenCount: 900, candidatesTokenCount: 70 },
        }),
        { status: 200 },
      );
    }),
  );
});
afterEach(() => vi.unstubAllGlobals());

describe("getOrCreateCoachNote", () => {
  it("writes the note once and serves every later ask from storage", async () => {
    const first = await getOrCreateCoachNote("u1", { profile: PROFILE, now: NOW });
    expect(first).toMatchObject({ day: DAY, text: GOOD, focus: { href: "/drills/matching-headings" } });
    const stored = docs.get(`coach_notes/${coachDocId("u1", DAY)}`)!;
    expect(stored).toMatchObject({ status: "ready", source: "model", usage: { in: 900, out: 70 } });

    for (let i = 0; i < 5; i++) await getOrCreateCoachNote("u1", { profile: PROFILE, now: NOW });
    expect(modelCalls).toBe(1);
  });

  it("falls back to the plain note when the model invents a number", async () => {
    modelReplies = [{ note: GOOD.replace("42%", "35%") }];
    const note = await getOrCreateCoachNote("u1", { profile: PROFILE, now: NOW });
    expect(note?.text).toBe(templateNote(snapshot, focus));
    expect(docs.get(`coach_notes/${coachDocId("u1", DAY)}`)).toMatchObject({
      source: "template",
      rejected: "does not quote 42%",
    });
    expect(modelCalls).toBe(1);
  });

  it("still gives a true note when the model is down, without retrying it", async () => {
    modelReplies = [{ throws: true }];
    const note = await getOrCreateCoachNote("u1", { profile: PROFILE, now: NOW });
    expect(note?.text).toBe(templateNote(snapshot, focus));
    await getOrCreateCoachNote("u1", { profile: PROFILE, now: NOW });
    expect(modelCalls).toBe(1);
  });

  it("spends nothing on a student with no practice yet", async () => {
    docs.set("profiles/u1/aggregates/recent", { sessions: [] });
    expect(await getOrCreateCoachNote("u1", { profile: PROFILE, now: NOW })).toBeNull();
    expect(await getOrCreateCoachNote("u1", { profile: PROFILE, now: NOW })).toBeNull();
    expect(modelCalls).toBe(0);
  });

  it("writes nothing new when switched off, but still shows a note already written", async () => {
    process.env.COACH_DISABLED = "1";
    expect(await getOrCreateCoachNote("u1", { profile: PROFILE, now: NOW })).toBeNull();
    expect(modelCalls).toBe(0);

    delete process.env.COACH_DISABLED;
    await getOrCreateCoachNote("u1", { profile: PROFILE, now: NOW });
    process.env.COACH_DISABLED = "1";
    expect((await getOrCreateCoachNote("u1", { profile: PROFILE, now: NOW }))?.text).toBe(GOOD);
  });

  it("stops at the cap even when a run crashed and left the day claimed", async () => {
    const id = `coach_notes/${coachDocId("u1", DAY)}`;
    docs.set(id, { uid: "u1", day: DAY, status: "pending", attempts: 2, claimedAt: 0 });
    expect(await getOrCreateCoachNote("u1", { profile: PROFILE, now: NOW })).toBeNull();
    expect(modelCalls).toBe(0);

    // One stale crash is retried once.
    docs.set(id, { uid: "u1", day: DAY, status: "pending", attempts: 1, claimedAt: 0 });
    expect((await getOrCreateCoachNote("u1", { profile: PROFILE, now: NOW }))?.text).toBe(GOOD);
    expect(docs.get(id)?.attempts).toBe(2);
  });
});

describe("ensureCoachAudio", () => {
  it("voices the note once, uploads it, and hands back the stored file after that", async () => {
    await getOrCreateCoachNote("u1", { profile: PROFILE, now: NOW });
    const first = await ensureCoachAudio("u1", DAY);
    expect(first.status).toBe("ready");
    if (first.status !== "ready") return;
    expect(first.url).toMatch(/^https:\/\/pub-test\.r2\.dev\/coach\/2026-09-19\/[0-9a-f]{24}\.wav$/);
    expect(ttsCalls).toBe(3); // one clip per sentence
    expect(r2Send).toHaveBeenCalledTimes(1);

    const again = await ensureCoachAudio("u1", DAY);
    expect(again).toEqual(first);
    expect(ttsCalls).toBe(3);
    expect(r2Send).toHaveBeenCalledTimes(1);
  });

  it("has nothing to voice before there is a note", async () => {
    expect(await ensureCoachAudio("u1", DAY)).toEqual({ status: "unavailable", reason: "no-note" });
    expect(ttsCalls).toBe(0);
  });

  it("gives up for the day after two failed attempts", async () => {
    await getOrCreateCoachNote("u1", { profile: PROFILE, now: NOW });
    const id = `coach_notes/${coachDocId("u1", DAY)}`;
    write(id, { audio: { status: "failed", attempts: 2, claimedAt: 0 } }, true);
    expect(await ensureCoachAudio("u1", DAY)).toEqual({ status: "unavailable", reason: "capped" });
    expect(ttsCalls).toBe(0);
  });

  it("tells a second caller to wait while the first is still voicing it", async () => {
    await getOrCreateCoachNote("u1", { profile: PROFILE, now: NOW });
    write(`coach_notes/${coachDocId("u1", DAY)}`, { audio: { status: "pending", attempts: 1, claimedAt: Date.now() } }, true);
    expect(await ensureCoachAudio("u1", DAY)).toEqual({ status: "pending" });
  });
});
