/**
 * Fills the leaderboard with 50 invented learners for a pre-launch demo.
 *
 *   npm run admin:seed-demo-league            # create/refresh the 50
 *   npm run admin:seed-demo-league -- --dry   # print the field, write nothing
 *   npm run admin:seed-demo-league -- --remove  # delete every one of them
 *
 * This writes placeholder people into the real `leaderboard_scores` and
 * `profiles` collections — the thing `preview.ts` and the Aziza script refuse
 * to do, because on a live board they are rivals nobody can beat. It exists
 * only because the app has no learners yet. **Run `--remove` before launch.**
 * Every row it writes has an id starting `demo-league-` and a profile carrying
 * `demoLeague: true`, so the removal is one prefix match and cannot touch a
 * real account.
 *
 * Each learner gets ~60 days of history: a practice habit (how many days a
 * week), a per-day XP inside the 400 ranked cap, and a streak that is the
 * actual run of practised days ending today or yesterday. The weekly and
 * monthly boards read the score docs of every season in this month; all-time
 * reads the profile XP, which is the history plus an older base. Re-running
 * rewrites them against today, so the week never goes stale.
 */
import { neon } from "@neondatabase/serverless";
import "../lib/fb.mjs";
import { addCalendarDays, localDateString } from "../../src/lib/local-day";
import { SCORES_COLLECTION, RANKED_DAILY_CAP, scoreDocId } from "../../src/lib/leaderboard/record";
import { DEFAULT_TIER, DIVISION_SIZE, divisionId } from "../../src/lib/leaderboard/leagues";
import { SEASON_TZ, seasonFromYmd } from "../../src/lib/leaderboard/season";
import { monthSeasonIds } from "../../src/lib/leaderboard/field-queries";

const DRY = process.argv.includes("--dry");
const REMOVE = process.argv.includes("--remove");
const PREFIX = "demo-league-";
const HISTORY_DAYS = 60;

const NAMES = [
  "Dilnoza Rahimova", "Bekzod Tursunov", "Malika Yusupova", "Sardor Aliyev", "Nilufar Qodirova",
  "Jasur Ergashev", "Zilola Nazarova", "Otabek Karimov", "Kamila Sobirova", "Rustam Hamidov",
  "Shahzoda Ismoilova", "Timur Abdullayev", "Gulnora Saidova", "Alisher Nurmatov", "Madina Olimova",
  "Farrukh Jo‘rayev", "Sevara Mirzayeva", "Bobur Xolmatov", "Nodira Usmonova", "Ulug‘bek Rashidov",
  "Charos Tojiboyeva", "Islom Qosimov", "Zarina Ahmedova", "Davron Mahmudov", "Lola Fayzullayeva",
  "Sanjar Umarov", "Feruza Hasanova", "Javohir Sultonov", "Munisa Valiyeva", "Shoxruh Normatov",
  "Diyora Egamberdiyeva", "Akmal Po‘latov", "Mohinur Rustamova", "Sherzod Boboyev", "Oydin Yo‘ldosheva",
  "Azizbek Raximov", "Maftuna Jalilova", "Behruz Salimov", "Robiya Aminova", "Doniyor Zokirov",
  "Hilola Ortiqova", "Abdulloh Musayev", "Nigora Toshpo‘latova", "Jahongir Ibragimov", "Sabina Karimova",
  "Mirjalol Xudoyberdiyev", "Iroda Shukurova", "Asadbek Nematov", "Komila Rahmonova", "Ozodbek Yunusov",
];

// ── Deterministic randomness, so two runs on the same day tell the same story ──
let seed = 50;
const rand = () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
const between = (lo: number, hi: number) => lo + Math.floor(rand() * (hi - lo + 1));
const round5 = (n: number) => Math.round(n / 5) * 5;

interface Learner {
  uid: string;
  name: string;
  /** ymd → ranked XP, oldest first. */
  days: Map<string, number>;
  streak: number;
  longest: number;
  lifetimeXp: number;
  firstAt: string;
}

