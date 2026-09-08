/**
 * Student-invite documents. Sibling of `referrals/types.ts`, deliberately a
 * separate system: a teacher code buys the *student* a discount and pays the
 * teacher cash, an invite code buys both sides Pro time and pays nobody. They
 * live in different collections so an account can carry one of each without
 * either one having to know the other exists.
 */

/** `invite_codes/{CODE}` — O(1) lookup from a shared link to its owner. */
export type InviteCodeDoc = {
  code: string;
  ownerUid: string;
  createdAt: string;
};

/**
 * `invites/{invitedUid}` — one per invited person, first write wins.
 *
 * Keyed by the *invited* account, not the inviter, for the same reason
 * `referrals/{studentUid}` is: it makes "this person was already invited by
 * someone else" a document existence check inside the claim transaction,
 * rather than a query that can race with itself.
 */
export type InviteDoc = {
  invitedUid: string;
  inviterUid: string;
  code: string;
  createdAt: string;
  /** When the friend's trial Pro was granted (null if the cap was hit). */
  trialGrantedAt: string | null;
  /** When this friend first became Pro by paying. */
  convertedAt: string | null;
  /** When the inviter's reward days were granted for this friend. */
  rewardGrantedAt: string | null;
};

/** What `/api/invites/me` returns — the invite screen's whole payload. */
export type InviteSummary = {
  code: string;
  shareUrl: string;
  /** Friends who accepted the link. */
  invitedCount: number;
  /** Of those, how many went on to buy. */
  convertedCount: number;
  /** Pro days this account has actually been paid so far. */
  daysEarned: number;
  /** Remaining trials this account may hand out. */
  trialsLeft: number;
  /** Set when this account itself arrived through someone's invite. */
  invitedBy: { code: string; trialGrantedAt: string | null } | null;
};
