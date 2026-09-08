import "server-only";

import index from "@/data/tts/episodes-index.json";
import type { Drill } from "@/data/drills/types";
import { cleanListeningTitle } from "@/data/tts/title";

/**
 * The TTS listening corpus — `content/tts/episodes/<id>.json`, one file per
 * episode, and this module is the only thing in the app that opens them.
 *
 * Two reads, sized for two jobs, exactly as the podcast corpus is. Lists (home,
 * the drill hubs, the planner) need six fields per drill: that is
 * `episodes-index.json`, a static import, read through `@/data/tts/summaries`.
 * Opening a drill needs one body with its transcript, question groups and
 * answer key: that is one `import()` of one file.
 *
 * It used to be a single 3.4MB `episodes.json`, parsed whole on every cold
 * start to serve one ~7KB drill, and read with `fs` — so it also needed a
 * hand-kept `outputFileTracingIncludes` entry, and a missing entry is silent
 * (see `content/README.md` rule 5). The import path is a template on an id
 * taken from the index, so the bundler makes one lazy chunk per episode and
 * traces them itself: a new episode written by `tts:gen` is served by the next
 * build with nothing to register and nothing to remember in `next.config.ts`.
 */

type IndexRow = { id: string; episode: string };

/** Drill id → the episode file that carries it. */
const EPISODE_BY_DRILL = new Map((index as IndexRow[]).map((r) => [r.id, r.episode]));

const SAFE_ID = /^[A-Za-z0-9_-]+$/;

type TtsEpisodeFile = { id: string; title?: string; drill: Drill | null };

const bodies = new Map<string, Promise<Drill | undefined>>();

/**
 * One listening drill by its stable id, or undefined if the corpus has no such
 * drill — `getDrillById` falls through to Neon on undefined, so an unknown id
 * must not throw.
 *
 * The title is resolved here rather than in the file because three fields can
 * carry it and the drill's own is often the raw generator string; this is the
 * same order `gen-episodes-index.mjs` uses, so a drill's title on its page and
 * in a list are the same string.
 */
export function getTtsListeningDrill(id: string): Promise<Drill | undefined> {
  const episode = EPISODE_BY_DRILL.get(id);
  if (!episode || !SAFE_ID.test(episode)) return Promise.resolve(undefined);

  let pending = bodies.get(id);
  if (!pending) {
    pending = import(`@content/tts/episodes/${episode}.json`)
      .then((mod: { default: TtsEpisodeFile }) => {
        const e = mod.default;
        const d = e?.drill;
        if (!d) return undefined;
        const title =
          cleanListeningTitle(d.title) ||
          cleanListeningTitle(e.title) ||
          cleanListeningTitle(d.listening?.context) ||
          undefined;
        return title ? { ...d, title } : d;
      })
      .catch(() => undefined);
    bodies.set(id, pending);
  }
  return pending;
}
