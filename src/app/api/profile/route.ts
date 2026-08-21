import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getUser } from "@/lib/auth-server";
import { resolveProfile } from "@/lib/profile-server";
import { callerKey, checkRateLimit } from "@/lib/rate-limit";
import { sanitizeIntake } from "@/lib/admission/intake";

export async function GET(req: Request) {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const limited = await checkRateLimit(callerKey(req, user.uid), {
    scope: "profile.get",
    limit: 60,
    windowMs: 60_000,
  });
  if (limited) return limited;

  try {
    const today = new Date().toISOString().split("T")[0];

    // Parallel reads — one round trip for both profile + today's activity
    const [profileDoc, activityDoc] = await Promise.all([
      db.collection("profiles").doc(user.uid).get(),
      db.collection("profiles").doc(user.uid).collection("dailyActivity").doc(today).get(),
    ]);

    const activityData = activityDoc.exists ? activityDoc.data() : {};
    const dailyActivity = {
      problemsSolved: activityData?.problemsSolved || 0,
      lessonsCompleted: activityData?.lessonsCompleted || 0,
    };

    const profileData = await resolveProfile(user, profileDoc);
    return NextResponse.json({ ...profileData, dailyActivity });
  } catch (error) {
    console.error("[profile.get] failed:", error);
    return NextResponse.json({ error: "Could not load profile" }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const limited = await checkRateLimit(callerKey(request, user.uid), {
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
      "examDate",
      "targetBand",
      "currentBand",
      "focusSkills",
      "notes",
      "todos",
      "weeklyXpGoal",
      "dailyMinGoal",
      "emailNewsletter",
      "onboarded",
      "admissionIntake"
    ];

    const updates: Record<string, unknown> = {};

    for (const key of allowedKeys) {
      if (body[key] !== undefined) {
        updates[key] = body[key];
      }
    }

    // examDate is the public name; the stored field is still satTestDate.
    if (updates.examDate !== undefined) {
      updates.satTestDate = updates.examDate;
      delete updates.examDate;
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
      else updates.currentBand = Math.round(n * 2) / 2; // half-band steps
    }
    if (updates.targetBand !== undefined) {
      const n = Number(updates.targetBand);
      if (!Number.isFinite(n) || n < 0 || n > 9) delete updates.targetBand;
      else updates.targetBand = Math.round(n * 2) / 2;
    }
    if (updates.displayName !== undefined) {
      if (typeof updates.displayName !== "string") delete updates.displayName;
      else updates.displayName = updates.displayName.trim().slice(0, 80);
    }
    if (updates.weeklyXpGoal !== undefined) {
      const n = Number(updates.weeklyXpGoal);
      if (!Number.isFinite(n) || n < 0 || n > 50_000) delete updates.weeklyXpGoal;
      else updates.weeklyXpGoal = Math.floor(n);
    }
    if (updates.dailyMinGoal !== undefined) {
      const n = Number(updates.dailyMinGoal);
      if (!Number.isFinite(n) || n < 0 || n > 500) delete updates.dailyMinGoal;
      else updates.dailyMinGoal = Math.floor(n);
    }
    if (updates.onboarded !== undefined) {
      updates.onboarded = updates.onboarded === true;
    }
    if (updates.emailNewsletter !== undefined) {
      updates.emailNewsletter = updates.emailNewsletter === true;
    }
    if (updates.admissionIntake !== undefined) {
      // Same sanitiser the client reads localStorage through — an unparseable
      // or malformed intake is dropped rather than written half-formed.
      const clean = sanitizeIntake(updates.admissionIntake);
      if (clean) updates.admissionIntake = clean;
      else delete updates.admissionIntake;
    }

    if (Object.keys(updates).length > 0) {
      // merge: true so first-time patches don't fail when the profile doc is missing
      await db.collection("profiles").doc(user.uid).set(updates, { merge: true });
    }

    return NextResponse.json({ ok: true, updates });
  } catch (error) {
    console.error("[profile.patch] failed:", error);
    return NextResponse.json({ error: "Could not update profile" }, { status: 500 });
  }
}
