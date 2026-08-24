/**
 * The study plan's version stamp — the one value both apps compare to decide
 * whether the *other* device has moved since the copy they hold.
 *
 * Every writer of `study_plans` in this repo stamps `updated_at` (PUT and
 * PATCH `/api/planner`, POST `/api/planner/generate`); `generated_at` is the
 * fallback for plans written before that was true. A new writer that forgets
 * the stamp is not a crash — it is a tick that silently stops propagating to
 * the reader's other device, which is worse. Keep the stamp with the write.
 *
 * Pure, no I/O: it reads one of two fields off a document body.
 */
export function planStamp(data: Record<string, unknown> | null | undefined): string | null {
  if (!data) return null;
  if (typeof data.updated_at === "string") return data.updated_at;
  if (typeof data.generated_at === "string") return data.generated_at;
  return null;
}
