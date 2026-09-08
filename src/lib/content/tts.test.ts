import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import index from "@/data/tts/episodes-index.json";
import { getTtsListeningDrill } from "./tts";

/**
 * The corpus `src/lib/content/tts.ts` opens: `content/tts/episodes/<id>.json`,
 * one file per episode.
 *
 * Two failures this is written against, both silent in production and neither
 * visible to tsc. A drill row in the index whose episode file is missing or
 * misnamed resolves to `undefined`, and `getDrillById` then falls through to
 * Neon and returns null — the drill simply does not open. And a file nothing
 * points at is a drill that was authored, synthesised, uploaded, and is
 * unreachable.
 */

const DIR = path.join(process.cwd(), "content/tts/episodes");

type Row = { id: string; episode: string; questionType: string };
const ROWS = index as Row[];

const files = fs
  .readdirSync(DIR)
  .filter((f) => f.endsWith(".json"))
  .map((f) => f.slice(0, -".json".length));

describe("the tts episode corpus", () => {
  it("has a file for every drill the index lists", () => {
    const onDisk = new Set(files);
    const missing = ROWS.filter((r) => !onDisk.has(r.episode)).map((r) => `${r.id} → ${r.episode}`);
    expect(missing).toEqual([]);
  });

  it("has no file the index does not point at", () => {
    const pointedAt = new Set(ROWS.map((r) => r.episode));
    expect(files.filter((f) => !pointedAt.has(f))).toEqual([]);
  });

  it("parses every file, and each carries the drill its name promises", () => {
    for (const name of files) {
      const raw = fs.readFileSync(path.join(DIR, `${name}.json`), "utf8");
      const episode = JSON.parse(raw) as { id: string; drill?: { id?: string } };
      expect(episode.id, `${name}.json has a different id inside`).toBe(name);
      expect(episode.drill?.id, `${name}.json has no drill`).toBeTruthy();
    }
  });

  it("opens a drill by its index id", async () => {
    const row = ROWS[0];
    const drill = await getTtsListeningDrill(row.id);
    expect(drill?.id).toBe(row.id);
    expect(drill?.questionType).toBe(row.questionType);
  });

  it("resolves the two legacy `tts-` prefixed ids too", async () => {
    // Their file is named for the script, their drill id is not — which is why
    // the index carries an explicit `episode` pointer instead of a naming rule.
    const legacy = ROWS.filter((r) => r.id !== r.episode);
    expect(legacy.length).toBeGreaterThan(0);
    for (const row of legacy) {
      expect((await getTtsListeningDrill(row.id))?.id).toBe(row.id);
    }
  });

  it("is undefined for an unknown id, so getDrillById can fall through", async () => {
    expect(await getTtsListeningDrill("no-such-drill")).toBeUndefined();
    expect(await getTtsListeningDrill("../../etc/passwd")).toBeUndefined();
  });
});
