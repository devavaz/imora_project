import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { LessonBody } from "@/components/lesson/mdx-body";
import { readCurriculumBody } from "@/data/curriculum/bodies.server";
import { splitBeats } from "@/data/curriculum/beats";
import { NODES } from "../nodes";
import { isGrammarNodeFree } from "@/lib/pro/grammar-road";
import { getSessionIsPro } from "@/lib/pro/session";
import LessonSlot from "../lesson-slot";

/**
 * One lesson of the grammar road, server-rendered on its own.
 *
 * Every node is a page — written lessons, unwritten ones and checkpoints —
 * because every node is a rail row a reader can pick, and the board only
 * knows how to show a node by navigating to it. An unwritten node or a
 * checkpoint renders no beats; the slot draws the placeholder or the
 * checkpoint sitting from the board's state.
 *
 * The body is MDX compiled here and cut into beats on the *source*
 * (`LessonBody` compiles to an opaque node no client can split).
 *
 * **Dynamic, because the Pro gate is on this page rather than in the
 * browser.** It was statically generated, which meant every locked lesson's
 * full body shipped in the HTML and a client-side paywall covered it up
 * afterwards — visible in view-source, visible to a crawler's renderer, and
 * visible on screen for the half-second before the profile query resolved.
 * Rendering per request is what makes the gate real; it is also what every
 * other paid page here already does (`/podcast/[id]`, the course lesson).
 *
 * The teaser is not sacrificed to that. `TEASER_BEATS` of every lesson is
 * public — the rule, its first worked example — so the page still answers the
 * question it is indexed for, and only the rest of the road is withheld.
 */
export const dynamic = "force-dynamic";

/** Beats served to everyone, locked or not. One is a rule and its example. */
const TEASER_BEATS = 1;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ node: string }>;
}): Promise<Metadata> {
  const { node } = await params;
  const found = NODES.find((n) => n.id === node);
  if (!found) return {};
  return {
    title: `${found.title} — IELTS Grammar — Imora`,
    description: found.rule,
  };
}

export default async function GrammarLessonPage({
  params,
}: {
  params: Promise<{ node: string }>;
}) {
  const { node } = await params;
  const found = NODES.find((n) => n.id === node);
  if (!found) notFound();

  // Resolved here, on the server, so a locked lesson's beats are never
  // compiled and never travel. `isGrammarNodeFree` covers the prefaces, each
  // level's first lesson and every checkpoint.
  const open = isGrammarNodeFree(found.id, found.kind) || (await getSessionIsPro());

  const source = readCurriculumBody(node);
  const all = source ? splitBeats(source) : [];
  const beats = (open ? all : all.slice(0, TEASER_BEATS)).map((beat, i) => (
    <LessonBody key={i} source={beat} />
  ));

  // An unwritten lesson has nothing to sell, so it is never called locked —
  // the slot draws its "being written" board either way.
  return <LessonSlot nodeId={node} beats={beats} locked={!open && all.length > 0} />;
}
