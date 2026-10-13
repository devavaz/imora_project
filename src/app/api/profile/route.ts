import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getUser } from "@/lib/auth-server";
import { resolveProfile } from "@/lib/profile-server";
import { callerKey, checkRateLimit } from "@/lib/rate-limit";
import { sanitizeIntake } from "@/lib/admission/intake";
import { sanitizeIntentMap } from "@/lib/kasb/intent-core";
import { invalidateHomePayload } from "@/lib/home-data";
import { apiBadRequest, apiError, apiUnauthorized } from "@/lib/api-error";
import { DEFAULT_TZ, localDateString, profileTimeZone } from "@/lib/local-day";

export async function GET(req: Request) {
  const user = await getUser();
  if (!user) return apiUnauthorized();

  const limited = await checkRateLimit(callerKey(req, user.uid), {
    scope: "profile.get",
    limit: 60,
    windowMs: 60_000,
  });
  if (limited) return limited;

  try {
    // `dailyActivity` rows are keyed by the learner's *local* day. This used to
    // read the UTC date, which in Tashkent is yesterday until 05:00 — so the
    // early-morning counters were yesterday's. Read the default zone's day in
    // parallel with the profile (right for almost everyone) and re-read only
    // when the stored zone lands on a different day.
    const profileRef = db.collection("profiles").doc(user.uid);
    const hintDay = localDateString(DEFAULT_TZ);
    const [profileDoc, hintDoc] = await Promise.all([
      profileRef.get(),
      profileRef.collection("dailyActivity").doc(hintDay).get(),
    ]);
    const today = localDateString(profileTimeZone(profileDoc.exists ? profileDoc.data() : null));
    const activityDoc =
      today === hintDay ? hintDoc : await profileRef.collection("dailyActivity").doc(today).get();

    const activityData = activityDoc.exists ? activityDoc.data() : {};
    const dailyActivity = {
      problemsSolved: activityData?.problemsSolved || 0,
      lessonsCompleted: activityData?.lessonsCompleted || 0,
    };

    const profileData = await resolveProfile(user, profileDoc);
    return NextResponse.json({ ...profileData, dailyActivity });
  } catch (error) {
    return apiError(error, "Could not load profile");
  }
}

export async function PATCH(request: Request) {
  const user = await getUser();
  if (!user) return apiUnauthorized();

  const limited = await checkRateLimit(callerKey(request, user.uid), {
    scope: "profile.patch",
    limit: 20,
    windowMs: 60_000,
  });
  if (limited) return limited;

  try {
    const body = await request.json();
    if (!body || Object.keys(body).length === 0) {
      return apiBadRequest("Empty payload");
    }

    // Explicit allowlist of fields the client is permitted to update
    const allowedKeys = [
      "displayName",
      "satTestDate",
      "examDate",
      "targetBand",
      "currentBand",
      "lastTest",
      "focusSkills",
      "notes",
      "todos",
      "weeklyXpGoal",
      "dailyMinGoal",
      "emailNewsletter",
      "onboarded",
      "admissionIntake",
      "kasbIntent",
      "timezone"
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

    // "YYYY-MM-DD", or "" to clear it. Anything else was stored as sent — on
    // the document every home load reads — and every reader of it expects a
    // string.
    if (updates.satTestDate !== undefined) {
      const d = updates.satTestDate;
      if (typeof d !== "string" || (d !== "" && !/^\d{4}-\d{2}-\d{2}/.test(d)) || d.length > 40) {
        delete updates.satTestDate;
      }
    }

    // Normalise the onboarding extras so a malformed client can't write junk.
    if (updates.focusSkills !== undefined) {
      const VALID_SKILLS = ["reading", "listening", "writing", "speaking"];
      updates.focusSkills = Array.isArray(updates.focusSkills)
        ? [...new Set(updates.focusSkills)].filter((s) => VALID_SKILLS.includes(s as string)).slice(0, 4)
        : [];
    }
    // A previous official sitting: four section bands and the month.
    // Validated all-or-nothing, and on the server rather than only in the
    // onboarding modal — the client is not the only writer, and a three-
    // quarters record is one the UI cannot draw honestly, so it must not be
    // storable at all.
    if (updates.lastTest !== undefined) {
      const v = updates.lastTest as Record<string, unknown> | null;
      const band = (x: unknown) => {
        const n = Number(x);
        return Number.isFinite(n) && n >= 0 && n <= 9 ? Math.round(n * 2) / 2 : null;
      };
      const listening = band(v?.listening);
      const reading = band(v?.reading);
      const writing = band(v?.writing);
      const speaking = band(v?.speaking);
      // A future month is the one fat-finger value that renders as a
      // confident lie, so it is refused beside the band range.
      const raw = typeof v?.takenOn === "string" ? v.takenOn : "";
      const takenOn =
        /^\d{4}-\d{2}$/.test(raw) && raw <= new Date().toISOString().slice(0, 7) ? raw : null;

      if (
        listening == null ||
        reading == null ||
        writing == null ||
        speaking == null ||
        takenOn == null
      ) {
        delete updates.lastTest;
      } else {
        updates.lastTest = { listening, reading, writing, speaking, takenOn };
      }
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
    // The device's IANA zone, reported by clients so every day-keyed readout
    // (localDate, streak, which plan day is "today") rolls
    // over on the reader's own midnight instead of the Asia/Tashkent default.
    // Refuse anything Intl does not recognise: a junk zone stored here would
    // throw inside every `localDateString` that reads it back.
    if (updates.timezone !== undefined) {
      const tz = updates.timezone;
      let valid = false;
      if (typeof tz === "string" && tz.length > 0 && tz.length <= 64) {
        try {
          new Intl.DateTimeFormat("en-US", { timeZone: tz });
          valid = true;
        } catch {
          /* not an IANA zone */
        }
      }
      if (!valid) delete updates.timezone;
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
    // Free-form, and stored on the profile — the document every home load
    // reads and every session submit locks. Unbounded, one request could park
    // megabytes there and every later read of this account would carry it.
    if (updates.notes !== undefined) {
      if (typeof updates.notes !== "string") delete updates.notes;
      else updates.notes = updates.notes.slice(0, 5_000);
    }
    if (updates.todos !== undefined) {
      if (!Array.isArray(updates.todos) || JSON.stringify(updates.todos).length > 20_000) {
        delete updates.todos;
      }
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
    // The career map's marks. Sanitised with the same pure module the local
    // store parses through, so the cap and the id shape are enforced here and
    // not only on the device that happened to send this. An empty map is a
    // real value — it is what clearing the last mark looks like — so unlike
    // the intake this is never dropped for being empty.
    if (updates.kasbIntent !== undefined) {
      updates.kasbIntent = sanitizeIntentMap(updates.kasbIntent);
    }

    if (Object.keys(updates).length > 0) {
      // merge: true so first-time patches don't fail when the profile doc is missing
      await db.collection("profiles").doc(user.uid).set(updates, { merge: true });
      invalidateHomePayload(user.uid);
    }

    return NextResponse.json({ ok: true, updates });
  } catch (error) {
    return apiError(error, "Could not update profile");
  }
}
