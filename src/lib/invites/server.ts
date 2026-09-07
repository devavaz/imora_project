import "server-only";

import { db } from "@/lib/db";
import { grantProDaysInTx } from "@/lib/pro/grant-days";
import { trackServerAsync } from "@/lib/analytics/server";
import {
  INVITE_REWARD_DAYS,
  INVITE_REWARD_PLAN,
  INVITE_TRIAL_CAP,
  INVITE_TRIAL_DAYS,
  INVITE_TRIAL_PLAN,
} from "./config";
import {
  inviteShareUrl,
  isValidInviteCode,
  makeInviteCode,
  normalizeInviteCode,
} from "./codes";
import type { InviteCodeDoc, InviteDoc, InviteSummary } from "./types";

const CODES = "invite_codes";
const INVITES = "invites";
const PROFILES = "profiles";

/** Codes are handed out, not guessed — use the platform CSPRNG. */
function secureRandom(): number {
  const buf = new Uint32Array(1);
  crypto.getRandomValues(buf);
  return buf[0] / 2 ** 32;
}

function nowIso(): string {
  return new Date().toISOString();
}

function appOrigin(): string {
  return process.env.NEXT_PUBLIC_APP_URL ?? "https://imora.uz";
}

/**
 * This account's invite code, minting one on first ask.
 *
 * Lazy rather than issued at signup: most accounts never open the invite
 * screen, and a code per signup is a row per signup for a link nobody sends.
 *
 * The mint is a transaction because two tabs opening the screen at once would
 * otherwise write two codes for one person and leave the losing row pointing
 * at a code the profile no longer names. Collisions are handled by retrying
 * inside the same transaction — at 887M codes this branch is close to dead,
 * but "close to dead" and "absent" differ by one silently stolen code.
 */
export async function getOrCreateInviteCode(uid: string): Promise<string> {
  const profileRef = db.collection(PROFILES).doc(uid);

  const existing = await profileRef.get();
  const stored = existing.exists ? existing.data()?.inviteCode : null;
  if (typeof stored === "string" && isValidInviteCode(stored)) return stored;

  return db.runTransaction(async (tx) => {
    const snap = await tx.get(profileRef);
    const already = snap.exists ? snap.data()?.inviteCode : null;
    if (typeof already === "string" && isValidInviteCode(already)) return already;

    let code = "";
    for (let attempt = 0; attempt < 5; attempt++) {
      const candidate = makeInviteCode(secureRandom);
      const taken = await tx.get(db.collection(CODES).doc(candidate));
      if (!taken.exists) {
        code = candidate;
        break;
      }
    }
    if (!code) throw new Error("Could not allocate an invite code");

    const doc: InviteCodeDoc = { code, ownerUid: uid, createdAt: nowIso() };
    tx.set(db.collection(CODES).doc(code), doc);
    tx.set(profileRef, { inviteCode: code }, { merge: true });
    return code;
  });
}

export async function getInviteCodeDoc(
  rawCode: string,
): Promise<InviteCodeDoc | null> {
  const code = normalizeInviteCode(rawCode);
  if (!isValidInviteCode(code)) return null;
  const snap = await db.collection(CODES).doc(code).get();
  return snap.exists ? (snap.data() as InviteCodeDoc) : null;
}

export type ClaimInviteResult =
  | {
      ok: true;
      code: string;
      /** True only when Pro days were actually written. */
      trialGranted: boolean;
      /**
       * Why not, when `trialGranted` is false: `"cap"` — the inviter has spent
       * their INVITE_TRIAL_CAP; `"already-pro"` — the account is lifetime, so
       * there was nothing to extend. Null when a trial was granted.
       */
      trialSkipped?: "cap" | "already-pro" | null;
      trialDays: number;
      proExpiresAt: string | null;
      alreadyClaimed: boolean;
    }
  | { ok: false; error: string; status: number };

/**
 * Accept an invite: link the two accounts and pay the friend their trial.
 *
 * One claim per account, forever — `invites/{invitedUid}` existing *is* the
 * guard, checked inside the transaction so two taps on the same link cannot
 * both grant. It deliberately does not require a brand-new account: a reader
 * who has been on free for a month and is finally sent a link by a classmate
 * is exactly the person this is meant to convert, and the one-claim rule is
 * what stops that from being repeatable.
 */
