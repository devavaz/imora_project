import type { Metadata } from "next";
import ImoraLanding from "@/components/ImoraLanding";
import { LOGO_SPRITE_URL } from "@/components/landing/university-logo-url";
import { jsonLdString } from "@/lib/json-ld";
import { faqPageSchema } from "@/data/landing-faq";
import { ogImages, ogImageUrl } from "@/lib/og";

import { SITE_URL } from "@/lib/seo";
const siteUrl = SITE_URL;

// Static page — no cookies()/headers(). Logged-in users are redirected to
// /home in proxy.ts (edge) so this HTML stays cacheable and the hero LCP
// image can paint without waiting on a dynamic server render.
export const dynamic = "force-static";

export const metadata: Metadata = {
  title: "Imora — IELTS, Study Abroad and Career Guidance",
  description:
    "Prepare for IELTS on real Cambridge tests with AI marking, compare 34 study destinations by fee, entry score and deadline, build the application with a mentor, and map 800+ careers by pay, entry route and the English they require.",
  alternates: { canonical: siteUrl },
  openGraph: {
    title: "Imora — IELTS, Study Abroad and Career Guidance",
    description:
      "From your first mock to your first payslip. Real Cambridge tests · AI marking on all four skills · 34 study destinations · 55 career maps.",
    url: siteUrl,
    type: "website",
    images: ogImages,
  },
  twitter: {
    card: "summary_large_image",
    images: [ogImageUrl],
  },
};

/*
  The FAQ answers the five questions a student arriving from search actually
  types, one per step of the journey — what this is, what it covers, which
  countries, which careers, what it costs.

  The text is NOT here any more. It lives in `src/data/landing-faq.ts`, which
  `landing/faq.tsx` renders on the page and this file marks up, so the markup
  can never describe an answer the reader cannot see — which is exactly what
  it did while the Q&As were a literal in this file and the page had no FAQ
  block at all. See that file's header for why hidden FAQ markup is a policy
  break rather than a missed opportunity.

  Figures in the answers are pinned by `landing-facts.test.ts` against the data
  they describe.
*/
/*
  Two schemas, because the page now makes two different claims and Google reads
  them as different things. `Course` stays scoped to what it has always
  described — the IELTS preparation course — rather than being stretched to
  cover admission and careers, which are not courses and would make the markup
  a worse description of the page, not a richer one. The platform itself is
  described by `Organization` beside it.
*/
const courseSchema = {
  "@context": "https://schema.org",
  "@type": "Course",
  name: "IELTS Complete Preparation Course",
  description:
    "A complete IELTS preparation course covering Listening, Reading, Writing, and Speaking with Cambridge tests, adaptive drills, and AI feedback.",
  provider: {
    "@type": "Organization",
    name: "Imora",
    url: siteUrl,
  },
  url: siteUrl,
  hasCourseInstance: [
    { "@type": "CourseInstance", courseMode: "online", name: "IELTS Listening Practice" },
    { "@type": "CourseInstance", courseMode: "online", name: "IELTS Reading Practice" },
    { "@type": "CourseInstance", courseMode: "online", name: "IELTS Writing Practice" },
    { "@type": "CourseInstance", courseMode: "online", name: "IELTS Speaking Practice" },
  ],
};

const organizationSchema = {
  "@context": "https://schema.org",
  "@type": "EducationalOrganization",
  name: "Imora",
  url: siteUrl,
  description:
    "Education and career guidance for students in Uzbekistan: IELTS preparation, study-abroad destination tracks, admission mentoring, and career maps.",
  areaServed: { "@type": "Country", name: "Uzbekistan" },
  knowsAbout: [
    "IELTS preparation",
    "Study abroad admissions",
    "University applications",
    "Scholarships",
    "Student visas",
    "Career guidance",
  ],
};

export default function Home() {
  return (
    <>
      {/* LCP preloads — one per breakpoint so mobile never pulls the desktop file. */}
      <link
        rel="preload"
        as="image"
        href="/hero-door-mobile.webp"
        type="image/webp"
        media="(max-width: 767px)"
        fetchPriority="high"
      />
      <link
        rel="preload"
        as="image"
        href="/hero-door.webp"
        type="image/webp"
        media="(min-width: 768px)"
        fetchPriority="high"
      />
      {/* The hero's university marks — fetched beside the script, not after
          it. See `landing/university-logo-sprite.tsx`. */}
      <link
        rel="preload"
        as="fetch"
        href={LOGO_SPRITE_URL}
        type="image/svg+xml"
        crossOrigin="anonymous"
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLdString(faqPageSchema()) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLdString(courseSchema) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLdString(organizationSchema) }}
      />
      <ImoraLanding />
    </>
  );
}

