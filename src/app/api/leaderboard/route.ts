import { NextResponse } from "next/server";
import { getUser } from "@/lib/auth-server";
import { cached } from "@/lib/content-cache";
import { getCachedLeaderboard } from "@/lib/leaderboard-cache";
import { publicFieldId } from "@/lib/leaderboard/public-id";
import { callerKey, checkRateLimit } from "@/lib/rate-limit";
import { apiError } from "@/lib/api-error";
import {
  currentSeason,
  localMidnightMs,
  monthLabel,
  monthStartYmd,
  nextMonthStartYmd,
  seasonEndsAtMs,
  seasonLabel,
  SEASON_TZ,
} from "@/lib/leaderboard/season";
import { localDateString } from "@/lib/local-day";
import {
  fetchAlltimeStanding,
  fetchMonthlyField,
  fetchMonthlyStanding,
  fetchSelfEntry,
  fetchWeeklyField,
  fetchWeeklyStanding,
  joinProfiles,
  monthSeasonIds,
  type FieldEntry,
  type Standing,
} from "@/lib/leaderboard/field-queries";
import { previewField, previewStanding, previewWindow, type FieldBoard } from "@/lib/leaderboard/preview";

export const dynamic = "force-dynamic";

/** How many learners each board carries. */
const FIELD_LIMIT = 60;

interface FieldRowOut extends FieldEntry {
  isYou?: boolean;
  /** False for the caller's own row when the top-N left them out. */
  inField: boolean;
}

/** What the board is a board *of*, and when it resets. */
interface WindowMeta {
  eyebrow: string;
  label: string;
  /** Epoch ms the window closes — null for all-time, which never does. */
  endsAt: number | null;
  startsAt: number | null;
}

/**
 * The leaderboard field, one board per request: `?board=weekly` (default),
 * `monthly`, or `alltime`.
 *
 * Weekly reads one season's score docs, monthly aggregates the 4–6 seasons
 * overlapping the month, all-time reads the profiles top-N — none of them
 * ever scans all users. The global row lists are cached across instances;
 * only the isYou stamp is per-request.
 *
 * Alongside the field comes `you`: the caller's rank across *everyone*, not
 * just the returned rows, plus the learner directly above them. A top-N board
 * is a page about other people until that exists — and when the caller is
 * outside the N, their row is appended so the canvas still has their dot.
 */
export async function GET(req: Request) {
  const user = await getUser();
  const limited = await checkRateLimit(callerKey(req, user?.uid), {
    scope: "leaderboard.get",
    limit: 30,
    windowMs: 60_000,
  });
  if (limited) return limited;

  try {
    const uid = user?.uid ?? "";
    const params = new URL(req.url).searchParams;
    const board: FieldBoard =
      params.get("board") === "monthly"
        ? "monthly"
        : params.get("board") === "alltime"
          ? "alltime"
          : "weekly";

    // Dev-only: `?preview=1` renders a synthetic board so the field can be
    // designed against before real seasons carry scores. Hard-gated on
    // NODE_ENV — never reachable in production, and it writes nothing.
    if (process.env.NODE_ENV !== "production" && params.get("preview") === "1") {
      // `?you=<rank>` moves the fixture's own dot: 9 sits mid-field, anything
      // past 60 exercises the appended out-of-field row and its strip, and
      // `none` takes the caller off the board entirely.
      const youParam = params.get("you");
      const rows = previewField(board, uid, youParam === "none" ? 0 : Number(youParam) || 9);
      return NextResponse.json({
        board,
        rows,
        you: previewStanding(rows),
        window: previewWindow(board, Number(params.get("ends")) || undefined),
      });
    }

    const today = localDateString(SEASON_TZ);
    const season = currentSeason();
    const month = today.slice(0, 7);

    let rows: (FieldEntry & { isYou?: boolean })[];
    let standing: Standing | null;
    let windowMeta: WindowMeta;

    // The field lists are global, so they go through the shared cache. The
    // standings are per-learner and deliberately do NOT: `content-cache`'s
    // process Map is never evicted, so one entry per uid would grow it without
    // bound. Each standing is a single round trip, the client holds it for two
    // minutes, and the route is rate-limited to 30/min — that is the budget.
    if (board === "alltime") {
      [rows, standing] = await Promise.all([
        getCachedLeaderboard(uid).then((list) =>
          list.map((e) => ({
            id: e.id,
            name: e.name,
            xp: e.xp,
            rank: e.rank,
            days: 0,
            photo: e.photo,
            streak: e.streak,
            lifetimeXp: e.xp,
            isYou: e.isYou,
          })),
        ),
        fetchAlltimeStanding(uid),
      ]);
      // The field here is a 30-minute cache of the profiles top-60 while the
      // standing is read live, so a learner who just earned a lot can be
      // ranked inside the top-60 and still be missing from the cached list.
      // They are then appended as out-of-field: still one dot, still the right
      // rank, and the two agree again on the next cache turn.
      windowMeta = { eyebrow: "All time", label: "Every learner, ever", endsAt: null, startsAt: null };
    } else if (board === "weekly") {
      [rows, standing] = await Promise.all([
        cached(
          `lbfield:w:${season.id}`,
          async () => joinProfiles(await fetchWeeklyField(season.id, FIELD_LIMIT)),
          5 * 60 * 1000,
        ),
        fetchWeeklyStanding(season.id, uid),
      ]);
      windowMeta = {
        eyebrow: `Season ${season.number}`,
        label: seasonLabel(season),
        startsAt: localMidnightMs(season.startYmd),
        endsAt: seasonEndsAtMs(season),
      };
    } else {
      const seasonIds = monthSeasonIds(today);
      [rows, standing] = await Promise.all([
        cached(
          `lbfield:m:${month}`,
          async () => joinProfiles(await fetchMonthlyField(seasonIds, month, FIELD_LIMIT)),
          10 * 60 * 1000,
        ),
        fetchMonthlyStanding(seasonIds, month, uid),
      ]);
      windowMeta = {
        eyebrow: "This month",
        label: monthLabel(today),
        startsAt: localMidnightMs(monthStartYmd(today)),
        endsAt: localMidnightMs(nextMonthStartYmd(today)),
      };
    }

    // `isYou` is decided against the real uid; the id that ships is opaque.
    // See `publicFieldId` — a raw uid here published every Telegram learner's
    // account id to the whole board.
    const out: FieldRowOut[] = rows.map((r) => ({
      ...r,
      id: publicFieldId(r.id),
      isYou: r.isYou ?? r.id === uid,
      inField: true,
    }));

    // Outside the top N: append the caller so the field still has their dot.
    // Marked `inField: false` so the chart keeps its statistics — the trend,
    // r and pace all describe the field, not the field plus one late arrival.
    const inField = out.some((r) => r.isYou);
    if (!inField && standing && uid) {
      const self = await fetchSelfEntry(uid, standing);
      if (self) out.push({ ...self, id: publicFieldId(self.id), isYou: true, inField: false });
    }

    return NextResponse.json({
      board,
      rows: out,
      you: standing ? { ...standing, inField } : null,
      window: windowMeta,
    });
  } catch (error) {
    return apiError(error, "Could not load leaderboard");
  }
}
