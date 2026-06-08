"use client";

import { toast } from "@/lib/toast";

export function useReward() {
  // The XP toast already shows the celebratory pill + confetti.
  const triggerReward = (xpAmount: number, message?: string) => {
    toast.xp(xpAmount, message || "Earned!");
  };

  return { triggerReward };
}
