import "server-only";

import type { PodcastTableExercise } from "@/data/bbc/table-exercise";

/**
 * The table exercise for one podcast episode — `content/podcast/tables/<id>.json`,
 * one file per episode, and this module is the only thing that opens them. Same
 * shape as the episode loader: one `import()` of one validated id, so the
 * bundler traces each file itself and an episode without an exercise is simply
 * `undefined`.
 */
const SAFE_ID = /^[A-Za-z0-9_-]+$/;

export function getPodcastTable(id: string): Promise<PodcastTableExercise | undefined> {
  if (!SAFE_ID.test(id)) return Promise.resolve(undefined);
  return import(`@content/podcast/tables/${id}.json`)
    .then((mod: { default: PodcastTableExercise }) => mod.default)
    .catch(() => undefined);
}
