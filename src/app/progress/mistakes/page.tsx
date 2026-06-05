"use client";

import { Warning } from "@phosphor-icons/react";
import ComingSoon from "@/components/ComingSoon";

export default function MistakesPage() {
  return (
    <ComingSoon
      icon={Warning}
      title="Mistakes Log"
      description="Every question you miss is automatically saved here with explanations, so you can master the topics that trip you up most."
      iconTint="text-coral"
      iconBg="bg-coral/10"
    />
  );
}
