import { Fraunces, Newsreader } from "next/font/google";
import { cn } from "@/lib/utils";

// Exam-only serif pair — not loaded on home/drills (saves ~100KB+ on cold routes).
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

export default function ExamLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // Escape the global sidebar gutter (body has min-[901px]:pl-[180px]) so the
  // exam shell fills the viewport, matching get9's full-screen exam pattern.
  return (
    <div
      className={cn(
        "exam-shell flex flex-col min-h-screen w-screen min-[901px]:-ml-[180px]",
        fraunces.variable,
        newsreader.variable,
      )}
    >
      {children}
    </div>
  );
}
