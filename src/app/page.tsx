import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import Get9Landing from "@/components/Get9Landing";

const siteUrl = "https://get9.uz";

export const metadata: Metadata = {
  title: "Get9 — Master IELTS by Doing",
  description:
    "Practise IELTS Listening, Reading, Writing and Speaking with real Cambridge tests, adaptive drills, AI writing feedback, and BBC podcast episodes. Raise your band score with Get9.",
  alternates: { canonical: siteUrl },
  openGraph: {
    title: "Get9 — Master IELTS by Doing",
    description:
      "Real Cambridge tests · Adaptive drills · AI writing feedback · BBC Podcast listening. The fastest way to a higher IELTS band score.",
    url: siteUrl,
    type: "website",
  },
};

const faqSchema = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: [
    {
      "@type": "Question",
      name: "What is Get9?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "Get9 is an interactive IELTS preparation platform that offers real Cambridge mock tests, adaptive question-type drills, AI writing and speaking feedback, and BBC 6 Minute English podcast practice.",
      },
    },
    {
      "@type": "Question",
      name: "Which IELTS skills does Get9 cover?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "Get9 covers all four IELTS skills: Listening, Reading, Writing (Task 1 and Task 2), and Speaking. Each section has targeted drills and full mock tests.",
      },
    },
    {
      "@type": "Question",
      name: "Does Get9 use real IELTS practice material?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "Yes. Get9 includes authentic Cambridge IELTS practice tests covering all question types found in the real exam, plus 60+ BBC 6 Minute English episodes for Listening practice.",
      },
    },
    {
      "@type": "Question",
      name: "How does Get9 help improve my band score?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "Get9 uses adaptive drills that target your weak question types, provides AI-generated band estimates after writing and speaking tasks, and tracks your progress over time so you always know what to study next.",
      },
    },
    {
      "@type": "Question",
      name: "Is Get9 free to use?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "Get9 free includes one full test from every category, one drill per question type, and one vocabulary card. Pro unlocks the full library, AI feedback, and unlimited practice.",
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
    name: "Get9",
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

export default async function Home() {
  const cookieStore = await cookies();
  const session = cookieStore.get("__session")?.value;

  if (session) {
    redirect("/home");
  }

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqSchema) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(courseSchema) }}
      />
      <Get9Landing />
    </>
  );
}
