/**
 * One-shot probe: runs each leaderboard standing query against the real
 * database. These paths only execute for a signed-in caller, so a SQL error in
 * them is invisible in local browsing — this is how you find out before a
 * learner does.
 *
 *   npx tsx scripts/db/check-leaderboard-sql.ts [uid]
 */

import { readFileSync } from "fs";
import { resolve } from "path";

function loadEnv() {
  try {
    const raw = readFileSync(resolve(process.cwd(), ".env.local"), "utf-8");
    for (const line of raw.split("\n")) {
      const t = line.trim();
      if (!t || t.startsWith("#")) continue;
      const i = t.indexOf("=");
      if (i === -1) continue;
      const k = t.slice(0, i).trim();
      let v = t.slice(i + 1).trim();

      if (v.startsWith('"') && v.endsWith('"')) v = v.slice(1, -1);
      if (!process.env[k]) process.env[k] = v;
    }
  } catch {
    /* no .env.local — rely on the ambient environment */
  }
}
loadEnv();

async function main() {
  const { fetchWeeklyStanding, fetchMonthlyStanding, fetchAlltimeStanding, monthSeasonIds } =
    await import("../../src/lib/leaderboard/field-queries");
  const { currentSeason, SEASON_TZ } = await import("../../src/lib/leaderboard/season");
  const { localDateString } = await import("../../src/lib/local-day");

  const today = localDateString(SEASON_TZ);
  const season = currentSeason().id;
  const uid = process.argv[2] || "probe-uid-that-does-not-exist";

  const checks: [string, () => Promise<unknown>][] = [
    ["weekly", () => fetchWeeklyStanding(season, uid)],
    ["monthly", () => fetchMonthlyStanding(monthSeasonIds(today), today.slice(0, 7), uid)],
    ["alltime", () => fetchAlltimeStanding(uid)],
  ];

  let failed = false;
  for (const [name, run] of checks) {
    try {
      console.log(name.padEnd(8), "ok ->", JSON.stringify(await run()));
    } catch (e) {
      failed = true;
      console.error(name.padEnd(8), "FAILED:", (e as Error).message);
    }
  }
  process.exit(failed ? 1 : 0);
}

main();
