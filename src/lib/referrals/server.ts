import { db, type DocSnap } from "@/lib/db";
import { isPlanId, isProActive, PLANS } from "@/lib/plans";
import {
  applyReferralDiscount,
  isValidReferralCodeFormat,
  normalizeReferralCode,
} from "./codes";
import {
  TEACHER_PARTNER_TIER_DEFAULTS,
  type PublicReferralCode,
  type ReferralCodeDoc,
  type ReferralDoc,
  type TeacherEarnings,
  type TeacherPartnerDoc,
  type TeacherPartnerTier,
  type TeacherStudentRow,
} from "./types";

const PARTNERS = "teacher_partners";
const CODES = "referral_codes";
const REFERRALS = "referrals";
const ORDERS = "payment_orders";

function planLabel(plan: string | null | undefined): string | null {
  if (!plan) return null;
  if (plan === "lifetime") return "Lifetime";
  if (isPlanId(plan)) return PLANS[plan].label;
  return plan;
}

function catalogAmountSom(plan: string | null | undefined, discountPct: number): number | null {
  if (!plan || plan === "lifetime") return null;
  if (!isPlanId(plan)) return null;
  return applyReferralDiscount(PLANS[plan].amount, discountPct).totalPrice;
}

function commissionFromAmount(amount: number, commissionPct: number): number {
  if (amount <= 0 || commissionPct <= 0) return 0;
  return Math.round((amount * commissionPct) / 100);
}

function startOfUtcMonthIso(): string {
  const d = new Date();
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1)).toISOString();
}

function nowIso() {
  return new Date().toISOString();
}

export function partnerTierOrDefault(
  tier: string | undefined,
): TeacherPartnerTier {
  if (tier === "tutor" || tier === "mentor" || tier === "studio") return tier;
  return "tutor";
}

/** Look up an active (or any) code doc by normalized code. */
export async function getReferralCodeDoc(
  rawCode: string,
): Promise<ReferralCodeDoc | null> {
  const code = normalizeReferralCode(rawCode);
  if (!isValidReferralCodeFormat(code)) return null;
  const snap = await db.collection(CODES).doc(code).get();
  if (!snap.exists) return null;
  return snap.data() as ReferralCodeDoc;
}

/**
 * Public validation payload — minimal to limit enumeration / doxxing.
 * Does NOT expose teacher name or tier. Only active codes validate.
 */
export async function validateReferralCodePublic(
  rawCode: string,
): Promise<{ code: string; discountPct: number } | null> {
  const doc = await getReferralCodeDoc(rawCode);
  if (!doc || doc.status !== "active") return null;
  return {
    code: doc.code,
    discountPct: doc.discountPct,
  };
}

export async function getTeacherPartner(
  uid: string,
): Promise<TeacherPartnerDoc | null> {
  const snap = await db.collection(PARTNERS).doc(uid).get();
  if (!snap.exists) return null;
  return snap.data() as TeacherPartnerDoc;
}

export type CreateTeacherPartnerInput = {
  uid: string;
  /** Optional; auto-generated from display name / uid if missing. */
  code?: string;
  tier?: TeacherPartnerTier;
  displayName?: string;
  /** Force overwrite existing partner/code mapping. */
  force?: boolean;
};

/**
 * Create or update a teacher partner + code mapping.
 * Doc ids: teacher_partners/{uid}, referral_codes/{CODE}.
 */
export async function createTeacherPartner(
  input: CreateTeacherPartnerInput,
): Promise<TeacherPartnerDoc> {
  const uid = input.uid;
  const tier = partnerTierOrDefault(input.tier);
  const defaults = TEACHER_PARTNER_TIER_DEFAULTS[tier];
  const existing = await getTeacherPartner(uid);

  let code = normalizeReferralCode(input.code ?? existing?.code ?? "");
  if (!code) {
    // Fallback: first 6 of uid (not pretty — script should pass --code).
    code = normalizeReferralCode(`T${uid.slice(0, 7)}`);
  }
  if (!isValidReferralCodeFormat(code)) {
    throw new Error(
      `Invalid referral code "${code}". Use 3–20 chars: A–Z, 0–9, hyphen.`,
    );
  }

  // Ensure code not owned by someone else.
  const codeSnap = await db.collection(CODES).doc(code).get();
  if (codeSnap.exists) {
    const owner = (codeSnap.data() as ReferralCodeDoc).teacherUid;
    if (owner !== uid && !input.force) {
      throw new Error(`Code ${code} is already used by another teacher.`);
    }
  }

  // If teacher changes code, remove old mapping.
  if (existing?.code && existing.code !== code) {
    const old = await db.collection(CODES).doc(existing.code).get();
    if (old.exists && (old.data() as ReferralCodeDoc).teacherUid === uid) {
      await db.collection(CODES).doc(existing.code).delete();
    }
  }

  const ts = nowIso();
  const partner: TeacherPartnerDoc = {
    uid,
    code,
    tier,
    commissionPct: defaults.commissionPct,
    discountPct: defaults.discountPct,
    status: "active",
    displayName: (input.displayName || existing?.displayName || "Teacher").trim(),
    createdAt: existing?.createdAt ?? ts,
    updatedAt: ts,
  };

  const codeDoc: ReferralCodeDoc = {
    code,
    teacherUid: uid,
    discountPct: partner.discountPct,
    commissionPct: partner.commissionPct,
    tier: partner.tier,
    status: partner.status,
    displayName: partner.displayName,
    updatedAt: ts,
  };

  const batch = db.batch();
  batch.set(db.collection(PARTNERS).doc(uid), partner, { merge: true });
  batch.set(db.collection(CODES).doc(code), codeDoc);
  batch.set(
    db.collection("profiles").doc(uid),
    {
      isTeacherPartner: true,
      teacherPartnerCode: code,
    },
    { merge: true },
  );
  await batch.commit();

  return partner;
}

