import type { Metadata } from "next";
import Navbar from "@/components/Navbar";
import ComingSoon from "./coming-soon";
import GrammarPath from "./grammar-path";
import { CHAPTERS, LESSONS, stripLesson } from "./grammar-data";
import { isFreeGrammarLesson } from "@/lib/pro/access";
import { getSessionIsPro } from "@/lib/pro/session";

export const metadata: Metadata = {
  title: "The Road — English — Imora",
  description:
    "Twelve grammar lessons on one road: the rule, the sentence learners get wrong, and three drills. Clear a tile to open the next.",
};

/**
 * Rendered per request, because the gate is on this page rather than in the
 * browser. It was static, and `grammar-path.tsx` imported the whole corpus —
 * so eleven locked lessons and every drill's answer key shipped to every
 * visitor and were hidden afterwards. Now the server decides what each tile
 * carries, and a locked one carries a teaser.
 *
 * The rail still shows all twelve rows, and the free lesson is still whole,
 * so what a crawler indexes is unchanged in substance.
 */
export const dynamic = "force-dynamic";

export default async function GrammarPage() {
  const isPro = await getSessionIsPro();
  const lessons = LESSONS.map((lesson, i) =>
    isPro || isFreeGrammarLesson(i) ? lesson : stripLesson(lesson),
  );

  return (
    <div className="min-h-screen bg-background text-foreground min-[1120px]:h-dvh min-[1120px]:max-h-dvh min-[1120px]:overflow-hidden">
      <Navbar />

      <main className="flex h-full min-h-0 w-full flex-col px-3 pt-3 pb-[calc(env(safe-area-inset-bottom)+5.75rem)] min-[1120px]:p-3">
        <h1 className="sr-only">The Road</h1>
        <GrammarPath lessons={lessons} chapters={CHAPTERS} />
      </main>
      <ComingSoon />
    </div>
  );
}
