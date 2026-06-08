"use client";

import { createContext, useContext, useCallback } from "react";
import { toast } from "@/lib/toast";

interface XpPillContextValue {
  showXp: (xp: number, label?: string) => void;
}

const XpPillContext = createContext<XpPillContextValue>({ showXp: () => {} });

// Thin compatibility wrapper — the XP pill is now the unified toast (toast.xp),
// rendered by <ToastHub /> in the root layout.
export function XpPillProvider({ children }: { children: React.ReactNode }) {
  const showXp = useCallback((xp: number, label = "") => toast.xp(xp, label), []);
  return <XpPillContext.Provider value={{ showXp }}>{children}</XpPillContext.Provider>;
}

export const useXpPill = () => useContext(XpPillContext);
