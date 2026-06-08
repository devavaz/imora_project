export type PracticeModule =
  | "reading"
  | "listening"
  | "writing"
  | "speaking"
  | "drill";

export interface RecordSessionInput {
  module: PracticeModule;
  /** Drill question type, writing task id, etc. */
  activityType?: string | null;
  /** Provenance — e.g. "cambridge-18/test-1". */
  source?: string | null;
  /** Human-readable label for the history feed. */
  label?: string | null;
  /** Auto-scored count; omit for writing/speaking. */
  correct?: number | null;
  total?: number | null;
  /** Real IELTS band when known (full reading/listening tests). */
  bandEstimate?: number | null;
  durationSeconds?: number | null;
  /** Activity-specific payload (answers, essay text, topic, …). */
  details?: Record<string, unknown>;
}

export interface RecordSessionResult {
  ok: boolean;
  /** Present only on failure; callers may surface or ignore it. */
  error?: string;
}

/**
 * Persist one completed practice activity via imora's Firebase-backed
 * `POST /api/sessions` (the `__session` cookie authenticates the request).
 *
 * Fire-and-forget by contract: practice UIs call it *after* showing the user
 * their result, and a failed write must never block or break that flow. Every
 * error path resolves (never throws) with `{ ok: false }`. Anonymous users get
 * a 401 from the endpoint → silent no-op.
 */
export async function recordPracticeSession(
  input: RecordSessionInput,
): Promise<RecordSessionResult> {
  try {
    const total = input.total ?? 0;
    const correct = Math.min(input.correct ?? 0, total);

    const body: Record<string, unknown> = {
      mode: input.module,
      module: input.module,
      topic: input.label ?? input.activityType ?? input.source ?? input.module,
      total_questions: total,
      correct_count: correct,
      time_spent_seconds: input.durationSeconds ?? 0,
    };
    if (typeof input.bandEstimate === "number") {
      body.band_estimate = input.bandEstimate;
    }
    if (typeof input.source === "string" && input.source) {
      body.source = input.source;
    }
    if (typeof input.activityType === "string" && input.activityType) {
      body.activity_type = input.activityType;
    }

    const res = await fetch("/api/sessions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify(body),
    });

    if (!res.ok) return { ok: false, error: `http-${res.status}` };
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "unknown",
    };
  }
}