export type ApplyReferralResult =
  | {
      ok: true;
      code: string;
      discountPct: number;
      teacherDisplayName: string;
      alreadyApplied: boolean;
    }
  | { ok: false; error: string; status: number };

/**
 * Stamp the student profile + create referrals/{studentUid}.
 * First referral wins; re-applying the same code is idempotent.
 */
export async function applyReferralToStudent(opts: {
  studentUid: string;
  rawCode: string;
  studentDisplayName?: string;
}): Promise<ApplyReferralResult> {
  const codeDoc = await getReferralCodeDoc(opts.rawCode);
  if (!codeDoc || codeDoc.status !== "active") {
    return { ok: false, error: "Invalid or inactive referral code", status: 404 };
  }
  if (codeDoc.teacherUid === opts.studentUid) {
    return { ok: false, error: "You cannot use your own referral code", status: 400 };
  }

  const profileRef = db.collection("profiles").doc(opts.studentUid);
  const referralRef = db.collection(REFERRALS).doc(opts.studentUid);

  return db.runTransaction(async (tx) => {
    const [profileSnap, referralSnap] = await Promise.all([
      tx.get(profileRef),
      tx.get(referralRef),
    ]);

    const existingReferral = referralSnap.exists
      ? (referralSnap.data() as ReferralDoc)
      : null;
    const profile = profileSnap.exists ? profileSnap.data() : null;
    const existingCode =
      existingReferral?.code ||
      (typeof profile?.promoCode === "string" ? profile.promoCode : null);

    if (existingCode && existingCode !== codeDoc.code) {
      return {
        ok: false as const,
        error: "A different referral code is already linked to this account",
        status: 409,
      };
    }

    if (existingCode === codeDoc.code && existingReferral) {
      return {
        ok: true as const,
        code: codeDoc.code,
        discountPct: codeDoc.discountPct,
        teacherDisplayName: codeDoc.displayName,
        alreadyApplied: true,
      };
    }

    const ts = nowIso();
    const displayName =
      opts.studentDisplayName?.trim() ||
      (typeof profile?.displayName === "string" && profile.displayName) ||
      "Student";

    const referral: ReferralDoc = {
      studentUid: opts.studentUid,
      teacherUid: codeDoc.teacherUid,
      code: codeDoc.code,
      studentDisplayName: displayName,
      studentUsername: null,
      createdAt: ts,
      convertedToProAt: null,
      discountPct: codeDoc.discountPct,
    };

    tx.set(referralRef, referral);
    tx.set(
      profileRef,
      {
        referredBy: codeDoc.teacherUid,
        promoCode: codeDoc.code,
        referredAt: ts,
        referralDiscountPct: codeDoc.discountPct,
      },
      { merge: true },
    );

    return {
      ok: true as const,
      code: codeDoc.code,
      discountPct: codeDoc.discountPct,
      teacherDisplayName: codeDoc.displayName,
      alreadyApplied: false,
    };
  });
}

/** Mark referral converted when student becomes Pro (idempotent). */
export async function markReferralConvertedToPro(
  studentUid: string,
): Promise<void> {
  const ref = db.collection(REFERRALS).doc(studentUid);
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) return;
    const data = snap.data() as ReferralDoc;
    if (data.convertedToProAt) return;
    tx.update(ref, { convertedToProAt: nowIso() });
  });
}

type PaidOrder = {
  uid: string;
  amount: number;
  plan: string | null;
  completedAt: string;
  promoCode: string | null;
};

/**
 * Completed payment_orders for a promo code (and optional teacher meta).
 * Used for accurate paid amounts + monthly earnings.
 */
