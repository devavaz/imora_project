import { NextResponse } from "next/server";
import { DRILL_TYPES, LISTENING_DRILL_TYPES } from "@/data/drills/constants";
import {
  getDailyDrillsListPage,
  getListeningDrillsListPage,
  MAX_DRILL_LIST_PAGE_SIZE,
} from "@/data/drills/list";
import type { QuestionType } from "@/data/cambridge/types";
import { isDrillDifficulty } from "@/data/drills/types";
import { callerKey, checkRateLimit } from "@/lib/rate-limit";
import { apiBadRequest, apiError } from "@/lib/api-error";

export const dynamic = "force-dynamic";

/**
 * GET /api/drills/list?type=<slug>&skill=reading|listening&page=1&diff=all|easy|…
 * Lightweight card payloads for paginated drill lists (no passages/answers).
 */
export async function GET(req: Request) {
  const limited = await checkRateLimit(callerKey(req), {
    scope: "drills.list",
    limit: 120,
    windowMs: 60_000,
  });
  if (limited) return limited;

  const url = new URL(req.url);
  const slug = (url.searchParams.get("type") ?? "").trim();
  const skill = (url.searchParams.get("skill") ?? "reading").trim();
  const page = Math.max(1, parseInt(url.searchParams.get("page") ?? "1", 10) || 1);
  const pageSize = Math.min(
    MAX_DRILL_LIST_PAGE_SIZE,
    Math.max(1, parseInt(url.searchParams.get("pageSize") ?? "20", 10) || 20),
  );
  const diffRaw = url.searchParams.get("diff") ?? url.searchParams.get("level");
  const difficulty = isDrillDifficulty(diffRaw) ? diffRaw : undefined;

  const isListening = skill === "listening";
  const meta = isListening
    ? LISTENING_DRILL_TYPES.find((t) => t.slug === slug)
    : DRILL_TYPES.find((t) => t.slug === slug);

  if (!meta) {
    return apiBadRequest("Unknown drill type");
  }

  const qType = meta.type as QuestionType;
  try {
    const data = isListening
      ? await getListeningDrillsListPage(qType, { page, pageSize, difficulty })
      : await getDailyDrillsListPage(qType, { page, pageSize, difficulty });

    return NextResponse.json(data, {
      headers: {
        // Cards change only on seed — short shared cache is fine (no answers).
        "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300",
      },
    });
  } catch (err) {
    return apiError(err, "Could not load drills");
  }
}
