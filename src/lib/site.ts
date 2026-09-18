/**
 * The app's own origin, for links we mint server-side.
 *
 * This expression — `process.env.NEXT_PUBLIC_APP_URL ?? "https://imora.uz"`,
 * sometimes with a trailing-slash strip and sometimes without — is written out
 * by hand in seven other modules (`invites/server.ts`, `telegram/daily.ts`,
 * `telegram/admission.ts`, `telegram/admission-format.ts`,
 * `planner/format-telegram.ts`, `auth-action.ts`, `payments/create-order`).
 * They are not migrated here, because changing the origin a payment callback
 * or a Telegram deep link is built from is not a cleanup to fold into an
 * unrelated change. New callers should use this one.
 *
 * The trailing slash is stripped here rather than at each call site: half the
 * copies above do and half do not, which is how a link ends up with `//` in
 * the middle of it.
 */
export function appOrigin(): string {
  const raw = process.env.NEXT_PUBLIC_APP_URL?.trim();
  return (raw && raw.length > 0 ? raw : "https://imora.uz").replace(/\/+$/, "");
}
