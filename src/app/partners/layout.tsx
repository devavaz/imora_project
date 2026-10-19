import type { Metadata } from "next";
import { ogImages } from "@/lib/og";

import { SITE_URL } from "@/lib/seo";
export const metadata: Metadata = {
  title: "Partners — Teachers & Academies | Imora",
  description:
    "Teach with Imora and earn recurring commission on every student, or bring Imora to your academy with volume seat rates, a teacher dashboard, and co-branding. Contract with schools, tutors, and study-abroad agencies.",
  alternates: { canonical: `${SITE_URL}/partners` },
  openGraph: {
    images: ogImages,
    title: "Imora for Teachers & Academies",
    description:
      "Earn as your students learn, or equip your whole academy with IELTS prep. Volume rates, teacher tools, and progress you can prove.",
    url: `${SITE_URL}/partners`,
  },
};

export default function PartnersLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
