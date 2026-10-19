import type { Metadata } from "next";

import { SITE_URL } from "@/lib/seo";
import "./job.css";

export const metadata: Metadata = {
  title: "Kasb yoʻllari",
  description:
    "Qabul davlatlarida qaysi kasblar bor, qancha toʻlanadi va diplomdan keyin qayerda qolish mumkin.",
  alternates: { canonical: `${SITE_URL}/job` },
};

/**
 * Public, in the reader's language. The rail's label is English like every
 * other row; the page itself is what search finds, so its words are Uzbek.
 */
export default function KasbLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
