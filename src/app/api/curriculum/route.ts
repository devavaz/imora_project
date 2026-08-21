import { NextResponse } from "next/server";
import { getSections } from "@/data/courses/ielts-curriculum.server";
import { callerKey, checkRateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

// GET /api/curriculum — the full IELTS curriculum (skills → courses → lessons)
// for client course pages. Public content; no auth required.
export async function GET(req: Request) {
  const limited = await checkRateLimit(callerKey(req), {
    scope: "curriculum.get",
    limit: 60,
    windowMs: 60_000,
  });
  if (limited) return limited;
  try {
    const skills = await getSections();
    return NextResponse.json({ skills });
  } catch (error) {
    console.error("[curriculum] failed:", error);
    return NextResponse.json({ error: "Could not load curriculum" }, { status: 500 });
  }
}
