import fs from "node:fs";
import path from "node:path";
import { isValidElement, type ReactNode } from "react";
import { notFound } from "next/navigation";
import { MDXRemote } from "next-mdx-remote/rsc";
import { getLesson, type SkillKey } from "@/data/courses/ielts-curriculum";
import LessonShell from "./LessonShell";
import { Callout, Flow, Steps, Step, Compare, Do, Dont, BandScale, KeyTerm, type CalloutType } from "@/components/lesson/blocks";

// Read the MDX from disk per request so freshly generated lessons appear without a rebuild.
export const dynamic = "force-dynamic";

// Only these JSX components are allowed through; any other "<Tag" (or stray "<")
// is escaped so generated content can never break MDX compilation.
const ALLOWED = new Set(["Callout", "Flow", "Steps", "Step", "Compare", "Do", "Dont", "BandScale", "KeyTerm"]);

function sanitizeMdx(s: string): string {
  let t = s.replace(/^```(mdx|markdown|md)?\s*/i, "").replace(/```\s*$/i, "");
  t = t.replace(/\{/g, "\\{").replace(/\}/g, "\\}");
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
  table: (p: React.HTMLAttributes<HTMLTableElement>) => (
    <div className="my-4 overflow-x-auto rounded-xl border border-border">
      <table className="w-full text-left text-[13px]" {...p} />
    </div>
  ),
  th: (p: React.HTMLAttributes<HTMLTableCellElement>) => <th className="border-b border-border bg-secondary/40 px-3 py-2 font-bold text-foreground" {...p} />,
  td: (p: React.HTMLAttributes<HTMLTableCellElement>) => <td className="border-b border-border/50 px-3 py-2 text-foreground/80" {...p} />,
  hr: () => <hr className="my-8 border-border/60" />,
  a: (p: React.AnchorHTMLAttributes<HTMLAnchorElement>) => <a className="font-medium text-primary hover:underline" {...p} />,
};

interface Params {
  params: Promise<{ skill: string; courseId: string; lessonId: string }>;
}

export default async function LessonPage({ params }: Params) {
  const { skill, courseId, lessonId } = await params;
  const found = getLesson(skill, courseId, lessonId);
  if (!found) notFound();

  const { skill: section, course, lesson, index, prev, next } = found;

  const file = path.join(process.cwd(), "src/data/courses/lessons", skill, courseId, `${lessonId}.mdx`);
  let mdx: string;
  try {
    mdx = sanitizeMdx(fs.readFileSync(file, "utf8"));
  } catch {
    mdx = sanitizeMdx(`${lesson.summary}\n\n> The full explanation for this lesson is being prepared — check back shortly.`);
  }

  return (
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
    >
      <MDXRemote source={mdx} components={mdxComponents} />
    </LessonShell>
  );
}
