export type PracticeModule =
  | "reading"
  | "listening"
  | "writing"
  | "speaking"
  | "drill"
  | "podcast";

export interface RecordSessionInput {
  module: PracticeModule;
  /** Drill question type, writing task id, etc. */
  activityType?: string | null;
  /**
   * Real skill a drill belongs to ("reading"/"listening"). Drills are stored
   * with `module: "drill"` (so home accuracy can aggregate them by question
   * type), but the Attempts history folds them under their skill tab — this
   * field is what classifies them there.
   */
  skill?: string | null;
  /**
   * True when the user left a drill set before submitting every drill. The
   * attempt is still saved (with whatever was submitted) but flagged so the UI
   * can mark it "Incomplete".
   */
  incomplete?: boolean;
  /**
   * Send with `fetch({ keepalive: true })` so the request survives the page
   * unloading — used when recording a partial drill on navigation away.
   */
  keepalive?: boolean;
  /** Provenance — e.g. "cambridge-18/test-1". */
  source?: string | null;
  /**
   * Ids of the drills completed in this session. Persisted server-side so the
   * drills list can show a "done" checkmark across devices. Only set for drill
   * sessions (single drill from the list, or a multi-drill set).
   */
  drillIds?: string[] | null;
  /** Human-readable label for the history feed. */
  label?: string | null;
  /** Auto-scored count; omit for writing/speaking. */
  correct?: number | null;
  total?: number | null;
  /** Real IELTS band when known (full reading/listening tests). */
  bandEstimate?: number | null;
  durationSeconds?: number | null;
  /**
   * Per-criterion band breakdown for graded Writing/Speaking sessions. Persisted
   * so the home "Practice accuracy" card can average each band descriptor over
   * time. Pre-averaged across tasks before being passed in (one entry per name).
   */
  criteria?: { name: string; band: number }[] | null;
  /** Activity-specific payload (answers, essay text, topic, …). */
  details?: Record<string, unknown>;
  /**
   * Optional stable id for idempotent writes (double-submit / network retry).
   * Prefer `${module}:${source}:${activityType}` for full tests.
   */
  submitId?: string | null;
}

export interface RecordSessionResult {
  ok: boolean;
  /** Present only on failure; callers may surface or ignore it. */
  error?: string;
}

/**
 * Persist one completed practice activity via get9's Firebase-backed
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
    if (typeof input.skill === "string" && input.skill) {
      body.skill = input.skill;
    }
    if (Array.isArray(input.drillIds) && input.drillIds.length > 0) {
      body.drill_ids = input.drillIds.filter((d) => typeof d === "string" && d);
    }
    if (input.incomplete) {
      body.incomplete = true;
    }
    if (Array.isArray(input.criteria) && input.criteria.length > 0) {
      // Keep only well-formed {name, band} pairs — the endpoint re-validates.
      const clean = input.criteria
        .filter((c) => c && typeof c.name === "string" && Number.isFinite(c.band))
        .map((c) => ({ name: c.name.slice(0, 60), band: c.band }));
      if (clean.length > 0) body.criteria = clean;
    }
    if (typeof input.submitId === "string" && input.submitId) {
      body.submit_id = input.submitId.slice(0, 120);
    } else if (input.source && input.activityType) {
      // Stable-enough key so double-clicks on Submit don't double-award XP.
      body.submit_id = `${input.module}:${input.source}:${input.activityType}${input.incomplete ? ":i" : ""}`;
    }
    // Optional details (capped server-side). Never send huge blobs.
    if (input.details && typeof input.details === "object") {
      try {
        const json = JSON.stringify(input.details);
        if (json.length <= 24_000) body.details = input.details;
      } catch {
        /* ignore */
      }
    }

    const res = await fetch("/api/sessions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      keepalive: input.keepalive === true,
      body: JSON.stringify(body),
    });

    if (!res.ok) return { ok: false, error: `http-${res.status}` };

    // Notify live dashboards (home Skill shape, Daily Challenge, accuracy) so
    // they refetch without waiting for staleTime. Keep name stable — home listens.
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("imora:session-recorded"));
    }

    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "unknown",
    };
  }
}

/** CustomEvent name fired after a successful practice session write. */
export const SESSION_RECORDED_EVENT = "imora:session-recorded";
