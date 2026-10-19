import type { Metadata } from "next";

import { SITE_URL } from "@/lib/seo";
export const metadata: Metadata = {
  title: "Account",
  robots: { index: false, follow: false },
  alternates: { canonical: `${SITE_URL}/auth/action` },
};

export default function AuthActionLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
