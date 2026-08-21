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
  email: string;
  displayName?: string;
  emailVerified: boolean;
} | null> {
  const session = await getUser();
  if (session?.email) {
    return {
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
      email: decoded.email,
      displayName: typeof decoded.name === "string" ? decoded.name : undefined,
      emailVerified: decoded.email_verified === true,
    };
  } catch {
    return null;
  }
}

export async function POST(req: Request) {
  const limited = await checkRateLimit(
    `send-verification:${callerKey(req)}`,
    { limit: 3, windowMs: 5 * 60 * 1000, scope: "send-verification" },
  );
  if (limited) return limited;

  const identity = await identityFromRequest(req);
  if (!identity) {
    return NextResponse.json({ error: "Not authenticated." }, { status: 401 });
  }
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
