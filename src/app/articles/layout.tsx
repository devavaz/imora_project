import type { Metadata } from "next";
import { Fraunces, Newsreader } from "next/font/google";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "IELTS Reading Articles",
  description:
    "Long-form reading practice with exam-style questions. A small preview library — more pieces are on the way.",
  alternates: { canonical: "https://imora.uz/articles" },
};

/**
 * Articles is the second surface that needs the serif pair — mastheads and
 * headlines in `--font-display`, running text in `--font-reading`. Loaded here
 * rather than in the root layout for the same reason the exam shell does it:
 * home/drills/courses shouldn't pay for serif files they never render.
 */
const fraunces = Fraunces({
  subsets: ["latin"],
  variable: "--font-display",
  style: ["normal", "italic"],
  display: "swap",
});
const newsreader = Newsreader({
  subsets: ["latin"],
  variable: "--font-reading",
  style: ["normal", "italic"],
  display: "swap",
});

export default function ArticlesLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className={cn(fraunces.variable, newsreader.variable)}>{children}</div>
  );
}
