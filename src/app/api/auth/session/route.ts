import { NextResponse } from "next/server";
import { adminAuth } from "@/lib/firebase/admin";
import { callerKey, checkRateLimit } from "@/lib/rate-limit";

export async function POST(request: Request) {
  const limited = await checkRateLimit(callerKey(request), {
    scope: "auth.session",
    limit: 30,
    windowMs: 60_000,
  });
  if (limited) return limited;

  try {
    const { idToken } = await request.json();

    if (!idToken || typeof idToken !== "string") {
      return NextResponse.json({ error: "No ID token provided" }, { status: 401 });
    }

    // Block email/password accounts that have not verified their address.
    // Google / other providers ship email_verified=true (or no email).
    const decoded = await adminAuth.verifyIdToken(idToken);
    if (
      decoded.firebase?.sign_in_provider === "password" &&
      !decoded.email_verified
    ) {
      return NextResponse.json(
        { error: "Email not verified" },
        { status: 403 },
      );
    }

    // Set session cookie expiration to 5 days
    const expiresIn = 60 * 60 * 24 * 5 * 1000;

    // Create the session cookie. This will also verify the ID token in the process.
    // The session cookie will have the same claims as the ID token.
    const sessionCookie = await adminAuth.createSessionCookie(idToken, { expiresIn });

    const response = NextResponse.json({ success: true }, { status: 200 });

    response.cookies.set("__session", sessionCookie, {
      maxAge: expiresIn / 1000,
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      path: "/",
      sameSite: "lax",
    });

    return response;
  } catch (error) {
    console.error("Session creation error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  const limited = await checkRateLimit(callerKey(request), {
    scope: "auth.session.delete",
    limit: 30,
    windowMs: 60_000,
  });
  if (limited) return limited;

  const response = NextResponse.json({ success: true }, { status: 200 });
  response.cookies.set("__session", "", {
    maxAge: 0,
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    sameSite: "lax",
  });
  return response;
}
