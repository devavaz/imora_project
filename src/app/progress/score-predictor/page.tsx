"use client";

import { ChartLineUp } from "@phosphor-icons/react";
import ComingSoon from "@/components/ComingSoon";

export default function ScorePredictorPage() {
  return (
    <ComingSoon
      icon={ChartLineUp}
      title="Band Predictor"
      description="A real-time projection of your overall IELTS band (0–9) and per-section bands based on how you're performing across Listening, Reading, Writing, and Speaking — updated after every session."
      iconTint="text-blue"
      iconBg="bg-blue/10"
    />
  );
}
