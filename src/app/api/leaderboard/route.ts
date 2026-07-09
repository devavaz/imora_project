import { NextResponse } from "next/server";
import { getUser } from "@/lib/auth-server";
import { getCachedLeaderboard } from "@/lib/leaderboard-cache";

export async function GET() {
  const user = await getUser();
  try {
    const leaderboard = await getCachedLeaderboard(user?.uid ?? "");
    return NextResponse.json({ leaderboard });
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
  }
}
