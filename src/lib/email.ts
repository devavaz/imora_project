import { Resend } from "resend";
import { appOrigin } from "@/lib/site";
import {
  emailHtml,
  finePrint,
  linkFallback,
  paragraph,
} from "@/lib/email-template";

const FROM =
  process.env.RESEND_FROM?.trim() || "Imora <noreply@imora.uz>";

function assertResendOk(result: { error?: { message?: string } | null }): void {
  if (result.error) {
    throw new Error(result.error.message || "Resend rejected the email");
  }
}

function getResend(): Resend {
  const key = process.env.RESEND_API_KEY;
  if (!key) throw new Error("RESEND_API_KEY env var is not set");
  return new Resend(key);
}

function verificationEmailHtml(verifyUrl: string, displayName?: string): string {
  const greeting = displayName ? `Hi ${displayName} — ` : "";
  return emailHtml({
    title: "Verify your email – Imora",
    preheader: "Confirm your email address to start practising on Imora.",
    heading: "Verify your email",
    bodyHtml: [
      paragraph(
        `${greeting}confirm this is your email address and your Imora account is ready to use.`,
      ),
      paragraph("It takes one tap.", { last: true }),
      linkFallback(verifyUrl, "Button not working? Paste this link into your browser:"),
      finePrint(
        "If you didn't create an Imora account, you can safely ignore this email.",
      ),
    ].join(""),
    ctaLabel: "Verify email",
    ctaUrl: verifyUrl,
    footerNote: "You received this because this address was used to sign up for Imora.",
  });
}

function passwordResetEmailHtml(resetUrl: string): string {
  return emailHtml({
    title: "Reset your password – Imora",
    preheader: "Choose a new password for your Imora account.",
    heading: "Reset your password",
    bodyHtml: [
      paragraph(
        "We received a request to reset the password on your Imora account. Choose a new one below.",
      ),
      paragraph("The link works once, and expires in an hour.", { last: true }),
      linkFallback(resetUrl, "Button not working? Paste this link into your browser:"),
      finePrint(
        "If you didn't ask for this, you can safely ignore this email — your password stays as it is.",
      ),
    ].join(""),
    ctaLabel: "Reset password",
    ctaUrl: resetUrl,
    footerNote: "You received this because a password reset was requested for this address.",
  });
}

/** Build an in-app /auth/action URL from a raw Firebase action link. */
function toCustomActionUrl(firebaseLink: string, origin: string): string {
  const u = new URL(firebaseLink);
  const mode = u.searchParams.get("mode") ?? "";
  const oobCode = u.searchParams.get("oobCode") ?? "";
  const continueUrl = u.searchParams.get("continueUrl") ?? `${origin}/home`;
  if (!mode || !oobCode) {
    throw new Error("Firebase action link is missing mode or oobCode");
  }
  return `${origin.replace(/\/$/, "")}/auth/action?mode=${encodeURIComponent(mode)}&oobCode=${encodeURIComponent(oobCode)}&continueUrl=${encodeURIComponent(continueUrl)}`;
}

export async function sendVerificationEmail(
  firebaseLink: string,
  to: string,
  displayName?: string,
  origin = appOrigin(),
): Promise<void> {
  const resend = getResend();
  const verifyUrl = toCustomActionUrl(firebaseLink, origin);
  const result = await resend.emails.send({
    from: FROM,
    to,
    subject: "Verify your email – Imora",
    html: verificationEmailHtml(verifyUrl, displayName),
  });
  assertResendOk(result);
}

export async function sendPasswordResetEmail(
  firebaseLink: string,
  to: string,
  origin = appOrigin(),
): Promise<void> {
  const resend = getResend();
  const resetUrl = toCustomActionUrl(firebaseLink, origin);
  const result = await resend.emails.send({
    from: FROM,
    to,
    subject: "Reset your password – Imora",
    html: passwordResetEmailHtml(resetUrl),
  });
  assertResendOk(result);
}
