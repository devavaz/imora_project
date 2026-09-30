/**
 * Seed a showcase account: a learner on a 44-day streak whose band climbs from
 * 5.5 to 7.5, for screenshots of the product in use.
 *
 *   npm run admin:seed-demo -- --dry   # print the story, write nothing
 *   npm run admin:seed-demo            # create/refresh the account
 *
 * The npm script sets `NODE_ENV=development` and the `react-server` condition:
 * the plan is picked by the real planner, whose catalog loader is
 * `server-only` and skips Next's data cache only in development.
 *
 * Re-running is safe and is how the streak is kept current: the account's rows
 * are deleted and rewritten so the 44th day is always *today*. It writes
 * nothing to the leaderboard — a fake rival in a real league is a lie to the
 * people in it. Finishing a practice session while signed in as the demo will
 * enter it, so screenshot, don't practise.
 */
import { randomBytes } from "node:crypto";
import admin from "firebase-admin";
import { neon } from "@neondatabase/serverless";
import "../lib/fb.mjs";
import { addCalendarDays, localDateString } from "../../src/lib/local-day";
import { computeSessionXp } from "../../src/lib/session-xp";
import { listeningRawToBand, readingRawToBand } from "../../src/lib/ielts-bands";
import { computeSkillStats } from "../../src/lib/skill-stats";
import {
  RECENT_SESSIONS_LIMIT,
  toFingerprint,
  type SessionFingerprint,
} from "../../src/lib/aggregates";
import { loadPlanContentCatalog } from "../../src/lib/planner/content";
import { PlanLibrary, type PickRequest, type PlanItem } from "../../src/lib/planner/library";
import { buildWeek, DEFAULT_WEEK_SETUP } from "../../src/lib/planner/week";
import type { PlanTask, TaskMap, WeekSetup } from "../../src/lib/planner/types";

const DRY = process.argv.includes("--dry");
const EMAIL = "demo.aziza@imora.uz";
const NAME = "Aziza Karimova";
// The day planner draws the *browser's* today, so seed in the timezone of
// whoever will open the account: `--tz=Asia/Seoul`. Default is Tashkent.
const TZ = process.argv.find((a) => a.startsWith("--tz="))?.slice(5) || "Asia/Tashkent";
const DAYS = 44;
const XP_PER_LESSON = 25;

// ── Deterministic randomness, so two runs tell the same story ──
let seed = 44;
const rand = () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
const pick = <T>(xs: readonly T[]) => xs[Math.floor(rand() * xs.length)];
const between = (lo: number, hi: number) => lo + Math.floor(rand() * (hi - lo + 1));
const half = (n: number) => Math.round(n * 2) / 2;
const clampBand = (n: number) => Math.max(4, Math.min(9, half(n)));
const hexId = () => randomBytes(10).toString("hex");

