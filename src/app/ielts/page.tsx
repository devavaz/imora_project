"use client";

import { Globe } from "@phosphor-icons/react";
import ComingSoon from "@/components/ComingSoon";

export default function IeltsPage() {
  return (
    <ComingSoon
      icon={Globe}
      title="IELTS is on the way"
      description="We're building a full IELTS prep experience — Listening, Reading, Writing, and Speaking — with band-score scoring and adaptive practice. Switch back to SAT from the product menu in the sidebar to keep practicing in the meantime."
      iconTint="text-blue-500"
      iconBg="bg-blue-500/10"
    />
  );
}
