"use client";

// TEMPORARY design preview for the leaderboard's standing strip and season
// clock. Lives under /pricing so AuthGate lets it through without a session.
// Delete once the design is signed off.
//
// The board itself still comes from /api/leaderboard?preview=1, so what you
// see here is the real client against the real fixture — only the sign-in gate
// is skipped. `?you=<rank>` picks the state: 1 leading, 4 mid-field, anything
// past 60 outside the field, and `?you=none` the "not on the field yet" strip.

import LeaderboardClient from "@/app/leaderboard/leaderboard-client";

export default function LeaderboardPreviewPage() {
  return <LeaderboardClient />;
}
