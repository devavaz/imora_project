import type { Metadata } from "next";
import ImoraLanding from "@/components/ImoraLanding";
import { jsonLdString } from "@/lib/json-ld";
import { ogImages, ogImageUrl } from "@/lib/og";

const siteUrl = "https://imora.uz";

// Static page — no cookies()/headers(). Logged-in users are redirected to
// /home in proxy.ts (edge) so this HTML stays cacheable and the hero LCP
// image can paint without waiting on a dynamic server render.
export const dynamic = "force-static";

export const metadata: Metadata = {
  title: "Imora — IELTS, Study Abroad and Career Guidance",
  description:
    "Prepare for IELTS on real Cambridge tests with AI marking, compare 23 study destinations by fee, entry score and deadline, build the application with a mentor, and map 800+ careers by pay, entry route and the English they require.",
  alternates: { canonical: siteUrl },
  openGraph: {
    title: "Imora — IELTS, Study Abroad and Career Guidance",
    description:
      "From your first mock to your first payslip. Real Cambridge tests · AI marking on all four skills · 23 study destinations · 50 career maps.",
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
  The FAQ answers the four questions a student arriving from search actually
  types, one per step of the journey — what this is, what it costs, which
  countries, which careers. The old set asked four variations of "does it cover
  IELTS", which the page itself answers in its first screen.

  Figures here are the same ones the page prints, and `landing-facts.test.ts`
  pins the counts against the data they are drawn from.
*/
const faqSchema = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: [
    {
      "@type": "Question",
      name: "What is Imora?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "Imora is an education and career guidance platform for students in Uzbekistan. It covers the whole path in one place: IELTS preparation on real Cambridge tests with AI marking, choosing a study destination from 23 country tracks, building the application with a mentor, and mapping the careers a degree actually leads to.",
      },
    },
    {
      "@type": "Question",
      name: "Which IELTS skills does Imora cover?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "All four: Listening, Reading, Writing (Task 1 and Task 2) and Speaking. There are 200+ authentic Cambridge and partner practice tests on a reconstruction of the computer-delivered exam screen, 2,700+ drills covering all 16 question types, and AI marking that scores writing and speaking against the four official criteria and quotes the phrases costing you marks.",
      },
    },
    {
      "@type": "Question",
      name: "Which countries can I study in, and what do they require?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "Imora publishes 23 destination tracks — including Türkiye, South Korea, Italy, Germany, Poland, Hungary, the United Kingdom, Canada, the United States, Japan, the UAE and Malaysia — each with its published annual fee range, its application deadline and the score it asks for. Entry scores differ: Korea from IELTS 5.5, Türkiye and Italy from 6.0, Germany from 6.5. Seven destinations are not gated on IELTS at all but on German, TOEFL, JLPT or HSK, and each track states which.",
      },
    },
    {
      "@type": "Question",
      name: "Does Imora help with choosing a career or a major?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "Yes. Imora maps 50 fields — from IT, finance and medicine to nuclear engineering, gemmology and speech therapy — as landscapes of real jobs rather than lists of majors. Each job says what a working day in it is, whether it requires a degree, how long it takes to a first salary, the English level it asks for, and whether you can do it remotely from Uzbekistan, only in the country you move to, or only by moving again.",
      },
    },
    {
      "@type": "Question",
      name: "Is Imora free to use?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "The career maps are free and need no account. Imora free also includes one full test from every category, one drill per question type, and one vocabulary card. Pro unlocks the full test library, AI feedback, unlimited practice and the admission tracks.",
      },
    },
  ],
};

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
        href="/newhero-mobile.webp"
        type="image/webp"
        media="(max-width: 767px)"
        fetchPriority="high"
      />
      <link
        rel="preload"
        as="image"
        href="/newhero.webp"
        type="image/webp"
        media="(min-width: 768px)"
        fetchPriority="high"
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLdString(faqSchema) }}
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

