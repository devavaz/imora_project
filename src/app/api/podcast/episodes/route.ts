import { NextResponse } from "next/server";
import { getListenEpisodes, SHOW_KEYS, SHOW_META, type ShowKey } from "@/data/bbc/queries";
import { selectFreePodcastIds } from "@/lib/pro/access";
import { callerKey, checkRateLimit } from "@/lib/rate-limit";
import { apiError } from "@/lib/api-error";

export const dynamic = "force-dynamic";

/**
 * The Podcast Room's catalogue — summaries only.
 *
 * **Never the transcripts.** `episodes.json` is ~2.6MB and the list needs a
 * title, a show, a date and a duration; sending the bodies too was a real
 * production regression on this site once, which is why `meta.ts` is kept
 * free of the import at all.
 *
 * **`freeIds` is computed from the whole catalogue, never the filtered list.**
 * One episode per show is free, so a set derived from whatever the reader has
 * filtered to is right by accident under a single show and wrong the moment
 * they tap "All". Both surfaces then name the *same* free episode, which is
 * the point of computing it centrally rather than per client.
 */
export async function GET(req: Request) {
  const limited = await checkRateLimit(callerKey(req), {
    scope: "podcast.episodes",
    limit: 60,
    windowMs: 60_000,
  });
  if (limited) return limited;

  try {
    const url = new URL(req.url);
    const raw = url.searchParams.get("show");
    const show = SHOW_KEYS.includes(raw as ShowKey) ? (raw as ShowKey) : undefined;

    const all = getListenEpisodes();
    const free = selectFreePodcastIds(all.map((e) => ({ id: e.id, show: e.show })));

    return NextResponse.json(
      {
        episodes: show ? all.filter((e) => e.show === show) : all,
        shows: SHOW_KEYS.map((key) => ({ key, ...SHOW_META[key] })),
        freeIds: [...free],
      },
      {
        // Public and it changes on a content sync, not per reader.
        headers: { "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400" },
      },
    );
  } catch (error) {
    return apiError(error, "Could not load the podcast catalogue");
  }
}
