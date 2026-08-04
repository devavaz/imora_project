import { NextResponse } from "next/server";
import { getGoogleOAuthClient } from "@/lib/calendar/google";

export async function GET(req: Request) {
  const url = new URL(req.url);
  try {
    const oauth2Client = getGoogleOAuthClient(url.origin);
    const authUrl = oauth2Client.generateAuthUrl({
      access_type: "offline",
      scope: ["https://www.googleapis.com/auth/calendar.events"],
      prompt: "consent", // Force consent to ensure we get a refresh token
    });
    return NextResponse.redirect(authUrl);
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 500 });
  }
}
