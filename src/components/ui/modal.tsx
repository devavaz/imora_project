"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import { X } from "@phosphor-icons/react";
import { cn } from "@/lib/utils";

/**
 * The one dialog shell: overlay, Escape, click-outside, scroll lock, focus.
 *
 * Every one of those is a thing a hand-rolled overlay forgets exactly once —
 * the planner's task modal shipped without Escape and without a scroll lock,
 * so a phone scrolled the page behind the sheet.
 */
export function Modal({
  onClose,
  title,
  subtitle,
  icon,
  footer,
  size = "sm",
  children,
}: {
  onClose: () => void;
  title: ReactNode;
  subtitle?: ReactNode;
  icon?: ReactNode;
  footer?: ReactNode;
  size?: "sm" | "lg";
  children: ReactNode;
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  const titleId = useId();

  useEffect(() => {
    // Restore focus to whatever opened the dialog — a keyboard reader who
    // pressed "Plan setup" must land back on that button, not at page top.
    const opener = document.activeElement as HTMLElement | null;
    panelRef.current?.focus();
    const { overflow } = document.body.style;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.stopPropagation(); onClose(); }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
      opener?.focus?.();
    };
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-[200] flex items-end justify-center bg-black/40 backdrop-blur-[3px] p-0 animate-in fade-in duration-150 sm:items-center sm:p-4"
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className={cn(
          "relative flex max-h-[92vh] w-full flex-col overflow-hidden rounded-t-3xl bg-card shadow-[0_24px_70px_rgba(0,0,0,0.22)] outline-none ring-1 ring-black/[0.06]",
          "animate-in slide-in-from-bottom-4 duration-200 sm:rounded-2xl sm:zoom-in-95 sm:slide-in-from-bottom-0",
          size === "lg" ? "sm:max-w-3xl" : "sm:max-w-sm",
        )}
      >
        <header className="flex items-start justify-between gap-3 border-b border-border px-5 py-4">
          <div className="flex min-w-0 items-center gap-2.5">
            {icon}
            <div className="min-w-0">
              <h2 id={titleId} className="truncate text-sm font-bold tracking-tight text-foreground">{title}</h2>
              {subtitle && <p className="mt-0.5 truncate text-xs text-muted-foreground">{subtitle}</p>}
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Close"
            className="flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-xl text-muted transition-colors hover:bg-surface hover:text-foreground"
          >
            <X size={15} weight="bold" />
          </button>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>

        {footer && (
          <footer className="border-t border-border bg-card px-5 py-3.5">{footer}</footer>
        )}
      </div>
    </div>
  );
}
