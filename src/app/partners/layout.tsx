import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Partners — Teachers & Academies | Get9",
  description:
    "Teach with Get9 and earn recurring commission on every student, or bring Get9 to your academy with volume seat rates, a teacher dashboard, and co-branding. Contract with schools, tutors, and study-abroad agencies.",
  alternates: { canonical: "https://get9.uz/partners" },
  openGraph: {
    title: "Get9 for Teachers & Academies",
    description:
      "Earn as your students learn, or equip your whole academy with IELTS prep. Volume rates, teacher tools, and progress you can prove.",
    url: "https://get9.uz/partners",
  },
};

export default function PartnersLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
