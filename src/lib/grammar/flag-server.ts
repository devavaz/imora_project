/**
 * Record the grammar nodes an AI examiner named, so the review deck can ask
 * about them.
 *
 * Server-only, and called from the grade route rather than from the client for
 * the reason a flag matters at all: it is the one thing that puts *unanswered*
 * exercises into the review queue, bypassing the rule that keeps the rail from
 * greeting a new reader with the whole course. A client-settable flag would
 * make that rule a suggestion.
 *
 * Best-effort by design. A grade is expensive and the reader is waiting for it;
 * failing to write a flag must never fail the grade, so every path here
 * swallows and logs. The links in the report still work — they are ordinary
 * hrefs — so the worst case is that the deck does not seed itself.
 */

import { FieldValue, db } from "@/lib/db";
import { isFirestoreQuotaError, isFirestoreTransientError } from "@/lib/firestore-errors";
import { normalizeGrammarTags } from "@/lib/grammar/tags";

const COLLECTION = "grammar_review";

/**
 * Merge tags into `grammar_review/{uid}.flagged`.
 *
 * A repeat flag refreshes `at` rather than adding a second entry: the reader
 * making the same mistake in two essays is one thing to fix, not two, and the
 * fresher timestamp is what keeps it from being trimmed as stale.
 */
export async function flagGrammarNodes(
  uid: string,
  tags: readonly string[],
  now: number = Date.now(),
): Promise<void> {
  const ids = normalizeGrammarTags(tags);
  if (ids.length === 0) return;

  try {
    const ref = db.collection(COLLECTION).doc(uid);
    // A dotted path per node, so this merges into the map rather than
    // replacing it — `set(..., {merge:true})` on this store swaps a top-level
    // object out whole (see `lib/db/patch.ts`), which would drop every flag
    // and every schedule entry beside it.
    const patch: Record<string, unknown> = { updatedAt: FieldValue.serverTimestamp() };
    for (const id of ids) patch[`flagged.${id}`] = { at: now };
    await ref.set(patch, { merge: true });
  } catch (e) {
    const soft = isFirestoreQuotaError(e) || isFirestoreTransientError(e);
    console[soft ? "warn" : "error"](
      "[grammar/flag] could not record examiner tags:",
      e instanceof Error ? e.message : e,
    );
  }
}