async function listCompletedOrdersForPartner(
  code: string,
  teacherUid: string,
): Promise<PaidOrder[]> {
  const orders: PaidOrder[] = [];

  const byCode = await db
    .collection(ORDERS)
    .where("promoCode", "==", code)
    .limit(200)
    .get()
    .catch(() => null);

  const pushDoc = (d: DocSnap) => {
    const data = d.data();
    if (data.status && data.status !== "completed") return;
    const amount = Number(data.amount);
    if (!Number.isFinite(amount) || amount < 0) return;
    const uid = typeof data.uid === "string" ? data.uid : "";
    if (!uid) return;
    const completedAt =
      (typeof data.completedAt === "string" && data.completedAt) ||
      (typeof data.createdAt === "string" && data.createdAt) ||
      "";
    const plan = typeof data.plan === "string" ? data.plan : null;
    const promoCode =
      typeof data.promoCode === "string" ? data.promoCode : null;
    // Prefer completed rows; include pending-less legacy completed-only docs
    if (data.status === "pending") return;
    orders.push({ uid, amount, plan, completedAt, promoCode });
  };

  byCode?.docs.forEach(pushDoc);

  // Orders attributed via meta.teacherUid (admin path) without top-level promoCode
  try {
    const byMeta = await db
      .collection(ORDERS)
      .where("meta.teacherUid", "==", teacherUid)
      .limit(100)
      .get();
    const seen = new Set(orders.map((o) => `${o.uid}:${o.completedAt}:${o.amount}`));
    for (const d of byMeta.docs) {
      const data = d.data();
      if (data.status && data.status !== "completed") continue;
      const amount = Number(data.amount);
      if (!Number.isFinite(amount)) continue;
      const uid = typeof data.uid === "string" ? data.uid : "";
      const completedAt =
        (typeof data.completedAt === "string" && data.completedAt) ||
        (typeof data.createdAt === "string" && data.createdAt) ||
        "";
      const key = `${uid}:${completedAt}:${amount}`;
      if (seen.has(key)) continue;
      seen.add(key);
      orders.push({
        uid,
        amount,
        plan: typeof data.plan === "string" ? data.plan : null,
        completedAt,
        promoCode: typeof data.promoCode === "string" ? data.promoCode : null,
      });
    }
  } catch {
    /* meta.teacherUid may need index — ignore */
  }

  return orders;
}

/** List students attributed to a teacher (bought first, then newest). */
/**
 * Profiles for a set of ids in one query per 100 ids (`id = ANY(...)` on the
 * primary key), instead of one round trip per student — a teacher with 200
 * referrals paid 200 sequential-ish Neon HTTP calls per dashboard load.
 * Missing rows are simply absent from the map.
 */
async function getProfilesByIds(ids: string[]): Promise<Map<string, DocSnap>> {
  const out = new Map<string, DocSnap>();
  for (let i = 0; i < ids.length; i += 100) {
    const snap = await db
      .collection("profiles")
      .where("__name__", "in", ids.slice(i, i + 100))
      .get();
    for (const d of snap.docs) out.set(d.id, d);
  }
  return out;
}

