import { notFound } from "next/navigation";
import { getDeck } from "../../data";
import { ReviewClient } from "./review-client";

export default async function ReviewPage({
  params,
}: {
  params: Promise<{ deckId: string }>;
}) {
  const { deckId } = await params;
  if (!getDeck(deckId)) notFound();

  return <ReviewClient deckId={deckId} />;
}
