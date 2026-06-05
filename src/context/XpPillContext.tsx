"use client";

import { createContext, useContext, useState, useCallback } from "react";
import { Fire } from "@phosphor-icons/react";
interface XpPillContextValue {
  showXp: (xp: number, label?: string) => void;
}

const XpPillContext = createContext<XpPillContextValue>({ showXp: () => {} });

export function XpPillProvider({ children }: { children: React.ReactNode }) {
  const [pill, setPill] = useState<{ xp: number; label: string; key: number } | null>(null);

  const showXp = useCallback((xp: number, label = "") => {
    setPill({ xp, label, key: Date.now() });
    setTimeout(() => setPill(null), 2500);

    import("canvas-confetti").then(({ default: confetti }) => confetti({
      particleCount: 80,
      spread: 60,
      origin: { x: 0.5, y: 0.85 },
      colors: ["#2ECC71", "#FBBF24", "#F97316", "#3B82F6", "#A855F7"],
      startVelocity: 30,
      zIndex: 9999,
    }));
  }, []);

  return (
    <XpPillContext.Provider value={{ showXp }}>
      {children}
      {pill && (
        <div
          key={pill.key}
          className="fixed bottom-8 left-1/2 z-[200] -translate-x-1/2 animate-in fade-in slide-in-from-bottom-3 duration-300 pointer-events-none"
        >
          <div className="flex items-center gap-2 rounded-full bg-orange-50 px-5 py-2.5 shadow-sm ring-1 ring-orange-200/60">
            <Fire size={15} weight="fill" className="text-orange-500" />
            <span className="text-sm font-semibold text-orange-700">+{pill.xp} XP</span>
            {pill.label && (
              <span className="text-sm text-orange-400">{pill.label}</span>
            )}
          </div>
        </div>
      )}
    </XpPillContext.Provider>
  );
}

export const useXpPill = () => useContext(XpPillContext);
