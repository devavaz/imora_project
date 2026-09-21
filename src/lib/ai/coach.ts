/**
 * The daily coach note: three or four sentences, written once a day per
 * student, that name their weakest area with its real figure and say what to
 * do about it today.
 *
 * The split of work is deliberate. **Code** decides what the note is about
 * (`pickFocus`) and **the model** only phrases it, and what the model writes
 * is checked before anyone sees it (`validateCoachNote`): every number in it
 * must come from the student's own data, and it must name the focus and its
 * figure. A note that fails is replaced by `templateNote`, which is built
 * from the same numbers and cannot fail. So a student is never told a figure
 * that is not theirs.
 *
 * Cost, per student per day:
 *   - one call to a Flash-Lite class model (`coachModelId`), thinking off;
 *     a second only if the first crashed mid-way (`MAX_ATTEMPTS`)
 *   - no call at all for a student with nothing to talk about yet
 *   - the snapshot it reads is cached for the day (`lib/ai/context.ts`)
 *   - `COACH_DISABLED=1` stops every new note without a deploy
 *
 * Stored in `coach_notes/{uid}_{day}`. Server-only.
 */

import "server-only";

import { db } from "@/lib/db";
import { gradeModelId } from "@/lib/grade";
import { geminiGenerate, geminiText, geminiUsage } from "@/lib/ai/gemini";
import {
  getStudentSnapshot,
  snapshotForModel,
  type CriterionStat,
  type StudentSnapshot,
  type TypeStat,
} from "@/lib/ai/context";
import { DRILL_TYPES, LISTENING_DRILL_TYPES } from "@/lib/drills-wire";
import type { SkillKey } from "@/lib/skill-stats";
import { calendarDayDiff, localDateString, profileTimeZone } from "@/lib/local-day";

export const COACH_COLLECTION = "coach_notes";

/** Model calls allowed per student per day. The second only covers a crash. */
export const MAX_ATTEMPTS = 2;
/** A pending claim older than this is treated as a crashed run. */
const STALE_CLAIM_MS = 90_000;
/** Fewer questions than this is not enough to call a type weak. */
const MIN_TYPE_QUESTIONS = 5;

/**
 * The note model. Falls back to the grading model's setting, so there is still
 * one model name in the codebase: override with GEMINI_COACH_MODEL.
 */
export function coachModelId(): string {
  return process.env.GEMINI_COACH_MODEL || gradeModelId();
}

export function coachDisabled(): boolean {
  const v = process.env.COACH_DISABLED;
  return v === "1" || v === "true";
}

/** How many days back "recently active" reaches. Env COACH_ACTIVE_DAYS, default 3. */
export function coachActiveDays(): number {
  const n = Number(process.env.COACH_ACTIVE_DAYS);
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : 3;
}

export function coachDocId(uid: string, day: string): string {
  return `${uid}_${day}`;
}

/**
 * Opened the app (`last_seen_date`, stamped by the home payload) or practised
 * (`last_active_date`) within the last `days` local days. The scheduled path
 * uses this so nobody who has drifted away is paid for.
 */
export function isRecentlyActive(
  profile: Record<string, unknown>,
  today: string,
  days: number = coachActiveDays(),
): boolean {
  return [profile.last_seen_date, profile.last_active_date].some((d) => {
    if (typeof d !== "string") return false;
    const diff = calendarDayDiff(d.slice(0, 10), today);
    return diff !== null && diff >= 0 && diff <= days;
  });
}

// ── Focus: what today's note is about ─────────────────────────────────────

export interface CoachFocus {
  kind: "type" | "criterion" | "skill";
  skill: SkillKey;
  /** What the student sees: "Matching Headings", "Task Response", "Reading". */
  label: string;
  /** The number the note must quote: an accuracy percent or a band. */
  value: number;
  unit: "%" | "band";
  /** Questions / graded pieces behind the figure. */
  sample: number;
  href: string;
  hrefLabel: string;
}

const SKILL_NAME: Record<SkillKey, string> = {
  listening: "Listening",
  reading: "Reading",
  writing: "Writing",
  speaking: "Speaking",
};

