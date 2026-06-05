import { GraduationCap, Brain, Target, Lightning, BookOpen, CalendarBlank, ChartLineUp } from "@phosphor-icons/react/dist/ssr";

export interface BlogPost {
  slug: string;
  title: string;
  excerpt: string;
  category: string;
  categoryColor: string;
  categoryBg: string;
  icon: typeof GraduationCap;
  readTime: number;
  date: string;
  author: string;
  featured?: boolean;
}

export const blogPosts: BlogPost[] = [
  {
    slug: "how-to-score-1500-on-sat",
    title: "How to Score Band 8+ on IELTS: A Complete Guide",
    excerpt:
      "A step-by-step breakdown of study strategies, time management, and practice techniques used by top scorers.",
    category: "Strategy",
    categoryColor: "text-primary",
    categoryBg: "bg-primary/10",
    icon: Target,
    readTime: 8,
    date: "Mar 28, 2026",
    author: "IELTS Prep Team",
    featured: true,
  },
  {
    slug: "sat-math-mistakes",
    title: "5 Common IELTS Listening Mistakes and How to Avoid Them",
    excerpt:
      "Learn about the most frequent errors students make on the Listening section and proven techniques to eliminate them.",
    category: "Listening",
    categoryColor: "text-emerald-500",
    categoryBg: "bg-emerald-500/10",
    icon: Lightning,
    readTime: 5,
    date: "Mar 25, 2026",
    author: "IELTS Prep Team",
  },
  {
    slug: "reading-comprehension-tips",
    title: "Master IELTS Reading: Speed and Accuracy Tips",
    excerpt:
      "Struggling with time on the Reading section? These strategies will help you read faster without sacrificing understanding.",
    category: "Reading",
    categoryColor: "text-violet-500",
    categoryBg: "bg-violet-500/10",
    icon: BookOpen,
    readTime: 6,
    date: "Mar 22, 2026",
    author: "IELTS Prep Team",
  },
  {
    slug: "study-schedule-guide",
    title: "The Perfect 3-Month IELTS Study Schedule",
    excerpt:
      "A week-by-week plan that balances content review, practice tests, and rest days for optimal performance.",
    category: "Planning",
    categoryColor: "text-blue",
    categoryBg: "bg-blue/10",
    icon: CalendarBlank,
    readTime: 7,
    date: "Mar 18, 2026",
    author: "IELTS Prep Team",
  },
  {
    slug: "grammar-rules-sat",
    title: "10 Grammar Rules You Must Know for IELTS Writing",
    excerpt:
      "These high-frequency grammar rules appear in nearly every IELTS essay. Master them and watch your Writing band climb.",
    category: "Writing",
    categoryColor: "text-coral",
    categoryBg: "bg-coral/10",
    icon: GraduationCap,
    readTime: 6,
    date: "Mar 15, 2026",
    author: "IELTS Prep Team",
  },
  {
    slug: "test-day-tips",
    title: "What to Do the Night Before and Morning of the IELTS",
    excerpt:
      "Practical advice on sleep, nutrition, what to bring, and mental preparation for test day success.",
    category: "Tips",
    categoryColor: "text-amber-500",
    categoryBg: "bg-amber-500/10",
    icon: Brain,
    readTime: 4,
    date: "Mar 12, 2026",
    author: "IELTS Prep Team",
  },
  {
    slug: "practice-test-strategy",
    title: "How to Actually Learn from Practice Tests",
    excerpt:
      "Taking practice tests is only half the battle. Here's how to review them effectively and turn mistakes into points.",
    category: "Strategy",
    categoryColor: "text-primary",
    categoryBg: "bg-primary/10",
    icon: ChartLineUp,
    readTime: 5,
    date: "Mar 8, 2026",
    author: "IELTS Prep Team",
  },
  {
    slug: "sat-score-improvement",
    title: "From Band 6 to Band 7.5: A Real Student's Journey",
    excerpt:
      "Follow one student's 4-month transformation and the specific changes that led to a 1.5-band score improvement.",
    category: "Stories",
    categoryColor: "text-violet-500",
    categoryBg: "bg-violet-500/10",
    icon: ChartLineUp,
    readTime: 6,
    date: "Mar 5, 2026",
    author: "IELTS Prep Team",
  },
];

import fs from "fs";
import path from "path";

export function getBlogPost(slug: string) {
  const post = blogPosts.find((p) => p.slug === slug);
  if (!post) return null;

  try {
    const filePath = path.join(process.cwd(), "blog", `${slug}.mdx`);
    const content = fs.readFileSync(filePath, "utf-8");
    return { ...post, content };
  } catch (error) {
    return null;
  }
}

export function getAllBlogPaths() {
  return blogPosts.map((p) => ({ slug: p.slug }));
}