export async function claimInvite(opts: {
  invitedUid: string;
  rawCode: string;
}): Promise<ClaimInviteResult> {
  const codeDoc = await getInviteCodeDoc(opts.rawCode);
  if (!codeDoc) {
    return { ok: false, error: "That invite code doesn't exist", status: 404 };
  }
  if (codeDoc.ownerUid === opts.invitedUid) {
    return { ok: false, error: "You can't use your own invite link", status: 400 };
  }

  const inviteRef = db.collection(INVITES).doc(opts.invitedUid);
  const inviterRef = db.collection(PROFILES).doc(codeDoc.ownerUid);

  const result = await db.runTransaction(async (tx) => {
    const ts = nowIso();

    /** The already-claimed / wrong-code answer, from a row somebody wrote. */
    const seen = (prior: InviteDoc) => {
      // Re-tapping the same link is a no-op, not an error. A *different*
      // code is refused: the first inviter has already been credited.
      if (prior.code !== codeDoc.code) {
        return {
          ok: false as const,
          error: "This account already joined through another invite",
          status: 409,
        };
      }
      return {
        ok: true as const,
        code: prior.code,
        trialGranted: Boolean(prior.trialGrantedAt),
        trialDays: INVITE_TRIAL_DAYS,
        proExpiresAt: null,
        alreadyClaimed: true,
      };
    };

    const inviteSnap = await tx.get(inviteRef);
    if (inviteSnap.exists) return seen(inviteSnap.data() as InviteDoc);

    /**
     * **Winning the row is the guard, not having read that it was missing.**
     * `tx.get` locks nothing when the document does not exist, so two taps on
     * the same link — two tabs, a double submit — both reached here, both
     * granted a trial, and the second plain `set` overwrote the first
     * inviter's linkage: that inviter was charged a trial against their cap
     * and could never be paid the reward, because the row no longer named
     * them. `tx.claim` decides it on the unique index instead. See its note.
     */
    const won = await tx.claim(inviteRef, {
      invitedUid: opts.invitedUid,
      inviterUid: codeDoc.ownerUid,
      code: codeDoc.code,
      createdAt: ts,
      trialGrantedAt: null,
      convertedAt: null,
      rewardGrantedAt: null,
    } satisfies InviteDoc);
    if (!won) {
      // Somebody else claimed this account while we were deciding. Their row
      // is committed now, so answer from it.
      const theirs = await tx.get(inviteRef);
      if (theirs.exists) return seen(theirs.data() as InviteDoc);
      return {
        ok: false as const,
        error: "That invite could not be claimed — please try again",
        status: 409,
      };
    }

    const inviterSnap = await tx.get(inviterRef);
    const granted = Number(inviterSnap.data()?.inviteTrialsGranted ?? 0) || 0;
    const underCap = granted < INVITE_TRIAL_CAP;

    let proExpiresAt: string | null = null;
    if (underCap) {
      proExpiresAt = await grantProDaysInTx(
        tx,
        opts.invitedUid,
        INVITE_TRIAL_DAYS,
        INVITE_TRIAL_PLAN,
      );
    }

    /**
     * **The grant decides this, not the cap.** `grantProDaysInTx` returns
     * `null` when it correctly declines — a lifetime account, where writing an
     * expiry would take Pro *away*. Reading `underCap` as "granted" then told
     * that reader "7 days of Pro unlocked" when nothing had changed, stamped
     * `trialGrantedAt`, and burned one of the inviter's twenty trials on a
     * grant that never happened. Only a real grant costs the inviter anything.
     */
    const trialGranted = proExpiresAt !== null;
    if (trialGranted) {
      // Only a granted trial counts against the cap, so a stream of
      // already-Pro friends does not burn an inviter's allowance.
      tx.set(inviterRef, { inviteTrialsGranted: granted + 1 }, { merge: true });
      // The row already exists — `tx.claim` wrote it. Only the trial stamp was
      // unknown at that point, so this fills it in rather than rewriting it.
      tx.set(inviteRef, { trialGrantedAt: ts }, { merge: true });
    }

    // Flat fields, not a nested object: `set(..., { merge: true })` on this
    // store replaces a top-level object wholesale (see lib/db/patch.ts), so a
    // nested `invite: {...}` here would erase whatever else it held.
    tx.set(
      db.collection(PROFILES).doc(opts.invitedUid),
      { invitedByUid: codeDoc.ownerUid, inviteCodeUsed: codeDoc.code, invitedAt: ts },
      { merge: true },
    );

    return {
      ok: true as const,
      code: codeDoc.code,
      trialGranted,
      // Why there was no trial, so the two cases can be told apart on screen:
      // an exhausted link is the inviter's doing, an already-Pro account is
      // the reader's own, and "this link has given out all its free trials" is
      // simply false for the second.
      trialSkipped: trialGranted ? null : underCap ? ("already-pro" as const) : ("cap" as const),
      trialDays: INVITE_TRIAL_DAYS,
      proExpiresAt,
      alreadyClaimed: false,
    };
  });

  if (result.ok && !result.alreadyClaimed) {
    trackServerAsync("invite_claimed", opts.invitedUid, {
      inviter_uid: codeDoc.ownerUid,
      trial_granted: result.trialGranted,
      trial_days: INVITE_TRIAL_DAYS,
    });
  }
  return result;
}

