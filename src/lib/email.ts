import { Resend } from "resend";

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
  const greeting = displayName ? `Hi ${displayName},` : "Hi,";
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>Verify your email – Imora</title>
</head>
<body style="margin:0;padding:0;background:#f4f7f6;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#f4f7f6;padding:40px 16px;">
    <tr><td align="center">
      <table width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;">

        <!-- Logo -->
        <tr><td align="center" style="padding-bottom:24px;">
          <span style="font-size:26px;font-weight:900;letter-spacing:-0.5px;color:#111;">Imora</span>
        </td></tr>

        <!-- Card -->
        <tr><td style="background:#fff;border-radius:16px;padding:40px 36px;box-shadow:0 2px 12px rgba(0,0,0,0.07);">

          <p style="margin:0 0 8px;font-size:22px;font-weight:800;color:#111;letter-spacing:-0.3px;">
            Verify your email
          </p>
          <p style="margin:0 0 28px;font-size:15px;color:#6b7280;line-height:1.5;">
            ${greeting} click the button below to confirm your email address and start practising.
          </p>

          <!-- CTA -->
          <table width="100%" cellpadding="0" cellspacing="0">
            <tr><td align="center">
              <a href="${verifyUrl}"
                style="display:inline-block;background:#2ecc71;color:#fff;font-size:15px;font-weight:700;text-decoration:none;padding:14px 36px;border-radius:12px;letter-spacing:0.1px;">
                Verify email →
              </a>
            </td></tr>
          </table>

          <p style="margin:24px 0 0;font-size:13px;color:#9ca3af;line-height:1.5;text-align:center;">
            Button not working? Copy and paste this link into your browser:<br/>
            <a href="${verifyUrl}" style="color:#2ecc71;word-break:break-all;">${verifyUrl}</a>
          </p>

          <p style="margin:20px 0 0;font-size:13px;color:#9ca3af;text-align:center;">
            If you didn't create an Imora account, you can ignore this email.
          </p>
        </td></tr>

        <!-- Footer -->
        <tr><td align="center" style="padding-top:20px;">
          <p style="margin:0;font-size:12px;color:#9ca3af;">
            © Imora · <a href="https://imora.uz" style="color:#9ca3af;text-decoration:none;">imora.uz</a>
          </p>
        </td></tr>

      </table>
    </td></tr>
  </table>
</body>
</html>`;
}

function passwordResetEmailHtml(resetUrl: string): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>Reset your password – Imora</title>
</head>
<body style="margin:0;padding:0;background:#f4f7f6;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#f4f7f6;padding:40px 16px;">
    <tr><td align="center">
      <table width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;">

        <!-- Logo -->
        <tr><td align="center" style="padding-bottom:24px;">
          <span style="font-size:26px;font-weight:900;letter-spacing:-0.5px;color:#111;">Imora</span>
        </td></tr>

        <!-- Card -->
        <tr><td style="background:#fff;border-radius:16px;padding:40px 36px;box-shadow:0 2px 12px rgba(0,0,0,0.07);">

          <p style="margin:0 0 8px;font-size:22px;font-weight:800;color:#111;letter-spacing:-0.3px;">
            Reset your password
          </p>
          <p style="margin:0 0 28px;font-size:15px;color:#6b7280;line-height:1.5;">
            We received a request to reset your Imora password. Click the button below to choose a new one.
          </p>

          <!-- CTA -->
          <table width="100%" cellpadding="0" cellspacing="0">
            <tr><td align="center">
              <a href="${resetUrl}"
                style="display:inline-block;background:#2ecc71;color:#fff;font-size:15px;font-weight:700;text-decoration:none;padding:14px 36px;border-radius:12px;letter-spacing:0.1px;">
                Reset password →
              </a>
            </td></tr>
          </table>

          <p style="margin:24px 0 0;font-size:13px;color:#9ca3af;line-height:1.5;text-align:center;">
            Button not working? Copy and paste this link:<br/>
            <a href="${resetUrl}" style="color:#2ecc71;word-break:break-all;">${resetUrl}</a>
          </p>

          <p style="margin:20px 0 0;font-size:13px;color:#9ca3af;text-align:center;">
            This link expires in 1 hour. If you didn't request a reset, you can ignore this email.
          </p>
        </td></tr>

        <!-- Footer -->
        <tr><td align="center" style="padding-top:20px;">
          <p style="margin:0;font-size:12px;color:#9ca3af;">
            © Imora · <a href="https://imora.uz" style="color:#9ca3af;text-decoration:none;">imora.uz</a>
          </p>
        </td></tr>

      </table>
    </td></tr>
  </table>
</body>
</html>`;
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
  origin = "https://imora.uz",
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
  origin = "https://imora.uz",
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
