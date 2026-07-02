import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Sign In — Get9",
  description: "Sign in to Get9 to continue your IELTS preparation. Access your drills, mock tests, progress tracking, and personalised study plan.",
  alternates: { canonical: "https://get9.uz/login" },
  robots: { index: false, follow: false },
};

export default function LoginLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
