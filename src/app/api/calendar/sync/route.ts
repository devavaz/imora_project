import { NextResponse } from "next/server";
import { getUser } from "@/lib/auth-server";
import { adminDb } from "@/lib/firebase/admin";
import { getGoogleOAuthClient } from "@/lib/calendar/google";
import { google } from "googleapis";

export async function POST(req: Request) {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const profileSnap = await adminDb.collection("profiles").doc(user.uid).get();
    const profile = profileSnap.data();
    if (!profile?.calendarTokens) {
      return NextResponse.json({ needsAuth: true }, { status: 401 });
    }

    const url = new URL(req.url);
    const oauth2Client = getGoogleOAuthClient(url.origin);
    oauth2Client.setCredentials(profile.calendarTokens);

    const calendar = google.calendar({ version: "v3", auth: oauth2Client });
    
    // Example: Sync Exam Date
    if (profile.satTestDate) {
      const examDate = new Date(profile.satTestDate);
      const start = examDate.toISOString().split("T")[0];
      
      const nextDay = new Date(examDate);
      nextDay.setDate(nextDay.getDate() + 1);
      const end = nextDay.toISOString().split("T")[0];

      // Note: Ideally we'd keep track of event IDs to update them rather than insert
      await calendar.events.insert({
        calendarId: "primary",
        requestBody: {
          summary: "IELTS Exam Day 🎯",
          description: "Good luck on your exam!",
          start: { date: start },
          end: { date: end },
          transparency: "opaque",
        },
      });
    }

    return NextResponse.json({ success: true });
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 500 });
  }
}
