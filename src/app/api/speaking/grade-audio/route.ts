import { NextResponse } from "next/server";
import { getUser } from "@/lib/auth-server";
import { gradeSpeakingAudio } from "@/lib/grade-audio";
import { gradeMock, gradeMockEnabled, speakingTranscriptMock } from "@/lib/grade-mock";
import { assertGradeQuota, incrementGradeQuota } from "@/lib/grade-quota-server";
import { getUserIsPro } from "@/lib/pro/session";
import { callerKey, checkRateLimit } from "@/lib/rate-limit";
import { recordGradedBand } from "@/lib/grade-band-receipt";
import {
  apiBadRequest,
  apiError,
  apiUnauthorized,
  apiUnavailable,
} from "@/lib/api-error";

export const dynamic = "force-dynamic";
// Gemini has to hear two minutes of audio before it can answer; the default
// serverless deadline cuts the slowest grades off mid-report.
export const maxDuration = 60;

/**
 * The recording is capped client-side at two minutes of 128kbps AAC (~2MB).
 * This is the server's own ceiling — anything bigger is not a Part 2 answer,
 * and Vercel refuses request bodies past ~4.5MB anyway, so the cap fails with
 * our words rather than the platform's.
 */
const MAX_AUDIO_BYTES = 4 * 1024 * 1024;

/**
 * What the recorders actually produce: both mobile platforms write AAC in an
 * MPEG-4 container (.m4a), browsers hand MediaRecorder's webm/ogg. Everything
 * is normalised to a mime type Gemini's audio understanding accepts.
 */
const MIME_MAP: Record<string, string> = {
  "audio/mp4": "audio/mp4",
  "audio/m4a": "audio/mp4",
  "audio/x-m4a": "audio/mp4",
  "audio/aac": "audio/aac",
  "audio/mpeg": "audio/mp3",
  "audio/mp3": "audio/mp3",
  "audio/wav": "audio/wav",
  "audio/webm": "audio/webm",
  "audio/ogg": "audio/ogg",
};

/**
 * POST /api/speaking/grade-audio — grade a *recording* of a speaking answer.
 *
 * multipart/form-data:
 *   audio     the clip (required)
 *   prompt    the cue card text
 *   taskType  e.g. "Speaking Part 2"
 *
 * Reply: { transcript, grade, remaining, period, module: "speaking" }
 *
 * Unlike `/api/grade` there is no cache in front of the model: no two
 * recordings are byte-identical, so a cache key would never hit. The budget
 * is the same wallet, though — the `speaking` module counter, checked before
 * the Gemini call and counted after a successful one. A clip the model heard
 * no speech in is answered 422 and NOT counted: silence must not spend one of
 * a free account's fifty monthly grades.
 */
export async function POST(request: Request) {
  const user = await getUser();
  if (!user) return apiUnauthorized();

  try {
    let form: FormData;
    try {
      form = await request.formData();
    } catch {
      return apiBadRequest("Send the recording as multipart/form-data.");
    }

    const audio = form.get("audio");
    if (!(audio instanceof File) || audio.size === 0) {
      return apiBadRequest("Missing audio recording.");
    }
    if (audio.size > MAX_AUDIO_BYTES) {
      return NextResponse.json(
        { error: "Recording too large. Keep answers under two minutes." },
        { status: 413 },
      );
    }

    const declaredType = (audio.type || "audio/mp4").split(";")[0].trim().toLowerCase();
    const mimeType = MIME_MAP[declaredType];
    if (!mimeType) {
      return NextResponse.json(
        { error: `Unsupported audio format: ${declaredType}` },
        { status: 415 },
      );
    }

    const prompt = String(form.get("prompt") ?? "").slice(0, 1000);
    const taskType = String(form.get("taskType") ?? "Speaking Part 2").slice(0, 80);

    // The AI is switched off (`GRADE_MOCK`). Answer with the stand-in examiner
    // before the budget is touched — nothing was transcribed, so nothing is
    // billed. The no-speech check below is skipped with it: it is a judgement
    // about audio this path never listened to.
    if (gradeMockEnabled()) {
      const transcript = speakingTranscriptMock();
      const grade = gradeMock({ module: "speaking", taskType, prompt, text: transcript });
      // No band receipt: a sample band is not a measurement, and a receipt is
      // what would let a session claim it.
      return NextResponse.json({
        transcript,
        grade,
        mock: true,
        remaining: -1,
        module: "speaking",
      });
    }

    const isPro = await getUserIsPro(user.uid);

    // Burst rate limit (per 5 min) — same headroom as /api/grade.
    const limited = await checkRateLimit(callerKey(request, user.uid), {
      scope: "grade.audio.post",
      limit: isPro ? 20 : 6,
      windowMs: 5 * 60_000,
      // Shared: same check-then-act window as /api/grade, same Gemini bill.
      shared: true,
    });
    if (limited) return limited;

    // Billable budget (Free 50/month, Pro 6/day, module "speaking") — check
    // only; count after a successful, speech-bearing grade.
    const quota = await assertGradeQuota(user.uid, isPro, "speaking");
    if (!quota.ok) return quota.response;

    const audioBase64 = Buffer.from(await audio.arrayBuffer()).toString("base64");

    const result = await gradeSpeakingAudio({ taskType, prompt, audioBase64, mimeType });

    // Fewer than five heard words is a mic problem, not an answer. Say so,
    // and leave the budget alone.
    const words = result.transcript.trim().split(/\s+/).filter(Boolean);
    if (words.length < 5) {
      return NextResponse.json(
        {
          error:
            "We couldn't hear enough speech to grade. Record again closer to the microphone.",
          code: "NO_SPEECH",
        },
        { status: 422 },
      );
    }

    const used = await incrementGradeQuota(user.uid, "speaking", quota.period);
    const remaining = used < 0 ? -1 : Math.max(0, quota.limit - used);

    // The ceiling the practice session may claim — see
    // `lib/grade-band-receipt.ts`. Awaited rather than deferred: this route
    // already did the expensive part, and the client posts the session the
    // moment it has the grade.
    await recordGradedBand(user.uid, "speaking", result.grade.band).catch(() => {});

    return NextResponse.json({
      transcript: result.transcript,
      grade: result.grade,
      remaining,
      period: quota.period,
      module: "speaking",
    });
  } catch (error) {
    const msg = (error as Error).message ?? "";
    if (msg.includes("not configured")) {
      return apiUnavailable("Grading is not configured");
    }
    return apiError(error, "Could not grade the recording");
  }
}
