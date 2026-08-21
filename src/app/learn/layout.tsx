import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "How learning works",
  description:
    "A field guide to spending study time on what actually sticks — retrieval, spacing, and the evidence, not the folklore.",
  alternates: { canonical: "https://imora.uz/learn" },
};

export default function LearnLayout({ children }: { children: React.ReactNode }) {
  return children;
}
