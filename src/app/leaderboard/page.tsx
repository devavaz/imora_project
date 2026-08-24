import type { Metadata } from "next";
import LeaderboardSoon from "./leaderboard-soon";

export const metadata: Metadata = {
  title: "Leaderboard",
  description: "Weekly IELTS practice leagues — coming soon.",
};

/**
 * Parked behind a coming-soon screen. The board itself is finished and lives
 * in ./leaderboard-client.tsx — render that instead of LeaderboardSoon to
 * switch the feature back on. Ranked XP keeps accruing meanwhile
 * (src/lib/session-write.ts), so the season has real standings on day one.
 */
export default function LeaderboardPage() {
  return <LeaderboardSoon />;
}
