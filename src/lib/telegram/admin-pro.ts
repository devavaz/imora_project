/**
 * Telegram bot admin commands for granting / revoking Pro.
 *
 * Auth: caller must be in TELEGRAM_ADMIN_CHAT_IDS (comma-separated Telegram
 * user ids). TELEGRAM_FEEDBACK_CHAT_ID is also treated as an admin bootstrap.
 *
 * Commands (admins only):
 *   /pro <user> [plan]     enable / extend Pro
 *   /revokepro <user>      remove Pro
 *   /whois <user>          look up account + Pro status
 *   /adminhelp             list admin commands
 *
 * <user> = email | Firebase uid | telegram:<id> | bare telegram numeric id
 * [plan] = 1month | 3month | 6month | lifetime  (default 1month)
 */

import { adminAuth } from "@/lib/firebase/admin";
import { db } from "@/lib/db";
import { PLANS, isPlanId, isProActive } from "@/lib/plans";
import {
  activateSubscription,
  deactivateSubscription,
  type AdminGrantPlan,
} from "@/lib/payments";
import { markReferralConvertedToPro } from "@/lib/referrals/server";
import {
  adminHelpText,
  isPlanToken,
  parsePlanArg,
} from "@/lib/telegram/admin-pro-parse";

export {
  adminHelpText,
  isAdminProCommand,
  isPlanToken,
  parsePlanArg,
} from "@/lib/telegram/admin-pro-parse";

