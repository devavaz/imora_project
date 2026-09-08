/**
 * Imora transactional email shell.
 *
 * Same design as the product emails ImoraAdmin sends
 * (`ImoraAdmin/src/lib/email-template.ts`) — ground #f7f8fa, a white card on a
 * 1px #e8e8ef hairline at 18px radius, ink #1a1a2e over muted #5b6472, a
 * Geist 900 headline at -0.6px tracking and a full-width brand-green CTA. Kept
 * as its own copy rather than imported: the two apps deploy separately and
 * share no package, so a change to the shell has to be made in both places.
 *
 * The one deliberate divergence is the footer. Newsletters carry an
 * unsubscribe link and a `List-Unsubscribe` header; verification and password
 * resets are mail the account asked for and must not offer to stop it, so the
 * footer here carries a why-you-got-this line instead.
 *
 * Geist is linked from Google Fonts for the clients that honour it (Apple
 * Mail, iOS) and falls back to the system UI sans everywhere else — Gmail and
 * Outlook strip webfonts, and a serif fallback would read as a different
 * brand. Layout is tables + inline CSS for the same reason.
 */

/**
 * Lockup copied from the app nav (`src/components/Navbar.tsx`): the mark
 * beside a `font-black` wordmark whose cap height is ~0.66 of the mark's own
 * box, which is what makes the two read as one size.
 *
 * The nav sets that gap with `gap-1.5` on a mark cropped to its own edges.
 * Neither flex gap nor a negative margin is safe in Outlook, so the spacing
 * here comes from the PNG's own transparent inset instead — which is also why
 * the sizes cannot simply be copied across. PNG, not the nav's
 * `/imora.webp`: Outlook's Word engine cannot
 * render WebP. Canonical host, because bare imora.uz 308s to www and not every
 * client's image proxy follows a redirect. And the wordmark is live text,
 * never part of the image — inboxes block images by default and the header
 * still has to read.
 */
const LOGO_URL = "https://www.imora.uz/icon-192.png";

const FONT_UI =
  "Geist, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";

const INK = "#1a1a2e";
const INK_SOFT = "#5b6472";
const INK_FAINT = "#98a0ae";
const CARD = "#ffffff";
const GROUND = "#f7f8fa";
const RULE = "#e8e8ef";
const BRAND = "#6db802";

export function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** Body copy, at the card's reading size. */
export function paragraph(text: string, opts?: { last?: boolean }): string {
  return `<p style="margin:0 0 ${opts?.last ? "0" : "16px"};font-family:${FONT_UI};font-size:15.5px;color:${INK_SOFT};line-height:1.65;">${escapeHtml(text)}</p>`;
}

/**
 * The paste-this-link escape hatch, sitting on the page ground inside the card
 * so it reads as a utility strip rather than a second call to action. The URL
 * is a signed one-time link — long, and `word-break` is what keeps it from
 * blowing the card open on a phone.
 */
export function linkFallback(url: string, label: string): string {
  const safe = escapeHtml(url);
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:22px 0 0;">
            <tr>
              <td style="background:${GROUND};border:1px solid ${RULE};border-radius:12px;padding:14px 16px;">
                <p style="margin:0 0 6px;font-family:${FONT_UI};font-size:12.5px;font-weight:600;color:${INK_SOFT};line-height:1.5;">
                  ${escapeHtml(label)}
                </p>
                <a href="${safe}" style="font-family:${FONT_UI};font-size:12.5px;color:${INK_FAINT};line-height:1.5;word-break:break-all;text-decoration:none;">${safe}</a>
              </td>
            </tr>
          </table>`;
}

/** Small print under a hairline at the foot of the card. */
export function finePrint(text: string): string {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:24px 0 0;">
            <tr>
              <td style="border-top:1px solid ${RULE};padding:16px 0 0;">
                <p style="margin:0;font-family:${FONT_UI};font-size:12.5px;color:${INK_FAINT};line-height:1.6;">
                  ${escapeHtml(text)}
                </p>
              </td>
            </tr>
          </table>`;
}