function typeFocus(t: TypeStat): CoachFocus {
  const list = t.skill === "listening" ? LISTENING_DRILL_TYPES : DRILL_TYPES;
  const slug = list.find((d) => d.type === t.type)?.slug ?? t.type.replace(/_/g, "-");
  return {
    kind: "type",
    skill: t.skill,
    label: t.label,
    value: t.acc,
    unit: "%",
    sample: t.q,
    href: `/drills/${slug}${t.skill === "listening" ? "?skill=listening" : ""}`,
    hrefLabel: `${t.label} drill`,
  };
}

function criterionFocus(skill: "writing" | "speaking", c: CriterionStat): CoachFocus {
  return {
    kind: "criterion",
    skill,
    label: c.c,
    value: c.band,
    unit: "band",
    sample: c.n,
    href: `/drills/${skill}`,
    hrefLabel: `${SKILL_NAME[skill]} drills`,
  };
}

/**
 * The one thing today's note is about. Follows the weakest skill when there
 * is evidence inside it, so the note and the skill radar on /home agree; else
 * the weakest question type, criterion, then skill. Null when the student has
 * no practice yet — no note is written then, and nothing is spent.
 */
export function pickFocus(s: StudentSnapshot): CoachFocus | null {
  const types = s.types.filter((t) => t.q >= MIN_TYPE_QUESTIONS);
  const weak = s.weakestSkill;

  if (weak === "reading" || weak === "listening") {
    const t = types.find((x) => x.skill === weak);
    if (t) return typeFocus(t);
  }
  if ((weak === "writing" || weak === "speaking") && s[weak].length > 0) {
    return criterionFocus(weak, s[weak][0]);
  }
  if (types.length > 0) return typeFocus(types[0]);

  const crit = [
    ...s.writing.map((c) => ["writing", c] as const),
    ...s.speaking.map((c) => ["speaking", c] as const),
  ].sort((a, b) => a[1].band - b[1].band)[0];
  if (crit) return criterionFocus(crit[0], crit[1]);

  if (weak && s.bands[weak] !== null) {
    return {
      kind: "skill",
      skill: weak,
      label: SKILL_NAME[weak],
      value: s.bands[weak] as number,
      unit: "band",
      sample: 0,
      href: `/drills/${weak}`,
      hrefLabel: `${SKILL_NAME[weak]} drills`,
    };
  }
  // Some drill data, all of it thin: still better than silence.
  return s.types[0] ? typeFocus(s.types[0]) : null;
}

function figure(f: CoachFocus): string {
  return f.unit === "%" ? `${f.value}%` : `band ${f.value}`;
}

/**
 * The label as it should be said aloud: "Map / Plan Labelling" is read as
 * "map slash plan", so the note gets "Map and Plan Labelling", and the
 * True / False / Not Given family gets commas.
 */
export function spokenLabel(label: string): string {
  return label.replace(/\s*\/\s*/g, /not given/i.test(label) ? ", " : " and ");
}

function evidence(f: CoachFocus): string | undefined {
  const n = f.sample;
  if (f.kind === "type") return `${n} ${n === 1 ? "question" : "questions"}`;
  if (f.kind === "criterion") {
    const piece = f.skill === "speaking" ? "answer" : "essay";
    return `${n} graded ${n === 1 ? piece : `${piece}s`}`;
  }
  return undefined;
}

// ── Prompt ─────────────────────────────────────────────────────────────────

/**
 * The shape of today's note, chosen in code from the student and the date.
 *
 * Without this every note opened the same way — name, figure, instruction —
 * because that is the safest sentence a model can write against these rules,
 * and a coach who says the same shape of thing every morning stops being
 * heard by the end of the first week. The shape rotates rather than being
 * left to chance: a model asked to "vary it" has no memory of yesterday, and
 * a random pick repeats about a quarter of the time.
 *
 * The hash is over uid and day together, so two students do not move through
 * the rotation in step.
 */
export const NOTE_SHAPES = [
  "Open with the single move to make today. Give the figure in a later sentence, as the reason.",
  "Open with the figure, plainly, and what it means. Then the move.",
  "Open by naming the trap in this area — the specific thing that loses marks on it. Then the figure, then the move.",
  "Open with where they stand in one short clause, then the move, then the figure behind it.",
] as const;