function adminChatIds(): Set<string> {
  const raw = [
    process.env.TELEGRAM_ADMIN_CHAT_IDS ?? "",
    process.env.TELEGRAM_FEEDBACK_CHAT_ID ?? "",
  ]
    .join(",")
    .split(/[\s,]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  return new Set(raw);
}

/** Whether this Telegram user may run Pro admin commands. */
export function isTelegramAdmin(telegramUserId: string | number): boolean {
  return adminChatIds().has(String(telegramUserId));
}

export interface ResolvedUser {
  uid: string;
  displayName: string;
  email: string;
  isPro: boolean;
  proPlan: string | null;
  proExpiresAt: string | null;
}

function profileSummary(
  uid: string,
  data: Record<string, unknown>,
): ResolvedUser {
  return {
    uid,
    displayName:
      typeof data.displayName === "string" ? data.displayName : "Student",
    email: typeof data.email === "string" ? data.email : "",
    isPro: isProActive(data),
    proPlan: typeof data.proPlan === "string" ? data.proPlan : null,
    proExpiresAt:
      typeof data.proExpiresAt === "string" ? data.proExpiresAt : null,
  };
}

/**
 * Resolve a free-form user token to a profile.
 * Tries: exact uid, telegram:id, email, Auth by email, reverse telegramChats.
 */
export async function resolveUser(
  token: string,
): Promise<ResolvedUser | null> {
  const q = token.trim().replace(/^@/, "");
  if (!q) return null;

  const direct = await db.collection("profiles").doc(q).get();
  if (direct.exists) return profileSummary(q, direct.data()!);

  if (/^\d{5,}$/.test(q)) {
    const tgUid = `telegram:${q}`;
    const byTg = await db.collection("profiles").doc(tgUid).get();
    if (byTg.exists) return profileSummary(tgUid, byTg.data()!);

    const chat = await db.collection("telegramChats").doc(q).get();
    if (chat.exists && chat.data()?.uid) {
      const uid = String(chat.data()!.uid);
      const p = await db.collection("profiles").doc(uid).get();
      if (p.exists) return profileSummary(uid, p.data()!);
    }
  }

  if (q.includes("@")) {
    for (const email of [q.toLowerCase(), q]) {
      const byEmail = await db
        .collection("profiles")
        .where("email", "==", email)
        .limit(5)
        .get();
      if (!byEmail.empty) {
        const d = byEmail.docs[0];
        return profileSummary(d.id, d.data());
      }
    }
    try {
      const authUser = await adminAuth.getUserByEmail(q);
      const p = await db.collection("profiles").doc(authUser.uid).get();
      if (p.exists) return profileSummary(authUser.uid, p.data()!);
      return {
        uid: authUser.uid,
        displayName: authUser.displayName || "Student",
        email: authUser.email || q,
        isPro: false,
        proPlan: null,
        proExpiresAt: null,
      };
    } catch {
      /* not found */
    }
  }

  try {
    const authUser = await adminAuth.getUser(q);
    const p = await db.collection("profiles").doc(authUser.uid).get();
    if (p.exists) return profileSummary(authUser.uid, p.data()!);
    return {
      uid: authUser.uid,
      displayName: authUser.displayName || "Student",
      email: authUser.email || "",
      isPro: false,
      proPlan: null,
      proExpiresAt: null,
    };
  } catch {
    return null;
  }
}

function formatUserLine(u: ResolvedUser): string {
  const name = u.displayName || "Student";
  const email = u.email || "no email";
  return `${name} · ${email}\nuid: ${u.uid}`;
}

function formatProStatus(u: ResolvedUser): string {
  if (!u.isPro) return "Status: FREE";
  if (!u.proExpiresAt) {
    return `Status: PRO · ${u.proPlan ?? "lifetime"} · no expiry`;
  }
  const left = Math.ceil(
    (Date.parse(u.proExpiresAt) - Date.now()) / 86_400_000,
  );
  return `Status: PRO · ${u.proPlan ?? "?"} · until ${u.proExpiresAt.slice(0, 10)} (${left}d)`;
}

export async function handleAdminProCommand(text: string): Promise<string> {
  const trimmed = text.trim();
  const parts = trimmed.split(/\s+/);
  const cmd = (parts[0] ?? "").split("@")[0].toLowerCase();
  const args = parts.slice(1);

  if (cmd === "/adminhelp" || cmd === "/admin") {
    return adminHelpText();
  }

  if (cmd === "/whois") {
    if (args.length < 1) {
      return "Usage: `/whois <email|uid|telegram_id>`";
    }
    const user = await resolveUser(args[0]);
    if (!user) return `❌ User not found: ${args[0]}`;
    return `👤 ${formatUserLine(user)}\n${formatProStatus(user)}`;
  }

  if (cmd === "/revokepro" || cmd === "/unpro" || cmd === "/prooff") {
    if (args.length < 1) {
      return "Usage: `/revokepro <email|uid|telegram_id>`";
    }
    const user = await resolveUser(args[0]);
    if (!user) return `❌ User not found: ${args[0]}`;
    await deactivateSubscription(user.uid);
    return `✅ Pro removed\n${formatUserLine(user)}\nStatus: FREE`;
  }

  if (cmd === "/pro" || cmd === "/grantpro" || cmd === "/activatepro") {
    if (args.length < 1) {
      return (
        "Usage: `/pro <user> [plan]`\n" +
        "Plans: 1month · 3month · 6month · lifetime"
      );
    }

    let userToken = args[0];
    let planRaw = args[1];
    // /pro 3month user@x.com
    if (args.length >= 2 && isPlanToken(args[0]) && !isPlanToken(args[1])) {
      planRaw = args[0];
      userToken = args[1];
    }

    const plan = parsePlanArg(planRaw) as AdminGrantPlan | null;
    if (!plan) {
      return `❌ Unknown plan \`${planRaw}\`. Use: 1month, 3month, 6month, lifetime`;
    }

    const user = await resolveUser(userToken);
    if (!user) return `❌ User not found: ${userToken}`;

    const ref = db.collection("profiles").doc(user.uid);
    const snap = await ref.get();
    if (!snap.exists) {
      await ref.set(
        {
          displayName: user.displayName,
          email: user.email,
          xp: 0,
          coins: 0,
          streak: 0,
          level: 1,
          joined_date: new Date().toISOString(),
        },
        { merge: true },
      );
    }

    await activateSubscription(user.uid, plan, "admin");
    // P2P transfers are turned into Pro here, so this is where a referred
    // student becomes a purchase on their teacher's dashboard. Without the
    // stamp they counted only while Pro lasted, then fell out of earnings.
    try {
      await markReferralConvertedToPro(user.uid);
    } catch (e) {
      console.error("[telegram admin] referral conversion stamp failed", e);
    }
    const planLabel =
      plan === "lifetime"
        ? "Lifetime"
        : isPlanId(plan)
          ? PLANS[plan].label
          : plan;

    try {
      await db.collection("payment_orders").doc().set({
        uid: user.uid,
        plan,
        amount: 0,
        currency: "UZS",
        provider: "telegram_admin",
        status: "completed",
        createdAt: new Date().toISOString(),
        completedAt: new Date().toISOString(),
        proExpiresAt:
          plan === "lifetime"
            ? null
            : (
                await db.collection("profiles").doc(user.uid).get()
              ).data()?.proExpiresAt ?? null,
        meta: { admin_activation: true, via: "telegram_bot" },
      });
    } catch (e) {
      console.error("[telegram admin] payment_orders log failed", e);
    }

    const fresh = await resolveUser(user.uid);
    const status = fresh ? formatProStatus(fresh) : formatProStatus(user);
    return (
      `✅ Pro enabled · *${planLabel}*\n` +
      `${formatUserLine(user)}\n` +
      status
    );
  }

  return "";
}
