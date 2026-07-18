import { BASE_MONTHLY_PRICE, formatCurrency } from "../pricing/config";

export { BASE_MONTHLY_PRICE, formatCurrency };

export type PartnerAudience = "teachers" | "business";

// ─── Teachers (referral partners) ────────────────────────────────────────────
// Teachers never pay. They get a free dashboard + a code; their students join
// at a discount, and the teacher earns a recurring commission on each active
// student. Cards scale the commission / student discount by cohort size.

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
    name: "Tutor",
    tagline: "Independent teachers with a handful of students.",
    commissionPct: 20,
    studentDiscountPct: 10,
    activeStudents: "Up to 10 active students",
    cta: "Get my code",
    features: [
      "Free forever — you never pay a so'm",
      "Your referral code + share link",
      "Students save 10% on any plan",
      "Teacher dashboard — track their bands",
      "Monthly payouts via card",
    ],
  },
  {
    id: "mentor",
    name: "Mentor",
    tagline: "Full-time tutors running regular groups.",
    commissionPct: 25,
    studentDiscountPct: 15,
    activeStudents: "10–30 active students",
    cta: "Become a Mentor",
    highlight: true,
    features: [
      "Everything in Tutor",
      "Higher 25% recurring commission",
      "Students save 15%",
      "Assign mocks & drills to students",
      "Class leaderboard & weekly reports",
      "Priority payouts + Telegram support",
    ],
  },
  {
    id: "studio",
    name: "Studio",
    tagline: "Top tutors & small teaching brands.",
    commissionPct: 30,
    studentDiscountPct: 15,
    activeStudents: "30+ active students",
    cta: "Talk to us",
    features: [
      "Everything in Mentor",
      "Top 30% recurring commission",
      "Co-branded student experience",
      "Featured tutor placement",
      "Custom payout terms",
      "Named partner manager",
    ],
  },
];

// ─── Business / academy tiers ─────────────────────────────────────────────────
// B2B is contract-based: we quote per-seat rates by cohort size. Prices below
// are the "from" anchors for volume tiers vs. the 59 000/mo individual rate.

export type BusinessTierId = "academy" | "institution" | "partner";

export type BusinessTier = {
  id: BusinessTierId;
  name: string;
  tagline: string;
  /** Per-seat monthly price in so'm; null = fully custom contract. */
  perSeat: number | null;
  seatRange: string;
  cta: string;
  features: string[];
  highlight?: boolean;
};

export const BUSINESS_TIERS: BusinessTier[] = [
  {
    id: "academy",
    name: "Academy",
    tagline: "Single branch or a small cohort of students.",
    perSeat: 39000,
    seatRange: "Up to 30 seats",
    cta: "Request quote",
    features: [
      "Every student gets full Pro access",
      "Teacher dashboard — track band progress",
      "Assign mocks & drills to your groups",
      "Class leaderboard & streaks",
      "Invoice or UzCard billing",
    ],
  },
  {
    id: "institution",
    name: "Institution",
    tagline: "Multi-branch academies scaling IELTS prep.",
    perSeat: 29000,
    seatRange: "30–150 seats",
    cta: "Request quote",
    highlight: true,
    features: [
      "Everything in Academy",
      "Multi-branch admin & teacher roles",
      "Cohort analytics & weekly reports",
      "Co-branded student experience",
      "Onboarding + dedicated manager",
      "Priority support on Telegram",
    ],
  },
  {
    id: "partner",
    name: "Partner",
    tagline: "White-label & study-abroad agencies.",
    perSeat: null,
    seatRange: "150+ seats · custom",
    cta: "Talk to us",
    features: [
      "Everything in Institution",
      "White-label / custom domain",
      "Custom contract & volume pricing",
      "API & data export",
      "Revenue share for agencies",
      "SLA & named account manager",
    ],
  },
];
