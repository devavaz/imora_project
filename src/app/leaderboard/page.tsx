import type { Metadata } from "next";
import LeaderboardClient from "./leaderboard-client";

export const metadata: Metadata = {
  title: "Leaderboard",
  description: "Weekly IELTS practice leagues — your division plotted as a field.",
};

/**
 * Renders the live board — the division field chart. Ranked XP accrues
 * whether or not the board is on (src/lib/session-write.ts), so the season
 * has real standings and parking the feature is a matter of what this page
 * renders, nothing more. The old `ComingSoon` holding screen was deleted once
 * the board went live; `git log -- src/components/ComingSoon.tsx` has it.
 */
export default function LeaderboardPage() {
  return <LeaderboardClient />;
}
