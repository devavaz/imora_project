import type { Metadata } from "next";

import { SITE_URL } from "@/lib/seo";
export const metadata: Metadata = {
  title: "Sign In — Imora",
  description: "Sign in to Imora to continue your IELTS preparation. Access your drills, mock tests, progress tracking, and personalised study plan.",
  alternates: { canonical: `${SITE_URL}/login` },
  robots: { index: false, follow: false },
};

export default function LoginLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