export function emailHtml(opts: {
  /** Browser/inbox title, and the fallback preheader. */
  title: string;
  /** First line of inbox preview text. */
  preheader?: string;
  heading: string;
  bodyHtml: string;
  ctaLabel?: string;
  ctaUrl?: string;
  /** Why this address received the mail — replaces the newsletter unsubscribe. */
  footerNote?: string;
}): string {
  const preheader = (opts.preheader || opts.title).replace(/\s+/g, " ").trim().slice(0, 110);

  // Full-bleed inside the card, like the "Get Pro" button on /pricing — and
  // the easiest thing to hit with a thumb.
  const cta =
    opts.ctaLabel && opts.ctaUrl
      ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:26px 0 0;">
            <tr>
              <td bgcolor="${BRAND}" align="center" style="border-radius:18px;">
                <a href="${escapeHtml(opts.ctaUrl)}"
                  style="display:block;padding:15px 24px;font-family:${FONT_UI};font-size:15px;font-weight:900;line-height:1.2;letter-spacing:-0.2px;color:#ffffff;text-decoration:none;border-radius:18px;">
                  ${escapeHtml(opts.ctaLabel)}
                </a>
              </td>
            </tr>
          </table>`
      : "";

  const footerNote = opts.footerNote
    ? `<p style="margin:0;font-family:${FONT_UI};font-size:12px;line-height:1.5;color:${INK_FAINT};">
                ${escapeHtml(opts.footerNote)}
              </p>`
    : "";

  return `<!DOCTYPE html>
<html lang="en" dir="ltr">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<meta name="color-scheme" content="light" />
<meta name="supported-color-schemes" content="light" />
<title>${escapeHtml(opts.title)}</title>
<!--[if !mso]><!-->
<link rel="preconnect" href="https://fonts.googleapis.com" />
<link href="https://fonts.googleapis.com/css2?family=Geist:wght@400;600;900&amp;display=swap" rel="stylesheet" />
<!--<![endif]-->
</head>
<body lang="en" dir="ltr" style="margin:0;padding:0;background:${GROUND};">
  <div lang="en" dir="ltr" style="display:none;max-height:0;overflow:hidden;mso-hide:all;font-size:1px;line-height:1px;color:${GROUND};opacity:0;">
    ${escapeHtml(preheader)}
    ${"&#847;&nbsp;".repeat(30)}
  </div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${GROUND};">
    <tr>
      <td align="center" style="padding:36px 16px 44px;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;">
          <tr>
            <td style="padding:0 0 18px 2px;">
              <table role="presentation" cellpadding="0" cellspacing="0" border="0">
                <tr>
                  <td width="42" valign="middle" style="line-height:0;padding-top:3px;">
                    <img src="${LOGO_URL}" width="42" height="42" alt="Imora"
                      style="display:block;width:42px;height:42px;border:0;" />
                  </td>
                  <td valign="middle" style="font-family:${FONT_UI};font-size:26px;font-weight:900;letter-spacing:-0.65px;color:${INK};">
                    Imora
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="background:${CARD};border:1px solid ${RULE};border-radius:18px;padding:34px 32px 36px;">
              <h1 style="margin:0 0 18px;font-family:${FONT_UI};font-size:26px;line-height:1.25;font-weight:900;letter-spacing:-0.6px;color:${INK};">${escapeHtml(opts.heading)}</h1>
              ${opts.bodyHtml}
              ${cta}
            </td>
          </tr>
          <tr>
            <td align="center" style="padding:20px 12px 0;">
              <p style="margin:0 0 7px;font-family:${FONT_UI};font-size:12px;line-height:1.5;color:${INK_FAINT};">
                Imora Education · <a href="https://imora.uz" style="color:${INK_FAINT};text-decoration:underline;">imora.uz</a>
              </p>
              ${footerNote}
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}
