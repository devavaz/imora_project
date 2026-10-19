import { notFound, redirect } from "next/navigation";

/**
 * Admin console lives in a separate app (get9admin, port 3001 locally).
 * Set NEXT_PUBLIC_ADMIN_URL in production (e.g. https://admin.imora.uz).
 *
 * Unset in production is a 404, not a redirect: this page once sent every
 * visitor to `http://localhost:3001`, which on a phone is a blank error page
 * with the app's own URL in the address bar.
 */
export default function AdminRedirectPage() {
  const url = process.env.NEXT_PUBLIC_ADMIN_URL?.trim();
  if (url) redirect(url);
  if (process.env.NODE_ENV === "production") notFound();
  redirect("http://localhost:3001");
}
