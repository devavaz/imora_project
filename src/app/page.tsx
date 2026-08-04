import type { Metadata } from "next";
import Get9Landing from "@/components/Get9Landing";
import { jsonLdString } from "@/lib/json-ld";

const siteUrl = "https://imora.uz";

// Static page — no cookies()/headers(). Logged-in users are redirected to
// /home in proxy.ts (edge) so this HTML stays cacheable and the hero LCP
// image can paint without waiting on a dynamic server render.
export const dynamic = "force-static";

// Homepage share card: full landing screenshot on R2 (see layout.tsx for the
// site-wide default). Re-declare here so the homepage OG description wins
// while still attaching the same image.
const ogImageUrl = `${(process.env.NEXT_PUBLIC_R2_PUBLIC_URL ?? "https://pub-8ded9935e6554ec6883dd8184b1e8e0f.r2.dev").replace(/\/+$/, "")}/site/og-home.jpg`;

export const metadata: Metadata = {
  title: "Imora — Master IELTS by Doing",
  description:
    "Practise IELTS Listening, Reading, Writing and Speaking with real Cambridge tests, adaptive drills, AI writing feedback, and BBC podcast episodes. Raise your band score with Imora.",
  alternates: { canonical: siteUrl },
  openGraph: {
    title: "Imora — Master IELTS by Doing",
    description:
      "Real Cambridge tests · Adaptive drills · AI writing feedback · BBC Podcast listening. The fastest way to a higher IELTS band score.",
    url: siteUrl,
    type: "website",
    images: [
      {
        url: ogImageUrl,
        width: 1200,
        height: 682,
        alt: "Imora — Your IELTS opens the world",
        type: "image/jpeg",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    images: [ogImageUrl],
  },
};

const faqSchema = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: [
    {
      "@type": "Question",
      name: "What is Imora?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "Imora is an interactive IELTS preparation platform that offers real Cambridge mock tests, adaptive question-type drills, AI writing and speaking feedback, and BBC 6 Minute English podcast practice.",
      },
    },
    {
      "@type": "Question",
      name: "Which IELTS skills does Imora cover?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "Imora covers all four IELTS skills: Listening, Reading, Writing (Task 1 and Task 2), and Speaking. Each section has targeted drills and full mock tests.",
      },
    },
    {
      "@type": "Question",
      name: "Does Imora use real IELTS practice material?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "Yes. Imora includes 200+ authentic Cambridge and partner IELTS practice tests covering all 16 question types found in the real exam, plus 280+ BBC 6 Minute English and VOA episodes with word-synced karaoke transcripts for Listening practice.",
      },
    },
    {
      "@type": "Question",
      name: "How does Imora help improve my band score?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "Imora uses adaptive drills that target your weak question types, provides AI-generated band estimates after writing and speaking tasks, and tracks your progress over time so you always know what to study next.",
      },
    },
    {
      "@type": "Question",
      name: "Is Imora free to use?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "Imora free includes one full test from every category, one drill per question type, and one vocabulary card. Pro unlocks the full library, AI feedback, and unlimited practice.",
      },
    },
  ],
};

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
      <Get9Landing />
    </>
  );
}

