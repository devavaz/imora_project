import type { Metadata } from "next";

import { SITE_URL } from "@/lib/seo";
export const metadata: Metadata = {
  title: "Admission Center",
  description:
    "From your IELTS band to an offer letter — packages, university shortlist, and a 1-on-1 strategy call.",
  alternates: { canonical: `${SITE_URL}/admission` },
};

/**
 * No route-scoped faces. The destination cards used to set country names in
 * Fraunces and the data strip in IBM Plex Mono; three typefaces in one card
 * read as three different products, so both are gone and the whole route now
 * sets in the app sans (Geist) like every other page. Hierarchy comes from
 * size, weight and tracking instead — and the route stops downloading two
 * Google families it was using on one component.
 */
export default function AdmissionLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
