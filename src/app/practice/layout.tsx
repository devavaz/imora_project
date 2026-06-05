import type { Metadata } from "next";
import PracticeShell from "./PracticeShell";

export const metadata: Metadata = {
  title: "Practice",
  description:
    "Thousands of adaptive SAT practice questions with detailed explanations. Track your progress and target weak areas.",
};

export default function PracticeLayout({ children }: { children: React.ReactNode }) {
  return <PracticeShell>{children}</PracticeShell>;
}
