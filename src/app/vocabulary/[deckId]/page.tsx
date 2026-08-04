import { notFound } from "next/navigation";
import Navbar from "@/components/Navbar";
import { getDeck } from "../data";
import { DeckClient } from "./deck-client";

export default async function DeckPage({
  params,
}: {
  params: Promise<{ deckId: string }>;
}) {
  const { deckId } = await params;
  if (!getDeck(deckId)) notFound();

  return (
    <div className="min-h-screen bg-background text-foreground flex-col transition-colors duration-300">
      <Navbar />
      <DeckClient deckId={deckId} />
    </div>
  );
}
