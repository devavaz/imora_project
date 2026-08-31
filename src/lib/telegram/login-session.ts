import { randomBytes } from "node:crypto";
import { db } from "@/lib/db";
import type { TelegramIdentity } from "./auth-token";

/**
 * One-tap Telegram sign-in ("open the bot, press Confirm") — the state machine
 * shared by the website route and the bot webhook.
 *
 * The 6-digit code in `/api/auth/telegram/code` flows *user → browser*: the
 * secret is minted in Telegram and typed into the page, so only the person
 * holding the phone can log that browser in. A deep link flows the other way —
 * the browser hands a nonce to Telegram — which on its own is phishable: an
 * attacker mints a nonce in *their* browser, sends the victim
 * `t.me/<bot>?start=auth_<nonce>`, and the victim's tap signs the attacker in
 * as the victim. That is why approval is an explicit button press on a message
 * naming the device and city asking to sign in, never the `/start` itself.
 *
 * `loginSessions/{nonce}` shape:
 *   { status, device, location, createdAt, expiresAt, ttlAt,
 *     telegramId?, firstName?, lastName?, username?, photoUrl?, approvedAt? }
 */

/** How long a minted nonce waits for a Telegram approval. */
const SESSION_TTL_MS = 5 * 60_000;
/** How long an approved session waits for the browser's next poll to claim it. */
const CLAIM_TTL_MS = 2 * 60_000;

export type LoginSessionStatus = "pending" | "approved" | "consumed" | "denied";

/** Telegram `/start` payloads allow A-Za-z0-9_ up to 64 chars — 32 hex fits. */
const NONCE_RE = /^[0-9a-f]{32}$/;

export function isValidNonce(nonce: unknown): nonce is string {
  return typeof nonce === "string" && NONCE_RE.test(nonce);
}

function sessionRef(nonce: string) {
  return db.collection("loginSessions").doc(nonce);
}

function stamp(expiresAt: number) {
  return { expiresAt, ttlAt: new Date(expiresAt).toISOString() };
}

/**
 * Best-effort "Chrome · iPhone" and "Tashkent, UZ" for the confirmation
 * message. This is the only thing standing between a user and approving
 * someone else's browser, so it is shown, not logged.
 */
export function describeCaller(request: Request): { device: string; location: string } {
  const ua = request.headers.get("user-agent") ?? "";

  const browser =
    /\bEdg\//.test(ua) ? "Edge"
    : /\bOPR\/|\bOpera\b/.test(ua) ? "Opera"
    : /\bFirefox\//.test(ua) ? "Firefox"
    : /\bChrome\//.test(ua) ? "Chrome"
    : /\bSafari\//.test(ua) ? "Safari"
    : "Browser";

  const platform =
    /\biPhone\b/.test(ua) ? "iPhone"
    : /\biPad\b/.test(ua) ? "iPad"
    : /\bAndroid\b/.test(ua) ? "Android"
    : /\bWindows\b/.test(ua) ? "Windows"
    : /\bMac OS X\b/.test(ua) ? "Mac"
    : /\bLinux\b/.test(ua) ? "Linux"
    : "";

  const city = request.headers.get("x-vercel-ip-city");
  const country =
    request.headers.get("x-vercel-ip-country") ?? request.headers.get("cf-ipcountry");

  return {
    device: platform ? `${browser} · ${platform}` : browser,
    location: [city ? decodeURIComponent(city) : null, country].filter(Boolean).join(", "),
  };
}

/** Mint a pending session for this browser. */
export async function createLoginSession(meta: {
  device: string;
  location: string;
}): Promise<{ nonce: string; expiresAt: number }> {
  const nonce = randomBytes(16).toString("hex");
  const expiresAt = Date.now() + SESSION_TTL_MS;
  await sessionRef(nonce).set({
    status: "pending" satisfies LoginSessionStatus,
    device: meta.device,
    location: meta.location,
    createdAt: Date.now(),
    ...stamp(expiresAt),
  });
  return { nonce, expiresAt };
}

/** What the bot needs to render the confirmation prompt. */
export async function peekLoginSession(
  nonce: string,
): Promise<{ device: string; location: string } | null> {
  const snap = await sessionRef(nonce).get();
  const d = snap.data();
  if (!snap.exists || !d) return null;
  if (d.status !== "pending") return null;
  if (typeof d.expiresAt === "number" && Date.now() > d.expiresAt) return null;
  return { device: String(d.device ?? "Browser"), location: String(d.location ?? "") };
}

export type ApproveResult = "ok" | "gone" | "settled";

/**
 * The Telegram user pressed "Yes, it's me". Records who they are and restarts
 * the clock so the browser's next poll can still claim it.
 */
export async function approveLoginSession(
  nonce: string,
  from: { id: number; first_name: string; last_name?: string; username?: string },
): Promise<ApproveResult> {
  try {
    return await db.runTransaction<ApproveResult>(async (tx) => {
      const snap = await tx.get(sessionRef(nonce));
      const d = snap.data();
      if (!snap.exists || !d) return "gone";
      if (d.status !== "pending") return "settled";
      if (typeof d.expiresAt === "number" && Date.now() > d.expiresAt) return "gone";

      tx.update(sessionRef(nonce), {
        status: "approved" satisfies LoginSessionStatus,
        approvedAt: Date.now(),
        telegramId: String(from.id),
        firstName: from.first_name,
        lastName: from.last_name ?? null,
        username: from.username ?? null,
        photoUrl: null,
        ...stamp(Date.now() + CLAIM_TTL_MS),
      });
      return "ok";
    });
  } catch {
    return "gone";
  }
}

/** The Telegram user pressed "No" — burn the nonce so it can't be retried. */
export async function denyLoginSession(nonce: string): Promise<void> {
  try {
    await sessionRef(nonce).set(
      { status: "denied" satisfies LoginSessionStatus, deniedAt: Date.now() },
      { merge: true },
    );
  } catch {
    /* nothing to deny */
  }
}

export type ClaimResult =
  | { status: "pending" }
  | { status: "denied" }
  | { status: "expired" }
  | { status: "approved"; identity: TelegramIdentity };

/**
 * The browser polling for its own nonce. Single-use, via transaction: an
 * approved session is burned the moment it is handed out.
 */
export async function claimLoginSession(nonce: string): Promise<ClaimResult> {
  try {
    return await db.runTransaction<ClaimResult>(async (tx) => {
      const snap = await tx.get(sessionRef(nonce));
      const d = snap.data();
      if (!snap.exists || !d) return { status: "expired" };
      if (d.status === "denied") return { status: "denied" };
      if (typeof d.expiresAt === "number" && Date.now() > d.expiresAt) {
        return { status: "expired" };
      }
      if (d.status === "pending") return { status: "pending" };
      if (d.status !== "approved" || !d.telegramId || !d.firstName) {
        return { status: "expired" };
      }

      tx.update(sessionRef(nonce), {
        status: "consumed" satisfies LoginSessionStatus,
        consumedAt: Date.now(),
      });

      return {
        status: "approved",
        identity: {
          telegramId: String(d.telegramId),
          firstName: String(d.firstName),
          lastName: d.lastName ? String(d.lastName) : undefined,
          username: d.username ? String(d.username) : undefined,
          photoUrl: d.photoUrl ? String(d.photoUrl) : undefined,
        },
      };
    });
  } catch {
    return { status: "expired" };
  }
}
