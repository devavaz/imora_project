import { NextResponse } from "next/server";
import { adminAuth } from "@/lib/firebase/admin";
import { sendPasswordResetEmail } from "@/lib/email";
import { appOrigin } from "@/lib/auth-action";
import { checkRateLimit, callerKey } from "@/lib/rate-limit";

export async function POST(req: Request) {
  const limited = await checkRateLimit(
    `send-password-reset:${callerKey(req)}`,
    // Shared: this mails an address the caller typed, so the limit is the
    // only thing standing between the form and a stranger's inbox.
    {
      limit: 3,
      windowMs: 5 * 60 * 1000,
      scope: "send-password-reset",
      shared: true,
    },
  );
  if (limited) return limited;

  let email: string;
  try {
    const body = await req.json() as { email?: unknown };
    if (typeof body.email !== "string" || !body.email.includes("@")) {
      return NextResponse.json({ error: "Invalid email." }, { status: 400 });
    }
    email = body.email.trim().toLowerCase();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  // The limit above is per IP, so a caller rotating addresses could still
  // flood one inbox. This one is per recipient. It trips whether or not the
  // account exists, so it reveals nothing the route does not already.
  const perAddress = await checkRateLimit(`email:${email}`, {
    limit: 5,
    windowMs: 60 * 60 * 1000,
    scope: "send-password-reset-to",
    shared: true,
  });
  if (perAddress) return perAddress;

  const origin = appOrigin();

  try {
    const firebaseLink = await adminAuth.generatePasswordResetLink(email, {
      url: `${origin}/`,
    });
    await sendPasswordResetEmail(firebaseLink, email, origin);
    // Always return success — don't reveal whether the email is registered.
    return NextResponse.json({ ok: true });
  } catch (err: unknown) {
    const code =
      err && typeof err === "object" && "code" in err
        ? String((err as { code: unknown }).code)
        : "";
    if (code === "auth/user-not-found") {
      // Silently succeed so we don't leak account existence.
      return NextResponse.json({ ok: true });
    }
    console.error("[send-password-reset]", err);
    return NextResponse.json({ error: "Failed to send email." }, { status: 500 });
  }
}
