"use client";

import { Trophy } from "@phosphor-icons/react";
import ComingSoon from "@/components/ComingSoon";

/**
 * Client boundary for the parked leaderboard. ComingSoon takes the icon as a
 * component prop, and a function cannot cross the server/client boundary — so
 * the icon has to be picked on this side of it, leaving page.tsx free to keep
 * exporting `metadata`.
 */
export default function LeaderboardSoon() {
  return (
    <ComingSoon
      icon={Trophy}
      title="Leaderboard"
      description="Weekly practice leagues are on the way — climb your division against other learners before the season resets. Your XP is already being counted."
      iconTint="text-amber-500"
      iconBg="bg-amber-500/10"
    />
  );
}
