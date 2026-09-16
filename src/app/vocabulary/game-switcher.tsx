"use client";

import Link from "next/link";
import {
  ArrowsLeftRight,
  SquaresFour,
  Lightbulb,
  Link as Link2,
  Scales,
  Lightning,
} from "@phosphor-icons/react";

import type { VocabGame } from "@/lib/vocab/seen";
import { TINTS } from "./data";

/**
 * The other rooms, one click away — the third way out of a finished round.
 *
 * A results overlay whose only exits are "again" and "back to vocabulary" is a
 * dead end at exactly the moment the reader has momentum: they have just
 * finished something, they are still here, and the cheapest next thing is the
 * same words asked a different way. Sending them back through the board to
 * find it costs two navigations and a page load.
 *
 * Glyph and hue only, no labels. Six words across a 420px overlay would wrap,
 * and the reader has just come from the board where these marks are the thing
 * that tells one tile from the next.
 *
 * The table is the practice board's, kept here rather than imported from it
 * because that module pulls `DECKS` and the whole hub with it — the overlay
 * needs six icons, not the deck catalogue. `game-switcher.test.ts` fails if the
 * two drift.
 */
export const GAME_LINKS: ReadonlyArray<{
  /** `null` for the scheduled session, which is not one of the five games and
   *  keeps no rotation log. */
  key: VocabGame | null;
  href: string;
  title: string;
  icon: React.ElementType;
  tint: string;
}> = [
  {
    key: null,
    href: "/vocabulary/review",
    title: "Learn",
    icon: Lightbulb,
    tint: TINTS.amber.accent,
  },
  {
    key: "match",
    href: "/vocabulary/match",
    title: "Match",
    icon: ArrowsLeftRight,
    tint: TINTS.blue.accent,
  },
  {
    key: "speed",
    href: "/vocabulary/speed",
    title: "Speed Round",
    icon: Lightning,
    tint: TINTS.coral.accent,
  },
  {
    key: "true-false",
    href: "/vocabulary/true-false",
    title: "True or False",
    icon: Scales,
    tint: TINTS.pink.accent,
  },
  {
    key: "memory",
    href: "/vocabulary/memory",
    title: "Memory",
    icon: SquaresFour,
    tint: TINTS.indigo.accent,
  },
  {
    key: "collocations",
    href: "/vocabulary/collocations",
    title: "Collocations",
    icon: Link2,
    tint: TINTS.emerald.accent,
  },
];

export function GameSwitcher({ from }: { from: VocabGame }) {
  const others = GAME_LINKS.filter((g) => g.key !== from);
  return (
    <div className="mt-1 flex flex-col items-center gap-2">
      <p className="text-[11px] text-muted-foreground/70">
        Same words, asked differently
      </p>
      <div className="flex items-center justify-center gap-2">
        {others.map((g) => (
          <Link
            key={g.href}
            href={g.href}
            aria-label={g.title}
            title={g.title}
            className="flex h-10 w-10 items-center justify-center rounded-lg bg-secondary/50 transition-colors hover:bg-secondary"
            style={{ color: g.tint }}
          >
            <g.icon className="h-[18px] w-[18px]" strokeWidth={2} />
          </Link>
        ))}
      </div>
    </div>
  );
}