const READING_DRILLS = [
  ["true_false_not_given", "True / False / Not Given drill"],
  ["yes_no_not_given", "Yes / No / Not Given drill"],
  ["matching_headings", "Matching Headings drill"],
  ["note_completion", "Note Completion drill"],
  ["table_completion", "Table Completion drill"],
  ["short_answer", "Short-Answer Questions drill"],
  ["multiple_choice_multi", "Multiple Choice (Multi-Answer) drill"],
] as const;
const WIKI = [
  "Coral_reef", "Sleep", "Vitamin", "Renewable_energy", "Immune_system", "Titanic",
  "Honey_bee", "Silk_Road", "Photosynthesis", "Urban_heat_island", "Glacier",
  "Printing_press", "Octopus", "Placebo", "Desalination", "Monsoon",
];
const LISTENING = [
  ["s1-community-garden-signup", "note_completion", "Form / Note Completion drill"],
  ["s1-bicycle-hire-enquiry", "note_completion", "Form / Note Completion drill"],
  ["polly-s1-furniture-rental", "table_completion", "Table Completion drill"],
  ["s1-beach-hut-rental", "note_completion", "Form / Note Completion drill"],
  ["s1-chess-club-registration", "note_completion", "Form / Note Completion drill"],
  ["polly-s2-crestview-farm-map", "note_completion", "Form / Note Completion drill"],
  ["s2-botanical-garden-map", "note_completion", "Form / Note Completion drill"],
  ["s3-archaeology-fieldwork", "note_completion", "Note Completion drill"],
  ["polly-s3-psychology-study", "note_completion", "Note Completion drill"],
  ["s4-coral-reefs-summary", "note_completion", "Note Completion drill"],
  ["s4-cheese-making-flow", "note_completion", "Note Completion drill"],
  ["polly-s4-lighthouse-history", "note_completion", "Note Completion drill"],
] as const;
const TASK1 = [["bar-chart", "Bar chart"], ["line-graph", "Line graph"], ["pie-chart", "Pie chart"], ["table", "Table"], ["process", "Process diagram"], ["map", "Map"]] as const;
const TASK2 = [["opinion", "Opinion"], ["discussion", "Discuss both views"], ["advantages", "Advantages & disadvantages"], ["problem-solution", "Problem & solution"]] as const;
const SPEAKING = [["rapid-fire", "Part 1 rapid fire"], ["cue-card", "Cover the cue card"], ["extend-it", "Extend it"], ["shadowing", "Shadowing"]] as const;
// Papers she sat, oldest first — the newest books, as a real candidate would.
const PAPERS = [
  "cambridge-15/test-1", "cambridge-15/test-2", "cambridge-16/test-1", "cambridge-16/test-3",
  "cambridge-17/test-1", "cambridge-17/test-2", "cambridge-18/test-1", "cambridge-18/test-3",
  "cambridge-19/test-1", "cambridge-19/test-2", "cambridge-19/test-4", "cambridge-18/test-4",
  "cambridge-17/test-4", "cambridge-16/test-4", "cambridge-19/test-3",
];

type Session = Record<string, unknown> & { completed_at: string; xp_earned: number };

/** A local wall-clock time in Tashkent (UTC+5, no DST) as an ISO instant. */
function at(day: string, hour: number, minute: number): string {
  const utc = new Date(`${day}T00:00:00Z`).getTime() + ((hour - 5) * 60 + minute) * 60_000;
  return new Date(utc).toISOString();
}

