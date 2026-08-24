import { jsonLdString } from "@/lib/json-ld";
import type { Metadata } from "next";
import { isValidElement, type ReactNode } from "react";
import { notFound } from "next/navigation";
import { MDXRemote } from "next-mdx-remote/rsc";
import remarkGfm from "remark-gfm";
import { type SkillKey, skillSeoLabel } from "@/data/courses/ielts-curriculum";
import { getLesson, getLessonBody } from "@/data/courses/ielts-curriculum.server";
import { getLessonSources } from "@/data/courses/sources";
import { canAccessCourse } from "@/lib/pro/server";
import { ProExamGate } from "@/components/ProExamGate";
import LessonShell from "./LessonShell";
import { Callout, Flow, Steps, Step, Compare, Do, Dont, BandScale, KeyTerm, Figure, type CalloutType } from "@/components/lesson/blocks";
import { ogImages } from "@/lib/og";

interface LessonPageProps {
  params: Promise<{ skill: string; courseId: string; lessonId: string }>;
}

export async function generateMetadata({ params }: LessonPageProps): Promise<Metadata> {
  const { skill, courseId, lessonId } = await params;
  const found = await getLesson(skill, courseId, lessonId);
  if (!found) return { title: "Lesson | Imora" };

  const { lesson } = found;
  const skillLabel = skillSeoLabel(skill);
  const title = `${lesson.title} — ${skillLabel} Lesson`;
  const description = `${lesson.title}: a structured ${skillLabel} lesson covering key strategies and examples. Part of the Imora ${skillLabel} course.`;
  const url = `https://imora.uz/courses/${skill}/${courseId}/${lessonId}`;

  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: {
      images: ogImages, title: `${title} | Imora`, description, url },
  };
}

// Auth-aware freemium: paid courses call cookies() via canAccessCourse.
// Must be force-dynamic — with `revalidate` (ISR) Next 16 throws
// DYNAMIC_SERVER_USAGE when cookies() runs during static generation, and
// caching locked lesson HTML would also leak Pro content via CDN.
export const dynamic = "force-dynamic";

// Only these JSX components are allowed through; any other "<Tag" (or stray "<")
// is escaped so generated content can never break MDX compilation.
const ALLOWED = new Set(["Callout", "Flow", "Steps", "Step", "Compare", "Do", "Dont", "BandScale", "KeyTerm", "Figure"]);
// Container components that need a matching close tag. (Flow/BandScale/Figure are
// self-closing and aren't balanced here.)
const CONTAINER_RE = /<(\/?)(Callout|Steps|Step|Compare|Do|Dont|KeyTerm)\b([^>]*)>/g;

// Generated prose sometimes mentions a component inline — e.g. "the <Do> example"
// — leaving a lone opener with no closer, which crashes the MDX parser. Walk a
// per-tag stack and escape ONLY the genuinely unmatched openers/closers, so
// well-formed pairs (a real <Compare><Do>…</Do></Compare>) still render.
function escapeOrphanContainers(t: string): string {
  const stacks: Record<string, number[]> = {};
  const orphans: number[] = [];
  let m: RegExpExecArray | null;
  CONTAINER_RE.lastIndex = 0;
  while ((m = CONTAINER_RE.exec(t)) !== null) {
    const [, slash, name, rest] = m;
    if (/\/\s*$/.test(rest)) continue; // self-closing <Tag … /> — already balanced
    const stack = (stacks[name] ??= []);
    if (slash === "/") {
      if (stack.length) stack.pop();
      else orphans.push(m.index); // closer with no opener
    } else {
      stack.push(m.index);
    }
  }
  for (const name in stacks) orphans.push(...stacks[name]); // openers with no closer
  // Escape right-to-left so earlier offsets stay valid.
  for (const off of orphans.sort((a, b) => b - a)) {
    t = `${t.slice(0, off)}&lt;${t.slice(off + 1)}`;
  }
  return t;
}