function invent(i: number, today: string): Learner {
  // A few regulars at the top, a long middle, a tail who dip in now and then.
  const habit = i < 8 ? 0.8 + rand() * 0.18 : i < 35 ? 0.45 + rand() * 0.35 : 0.15 + rand() * 0.3;
  const intensity = 0.3 + rand() * 0.6;
  const days = new Map<string, number>();
  for (let d = HISTORY_DAYS - 1; d >= 0; d--) {
    if (rand() > habit) continue;
    const xp = round5(RANKED_DAILY_CAP * intensity * (0.5 + rand() * 0.7));
    days.set(addCalendarDays(today, -d), Math.max(15, Math.min(RANKED_DAILY_CAP, xp)));
  }

  // Streak: the run ending today, or yesterday for someone who has not practised yet today.
  let streak = 0;
  let cursor = days.has(today) ? today : addCalendarDays(today, -1);
  while (days.has(cursor)) {
    streak += 1;
    cursor = addCalendarDays(cursor, -1);
  }
  let longest = 0;
  let run = 0;
  for (let d = HISTORY_DAYS - 1; d >= 0; d--) {
    run = days.has(addCalendarDays(today, -d)) ? run + 1 : 0;
    longest = Math.max(longest, run);
  }

  const history = [...days.values()].reduce((a, b) => a + b, 0);
  // Profile XP is uncapped and older than the window, so it runs ahead of the history.
  const lifetimeXp = round5(history * (1.2 + rand() * 0.6) + between(0, 12) * 250);
  const first = [...days.keys()][0] ?? today;

  return {
    uid: `${PREFIX}${String(i + 1).padStart(2, "0")}`,
    name: NAMES[i],
    days,
    streak,
    longest: Math.max(longest, streak),
    lifetimeXp,
    firstAt: `${first}T${String(between(6, 22)).padStart(2, "0")}:${String(between(0, 59)).padStart(2, "0")}:00.000Z`,
  };
}

async function main() {
  const sql = neon(process.env.DATABASE_URL!);

  if (REMOVE) {
    if (DRY) return console.log("--dry: would delete every row with an id starting", PREFIX);
    const res = await sql.transaction([
      sql`DELETE FROM documents WHERE collection = ${SCORES_COLLECTION} AND data->>'user_id' LIKE ${`${PREFIX}%`} RETURNING id`,
      sql`DELETE FROM documents WHERE collection = 'profiles' AND id LIKE ${`${PREFIX}%`} RETURNING id`,
    ]);
    console.log(`✓ removed ${res[1].length} demo learners and ${res[0].length} score rows`);
    return;
  }

  const today = localDateString(SEASON_TZ);
  const month = today.slice(0, 7);
  const seasonIds = new Set(monthSeasonIds(today));
  const learners = NAMES.map((_, i) => invent(i, today));
  const now = new Date().toISOString();

  const rows: [string, string, unknown][] = [];
  learners.forEach((l, i) => {
    rows.push([
      "profiles",
      l.uid,
      {
        displayName: l.name, email: "", photoURL: "", demo: true, demoLeague: true,
        xp: l.lifetimeXp, coins: 0, level: 1,
        streak: l.streak, longest_streak: l.longest,
        last_active_date: [...l.days.keys()].at(-1) ?? today,
        joined_date: l.firstAt, timezone: SEASON_TZ, onboarded: true,
        tier: DEFAULT_TIER,
      },
    ]);

    // One score doc per season this month, holding only that week's days.
    const bySeason = new Map<string, Record<string, number>>();
    for (const [ymd, xp] of l.days) {
      const id = seasonFromYmd(ymd).id;
      if (!seasonIds.has(id)) continue;
      bySeason.set(id, { ...(bySeason.get(id) ?? {}), [ymd]: xp });
    }
    for (const [seasonId, days] of bySeason) {
      rows.push([
        SCORES_COLLECTION,
        scoreDocId(seasonId, l.uid),
        {
          season_id: seasonId,
          user_id: l.uid,
          division_id: divisionId(DEFAULT_TIER, Math.floor(i / DIVISION_SIZE) + 1),
          tier: DEFAULT_TIER,
          xp: Object.values(days).reduce((a, b) => a + b, 0),
          days,
          name: l.name,
          sessions: Object.keys(days).length * between(1, 3),
          first_at: l.firstAt,
          updated_at: now,
          demoLeague: true,
        },
      ]);
    }
  });

  const monthXp = (l: Learner) =>
    [...l.days].filter(([ymd]) => ymd.startsWith(month)).reduce((a, [, xp]) => a + xp, 0);
  console.log(`today ${today} (${SEASON_TZ}) · seasons ${[...seasonIds].join(", ")}`);
  for (const l of [...learners].sort((a, b) => monthXp(b) - monthXp(a)).slice(0, 8)) {
    console.log(`  ${l.name.padEnd(24)} month ${String(monthXp(l)).padStart(5)} xp · streak ${String(l.streak).padStart(2)} · all-time ${l.lifetimeXp}`);
  }
  console.log(`  … ${learners.length} learners, ${rows.length} rows`);
  if (DRY) return;

  await sql.transaction([
    sql`DELETE FROM documents WHERE collection = ${SCORES_COLLECTION} AND data->>'user_id' LIKE ${`${PREFIX}%`}`,
    sql`DELETE FROM documents WHERE collection = 'profiles' AND id LIKE ${`${PREFIX}%`}`,
    sql`INSERT INTO documents (collection, id, data)
        SELECT * FROM unnest(${rows.map((r) => r[0])}::text[], ${rows.map((r) => r[1])}::text[], ${rows.map((r) => JSON.stringify(r[2]))}::jsonb[])`,
  ]);

  console.log(`\n✓ wrote ${rows.length} rows — remove before launch: npm run admin:seed-demo-league -- --remove`);
  console.log("  the board caches for 5–30 minutes — restart the dev server to see it at once");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
