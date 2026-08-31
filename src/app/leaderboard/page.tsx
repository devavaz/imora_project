import type { Metadata } from "next";
import LeaderboardClient from "./leaderboard-client";

export const metadata: Metadata = {
  title: "Leaderboard",
  description: "Weekly IELTS practice leagues — your division plotted as a field.",
};

/**
 * Renders the live board — the division field chart. To park the feature
 * again, render LeaderboardSoon (./leaderboard-soon.tsx) instead; ranked XP
 * keeps accruing either way (src/lib/session-write.ts), so the season has
 * real standings whenever the board is on.
 */
export default function LeaderboardPage() {
  return <LeaderboardClient />;
}