function main() {
  const today = localDateString(TZ);
  const first = addCalendarDays(today, -(DAYS - 1));
  const sessions: Session[] = [];
  const daily = new Map<string, { problemsSolved: number; xpEarned: number; lessonsCompleted: number; lessonSeconds: number }>();
  const completedTests = new Set<string>();
  let lessons = 0;
  let paper = 0;

  for (let i = 0; i < DAYS; i++) {
    const day = addCalendarDays(first, i);
    const p = i / (DAYS - 1); // 0 → 1 over the run
    const row = { problemsSolved: 0, xpEarned: 0, lessonsCompleted: 0, lessonSeconds: 0 };
    daily.set(day, row);
    // Two sittings a day: before class and after dinner. Weekends go longer.
    const dow = new Date(`${day}T00:00:00Z`).getUTCDay();
    const weekend = dow === 0 || dow === 6;
    let hour = between(6, 7);
    let minute = between(5, 50);
    const slot = () => {
      minute += between(12, 28);
      if (minute >= 60) { hour += 1; minute -= 60; }
      return at(day, hour, minute);
    };
    const evening = () => { if (hour < 19) { hour = between(19, 20); minute = between(0, 40); } };

    const add = (s: Omit<Session, "xp_earned">, xpInput: Parameters<typeof computeSessionXp>[0]) => {
      const xp = computeSessionXp(xpInput);
      const tab = s.module === "drill" ? s.skill : s.module;
      sessions.push({ mode: s.module, tab, ...s, xp_earned: xp } as unknown as Session);
      if (!s.incomplete) row.problemsSolved += 1;
      row.xpEarned += xp;
    };

    // Reading drill(s) — accuracy climbs from ~55% to ~88%.
    for (let k = 0; k < (weekend ? 2 : 1); k++) {
      const [act, topic] = pick(READING_DRILLS);
      const total = between(6, 13);
      const correct = Math.min(total, Math.round(total * (0.55 + 0.33 * p + (rand() - 0.5) * 0.14)));
      add({
        module: "drill", skill: "reading", topic, source: `wikipedia/${pick(WIKI)}`,
        activity_type: act, total_questions: total, correct_count: correct,
        time_spent_seconds: total * between(70, 110), completed_at: slot(),
      }, { module: "drill", correct_count: correct, total_questions: total });
    }

    // Listening drill.
    {
      const [ep, act, topic] = pick(LISTENING);
      const total = 10;
      const correct = Math.min(total, Math.round(total * (0.6 + 0.32 * p + (rand() - 0.5) * 0.12)));
      add({
        module: "drill", skill: "listening", topic, source: `listening/${ep}`,
        activity_type: act, total_questions: total, correct_count: correct,
        time_spent_seconds: between(420, 600), completed_at: slot(),
      }, { module: "drill", correct_count: correct, total_questions: total });
    }

    evening();

    // A full paper every third day, alternating reading and listening.
    if (i % 3 === 1 && paper < PAPERS.length) {
      const src = PAPERS[paper++];
      const reading = paper % 2 === 1;
      const raw = Math.min(39, Math.round((reading ? 22 : 25) + (reading ? 14 : 12) * p + (rand() - 0.5) * 3));
      const band = reading ? readingRawToBand(raw) : listeningRawToBand(raw);
      const mod = reading ? "reading" : "listening";
      completedTests.add(`${mod}:${src}:full`);
      add({
        module: mod, topic: reading ? "Reading test" : "Listening test", source: src,
        activity_type: "full", total_questions: 40, correct_count: raw, band_estimate: band,
        server_scored: true, time_spent_seconds: reading ? between(3300, 3600) : between(1850, 2000),
        completed_at: slot(),
      }, { module: mod, correct_count: raw, total_questions: 40, server_scored: true });
    }

    // Writing: a graded full paper every fifth day, a drill on the days between.
    if (i % 5 === 3) {
      const base = 5.5 + 1.9 * p;
      const criteria = [
        { name: "Task Response", band: clampBand(base + (rand() - 0.4) * 0.8) },
        { name: "Coherence & Cohesion", band: clampBand(base + (rand() - 0.5) * 0.8) },
        { name: "Lexical Resource", band: clampBand(base + (rand() - 0.3) * 0.8) },
        { name: "Grammatical Range & Accuracy", band: clampBand(base + (rand() - 0.6) * 0.8) },
      ];
      const band = half(criteria.reduce((a, c) => a + c.band, 0) / 4);
      const src = pick(PAPERS);
      completedTests.add(`writing:${src}:full`);
      add({
        module: "writing", topic: "Writing test", source: src, activity_type: "full",
        total_questions: 0, correct_count: 0, band_estimate: band, criteria,
        time_spent_seconds: between(3300, 3600), completed_at: slot(),
      }, { module: "writing", correct_count: 0, total_questions: 0, band_estimate: band });
    } else if (i % 2 === 0) {
      const task = i % 4 === 0 ? 1 : 2;
      const [slug, label] = task === 1 ? pick(TASK1) : pick(TASK2);
      const outOf = task === 1 ? 4 : 5;
      const passed = Math.min(outOf, Math.round(outOf * (0.5 + 0.45 * p)));
      add({
        module: "writing", skill: "writing", topic: `Task ${task} · ${label}`,
        source: `drill:writing/task-${task}/${slug}`, activity_type: `task-${task}/${slug}`,
        total_questions: 0, correct_count: 0, time_spent_seconds: between(600, 1200),
        details: { drill: slug, task, correct: passed, outOf, unit: "checks" },
        completed_at: slot(),
      }, { module: "writing", correct_count: 0, total_questions: 0, band_estimate: null });
    }

    // Speaking: a graded mock every fifth day, a drill on odd days.
    if (i % 5 === 0 && i > 0) {
      const base = 5.5 + 1.9 * p;
      const criteria = [
        { name: "Fluency & Coherence", band: clampBand(base + (rand() - 0.3) * 0.8) },
        { name: "Lexical Resource", band: clampBand(base + (rand() - 0.5) * 0.8) },
        { name: "Grammatical Range & Accuracy", band: clampBand(base + (rand() - 0.6) * 0.8) },
        { name: "Pronunciation", band: clampBand(base + (rand() - 0.4) * 0.8) },
      ];
      const band = half(criteria.reduce((a, c) => a + c.band, 0) / 4);
      const src = pick(PAPERS);
      completedTests.add(`speaking:${src}:full`);
      add({
        module: "speaking", topic: "Speaking test", source: src, activity_type: "full",
        total_questions: 0, correct_count: 0, band_estimate: band, criteria,
        time_spent_seconds: between(780, 900), completed_at: slot(),
      }, { module: "speaking", correct_count: 0, total_questions: 0, band_estimate: band });
    } else if (i % 2 === 1) {
      const [slug, label] = pick(SPEAKING);
      const outOf = between(8, 12);
      add({
        module: "speaking", skill: "speaking", topic: label, source: `drill:speaking/${slug}`,
        activity_type: slug, total_questions: 0, correct_count: 0,
        time_spent_seconds: between(300, 720),
        details: { drill: slug, correct: Math.round(outOf * (0.55 + 0.4 * p)), outOf, unit: "prompts" },
        completed_at: slot(),
      }, { module: "speaking", correct_count: 0, total_questions: 0, band_estimate: null });
    }

    // Lessons: one on weekdays, two at weekends.
    const n = weekend ? 2 : 1;
    row.lessonsCompleted = n;
    row.lessonSeconds = n * between(540, 900);
    row.xpEarned += n * XP_PER_LESSON;
    lessons += n;
  }

  // Today is mid-morning: the first sitting is done, the evening one is not.
  // Run before her alarm and today's first drill is pulled back to just now.
  const cutoff = Date.now();
  const firstToday = sessions.find((s) => localDateString(TZ, new Date(s.completed_at)) === today)!;
  if (Date.parse(firstToday.completed_at) > cutoff) {
    firstToday.completed_at = new Date(cutoff - 60_000).toISOString();
  }
  const kept = sessions.filter((s) => Date.parse(s.completed_at) <= cutoff);
  const dropped = sessions.filter((s) => Date.parse(s.completed_at) > cutoff);
  const todayRow = daily.get(today)!;
  for (const s of dropped) {
    todayRow.xpEarned -= s.xp_earned;
    if (!s.incomplete) todayRow.problemsSolved -= 1;
  }
  if (todayRow.problemsSolved < 1) throw new Error("today would not count toward the streak");

  kept.sort((a, b) => b.completed_at.localeCompare(a.completed_at)); // newest first
  const xp = [...daily.values()].reduce((a, r) => a + r.xpEarned, 0);
  const days = [...daily.keys()];
  return { today, first, sessions: kept, daily, completedTests, lessons, xp, days };
}

