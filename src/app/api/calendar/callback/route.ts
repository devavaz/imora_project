import { NextResponse } from "next/server";
import { getUser } from "@/lib/auth-server";
import { adminDb } from "@/lib/firebase/admin";
import { getGoogleOAuthClient } from "@/lib/calendar/google";

export async function GET(req: Request) {
  const user = await getUser();
  if (!user) {
    // If not logged in, redirect them to login
    return NextResponse.redirect(new URL("/login", req.url));
  }

  const url = new URL(req.url);
  const code = url.searchParams.get("code");
  
  if (!code) {
    return NextResponse.json({ error: "Missing authorization code" }, { status: 400 });
  }

  try {
    const oauth2Client = getGoogleOAuthClient(url.origin);
    const { tokens } = await oauth2Client.getToken(code);
    
    // Save tokens to Firestore
    await adminDb.collection("profiles").doc(user.uid).set({
      calendarTokens: tokens,
    }, { merge: true });

    // Redirect back to the planner with a success query param
    return NextResponse.redirect(new URL("/planner?calendarSync=success", req.url));
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 500 });
  }
}
