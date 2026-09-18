"use client";

// Level-up celebration — FRONTEND PLACEHOLDER.
// Watches the profile XP, derives the level client-side (src/lib/levels.ts)
// and fires a full-screen celebration when it crosses a threshold. The last
// seen level is kept in localStorage per user; the backend will own this later.

import { useCallback, useEffect, useState } from "react";
import { Trophy, ArrowRight } from "@phosphor-icons/react";
import LevelBadge from "@/components/LevelBadge";
import { levelFromXp, levelTitle } from "@/lib/levels";
import { playLevelUp } from "@/lib/sound";

type Celebration = { level: number; title: string };

function fireLevelUpConfetti() {
  import("canvas-confetti")
    .then(({ default: confetti }) => {
      const colors = ["#6DB802", "#FBBF24", "#F97316", "#3B82F6", "#A855F7"];
      confetti({ particleCount: 130, spread: 80, origin: { x: 0.5, y: 0.55 }, colors, startVelocity: 38, zIndex: 9999 });
      setTimeout(() => confetti({ particleCount: 60, angle: 60, spread: 55, origin: { x: 0, y: 0.7 }, colors, zIndex: 9999 }), 180);
      setTimeout(() => confetti({ particleCount: 60, angle: 120, spread: 55, origin: { x: 1, y: 0.7 }, colors, zIndex: 9999 }), 340);
    })
    .catch(() => {});
}

export default function LevelUpWatcher({ xp, uid }: { xp?: number; uid?: string | null }) {
  const [celebration, setCelebration] = useState<Celebration | null>(null);

  const celebrate = useCallback((level: number) => {
    setCelebration({ level, title: levelTitle(level) });
    fireLevelUpConfetti();
    playLevelUp();
  }, []);

  useEffect(() => {
    if (typeof xp !== "number" || !uid) return;
    const key = `imora:lastLevel:${uid}`;
    const { level } = levelFromXp(xp);
    const stored = Number(localStorage.getItem(key) || 0);
    if (!stored) {
      // First visit — remember the level without celebrating retroactively.
      localStorage.setItem(key, String(level));
      return;
    }
    if (level > stored) {
      localStorage.setItem(key, String(level));
      // Let the page settle before taking over the screen.
      const t = setTimeout(() => celebrate(level), 600);
      return () => clearTimeout(t);
    }
  }, [xp, uid, celebrate]);

  if (!celebration) return null;

  return (
    <div className="fixed inset-0 z-[300] flex items-center justify-center p-4">
      <div
        className="absolute inset-0 bg-black/50 backdrop-blur-sm duration-300 animate-in fade-in"
        onClick={() => setCelebration(null)}
      />
      <div className="relative w-full max-w-sm rounded-3xl bg-white p-8 text-center shadow-2xl duration-300 animate-in fade-in zoom-in-95">
        {/* The badge, at the one size its motif is legible — everything below
          * still names the level and its title, so nothing is lost by taking
          * the numeral out of the disc. It scales in a beat after the card so
          * the thing the reader just earned is what moves.
          *
          * A level with no art yet keeps the disc it always had. */}
        <div className="mx-auto w-fit duration-500 animate-in zoom-in-50">
          <LevelBadge
            level={celebration.level}
            px={128}
            eager
            /* Decorative: the heading and the title line directly below name
             * this level in text, so an alt here is the same fact twice. */
            fallback={
              <div className="flex h-20 w-20 items-center justify-center rounded-full bg-gradient-to-br from-amber-400 to-orange-500 shadow-[0_8px_24px_rgba(245,158,11,0.4)] ring-4 ring-amber-200/60">
                <span className="text-3xl font-black text-white">{celebration.level}</span>
              </div>
            }
          />
        </div>
        <p className="mt-5 flex items-center justify-center gap-1.5 text-[11px] font-black uppercase tracking-[0.2em] text-amber-500">
          <Trophy size={13} weight="fill" />
          Level up
        </p>
        <h2 className="mt-1.5 text-2xl font-black tracking-tight text-foreground">
          Level {celebration.level}
        </h2>
        <p className="mt-0.5 text-sm font-bold text-primary">{celebration.title}</p>
        <p className="mt-3 text-xs leading-relaxed text-muted">
          Every session stacks XP toward your next level — keep the momentum going.
        </p>
        <button
          onClick={() => setCelebration(null)}
          className="btn-solid mt-6 flex w-full items-center justify-center gap-2 text-sm font-bold"
        >
          Keep going
          <ArrowRight size={15} weight="bold" />
        </button>
      </div>
    </div>
  );
}
