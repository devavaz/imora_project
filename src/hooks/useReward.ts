"use client";

import { toast } from "sonner";
export function useReward() {
  const triggerReward = (xpAmount: number, message?: string) => {
    // Show a toast popup from the bottom left matching the website's emerald success theme
    toast.success(`+${xpAmount} XP`, {
      description: message || "Earned!",
      duration: 3500,
      icon: "⭐",
      className: "rounded-2xl border border-emerald-200/60 bg-emerald-50/95 backdrop-blur-md shadow-[0_8px_30px_rgba(46,204,113,0.25)] p-4",
      classNames: {
        title: "text-sm font-black text-emerald-700",
        description: "text-[11px] font-bold uppercase tracking-wider text-emerald-600/80 mt-0.5",
        icon: "text-xl mr-1",
      }
    });

    // Fire confetti from the middle of the screen (lazy-loaded)
    import("canvas-confetti").then(({ default: confetti }) => confetti({
      particleCount: 100,
      spread: 360,
      origin: { x: 0.5, y: 0.5 },
      colors: ["#2ECC71", "#FBBF24", "#F59E0B", "#3B82F6", "#EF4444"],
      startVelocity: 40,
      zIndex: 9999,
    }));
  };

  return { triggerReward };
}