export async function listTeacherStudents(
  teacherUid: string,
  opts?: { commissionPct?: number; discountPct?: number; code?: string; limit?: number },
): Promise<TeacherStudentRow[]> {
  const limit = Math.min(opts?.limit ?? 100, 200);
  const commissionPct = opts?.commissionPct ?? 0;
  const discountPct = opts?.discountPct ?? 0;

  const snap = await db
    .collection(REFERRALS)
    .where("teacherUid", "==", teacherUid)
    .limit(limit)
    .get();

  const studentUids = snap.docs.map((d) => d.id);
  const [profileSnapById, orders] = await Promise.all([
    getProfilesByIds(studentUids),
    opts?.code
      ? listCompletedOrdersForPartner(opts.code, teacherUid)
      : Promise.resolve([] as PaidOrder[]),
  ]);

  type ProfileBits = {
    isPro: boolean;
    proPlan: string | null;
    proExpiresAt: string | null;
    displayName: string | null;
  };
  const profileByUid = new Map<string, ProfileBits>();
  for (const id of studentUids) {
    const p = profileSnapById.get(id);
    if (!p) {
      profileByUid.set(id, {
        isPro: false,
        proPlan: null,
        proExpiresAt: null,
        displayName: null,
      });
      continue;
    }
    const data = p.data()!;
    profileByUid.set(p.id, {
      isPro: isProActive(data),
      proPlan: typeof data.proPlan === "string" ? data.proPlan : null,
      proExpiresAt: typeof data.proExpiresAt === "string" ? data.proExpiresAt : null,
      displayName: typeof data.displayName === "string" ? data.displayName : null,
    });
  }

  // Sum paid amounts per student from orders.
  const paidByUid = new Map<string, { amount: number; plan: string | null; at: string }>();
  for (const o of orders) {
    const prev = paidByUid.get(o.uid);
    if (!prev) {
      paidByUid.set(o.uid, { amount: o.amount, plan: o.plan, at: o.completedAt });
    } else {
      paidByUid.set(o.uid, {
        amount: prev.amount + o.amount,
        plan: o.plan || prev.plan,
        at: o.completedAt > prev.at ? o.completedAt : prev.at,
      });
    }
  }

  const rows: TeacherStudentRow[] = [];

  for (const doc of snap.docs) {
    const r = doc.data() as ReferralDoc;
    const prof = profileByUid.get(r.studentUid);
    const isPro = prof?.isPro ?? false;
    const hasPurchased = Boolean(r.convertedToProAt) || isPro;
    const paid = paidByUid.get(r.studentUid);
    const proPlan = paid?.plan || prof?.proPlan || null;

    let paidAmountSom: number | null = null;
    if (paid && paid.amount > 0) {
      paidAmountSom = paid.amount;
    } else if (hasPurchased) {
      paidAmountSom = catalogAmountSom(proPlan, r.discountPct || discountPct);
    }

    const commissionSom =
      paidAmountSom != null && commissionPct > 0
        ? commissionFromAmount(paidAmountSom, commissionPct)
        : null;

    rows.push({
      studentUid: r.studentUid,
      displayName:
        prof?.displayName || r.studentDisplayName || "Student",
      joinedAt: r.createdAt,
      isPro,
      hasPurchased,
      convertedToProAt: r.convertedToProAt || paid?.at || null,
      code: r.code,
      proPlan,
      planLabel: planLabel(proPlan),
      paidAmountSom,
      commissionSom,
      proExpiresAt: prof?.proExpiresAt ?? null,
    });
  }

  rows.sort((a, b) => {
    if (a.hasPurchased !== b.hasPurchased) return a.hasPurchased ? -1 : 1;
    return a.joinedAt < b.joinedAt ? 1 : -1;
  });
  return rows;
}

/** Full dashboard payload for an active teacher partner. */
export async function getTeacherDashboard(teacherUid: string): Promise<{
  partner: TeacherPartnerDoc;
  students: TeacherStudentRow[];
  earnings: TeacherEarnings;
} | null> {
  const partner = await getTeacherPartner(teacherUid);
  if (!partner || partner.status !== "active") return null;

  const students = await listTeacherStudents(teacherUid, {
    commissionPct: partner.commissionPct,
    discountPct: partner.discountPct,
    code: partner.code,
  });

  const monthStart = startOfUtcMonthIso();
  let totalSom = 0;
  let thisMonthSom = 0;

  for (const s of students) {
    if (s.commissionSom == null) continue;
    totalSom += s.commissionSom;
    const at = s.convertedToProAt;
    if (at && at >= monthStart) thisMonthSom += s.commissionSom;
  }

  // Prefer order-based monthly sum when available.
  try {
    const orders = await listCompletedOrdersForPartner(partner.code, teacherUid);
    let orderTotal = 0;
    let orderMonth = 0;
    for (const o of orders) {
      const c = commissionFromAmount(o.amount, partner.commissionPct);
      orderTotal += c;
      if (o.completedAt && o.completedAt >= monthStart) orderMonth += c;
    }
    // Use order totals if we have any payments recorded.
    if (orders.length > 0) {
      totalSom = orderTotal;
      thisMonthSom = orderMonth;
    }
  } catch {
    /* keep student-derived totals */
  }

  const earnings: TeacherEarnings = {
    totalSom,
    thisMonthSom,
    commissionPct: partner.commissionPct,
    boughtCount: students.filter((s) => s.hasPurchased).length,
    activeProCount: students.filter((s) => s.isPro).length,
    joinedCount: students.length,
  };

  return { partner, students, earnings };
}

/** Read promo already on the student profile (if any). */
export async function getStudentReferralState(studentUid: string): Promise<{
  code: string | null;
  discountPct: number;
  teacherDisplayName: string | null;
} | null> {
  const profile = await db.collection("profiles").doc(studentUid).get();
  if (!profile.exists) return null;
  const data = profile.data()!;
  const code =
    typeof data.promoCode === "string" ? normalizeReferralCode(data.promoCode) : "";
  if (!code) return { code: null, discountPct: 0, teacherDisplayName: null };

  const codeDoc = await getReferralCodeDoc(code);
  return {
    code,
    discountPct:
      typeof data.referralDiscountPct === "number"
        ? data.referralDiscountPct
        : (codeDoc?.discountPct ?? 0),
    teacherDisplayName: codeDoc?.displayName ?? null,
  };
}
