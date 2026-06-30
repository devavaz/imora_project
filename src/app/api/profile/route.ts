import { NextResponse } from "next/server";
import { adminAuth, adminDb } from "@/lib/firebase/admin";
import { cookies } from "next/headers";
import { callerKey, checkRateLimit } from "@/lib/rate-limit";

async function getUser() {
  const cookieStore = await cookies();
  const sessionCookie = cookieStore.get("__session")?.value;
  if (!sessionCookie) return null;
  try {
    const decodedClaims = await adminAuth.verifySessionCookie(sessionCookie, true);
    return decodedClaims;
  } catch {
    return null;
  }
}

export async function GET(req: Request) {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const limited = checkRateLimit(callerKey(req, user.uid), {
    scope: "profile.get",
    limit: 60,
    windowMs: 60_000,
  });
  if (limited) return limited;

  try {
    const today = new Date().toISOString().split("T")[0];

    // Parallel reads — one round trip for both profile + today's activity
    const [profileDoc, activityDoc] = await Promise.all([
      adminDb.collection("profiles").doc(user.uid).get(),
      adminDb.collection("profiles").doc(user.uid).collection("dailyActivity").doc(today).get(),
    ]);

    const activityData = activityDoc.exists ? activityDoc.data() : {};
    const dailyActivity = {
      problemsSolved: activityData?.problemsSolved || 0,
      lessonsCompleted: activityData?.lessonsCompleted || 0,
    };

    if (profileDoc.exists) {
      return NextResponse.json({ ...profileDoc.data(), dailyActivity });
    } else {
      // Auto-provision a new profile document with default values
      const now = new Date().toISOString();
      const defaultProfile = {
        displayName: user.name || "Student",
        email: user.email || "",
        xp: 0,
        coins: 0,
        streak: 0,
        longest_streak: 0,
        level: 1,
        joined_date: now,
        lastLoginDate: now,
        completedLessons: 0,
        claimedRewards: [],
      };

      await adminDb.collection("profiles").doc(user.uid).set(defaultProfile);
      return NextResponse.json({ ...defaultProfile, dailyActivity });
    }
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const limited = checkRateLimit(callerKey(request, user.uid), {
    scope: "profile.patch",
    limit: 20,
    windowMs: 60_000,
  });
  if (limited) return limited;

  try {
    const body = await request.json();
    if (!body || Object.keys(body).length === 0) {
      return NextResponse.json({ error: "Empty payload" }, { status: 400 });
    }

    // Explicit allowlist of fields the client is permitted to update
    const allowedKeys = [
      "displayName",
      "satTestDate",
      "targetBand",
      "currentBand",
      "focusSkills",
      "notes",
      "todos",
      "weeklyXpGoal",
      "dailyMinGoal",
      "emailNewsletter",
      "onboarded"
    ];

    const updates: Record<string, unknown> = {};

    for (const key of allowedKeys) {
      if (body[key] !== undefined) {
        updates[key] = body[key];
      }
    }

    // Normalise the onboarding extras so a malformed client can't write junk.
    if (updates.focusSkills !== undefined) {
      const VALID_SKILLS = ["reading", "listening", "writing", "speaking"];
      updates.focusSkills = Array.isArray(updates.focusSkills)
        ? [...new Set(updates.focusSkills)].filter((s) => VALID_SKILLS.includes(s as string)).slice(0, 4)
        : [];
    }
    if (updates.currentBand !== undefined) {
      const n = Number(updates.currentBand);
      if (!Number.isFinite(n) || n < 0 || n > 9) delete updates.currentBand;
    }

    if (Object.keys(updates).length > 0) {
      await adminDb.collection("profiles").doc(user.uid).update(updates);
    }
    
    return NextResponse.json({ ok: true, updates });
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
  }
}
