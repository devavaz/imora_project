"use client";

import Navbar from "@/components/Navbar";
import { Trophy } from "@phosphor-icons/react";

export default function LeaderboardPage() {
  return (
    <div className="min-h-screen bg-background text-foreground flex">
      <Navbar />

      <main className="flex-1 flex items-center justify-center p-8">
        <div className="flex flex-col items-center gap-4 text-center">
          <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-amber-500/10">
            <Trophy size={32} weight="duotone" className="text-amber-500" />
          </div>
          <div className="space-y-1.5">
            <h1 className="text-2xl font-semibold tracking-tight text-foreground">Leaderboard</h1>
            <p className="text-sm text-muted leading-relaxed max-w-xs">
              Compete with other learners and climb the weekly rankings. Coming soon.
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}
