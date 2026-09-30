/**
 * Student invite economics. Pure — no imports.
 *
 * The shape of the deal, and why it is this shape:
 *
 * **The friend is paid on arrival, the inviter is paid on the friend's
 * purchase.** Rewarding both at signup is what every referral-farm exploits:
 * a Telegram account costs nothing here, so a signup-for-signup trade prints
 * free Pro. A purchase cannot be faked by the person collecting the reward.
 *
 * **The friend's reward is time, not a discount.** Now that AI grading is
 * Pro-only, a week of Pro *is* the product demo — it puts the reader in front
 * of the thing they would be paying for, which a percentage off a price they
 * have not decided to pay does not.
 *
 * **`INVITE_TRIAL_CAP` bounds the cost.** Each granted trial can spend real
 * Gemini money, so one person cannot mint unlimited trials by pasting their
 * link into every group chat in the country. Twenty is far above any honest
 * inviter's reach and far below anything that would show up on a bill.
 */

/** Days of Pro the invited friend gets the moment they accept. */
export const INVITE_TRIAL_DAYS = 7;

/** Days of Pro the inviter gets when that friend buys any plan. */
export const INVITE_REWARD_DAYS = 30;

/** Most trials one account can hand out, ever. */
export const INVITE_TRIAL_CAP = 20;

/** `proPlan` values written by the two grants — never a paid plan id. */
export const INVITE_TRIAL_PLAN = "invite-trial";
export const INVITE_REWARD_PLAN = "invite-reward";

/**
 * The two grant labels. Neither may be a catalog plan id (or `""`/`"lifetime"`):
 * the revenue tools read `proPlan` to tell a paying customer from a grant, and
 * `gradeTierOf` reads it to give a trial its smaller grading allowance. (They
 * no longer decide the Admission Center — since 2026-09-30 every active Pro
 * account has it, trials included.)
 */
export const INVITE_PLANS = [
  INVITE_TRIAL_PLAN,
  INVITE_REWARD_PLAN,
] as const;

/** Query param that carries a code into the app: `imora.uz/?invite=ABC123`. */
export const INVITE_PARAM = "invite";

/** sessionStorage key holding a code seen before the visitor signed in. */
export const PENDING_INVITE_KEY = "imora.pendingInviteCode";
