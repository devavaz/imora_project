import { createHmac, randomBytes, timingSafeEqual } from "crypto";

const TTL_MS = 15 * 60_000;

function secret(): string {
  return (
    process.env.CALENDAR_OAUTH_SECRET ||
    process.env.CRON_SECRET ||
    process.env.GOOGLE_CLIENT_SECRET ||
    ""
  );
}

export function appOrigin(): string {
  return (process.env.NEXT_PUBLIC_APP_URL ?? "https://imora.uz").replace(/\/+$/, "");
}

export function calendarRedirectUri(): string {
  return `${appOrigin()}/api/calendar/callback`;
}

function sign(payload: string): string {
  const s = secret();
  if (!s) throw new Error("Calendar OAuth secret is not configured");
  return createHmac("sha256", s).update(payload).digest("base64url");
}

function safeEqual(a: string, b: string): boolean {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ba.length !== bb.length) return false;
  return timingSafeEqual(ba, bb);
}

export function signCalendarState(uid: string): string {
  const payload = Buffer.from(
    JSON.stringify({ uid, exp: Date.now() + TTL_MS, n: randomBytes(8).toString("hex") }),
  ).toString("base64url");
  return `${payload}.${sign(payload)}`;
}

export function verifyCalendarState(state: string): { uid: string } | null {
  const dot = state.lastIndexOf(".");
  if (dot <= 0) return null;
  const payload = state.slice(0, dot);
  const mac = state.slice(dot + 1);
  try {
    if (!safeEqual(sign(payload), mac)) return null;
    const data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as {
      uid?: unknown;
      exp?: unknown;
    };
    if (typeof data.uid !== "string" || !data.uid) return null;
    if (typeof data.exp !== "number" || data.exp < Date.now()) return null;
    return { uid: data.uid };
  } catch {
    return null;
  }
}
