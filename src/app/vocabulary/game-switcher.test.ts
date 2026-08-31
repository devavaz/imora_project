/**
 * The switcher's table against the board's.
 *
 * Two lists of the same six rooms is how Memory ends up indigo on one screen
 * and violet on the next, or how a game ships with no way back to it after a
 * round. The switcher keeps its own copy because the board module pulls the
 * whole deck catalogue with it and an overlay needs six icons — so this is the
 * check that stops the copies drifting.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { ROUND } from "@/lib/vocab/focus";
import { GAME_LINKS } from "./game-switcher";

const board = readFileSync(
  new URL("./practice-board.tsx", import.meta.url),
  "utf8",
);

describe("GAME_LINKS", () => {
  it("covers every game plus the scheduled session, once each", () => {
    const keys = GAME_LINKS.map((g) => g.key);
    expect(new Set(keys).size).toBe(keys.length);
    for (const game of Object.keys(ROUND)) expect(keys).toContain(game);
    // The scheduled session is on the board too, and is the one row that is
    // not one of the five games.
    expect(keys).toContain(null);
    expect(GAME_LINKS).toHaveLength(Object.keys(ROUND).length + 1);
  });

  it("points at the routes the board points at", () => {
    for (const g of GAME_LINKS) {
      // The board's Learn tile follows a deck focus, so its href is built
      // rather than written — the other five are literals and must match.
      if (g.key === null) continue;
      expect(board).toContain(`"${g.href}"`);
    }
  });

  it("gives every room a title and a hue", () => {
    for (const g of GAME_LINKS) {
      expect(g.title).toBeTruthy();
      expect(g.tint).toMatch(/^#[0-9a-f]{6}$/i);
    }
  });

  it("wears the same hue the board's tile does, game for game", () => {
    // The glyph is the label on both surfaces, so two rooms sharing a colour
    // is the reader parsing headings to find the door they want. Both files
    // name their hues as `TINTS` entries in board order, which is what makes
    // this comparable at all — a hex written inline would pass this check and
    // still be the wrong colour.
    const switcher = readFileSync(
      new URL("./game-switcher.tsx", import.meta.url),
      "utf8",
    );
    const tints = (src: string) =>
      [...src.matchAll(/TINTS\.(\w+)\.accent/g)].map((m) => m[1]);

    const boardTints = tints(board);
    const switcherTints = tints(switcher);

    expect(switcherTints).toHaveLength(GAME_LINKS.length);
    expect(boardTints).toEqual(switcherTints);
    // And no two rooms share one.
    expect(new Set(switcherTints).size).toBe(switcherTints.length);
  });
});