export function noteShape(uid: string, day: string): string {
  let h = 0;
  for (const ch of `${uid}:${day}`) h = (h * 31 + ch.charCodeAt(0)) | 0;
  return NOTE_SHAPES[Math.abs(h) % NOTE_SHAPES.length];
}

export function coachPrompt(s: StudentSnapshot, focus: CoachFocus, shape?: string): string {
  const focusLine = JSON.stringify({
    area: spokenLabel(focus.label),
    kind: focus.kind,
    skill: focus.skill,
    figure: figure(focus),
    from: evidence(focus),
  });
  // Said outright either way: told only "use their name if the data has one",
  // the model invented one ("Alex") for a student whose profile had none.
  const nameRule = s.name
    ? `Speak to the student as "you". Use their first name, ${s.name}, once.`
    : `Speak to the student as "you". Their name is not known: do not use any name.`;
  return `You are this student's IELTS coach. Say today's note to them. They will hear it read aloud as well as read it, so write what a coach would SAY standing next to them — not what a progress report would print.

How it should sound:
- 3 or 4 short sentences, 70 words at most. One idea per sentence. Say it in your head first; if you run out of breath, it is too long.
- Contractions are right here: "you're", "that's", "let's", "it's".
- Talk to them, not about them. Second person throughout.
- Never these: "accuracy is", "the lowest of your", "your weakest", "data shows", "currently at", "keep it up", "great job", "well done". They are the register of a dashboard, not a person.
- Warm and level. A good coach is specific and unbothered, not stern and not cheerful.

Today's shape: ${shape ?? NOTE_SHAPES[1]}

Rules that do not bend:
- ${nameRule}
- The note must name the FOCUS area and quote its figure exactly once, somewhere.
- One concrete thing to do today for that area: a named exam technique a student can picture doing, not "practise more" or "do a drill".
- Every number you write must be copied exactly from the data. Do not invent, round, add or subtract numbers, and do not mention dates.
- If daysSincePractice is 3 or more, say plainly how many days it has been and make today's step small.
- Plain sentences only: no lists, markdown, emoji, links or quotation marks.

FOCUS: ${focusLine}
DATA: ${snapshotForModel(s)}

Reply as JSON: {"note":"..."}`;
}

// ── Checking what the model wrote ──────────────────────────────────────────

/** IELTS paper parts are numbers too, but they are not claims about the student. */
const PAPER_PART = /\b(task|part|section|passage|test|book)\s+\d{1,2}\b/gi;

function canon(n: string | number): string {
  return String(Number(n));
}

/** Every number the student's data can back up. */
export function groundedNumbers(s: StudentSnapshot, focus: CoachFocus): Set<string> {
  const out = new Set<string>(["1", "2", "3"]); // "one drill", "two passages"
  const walk = (v: unknown) => {
    if (typeof v === "number" && Number.isFinite(v)) out.add(canon(v));
    else if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === "object") Object.values(v).forEach(walk);
  };
  walk(s);
  out.add(canon(focus.value));
  out.add(canon(focus.sample));
  return out;
}

function numbersIn(text: string): string[] {
  return (text.replace(PAPER_PART, "").match(/\d+(?:\.\d+)?/g) ?? []).map(canon);
}

const squash = (t: string) =>
  t
    .toLowerCase()
    .replace(/labelling/g, "labeling")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

/** Ways a note can name the focus and still be naming it. */
function focusAliases(f: CoachFocus): string[] {
  const out = new Set<string>([f.label, spokenLabel(f.label)]);
  out.add(f.label.replace(/\s*\([^)]*\)/g, "")); // "Multiple Choice (Multi-Answer)"
  // "Form / Note Completion" → "Note Completion". A one-word half ("Form")
  // would let any note that says "form" count as naming the focus.
  for (const part of f.label.split("/")) if (part.trim().includes(" ")) out.add(part);
  if (f.kind === "criterion") out.add(f.label.split(/\s+and\s+/i)[0]); // "Grammatical Range"
  return [...out].map(squash).filter((a) => a.length >= 4);
}

const EMOJI = /\p{Extended_Pictographic}/u;

