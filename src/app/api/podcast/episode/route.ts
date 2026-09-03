import { NextResponse } from "next/server";
import { getListenEpisode, getListenEpisodes } from "@/data/bbc/queries";
import { parseTurns } from "@/data/bbc/transcript";
import { getUser } from "@/lib/auth-server";
import { selectFreePodcastIds } from "@/lib/pro/access";
import { getSessionIsPro } from "@/lib/pro/session";
import { apiBadRequest, apiError, apiUnauthorized } from "@/lib/api-error";
import { callerKey, checkRateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

/**
 * One episode — transcript parsed into speaker turns, plus its vocabulary.
 *
 * **The gate is enforced here, not only in the list.** A hub's unpressable row
 * is a signpost, not a lock, and a shared link walks straight past it — so the
 * room refuses the same episodes the list dims. The audio itself is a public
 * BBC URL and the app works offline on the phone, so this is presentation
 * plus a fair-use line, not a secret: **locked ≠ protected**, exactly as with
 * courses.
 */
export async function GET(req: Request) {
  const user = await getUser();
  if (!user) return apiUnauthorized();

  const limited = await checkRateLimit(callerKey(req, user.uid), {
    scope: "podcast.episode",
    limit: 90,
    windowMs: 60_000,
  });
  if (limited) return limited;

  const id = (new URL(req.url).searchParams.get("id") ?? "").trim();
  if (!/^[A-Za-z0-9_-]{2,64}$/.test(id)) return apiBadRequest("id is required");

  try {
    const episode = getListenEpisode(id);
    if (!episode) return NextResponse.json({ error: "No such episode" }, { status: 404 });

    const isPro = await getSessionIsPro();
    if (!isPro) {
      // Computed from the whole catalogue in the same newest-first order the
      // list uses, so the free episode here is the free episode there.
      const free = selectFreePodcastIds(
        getListenEpisodes().map((e) => ({ id: e.id, show: e.show })),
      );
      if (!free.has(id)) {
        return NextResponse.json(
          { error: "This episode is part of Pro.", reason: "pro" },
          { status: 403 },
        );
      }
    }

    return NextResponse.json(
      {
        episode: {
          id: episode.id,
          show: episode.show,
          title: episode.title,
          date: episode.date,
          durationSec: episode.durationSec,
          audioUrl: episode.audioUrl,
          summary: episode.summary,
          source: episode.source,
          vocab: episode.vocab ?? [],
        },
        // Parsed on the server so all three apps split a transcript the same
        // way — the phone does it at build time with the same function.
        turns: parseTurns(episode.transcript),
      },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    return apiError(error, "Could not load that episode");
  }
}
