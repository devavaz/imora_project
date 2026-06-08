import { NextResponse } from "next/server";
import { getSections } from "@/data/courses/ielts-curriculum.server";

export const dynamic = "force-dynamic";

// GET /api/curriculum — the full IELTS curriculum (skills → courses → lessons)
// for client course pages. Public content; no auth required.
export async function GET() {
  try {
    const skills = await getSections();
    return NextResponse.json({ skills });
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
  }
}
