/**
 * Podcast Pro gate. BBC bodies load via fs on the episode page; this module
 * does not import the Cambridge catalog.
 */
import { cached } from "@/lib/content-cache";
import { isFreePodcastId, selectFreePodcastIds } from "@/lib/pro/access";
import { getSessionIsPro } from "@/lib/pro/session";

const FREE_PACKS_TTL_MS = 60 * 60 * 1000;

/**
 * Free podcast episode ids (one per BBC show, newest first). Cached with the
 * catalog so a hub paint and an episode page cannot disagree.
 */
export async function getFreePodcastIds(): Promise<Set<string>> {
  const { getListenEpisodes } = await import("@/data/bbc/queries");
  const keys = await cached(
    "pro:free-podcast-ids",
    async () => {
      const episodes = getListenEpisodes();
      return Array.from(
        selectFreePodcastIds(episodes.map((e) => ({ id: e.id, show: e.show }))),
      );
    },
    FREE_PACKS_TTL_MS,
    ["bbc-content", "pro-free-podcasts"],
  );
  return new Set(keys);
}

/**
 * Whether the current session may open a podcast episode.
 * Free samples always pass; Pro always passes. Development: always allow.
 */
export async function canAccessPodcast(
  episodeId: string,
): Promise<{ allowed: boolean; isPro: boolean; isFree: boolean; found: boolean }> {
  const { getListenEpisode } = await import("@/data/bbc/queries");
  const episode = await getListenEpisode(episodeId);
  if (!episode) {
    return { allowed: false, isPro: false, isFree: false, found: false };
  }

  const free = await getFreePodcastIds();
  const isFree = isFreePodcastId(free, episodeId);

  if (process.env.NODE_ENV === "development") {
    return { allowed: true, isPro: true, isFree, found: true };
  }
  if (isFree) return { allowed: true, isPro: false, isFree: true, found: true };

  const isPro = await getSessionIsPro();
  return { allowed: isPro, isPro, isFree: false, found: true };
}