const WEEK: WeekSetup = { ...DEFAULT_WEEK_SETUP, listeningDrills: 1, readingDrills: 1, startTime: "19:00" };

/** Minutes since midnight in Tashkent, now. */
function nowMinutes(): number {
  const [h, m] = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
    .format(new Date()).split(":").map(Number);
  return h * 60 + m;
}

const clock = (min: number) => `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;
const estimate = (min: number) => (min < 60 ? `${min}m` : `${Math.floor(min / 60)}h${min % 60 ? ` ${min % 60}m` : ""}`);

/**
 * Her study plan: last week all ticked, next week laid out, and today packed
 * from before class to bedtime — every task whose slot has passed is done, so
 * the day planner opens on a day visibly in progress whenever it is opened.
 */
async function buildPlan(today: string) {
  const catalog = await loadPlanContentCatalog();
  const lib = new PlanLibrary({ catalog, seed: "demo-aziza" });
  const past = buildWeek(WEEK, lib, addCalendarDays(today, -7));
  const next = buildWeek(WEEK, lib, today);
  const tasks: TaskMap = {};
  for (const [day, list] of Object.entries(past)) {
    if (day < today) tasks[day] = list.map((t) => ({ ...t, done: true }));
  }
  for (const [day, list] of Object.entries(next)) if (day > today) tasks[day] = list;

  // Today, by hand: [start "HH:mm", what the library is asked for]. Lessons
  // come off the Roadmap (English at every level) and papers off the newest
  // Cambridge books — what reads right in a screenshot.
  const road = (it: PlanItem) => it.title.startsWith("Roadmap");
  const recent = (it: PlanItem) => /cambridge-1[5-9]\b/.test(it.href);
  const slots: [string, Omit<PickRequest, "phase" | "dayIdx">][] = [
    ["06:40", { rung: "drill", skill: "listening", minutes: 15 }],
    ["07:00", { rung: "drill", skill: "reading", minutes: 15 }],
    ["07:20", { rung: "vocab", skill: "vocab", minutes: 10 }],
    ["12:30", { rung: "study", skill: "reading", minutes: 15, accept: road }],
    ["13:00", { rung: "section", skill: "reading", minutes: 20, accept: (it) => recent(it) && it.section === 3 }],
    ["18:30", { rung: "section", skill: "listening", minutes: 12, accept: (it) => recent(it) && it.section === 4 }],
    ["19:00", { rung: "produce", skill: "writing", minutes: 40, accept: recent }],
    ["19:45", { rung: "produce", skill: "speaking", minutes: 15, accept: recent }],
    ["20:10", { rung: "study", skill: "writing", minutes: 15, accept: road }],
    ["21:00", { rung: "drill", skill: "listening", minutes: 15 }],
  ];
  const now = nowMinutes();
  const day: PlanTask[] = [];
  slots.forEach(([at, req], i) => {
    const item: PlanItem | null =
      req.rung === "vocab" ? lib.pickVocab(8, req.minutes) : lib.pick({ ...req, phase: "peak", dayIdx: 8 });
    if (!item) return;
    const [h, m] = at.split(":").map(Number);
    day.push({
      id: `demo-${today}-${i}`,
      at: clock(h * 60 + m),
      title: item.title,
      type: item.type,
      href: item.href,
      minutes: item.minutes,
      timeEstimate: estimate(item.minutes),
      rung: item.rung,
      ...(item.count != null ? { count: item.count } : {}),
      ...(item.unit ? { unit: item.unit } : {}),
      ...(item.section != null ? { section: item.section } : {}),
      ...(item.questionType ? { questionType: item.questionType } : {}),
      ...(item.criterion ? { criterion: item.criterion } : {}),
      ...(h * 60 + m + item.minutes <= now ? { done: true } : {}),
    });
  });
  // Her own to-dos around the study blocks, added by hand as a reader would
  // (`custom: true`, the quick-add shape) — the planner used as a day planner.
  const own: [string, string, number][] = [
    ["06:00", "Get up", 10],
    ["06:15", "Morning walk", 20],
    ["08:00", "University classes", 60],
    ["17:30", "Gym", 45],
    ["22:00", "Read a book before bed", 20],
    ["22:30", "Sleep", 10],
  ];
  own.forEach(([at, title, minutes], i) => {
    const [h, m] = at.split(":").map(Number);
    day.push({
      id: `demo-own-${today}-${i}`,
      at: clock(h * 60 + m),
      title,
      type: "vocab",
      href: "/planner",
      minutes,
      timeEstimate: estimate(minutes),
      custom: true,
      todo: true,
      ...(h * 60 + m + minutes <= now ? { done: true } : {}),
    });
  });
  day.sort((a, b) => (a.at ?? "").localeCompare(b.at ?? ""));
  tasks[today] = day;

  const stamp = new Date().toISOString();
  return {
    config: {
      targetBand: 7.5, examDate: addCalendarDays(today, 26), includeWeekends: true,
      studyWeekdays: [1, 2, 3, 4, 5, 6, 7], intensity: "intense", startDate: addCalendarDays(today, -7),
      weeks: 1, dailyMinutes: 180, version: 4, week: WEEK,
    },
    tasks,
    weakSkills: ["writing", "speaking"],
    path: { headline: "Your week is planned", target: 7.5 },
    generated_at: stamp,
    updated_at: stamp,
  };
}

async function run() {
  const story = main();
  const fps: SessionFingerprint[] = story.sessions.slice(0, RECENT_SESSIONS_LIMIT).map((s) => toFingerprint(s));
  const stats = computeSkillStats(fps);

  console.log(`${NAME} <${EMAIL}>`);
  console.log(`  ${story.first} → ${story.today} · ${DAYS}-day streak`);
  console.log(`  ${story.sessions.length} sessions · ${story.lessons} lessons · ${story.xp.toLocaleString()} XP`);
  console.log(`  bands: ${JSON.stringify(stats.skillBands)} overall ${stats.overallBand}`);
  const plan = await buildPlan(story.today);
  const todays = plan.tasks[story.today];
  console.log(`  today's plan: ${todays.length} tasks, ${todays.filter((t) => t.done).length} done`);
  for (const t of todays) console.log(`    ${t.at} ${t.done ? "✓" : "·"} ${t.title}`);
  if (DRY) return;

  // ── Auth account ──
  // `--password=…` keeps the login stable across re-runs; otherwise a new one
  // is minted each time and every earlier password stops working.
  const password =
    process.argv.find((a) => a.startsWith("--password="))?.slice(11) ||
    `Imora-${randomBytes(4).toString("hex")}`;
  let uid: string;
  try {
    const u = await admin.auth().getUserByEmail(EMAIL);
    uid = u.uid;
    await admin.auth().updateUser(uid, { password, displayName: NAME, emailVerified: true });
  } catch {
    uid = (await admin.auth().createUser({ email: EMAIL, password, displayName: NAME, emailVerified: true })).uid;
  }

  const now = new Date().toISOString();
  const profile = {
    displayName: NAME, email: EMAIL, photoURL: "", demo: true,
    xp: story.xp, coins: 0, level: 1,
    streak: DAYS, longest_streak: DAYS, streakFreezes: 2,
    lastLoginDate: story.today, lastClaimDate: story.today,
    last_active_date: story.today, last_seen_date: story.today,
    claimedRewards: story.days,
    joined_date: at(addCalendarDays(story.first, -1), 21, 14),
    completedLessons: story.lessons,
    timezone: TZ, onboarded: true,
    currentBand: 5.5, targetBand: 7.5, focusSkills: ["writing", "speaking"],
    satTestDate: addCalendarDays(story.today, 26),
    dailyMinGoal: 45, weeklyXpGoal: 1200,
    isPro: true, proPlan: "3month", proGrantedBy: "admin",
    proActivatedAt: at(addCalendarDays(story.first, 3), 20, 2),
    proExpiresAt: at(addCalendarDays(story.today, 60), 20, 2),
    bookmarks: [], todos: [], notes: "",
  };

  const rows: [string, string, unknown][] = [["profiles", uid, profile]];
  for (const [day, r] of story.daily) {
    rows.push([`profiles/${uid}/dailyActivity`, day, { date: day, timezone: TZ, ...r }]);
  }
  for (const s of story.sessions) rows.push(["practice_sessions", hexId(), { user_id: uid, ...s }]);
  const agg = `profiles/${uid}/aggregates`;
  rows.push([agg, "recent", { sessions: fps, updatedAt: now }]);
  rows.push([agg, "skills", stats]);
  rows.push([agg, "completed_tests", { keys: [...story.completedTests], updatedAt: now }]);
  rows.push(["study_plans", uid, plan]);

  const sql = neon(process.env.DATABASE_URL!);
  await sql.transaction([
    sql`DELETE FROM documents WHERE collection = 'practice_sessions' AND data->>'user_id' = ${uid}`,
    sql`DELETE FROM documents WHERE collection LIKE ${`profiles/${uid}/%`}`,
    sql`DELETE FROM documents WHERE collection IN ('profiles', 'study_plans') AND id = ${uid}`,
    sql`INSERT INTO documents (collection, id, data)
        SELECT * FROM unnest(${rows.map((r) => r[0])}::text[], ${rows.map((r) => r[1])}::text[], ${rows.map((r) => JSON.stringify(r[2]))}::jsonb[])`,
  ]);

  console.log(`\n✓ wrote ${rows.length} rows for uid ${uid}`);
  console.log(`  sign in with ${EMAIL} / ${password}`);
  console.log("  the home dashboard caches for a short while — reload if it looks stale");
}

run().catch((e) => {
  console.error("FATAL:", e);
  process.exit(1);
});