/**
 * Pay the inviter, because their friend just bought a plan.
 *
 * Called from the one place Pro activation converges (`onProActivated` in
 * `lib/payments.ts`), so the webhook, the admin console and the Telegram
 * command all settle the same debt exactly once. Idempotent on
 * `rewardGrantedAt`; a no-op when the account was not invited by anybody,
 * which is the common case and costs one document read.
 */
export async function grantInviterReward(invitedUid: string): Promise<void> {
  const inviteRef = db.collection(INVITES).doc(invitedUid);

  const paid = await db.runTransaction(async (tx) => {
    const snap = await tx.get(inviteRef);
    if (!snap.exists) return null;
    const invite = snap.data() as InviteDoc;
    if (invite.rewardGrantedAt) return null;

    const ts = nowIso();
    const expiresAt = await grantProDaysInTx(
      tx,
      invite.inviterUid,
      INVITE_REWARD_DAYS,
      INVITE_REWARD_PLAN,
    );
    tx.set(
      inviteRef,
      { convertedAt: invite.convertedAt ?? ts, rewardGrantedAt: ts },
      { merge: true },
    );
    return { inviterUid: invite.inviterUid, expiresAt };
  });

  if (paid) {
    trackServerAsync("invite_reward_granted", paid.inviterUid, {
      days: INVITE_REWARD_DAYS,
      invited_uid: invitedUid,
    });
  }
}

/** Everything the invite screen shows, in two queries and one read. */
export async function getInviteSummary(uid: string): Promise<InviteSummary> {
  const [code, mine, own] = await Promise.all([
    getOrCreateInviteCode(uid),
    db.collection(INVITES).where("inviterUid", "==", uid).limit(200).get(),
    db.collection(INVITES).doc(uid).get(),
  ]);

  let convertedCount = 0;
  let daysEarned = 0;
  let trialsGranted = 0;
  for (const doc of mine.docs) {
    const invite = doc.data() as InviteDoc;
    if (invite.trialGrantedAt) trialsGranted += 1;
    if (invite.rewardGrantedAt) {
      convertedCount += 1;
      daysEarned += INVITE_REWARD_DAYS;
    }
  }

  const invitedBy = own.exists ? (own.data() as InviteDoc) : null;

  return {
    code,
    shareUrl: inviteShareUrl(appOrigin(), code),
    invitedCount: mine.docs.length,
    convertedCount,
    daysEarned,
    // Counted off *granted* trials, matching the `inviteTrialsGranted`
    // counter the claim transaction actually checks — an invited friend who
    // was already Pro records an invite but spends no allowance, so counting
    // rows here would show a smaller number than the cap will enforce.
    trialsLeft: Math.max(0, INVITE_TRIAL_CAP - trialsGranted),
    invitedBy: invitedBy
      ? { code: invitedBy.code, trialGrantedAt: invitedBy.trialGrantedAt }
      : null,
  };
}