function sanitizeMdx(s: string): string {
  let t = s.replace(/^```(mdx|markdown|md)?\s*/i, "").replace(/```\s*$/i, "");
  t = t.replace(/\{/g, "\\{").replace(/\}/g, "\\}");
  t = escapeOrphanContainers(t);
  t = t.replace(/<(\/?)([A-Za-z][\w-]*)/g, (m, slash, name) => (ALLOWED.has(name) ? m : `&lt;${slash}${name}`));
  t = t.replace(/<(?![A-Za-z/])/g, "&lt;");
  return t;
}

// Flatten React children to text (for detecting blockquote callout type).
function nodeText(node: ReactNode): string {
  if (node == null || node === false) return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(nodeText).join("");
  if (isValidElement(node)) return nodeText((node.props as { children?: ReactNode }).children);
  return "";
}

function calloutTypeFor(text: string): CalloutType {
  const t = text.trim().toLowerCase();
  if (/^(note|remember|key)\b/.test(t)) return "note";
  if (/^(warning|caution|avoid|common mistake|mistake|don'?t|pitfall)\b/.test(t)) return "warning";
  if (/^(example|e\.?g\.?|for example)\b/.test(t)) return "example";
  return "tip";
}

const mdxComponents = {
  h1: (p: React.HTMLAttributes<HTMLHeadingElement>) => <h2 className="mt-8 mb-3 text-xl font-bold text-foreground" {...p} />,
  h2: (p: React.HTMLAttributes<HTMLHeadingElement>) => <h2 className="mt-8 mb-3 text-xl font-bold text-foreground max-md:text-lg" {...p} />,
  h3: (p: React.HTMLAttributes<HTMLHeadingElement>) => <h3 className="mt-6 mb-2 text-base font-bold text-foreground" {...p} />,
  p: (p: React.HTMLAttributes<HTMLParagraphElement>) => <p className="mb-3 text-[15px] leading-relaxed text-foreground/80" {...p} />,
  ul: (p: React.HTMLAttributes<HTMLUListElement>) => <ul className="mb-4 mt-3 space-y-2" {...p} />,
  ol: (p: React.OlHTMLAttributes<HTMLOListElement>) => <ol className="mb-4 mt-3 list-decimal space-y-2 pl-5" {...p} />,
  li: (p: React.LiHTMLAttributes<HTMLLIElement>) => <li className="text-[15px] leading-relaxed text-foreground/80 marker:text-amber-400" {...p} />,
  strong: (p: React.HTMLAttributes<HTMLElement>) => <strong className="font-bold text-foreground" {...p} />,
  blockquote: (p: React.HTMLAttributes<HTMLQuoteElement>) => (
    <Callout type={calloutTypeFor(nodeText(p.children))}>{p.children}</Callout>
  ),
  // Lesson visual components (usable in MDX).
  Callout,
  Flow,
  Steps,
  Step,
  Compare,
  Do,
  Dont,
  BandScale,
  KeyTerm,
  Figure,
  table: (p: React.HTMLAttributes<HTMLTableElement>) => (
    <div className="my-5 overflow-x-auto rounded-xl border border-border">
      <table className="w-full min-w-[28rem] border-collapse text-left text-[13px] leading-snug" {...p} />
    </div>
  ),
  thead: (p: React.HTMLAttributes<HTMLTableSectionElement>) => (
    <thead className="bg-secondary/50" {...p} />
  ),
  tbody: (p: React.HTMLAttributes<HTMLTableSectionElement>) => <tbody {...p} />,
  tr: (p: React.HTMLAttributes<HTMLTableRowElement>) => (
    <tr className="border-b border-border/60 last:border-0" {...p} />
  ),
  th: (p: React.HTMLAttributes<HTMLTableCellElement>) => (
    <th className="px-3 py-2.5 align-top font-bold text-foreground" {...p} />
  ),
  td: (p: React.HTMLAttributes<HTMLTableCellElement>) => (
    <td className="px-3 py-2.5 align-top text-foreground/80" {...p} />
  ),
  hr: () => <hr className="my-8 border-border/60" />,
  a: (p: React.AnchorHTMLAttributes<HTMLAnchorElement>) => <a className="font-medium text-primary hover:underline" {...p} />,
};

// Temporary 3-question test quiz, shown until real per-lesson questions are
// authored in the curriculum (`lesson.quiz`). Remove once content is seeded.
const TEST_QUIZ = [
  {
    q: "What is the most reliable way to retain what a lesson teaches?",
    choices: [
      "Read it once and move on",
      "Actively recall the idea and apply it on a real question",
      "Memorise every sentence word-for-word",
      "Skip ahead to the test",
    ],
    answer: 1,
    explanation: "Active recall and applied practice beat passive re-reading for long-term retention.",
  },
  {
    q: "Each IELTS skill is reported on a band scale of:",
    choices: ["0 to 9", "1 to 10", "0 to 100", "A to F"],
    answer: 0,
    explanation: "Every skill — and the overall score — uses the 0–9 band scale.",
  },
  {
    q: "After learning a new technique, the best next step is to:",
    choices: [
      "Wait until exam day to try it",
      "Practise it immediately while it's fresh",
      "Tell a friend about it",
      "Move straight to the next lesson",
    ],
    answer: 1,
    explanation: "Practising a technique right away, on a real task, turns it into a habit.",
  },
];

interface Params {
  params: Promise<{ skill: string; courseId: string; lessonId: string }>;
}

export default async function LessonPage({ params }: Params) {
  const { skill, courseId, lessonId } = await params;
  const found = await getLesson(skill, courseId, lessonId);
  if (!found) notFound();

  // Gate before loading MDX body — locked courses never pay for lesson fetch
  // and never ship Pro content in the HTML payload.
  const access = await canAccessCourse(skill, courseId);
  if (!access.allowed) {
    return (
      <ProExamGate isFreeContent={false} skillLabel="course lesson">
        {null}
      </ProExamGate>
    );
  }

  const { skill: section, course, lesson, index, prev, next } = found;

  const body = await getLessonBody(skill, courseId, lessonId);
  const mdx = sanitizeMdx(
    body ?? `${lesson.summary}\n\n> The full explanation for this lesson is being prepared — check back shortly.`,
  );

  const SITE = "https://imora.uz";
  const breadcrumbSchema = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: SITE },
      { "@type": "ListItem", position: 2, name: "Courses", item: `${SITE}/courses` },
      { "@type": "ListItem", position: 3, name: section.title, item: `${SITE}/courses/${skill}` },
      { "@type": "ListItem", position: 4, name: course.title, item: `${SITE}/courses/${skill}/${courseId}` },
      { "@type": "ListItem", position: 5, name: lesson.title, item: `${SITE}/courses/${skill}/${courseId}/${lessonId}` },
    ],
  };

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(breadcrumbSchema) }} />
      <LessonShell
        skill={skill as SkillKey}
        courseId={courseId}
        lessonId={lessonId}
        skillTitle={section.title}
        courseTitle={course.title}
        lessonTitle={lesson.title}
        minutes={lesson.minutes}
        index={index}
        total={course.lessons.length}
        lessons={course.lessons.map((l) => ({ slug: l.slug, title: l.title }))}
        prev={prev ? { slug: prev.slug, title: prev.title } : null}
        next={next ? { slug: next.slug, title: next.title } : null}
        quiz={lesson.quiz ?? TEST_QUIZ}
        sources={getLessonSources(skill, courseId, lessonId)}
        courseLang={course.lang}
        isFreeContent={access.isFree}
      >
        <MDXRemote
          source={mdx}
          components={mdxComponents}
          options={{ mdxOptions: { remarkPlugins: [remarkGfm] } }}
        />
      </LessonShell>
    </>
  );
}
