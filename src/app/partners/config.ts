import { BASE_MONTHLY_PRICE, formatCurrency } from "../pricing/config";

export { BASE_MONTHLY_PRICE, formatCurrency };

export type PartnerAudience = "teachers" | "business";

// ─── Teachers & Tutors (referral partners) ────────────────────────────────────
// Teachers never pay. Free dashboard + promo code. Students save money,
// teachers earn passive monthly recurring income while saving 10+ hrs grading per week.

export type TeacherTierId = "tutor" | "mentor" | "studio";

export type TeacherTier = {
  id: TeacherTierId;
  name: string;
  tagline: string;
  /** Recurring commission the teacher earns, as a percent. */
  commissionPct: number;
  /** Discount the teacher's students get off the individual price. */
  studentDiscountPct: number;
  activeStudents: string;
  cta: string;
  features: string[];
  highlight?: boolean;
};

export const TEACHER_TIERS: TeacherTier[] = [
  {
    id: "tutor",
    name: "Independent Tutor",
    tagline: "For private IELTS instructors & freelancers.",
    commissionPct: 20,
    studentDiscountPct: 10,
    activeStudents: "1–10 active students",
    cta: "Get Free Teacher Pass",
    features: [
      "100% Free forever — no setup fees or hidden costs",
      "Instant custom promo code + invite link for students",
      "Students save 10% on Pro access",
      "Live Student Dashboard: track band scores & test attempts",
      "Automated card payouts on the 1st of every month",
    ],
  },
  {
    id: "mentor",
    name: "Master Instructor",
    tagline: "For full-time tutors & group leaders scaling their practice.",
    commissionPct: 25,
    studentDiscountPct: 15,
    activeStudents: "10–30 active students",
    cta: "Claim 25% Partner Rate",
    highlight: true,
    features: [
      "Everything in Independent Tutor",
      "Higher 25% monthly recurring passive income",
      "Students save 15% on Imora Pro",
      "Assign Mocks & Drills directly to your classes",
      "Automated Telegram weekly student progress digest",
      "Priority card payouts + direct VIP support",
    ],
  },
  {
    id: "studio",
    name: "Top Educator / Brand",
    tagline: "For star IELTS tutors, influencers & boutique studios.",
    commissionPct: 30,
    studentDiscountPct: 15,
    activeStudents: "30+ active students",
    cta: "Become a VIP Partner",
    features: [
      "Everything in Master Instructor",
      "Maximum 30% monthly recurring payout per student",
      "Co-branded student portal (Your logo + Imora engine)",
      "Dedicated partner manager on Telegram",
      "Custom payout terms & instant withdrawal option",
      "Featured placement in Imora tutor directory",
    ],
  },
];

// ─── Business / Academies / Centers ───────────────────────────────────────────

export type BusinessTierId = "academy" | "institution" | "partner";

export type BusinessTier = {
  id: BusinessTierId;
  name: string;
  tagline: string;
  /** Per-seat monthly price in so'm; null = fully custom contract. */
  perSeat: number | null;
  /** Commission or revenue share percent for business partners. */
  commissionPct: number;
  /** Discount the academy's students get off the individual price. */
  studentDiscountPct: number;
  seatRange: string;
  cta: string;
  features: string[];
  highlight?: boolean;
};

export const BUSINESS_TIERS: BusinessTier[] = [
  {
    id: "academy",
    name: "Learning Center",
    tagline: "Single branch or local language school scaling IELTS.",
    perSeat: 39000,
    commissionPct: 20,
    studentDiscountPct: 10,
    seatRange: "Up to 30 seats",
    cta: "Partner With Imora",
    features: [
      "20% monthly revenue share OR wholesale bulk seat pricing",
      "Students get 10% discount on Pro accounts",
      "Centralized Multi-Teacher & Class Management",
      "Save 15+ hours/week on manual mock checking & grading",
      "Class leaderboards & streak analytics",
      "Official UzCard / Humo & official invoice billing",
    ],
  },
  {
    id: "institution",
    name: "Premier Academy",
    tagline: "Multi-branch learning centers & large IELTS hubs.",
    perSeat: 29000,
    commissionPct: 25,
    studentDiscountPct: 15,
    seatRange: "30–150 seats",
    cta: "Get Academy Contract",
    highlight: true,
    features: [
      "Everything in Learning Center",
      "25% monthly revenue share for your business",
      "Students get 15% discount on Pro accounts",
      "Multi-branch administration & manager controls",
      "Co-branded student portal (Your Academy Name + Imora)",
      "Free staff onboarding session & dedicated account manager",
      "Priority 24/7 direct Telegram line",
    ],
  },
  {
    id: "partner",
    name: "Enterprise & Agency",
    tagline: "Education networks, study-abroad agencies & white-label.",
    perSeat: null,
    commissionPct: 30,
    studentDiscountPct: 15,
    seatRange: "150+ seats · custom",
    cta: "Talk to Founders",
    features: [
      "Everything in Premier Academy",
      "Top 30% revenue share or custom volume licensing",
      "Full White-Label options & custom domain integration",
      "API access for CRM & custom student portal sync",
      "Custom SLA, tailored contracts & instant payouts",
    ],
  },
];
