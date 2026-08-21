import type { Metadata } from "next";
import LeaderboardClient from "./leaderboard-client";

export const metadata: Metadata = {
  title: "Leaderboard",
  description: "Weekly IELTS practice leagues — climb your division before the season resets.",
};

export default function LeaderboardPage() {
  return <LeaderboardClient />;
}
