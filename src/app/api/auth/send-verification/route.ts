import { NextResponse } from "next/server";
import { getUser } from "@/lib/auth-server";
import { adminAuth } from "@/lib/firebase/admin";
import { sendVerificationEmail } from "@/lib/email";
import { appOrigin } from "@/lib/auth-action";
import { checkRateLimit, callerKey } from "@/lib/rate-limit";

export async function POST(req: Request) {
  const limited = await checkRateLimit(
    `send-verification:${callerKey(req)}`,
    { limit: 3, windowMs: 5 * 60 * 1000, scope: "send-verification" },
  );
  if (limited) return limited;

  const user = await getUser();
  if (!user) {
    return NextResponse.json({ error: "Not authenticated." }, { status: 401 });
  }
  if (!user.email) {
    return NextResponse.json({ error: "No email on account." }, { status: 400 });
  }
  if (user.emailVerified) {
    return NextResponse.json({ error: "Email already verified." }, { status: 400 });
  }

  const origin = appOrigin();
  const continueUrl = `${origin}/home`;

  try {
    const firebaseLink = await adminAuth.generateEmailVerificationLink(
      user.email,
      { url: continueUrl },
    );
    await sendVerificationEmail(firebaseLink, user.email, user.displayName ?? undefined, origin);
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("[send-verification]", err);
    return NextResponse.json({ error: "Failed to send email." }, { status: 500 });
  }
}
