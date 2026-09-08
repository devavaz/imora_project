import type { Metadata } from "next";
import type { ReactNode } from "react";
import Navbar from "@/components/Navbar";
import { readCurriculumPractice } from "@/data/curriculum/practice.server";
import GrammarPath from "./path";
import { NODES } from "./nodes";
import type { Exercise } from "@/lib/exercises/types";
import { isGrammarNodeFree } from "@/lib/pro/grammar-road";
import { getSessionIsPro } from "@/lib/pro/session";

export const metadata: Metadata = {
  title: "IELTS Grammar — Imora",
  description:
    "IELTS uchun grammatika: gap qurilishidan akademik ohanggacha. Har bir dars qaysi bo'limda ball keltirishini aytadi.",
};

/**
 * The grammar road: rail + board here, the chosen lesson in the page below.
 *
 * The lesson is a route segment (`/grammar/<node>`) so that only *one* body
 * is ever rendered. When every written lesson rode down with the board, the
 * page was 2.9MB of HTML — 73 compiled bodies, of which a reader opens one —
 * and it grew with every lesson authored. Now the board is this layout, which
 * persists across navigations, and picking a node is a soft navigation that
 * fetches that node's segment alone (~30KB).
 *
 * The exercises come down here rather than with each lesson, and on purpose:
 * the review sitting and the chapter checkpoints deal from *finished* lessons,
 * so the board needs the map to count what is due. They are small (≈4KB a
 * node) and graded on the client by design — see `lib/exercises`.
 *
 * They are, however, filtered by access. A checkpoint only ever deals from
 * lessons the reader has finished, so a free account's pool is bounded
 * anyway; sending the other seventy sets regardless would put the practice
 * half of every locked lesson in the payload of the page that is selling it.
 */
export const dynamic = "force-dynamic";

export default async function GrammarLayout({ children }: { children: ReactNode }) {
  // Only the nodes this reader can open. The exercises are small and are
  // graded on the client by design, but they are still a locked lesson's
  // practice set — shipping all seventy to everyone would hand over the half
  // of the product the paywall on the page beside them is selling. The read
  // is the same one `[node]/page.tsx` makes and React dedupes it per request.
  const isPro = await getSessionIsPro();
  const practice: Record<string, Exercise[]> = {};
  for (const node of NODES) {
    if (!isPro && !isGrammarNodeFree(node.id, node.kind)) continue;
    const exercises = readCurriculumPractice(node.id);
    if (exercises.length > 0) practice[node.id] = exercises;
  }

  return (
    <div className="min-h-screen bg-background text-foreground min-[1120px]:h-dvh min-[1120px]:max-h-dvh min-[1120px]:overflow-hidden">
      <Navbar />

      <main className="flex h-full min-h-0 w-full flex-col px-3 pt-3 pb-[calc(env(safe-area-inset-bottom)+5.75rem)] min-[1120px]:p-3">
        <h1 className="sr-only">IELTS Grammar Curriculum</h1>
        <GrammarPath practice={practice}>{children}</GrammarPath>
      </main>
    </div>
  );
}
