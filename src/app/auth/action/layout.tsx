import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Account",
  robots: { index: false, follow: false },
  alternates: { canonical: "https://imora.uz/auth/action" },
};

export default function AuthActionLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
