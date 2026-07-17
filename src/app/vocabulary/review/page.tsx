import { DUE_REVIEW_ID } from "../data";
import { ReviewClient } from "../[deckId]/review/review-client";

/** Cross-deck "Due today" review — mixes every due card across all decks. */
export default function DueReviewPage() {
  return <ReviewClient deckId={DUE_REVIEW_ID} />;
}
