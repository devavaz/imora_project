"use client";

import { ChatCircle } from "@phosphor-icons/react";
import ComingSoon from "@/components/ComingSoon";

export default function AskAiPage() {
  return (
    <ComingSoon
      icon={ChatCircle}
      title="Ask Imora AI"
      description="Get instant, step-by-step explanations on any question you're stuck on — powered by a tutor that knows the SAT inside and out."
      iconTint="text-blue"
      iconBg="bg-blue/10"
    />
  );
}
