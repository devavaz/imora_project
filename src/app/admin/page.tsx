import { redirect } from "next/navigation";

/**
 * Admin console lives in a separate app: Desktop/get9admin (port 3001).
 * Set NEXT_PUBLIC_ADMIN_URL in production (e.g. https://admin.imora.uz).
 */
export default function AdminRedirectPage() {
  const url = process.env.NEXT_PUBLIC_ADMIN_URL || "http://localhost:3001";
  redirect(url);
}
