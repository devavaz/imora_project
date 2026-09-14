"use client";

import { useEffect, useState } from "react";
import { CheckCircle, XCircle, Info, Warning, Star, type Icon } from "@phosphor-icons/react";

// Unified toast: one pill style app-wide, design adapts to message type.
// API-compatible with the bits of sonner we used (success/error/info/warning +
// callable, optional { description, duration }), plus `xp` for the XP pill.

export type ToastType = "success" | "error" | "info" | "warning" | "message" | "xp";

export interface ToastOptions {
  description?: string;
  duration?: number;
  id?: string;
}

export interface ToastItem {
  id: number;
  type: ToastType;
  message?: string;
  description?: string;
  duration?: number;
  xp?: number;
}

let counter = 0;
const listeners = new Set<(t: ToastItem) => void>();

function emit(t: Omit<ToastItem, "id">) {
  const item: ToastItem = { ...t, id: ++counter };
  listeners.forEach((l) => l(item));
  if (t.type === "xp" && typeof window !== "undefined") {
    import("@/lib/sound").then((s) => s.playReward()).catch(() => {});
    import("canvas-confetti")
      .then(({ default: confetti }) =>
        confetti({
          particleCount: 80,
          spread: 60,
          origin: { x: 0.5, y: 0.85 },
          colors: ["#6DB802", "#FBBF24", "#F97316", "#3B82F6", "#A855F7"],
          startVelocity: 30,
          zIndex: 9999,
        }),
      )
      .catch(() => {});
  }
}

function make(type: ToastType) {
  return (message: string, o?: ToastOptions) =>
    emit({ type, message, description: o?.description, duration: o?.duration });
}

type ToastFn = ((message: string, o?: ToastOptions) => void) & {
  success: (m: string, o?: ToastOptions) => void;
  error: (m: string, o?: ToastOptions) => void;
  info: (m: string, o?: ToastOptions) => void;
  warning: (m: string, o?: ToastOptions) => void;
  message: (m: string, o?: ToastOptions) => void;
  xp: (xp: number, label?: string) => void;
};

export const toast: ToastFn = Object.assign(make("message"), {
  success: make("success"),
  error: make("error"),
  info: make("info"),
  warning: make("warning"),
  message: make("message"),
  xp: (xp: number, label = "") => emit({ type: "xp", xp, message: label }),
});

const STYLE: Record<ToastType, { icon: Icon; pill: string; tint: string }> = {
  success: { icon: CheckCircle, pill: "bg-emerald-50 ring-emerald-200/70 text-emerald-700", tint: "text-emerald-500" },
  error: { icon: XCircle, pill: "bg-red-50 ring-red-200/70 text-red-700", tint: "text-red-500" },
  info: { icon: Info, pill: "bg-blue-50 ring-blue-200/70 text-blue-700", tint: "text-blue-500" },
  warning: { icon: Warning, pill: "bg-amber-50 ring-amber-200/70 text-amber-700", tint: "text-amber-500" },
  message: { icon: Info, pill: "bg-white ring-border text-foreground", tint: "text-muted-foreground" },
  // XP is the amber star everywhere it is shown — the flame belongs to the
  // streak, and an XP toast wearing one read as a streak notice.
  xp: { icon: Star, pill: "bg-amber-50 ring-amber-200/60 text-amber-700", tint: "text-amber-500" },
};

export function ToastHub() {
  const [items, setItems] = useState<ToastItem[]>([]);

  useEffect(() => {
    const onToast = (t: ToastItem) => {
      setItems((prev) => [...prev, t].slice(-4));
      const ttl = t.duration ?? (t.type === "xp" ? 2600 : 3400);
      setTimeout(() => setItems((prev) => prev.filter((x) => x.id !== t.id)), ttl);
    };
    listeners.add(onToast);
    return () => {
      listeners.delete(onToast);
    };
  }, []);

  return (
    <div className="pointer-events-none fixed bottom-8 left-1/2 z-[200] flex w-max max-w-[90vw] -translate-x-1/2 flex-col items-center gap-2">
      {items.map((t) => {
        const s = STYLE[t.type];
        const Ic = s.icon;
        const hasDesc = Boolean(t.description);
        return (
          <div
            key={t.id}
            className={`shadow-sm ring-1 duration-300 animate-in fade-in slide-in-from-bottom-3 ${s.pill} ${
              hasDesc ? "rounded-2xl px-4 py-3" : "rounded-full px-5 py-2.5"
            }`}
          >
            <div className="flex items-center gap-2">
              <Ic size={15} weight="fill" className={`shrink-0 ${s.tint}`} />
              {t.type === "xp" ? (
                <span className="text-sm font-semibold">
                  +{t.xp} XP{t.message ? <span className="ml-1.5 font-normal opacity-70">{t.message}</span> : null}
                </span>
              ) : (
                <span className="text-sm font-semibold">{t.message}</span>
              )}
            </div>
            {hasDesc && <p className="mt-0.5 pl-[23px] text-xs opacity-70">{t.description}</p>}
          </div>
        );
      })}
    </div>
  );
}
