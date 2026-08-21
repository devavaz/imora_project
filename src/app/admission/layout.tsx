import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Admission Center",
  description:
    "From your IELTS band to an offer letter — packages, university shortlist, and a 1-on-1 strategy call.",
  alternates: { canonical: "https://imora.uz/admission" },
};

export default function AdmissionLayout({ children }: { children: React.ReactNode }) {
  return children;
}
