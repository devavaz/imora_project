// Performance-based remark shown when a practice drill is finished. Turns a
// raw score into a short, encouraging line tuned to accuracy — mirrors the
// completion feedback used across the practice UX (drills + dictation).

export interface DrillRemark {
  /** Short headline, e.g. "Excellent work". */
  title: string;
  /** One-sentence encouragement / next-step nudge. */
  message: string;
  /** Accuracy as a 0–100 integer (0 when there are no questions). */
  accuracy: number;
}

export function drillRemark(correct: number, total: number): DrillRemark {
  const accuracy = total <= 0 ? 0 : Math.round((correct / total) * 100);

  if (total <= 0) {
    return { title: "Nice work", message: "You finished the set.", accuracy };
  }
  if (accuracy === 100) {
    return {
      title: "Perfect score",
      message: "Flawless — every answer correct. You're exam-ready on this type.",
      accuracy,
    };
  }
  if (accuracy >= 85) {
    return {
      title: "Excellent work",
      message: "Band 8 territory. A tiny bit of polish and this is automatic.",
      accuracy,
    };
  }
  if (accuracy >= 70) {
    return {
      title: "Strong work",
      message: "Solid result — review the few you missed and run it again.",
      accuracy,
    };
  }
  if (accuracy >= 50) {
    return {
      title: "Good effort",
      message: "You're on the right track. Study the explanations, then retry.",
      accuracy,
    };
  }
  return {
    title: "Keep practising",
    message: "This type needs another pass — read the answers carefully and try again.",
    accuracy,
  };
}
