/** Teacher partner tiers — mirrors /partners TeacherTierId. */
export type TeacherPartnerTier = "tutor" | "mentor" | "studio";

export type TeacherPartnerStatus = "active" | "paused";

/** Defaults for commission (teacher) and discount (student). */
export const TEACHER_PARTNER_TIER_DEFAULTS: Record<
  TeacherPartnerTier,
  { commissionPct: number; discountPct: number }
> = {
  tutor: { commissionPct: 20, discountPct: 10 },
  mentor: { commissionPct: 25, discountPct: 15 },
  studio: { commissionPct: 30, discountPct: 15 },
};

/** `teacher_partners/{uid}` */
export type TeacherPartnerDoc = {
  uid: string;
  code: string;
  tier: TeacherPartnerTier;
  commissionPct: number;
  discountPct: number;
  status: TeacherPartnerStatus;
  displayName: string;
  createdAt: string;
  updatedAt: string;
};

/** `referral_codes/{CODE}` — O(1) lookup by normalized code. */
export type ReferralCodeDoc = {
  code: string;
  teacherUid: string;
  discountPct: number;
  commissionPct: number;
  tier: TeacherPartnerTier;
  status: TeacherPartnerStatus;
  displayName: string;
  updatedAt: string;
};

/** `referrals/{studentUid}` — one referral per student (first write wins). */
export type ReferralDoc = {
  studentUid: string;
  teacherUid: string;
  code: string;
  studentDisplayName: string;
  /** Optional public handle if known. */
  studentUsername?: string | null;
  createdAt: string;
  /** Set when student first becomes Pro after referral. */
  convertedToProAt: string | null;
  discountPct: number;
};

/** Public validate — no teacher identity (enumeration / privacy). */
export type PublicReferralCode = {
  code: string;
  discountPct: number;
};

export type TeacherStudentRow = {
  studentUid: string;
  displayName: string;
  joinedAt: string;
  /** Live Pro status from profile. */
  isPro: boolean;
  /** True if student bought / was activated as Pro under this referral. */
  hasPurchased: boolean;
  convertedToProAt: string | null;
  code: string;
  /** Plan id on profile (1month / 3month / 6month / lifetime). */
  proPlan: string | null;
  /** Human label for the plan. */
  planLabel: string | null;
  /** Amount student paid (so'm), from payment_orders when known. */
  paidAmountSom: number | null;
  /** Teacher cut for that payment (so'm), estimate when amount unknown. */
  commissionSom: number | null;
  proExpiresAt: string | null;
};

/** Earnings summary for teacher dashboard. */
export type TeacherEarnings = {
  /** Sum of commission from attributed completed payments / estimated buys. */
  totalSom: number;
  /** Commission from purchases in the current calendar month (UTC). */
  thisMonthSom: number;
  commissionPct: number;
  boughtCount: number;
  activeProCount: number;
  joinedCount: number;
};