/** A capitalised word used as a form of address: "Alex, your…" or "…, Alex, and…". */
const VOCATIVE = /(?:^|[,.!?]\s+)([A-Z][a-z]+),/g;
/** Words that open a clause that way without being anyone's name. */
const NOT_A_NAME = new Set([
  "today", "tomorrow", "now", "first", "next", "then", "also", "remember", "finally",
  "instead", "however", "so", "yes", "right", "here", "again", "still", "meanwhile",
  "afterwards", "later", "tonight", "this", "reading", "listening", "writing", "speaking",
]);

export type CoachCheck = { ok: true; text: string } | { ok: false; reason: string };

/**
 * The gate between the model and the student — the coach-note counterpart of
 * `scripts/tts/validate.mjs`, which a listening script must pass before it is
 * synthesised.
 */
export function validateCoachNote(raw: string, s: StudentSnapshot, focus: CoachFocus): CoachCheck {
  const text = String(raw ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^["'“]+|["'”]+$/g, "")
    .trim();
  if (text.length < 40) return { ok: false, reason: "too short" };
  const words = text.split(" ").length;
  if (words > 90 || text.length > 600) return { ok: false, reason: `too long (${words} words)` };
  const sentences = text.split(/(?<=[.!?])\s+/).filter(Boolean).length;
  if (sentences < 2 || sentences > 5) return { ok: false, reason: `${sentences} sentences` };
  if (/[*#`_[\]<>{}]|https?:|www\./i.test(text)) return { ok: false, reason: "markup or link" };
  if (EMOJI.test(text)) return { ok: false, reason: "emoji" };

  // The focus label's own words are not names. `spokenLabel` turns
  // "True / False / Not Given" into "True, False, Not Given" so the voice does
  // not say "slash" — which hands the vocative pattern a capitalised word
  // after a comma, and "False" read as a person the note was addressing.
  // Every True/False/Not Given and Yes/No/Not Given note was refused for it,
  // silently, and every one of those students got the template instead. The
  // two most common reading types in the corpus.
  const focusWords = new Set(
    `${focus.label} ${spokenLabel(focus.label)}`
      .split(/[^A-Za-z]+/)
      .filter(Boolean)
      .map((w) => w.toLowerCase()),
  );
  for (const m of text.matchAll(VOCATIVE)) {
    const word = m[1].toLowerCase();
    if (word !== s.name?.toLowerCase() && !NOT_A_NAME.has(word) && !focusWords.has(word)) {
      return { ok: false, reason: `addresses someone called ${m[1]}` };
    }
  }

  const flat = squash(text);
  if (!focusAliases(focus).some((a) => flat.includes(a))) {
    return { ok: false, reason: `does not name ${focus.label}` };
  }
  const nums = numbersIn(text);
  if (!nums.includes(canon(focus.value))) {
    return { ok: false, reason: `does not quote ${figure(focus)}` };
  }
  const allowed = groundedNumbers(s, focus);
  const invented = nums.filter((n) => !allowed.has(n));
  if (invented.length > 0) return { ok: false, reason: `ungrounded number ${invented.join(", ")}` };

  return { ok: true, text };
}

// ── The note that cannot fail ──────────────────────────────────────────────

/**
 * Built from the same numbers with no model at all. Used when the model is
 * down, slow, or wrote something the check refused — the student still gets a
 * true note, only a plainer one.
 */
export function templateNote(s: StudentSnapshot, f: CoachFocus): string {
  const parts: string[] = [];
  const away = s.activity.daysSincePractice;
  if (away !== null && away >= 3) parts.push(`It has been ${away} days since your last practice.`);

  const skill = SKILL_NAME[f.skill];
  const say = spokenLabel(f.label);
  if (f.kind === "type") {
    parts.push(
      `Your ${say} accuracy is ${f.value}% over ${evidence(f)}, the lowest of your ${skill} question types.`,
      `Today, do one ${say} drill and check each answer against the exact words in the ${f.skill === "listening" ? "recording" : "passage"} before you move on.`,
    );
  } else if (f.kind === "criterion") {
    parts.push(
      `Your ${f.label} in ${skill} averages band ${f.value}, your lowest ${skill} criterion.`,
      `Today, do one ${skill} drill and put all your attention on ${f.label}.`,
    );
  } else {
    parts.push(
      `${skill} is your lowest skill at band ${f.value}.`,
      `Today, do one ${skill} drill before anything else.`,
    );
  }
  if (s.daysToExam !== null) parts.push(`You have ${s.daysToExam} days until your exam.`);
  else if (s.target !== null) parts.push(`Your target is band ${s.target}.`);

  let text = parts.join(" ");
  if (s.name) text = `${s.name}, ${text.charAt(0).toLowerCase()}${text.slice(1)}`;
  return text;
}

// ── Storage and the daily cap ──────────────────────────────────────────────

interface CoachAudioState {
  status: "pending" | "ready" | "failed";
  attempts: number;
  claimedAt: number;
  url?: string;
  key?: string;
  seconds?: number;
  /** Sentence start times, written when the voice is made. See coach-audio.ts. */
  cues?: { at: number; text: string }[];
  error?: string;
}

export interface CoachNoteDoc {
  uid: string;
  day: string;
  status: "pending" | "ready" | "failed" | "skipped";
  attempts: number;
  claimedAt: number;
  text?: string;
  source?: "model" | "template";
  focus?: CoachFocus;
  model?: string;
  usage?: { in: number; out: number; thoughts: number };
  rejected?: string;
  createdAt?: string;
  audio?: CoachAudioState;
}

/** What the home card and the Telegram message receive. */
export interface CoachNoteView {
  day: string;
  text: string;
  // `value` and `unit` travel too: the header pill's card leads on the figure
  // the way the XP and Level cards lead on theirs, and re-deriving "17%" by
  // parsing it back out of the sentence would be a second source of truth.
  focus: Pick<CoachFocus, "kind" | "skill" | "label" | "href" | "hrefLabel" | "value" | "unit"> | null;
  audio: {
    url: string;
    seconds: number | null;
    /** Sentence start times, so the card can follow the voice. */
    cues: { at: number; text: string }[] | null;
  } | null;
}

export function toCoachView(d: CoachNoteDoc): CoachNoteView | null {
  if (d.status !== "ready" || !d.text) return null;
  return {
    day: d.day,
    text: d.text,
    focus: d.focus
      ? {
          kind: d.focus.kind,
          skill: d.focus.skill,
          label: d.focus.label,
          href: d.focus.href,
          hrefLabel: d.focus.hrefLabel,
          value: d.focus.value,
          unit: d.focus.unit,
        }
      : null,
    audio:
      d.audio?.status === "ready" && d.audio.url
        ? { url: d.audio.url, seconds: d.audio.seconds ?? null, cues: d.audio.cues ?? null }
        : null,
  };
}

function claimable(d: CoachNoteDoc, now: number): boolean {
  if ((d.attempts ?? 0) >= MAX_ATTEMPTS) return false;
  if (d.status === "failed") return true;
  return d.status === "pending" && now - (d.claimedAt ?? 0) > STALE_CLAIM_MS;
}

interface Draft {
  text: string | null;
  model: string;
  usage: { in: number; out: number; thoughts: number };
  rejected?: string;
}

async function draftWithModel(
  s: StudentSnapshot,
  focus: CoachFocus,
  timeoutMs: number,
  shape?: string,
): Promise<Draft | null> {
  const model = coachModelId();
  try {
    const res = await geminiGenerate(
      model,
      {
        contents: [{ parts: [{ text: coachPrompt(s, focus, shape) }] }],
        generationConfig: {
          responseMimeType: "application/json",
          // Some variety day to day; the check below holds the facts still.
          temperature: 0.4,
          // A 70-word note in JSON is ~120 tokens.
          maxOutputTokens: 300,
        },
      },
      { signal: AbortSignal.timeout(timeoutMs) },
    );
    if (!res.ok) {
      console.warn(`[coach] ${model} ${res.status}: ${(await res.text()).slice(0, 160)}`);
      return null;
    }
    const data = await res.json();
    const raw = geminiText(data);
    let note = raw;
    try {
      note = String((JSON.parse(raw) as { note?: unknown }).note ?? "");
    } catch {
      // A bare sentence instead of JSON is still checkable.
    }
    const checked = validateCoachNote(note, s, focus);
    if (!checked.ok) console.warn(`[coach] note refused: ${checked.reason}`);
    return {
      text: checked.ok ? checked.text : null,
      model,
      usage: geminiUsage(data),
      ...(checked.ok ? {} : { rejected: checked.reason }),
    };
  } catch (e) {
    console.warn("[coach] model call failed:", e instanceof Error ? e.message : e);
    return null;
  }
}

export async function readCoachNote(uid: string, day: string): Promise<CoachNoteDoc | null> {
  const snap = await db.collection(COACH_COLLECTION).doc(coachDocId(uid, day)).get();
  return snap.exists ? (snap.data() as CoachNoteDoc) : null;
}

/**
 * Today's note for `uid`, writing it first if this is the first ask of the
 * day. At most `MAX_ATTEMPTS` model calls per student per day, however many
 * times this is called and from however many servers: the first caller claims
 * the day's row, everyone else reads what it wrote.
 *
 * Returns null when there is nothing to say yet, when another request is
 * writing the note right now, or when notes are switched off.
 */
export async function getOrCreateCoachNote(
  uid: string,
  opts: { profile?: Record<string, unknown>; now?: Date; timeoutMs?: number } = {},
): Promise<CoachNoteView | null> {
  const profile =
    opts.profile ??
    ((await db.collection("profiles").doc(uid).get()).data() as Record<string, unknown> | undefined) ??
    {};
  const now = opts.now ?? new Date();
  const day = localDateString(profileTimeZone(profile), now);
  const ref = db.collection(COACH_COLLECTION).doc(coachDocId(uid, day));

  // `DocSnap.data()` returns `{}` for a row that is not there, never
  // `undefined` (src/lib/db/store.ts) — so existence has to be read off
  // `.exists`. Taking the object's truthiness instead made every first-ever
  // call look like an unclaimable row and return null, which is to say the
  // note was never written for anybody.
  const first = await ref.get();
  const existing = first.exists ? (first.data() as CoachNoteDoc) : undefined;
  if (existing?.status === "ready") return toCoachView(existing);
  if (coachDisabled()) return null;
  if (existing && !claimable(existing, now.getTime())) return null;

  const won = await db.runTransaction(async (tx) => {
    if (!existing) {
      return tx.claim(ref, { uid, day, status: "pending", attempts: 1, claimedAt: now.getTime() });
    }
    const curSnap = await tx.get(ref);
    const cur = curSnap.exists ? (curSnap.data() as CoachNoteDoc) : undefined;
    if (!cur || !claimable(cur, now.getTime())) return false;
    tx.set(
      ref,
      { status: "pending", attempts: (cur.attempts ?? 0) + 1, claimedAt: now.getTime() },
      { merge: true },
    );
    return true;
  });
  if (!won) {
    const afterSnap = await ref.get();
    return afterSnap.exists ? toCoachView(afterSnap.data() as CoachNoteDoc) : null;
  }

  try {
    const snapshot = await getStudentSnapshot(uid, { profile, now });
    const focus = pickFocus(snapshot);
    if (!focus) {
      await ref.set({ status: "skipped" }, { merge: true });
      return null;
    }
    const draft = await draftWithModel(
      snapshot,
      focus,
      opts.timeoutMs ?? 10_000,
      noteShape(uid, day),
    );
    const done: Partial<CoachNoteDoc> = {
      status: "ready",
      text: draft?.text ?? templateNote(snapshot, focus),
      source: draft?.text ? "model" : "template",
      focus,
      createdAt: now.toISOString(),
      ...(draft ? { model: draft.model, usage: draft.usage } : {}),
      ...(draft?.rejected ? { rejected: draft.rejected } : {}),
    };
    await ref.set(done, { merge: true });
    return toCoachView({ uid, day, attempts: 1, claimedAt: now.getTime(), ...done } as CoachNoteDoc);
  } catch (e) {
    console.error("[coach] note failed:", e);
    await ref.set({ status: "failed" }, { merge: true }).catch(() => {});
    return null;
  }
}
