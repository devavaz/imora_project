import { NextResponse } from "next/server";
import { getUser } from "@/lib/auth-server";
import { adminAuth } from "@/lib/firebase/admin";
import { sendVerificationEmail } from "@/lib/email";
import { appOrigin } from "@/lib/auth-action";
import { checkRateLimit, callerKey } from "@/lib/rate-limit";

export const runtime = "nodejs";

function originFromRequest(req: Request): string {
  const host = (
    req.headers.get("x-forwarded-host") ||
    req.headers.get("host") ||
    ""
  )
    .split(",")[0]
    .trim()
    .toLowerCase();
  const hostname = host.split(":")[0];
  if (hostname === "localhost" || hostname === "127.0.0.1") {
    const proto = req.headers.get("x-forwarded-proto") || "http";
    return `${proto}://${host}`;
  }
  if (hostname === "imora.uz" || hostname === "www.imora.uz") return "https://imora.uz";
  return appOrigin();
}

async function identityFromRequest(req: Request): Promise<{
  uid: string;
  email: string;
  displayName?: string;
  emailVerified: boolean;
} | null> {
  const session = await getUser();
  if (session?.email) {
    return {
      uid: session.uid,
      email: session.email,
      displayName: session.name,
      emailVerified: session.email_verified === true,
    };
  }

  const header = req.headers.get("authorization");
  const token = header?.startsWith("Bearer ") ? header.slice(7).trim() : "";
  if (!token) return null;

  try {
    const decoded = await adminAuth.verifyIdToken(token);
    if (!decoded.email) return null;
    return {
      uid: decoded.uid,
      email: decoded.email,
      displayName: typeof decoded.name === "string" ? decoded.name : undefined,
      emailVerified: decoded.email_verified === true,
    };
  } catch {
    return null;
  }
}

export async function POST(req: Request) {
  // Authenticate *before* rate limiting, so the quota can be keyed to the
  // account asking rather than to the address it happens to be asking from.
  //
  // Keying by IP was wrong here in a way that only showed up off the desk:
  // every phone on mobile data sits behind carrier-grade NAT, so three sends
  // in five minutes was a quota shared with strangers. A student signing up on
  // the app could have their account created and their confirmation mail
  // silently refused because someone else on the same carrier signed up two
  // minutes earlier — while the same person on home broadband, on the web, got
  // the mail every time. The address is not the caller; the token says who is.
  const identity = await identityFromRequest(req);

  if (!identity) {
    // Nothing to key on, so this branch still has to fall back to the IP —
    // but it sends no mail, and the limit only exists to blunt someone
    // hammering token verification. Keeping it well above the send quota
    // means a shared NAT cannot spend the *send* budget by failing.
    const flooding = await checkRateLimit(`send-verification:${callerKey(req)}`, {
      limit: 30,
      windowMs: 5 * 60 * 1000,
      scope: "send-verification-anon",
      // Shared: an unauthenticated flood wall. Per-instance it multiplies by
      // the instance count, which is the opposite of what a flood wall is for.
      shared: true,
    });
    if (flooding) return flooding;
    return NextResponse.json({ error: "Not authenticated." }, { status: 401 });
  }

  const limited = await checkRateLimit(callerKey(req, identity.uid), {
    limit: 3,
    windowMs: 5 * 60 * 1000,
    scope: "send-verification",
    // Shared: sends mail. Same reason as the reset route.
    shared: true,
  });
  if (limited) return limited;

  if (identity.emailVerified) {
    return NextResponse.json({ error: "Email already verified." }, { status: 400 });
  }

  const origin = originFromRequest(req);
  const continueUrl = `${origin}/home`;

  try {
    const firebaseLink = await adminAuth.generateEmailVerificationLink(
      identity.email,
      { url: continueUrl },
    );
    await sendVerificationEmail(
      firebaseLink,
      identity.email,
      identity.displayName,
      origin,
    );
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("[send-verification]", err);
    return NextResponse.json({ error: "Failed to send email." }, { status: 500 });
  }
}
