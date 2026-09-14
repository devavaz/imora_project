import "server-only";

/**
 * The server's record of what it actually graded — the ceiling a banded
 * practice session may claim.
 *
 * Writing and speaking are the one XP path where the payout comes from a
 * *number the client hands us*. `computeSessionXp` ignores `correct_count`
 * entirely for those modules and pays from `band_estimate`, and `/api/sessions`
 * passed that field straight through from the request body. So this earned 36
 * XP with no essay behind it:
 *
 *     POST /api/sessions { module: "writing", band_estimate: 9,
 *                          total_questions: 2, correct_count: 0 }
 *
 * Neither brake caught it, because both keys are the caller's own strings: the
 * three-minute dedupe is keyed on `submit_id`, and the 25% retake reduction on
 * `source` + `activity_type`. Vary either and every repeat pays full price.
 *
 * The band itself is not the problem — `/api/grade` computes it on the server
 * and knows the uid. The problem is that it travelled through the browser to
 * get to the session write. So the grade routes leave a receipt here, and
 * `/api/sessions` clamps the claimed band to it.
 *
 * **A ceiling, not a substitution.** A writing session's band is the *average*
 * of its two task grades, computed on the client from two separate `/api/grade`
 * calls; the server cannot reconstruct that average without duplicating the
 * exam's own logic. It does not need to — it only needs the claim to be no
 * higher than something it really graded, and an average never is.
 *
 * **Consumed by submit id, not on read.** A session write can be retried after
 * a network failure, and burning the receipt on the first read would drop the
 * band on the retry. The receipt records *which* submission spent it, so the
 * same submission may spend it again and a different one may not.
 *
 * **Claimed inside a transaction.** The read and the write have to be one
 * atomic step, for the same reason the LemonSqueezy webhook holds its order
 * row: read-then-write lets two concurrent session writes carrying different
 * `submit_id`s both see `consumedBy: null`, both claim, and both get paid from
 * one grade — which is the exploit this module exists to close, reopened at a
 * narrower window. `tx.get` is `SELECT … FOR UPDATE`, so the loser of the race
 * blocks until the winner commits and then reads the id that beat it.
 */

import { db } from "@/lib/db";

export type BandedModule = "writing" | "speaking";

/**
 * How long a receipt is worth anything. Grading happens at submit time and the
 * session write follows within seconds; two hours is slack for a slow network
 * and a backgrounded tab, and short enough that a receipt cannot be banked.
 */
const RECEIPT_TTL_MS = 2 * 60 * 60_000;

function receiptRef(uid: string, module: BandedModule) {
  return db.collection("profiles").doc(uid).collection("gradeReceipts").doc(module);
}

/**
 * Record what the server just graded. Called on every successful grade
 * response — including the cached ones, since a cache hit means the reader had
 * this same answer graded for real and is entitled to submit it.
 *
 * Fire-and-forget at the call sites: a failed receipt costs the learner the
 * band on that session (they fall back to the participation award), which is
 * the right way for this to fail.
 */
export async function recordGradedBand(
  uid: string,
  module: BandedModule,
  band: number,
): Promise<void> {
  if (!Number.isFinite(band) || band <= 0 || band > 9) return;
  await receiptRef(uid, module).set({
    band,
    issuedAt: new Date().toISOString(),
    consumedBy: null,
  });
}

/**
 * The highest band this account may claim for `module` right now, or `null`
 * when the server has no recent grade to back one.
 *
 * `submitId` is the session's own dedupe key. The first submission to ask
 * claims the receipt; that same submission may ask again (a retry), any other
 * may not.
 */
export async function claimGradedBand(
  uid: string,
  module: BandedModule,
  submitId: string | null,
): Promise<number | null> {
  const ref = receiptRef(uid, module);

  return db.runTransaction<number | null>(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) return null;

    const data = snap.data() ?? {};
    const band = Number(data.band);
    if (!Number.isFinite(band) || band <= 0) return null;

    const issuedAt = Date.parse(String(data.issuedAt ?? ""));
    if (!Number.isFinite(issuedAt) || Date.now() - issuedAt > RECEIPT_TTL_MS) return null;

    const consumedBy = data.consumedBy == null ? null : String(data.consumedBy);
    if (consumedBy !== null && consumedBy !== submitId) return null;

    if (consumedBy === null) {
      // `submitId ?? ""` rather than leaving it null: a session with no dedupe
      // key of its own must still spend the receipt, or it could spend it twice.
      tx.set(ref, { ...data, consumedBy: submitId ?? "" }, { merge: true });
    }
    return band;
  });
}
