/**
 * Pure parsers for Telegram admin Pro commands (no I/O).
 */

import type { KnownPlanId } from "@/lib/plans";

type AdminGrantPlan = KnownPlanId | "lifetime";

const PLAN_ALIASES: Record<string, AdminGrantPlan> = {
  "1month": "1month",
  "1m": "1month",
  "1": "1month",
  monthly: "1month",
  "3month": "3month",
  "3m": "3month",
  "3": "3month",
  "6month": "6month",
  "6m": "6month",
  "6": "6month",
  "12month": "12month",
  "12m": "12month",
  "12": "12month",
  "1year": "12month",
  "1y": "12month",
  year: "12month",
  yearly: "12month",
  lifetime: "lifetime",
  life: "lifetime",
  forever: "lifetime",
  permanent: "lifetime",
};

export function parsePlanArg(raw: string | undefined): AdminGrantPlan | null {
  if (!raw) return "1month";
  const key = raw.toLowerCase().replace(/^\/+/, "");
  return PLAN_ALIASES[key] ?? null;
}

/** True if the token looks like a plan name (not a user id/email). */
export function isPlanToken(raw: string): boolean {
  if (!raw || raw.includes("@")) return false;
  const key = raw.toLowerCase();
  // Bare digits that look like telegram ids (≥5) are users, not plans.
  if (/^\d{5,}$/.test(key)) return false;
  return key in PLAN_ALIASES;
}

/** True if the message is an admin Pro command we handle. */
export function isAdminProCommand(text: string): boolean {
  const cmd = text.trim().split(/\s+/)[0]?.split("@")[0]?.toLowerCase() ?? "";
  return (
    cmd === "/pro" ||
    cmd === "/grantpro" ||
    cmd === "/activatepro" ||
    cmd === "/revokepro" ||
    cmd === "/unpro" ||
    cmd === "/prooff" ||
    cmd === "/whois" ||
    cmd === "/adminhelp" ||
    cmd === "/admin"
  );
}

export function adminHelpText(): string {
  return (
    "🛠 *Admin Pro commands*\n\n" +
    "`/pro <user> [plan]` — enable / extend Pro\n" +
    "`/revokepro <user>` — remove Pro\n" +
    "`/whois <user>` — lookup account\n" +
    "`/adminhelp` — this message\n\n" +
    "*User*: email, uid, or telegram id\n" +
    "*Plan*: `1month` `3month` `6month` `12month` `lifetime` (default `1month`)\n\n" +
    "Examples:\n" +
    "`/pro student@gmail.com 3month`\n" +
    "`/pro 756484619 lifetime`\n" +
    "`/revokepro student@gmail.com`"
  );
}
