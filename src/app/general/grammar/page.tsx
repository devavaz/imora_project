import type { Metadata } from "next";
import Navbar from "@/components/Navbar";
import ComingSoon from "./coming-soon";
import GrammarPath from "./grammar-path";

export const metadata: Metadata = {
  title: "The Road — English — Imora",
  description:
    "Twelve grammar lessons on one road: the rule, the sentence learners get wrong, and three drills. Clear a tile to open the next.",
};

export default function GrammarPage() {
  return (
    <div className="min-h-screen bg-background text-foreground min-[1120px]:h-dvh min-[1120px]:max-h-dvh min-[1120px]:overflow-hidden">
      <Navbar />

      <main className="flex h-full min-h-0 w-full flex-col px-3 pt-3 pb-[calc(env(safe-area-inset-bottom)+5.75rem)] min-[1120px]:p-3">
        <h1 className="sr-only">The Road</h1>
        <GrammarPath />
      </main>
      <ComingSoon />
    </div>
  );
}
