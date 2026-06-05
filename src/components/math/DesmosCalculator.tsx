"use client";

import { useEffect, useRef, useState } from "react";
import { X, ArrowsOutCardinal, Minus } from "@phosphor-icons/react";

/**
 * Embeds the Desmos graphing calculator (same engine the College Board ships
 * inside Bluebook for the Digital SAT). Floating, draggable, collapsible.
 *
 * Loads `https://www.desmos.com/api/v1.10/calculator.js` on first open.
 */

interface DesmosCalculatorProps {
  open: boolean;
  onClose: () => void;
}

interface DesmosGlobal {
  GraphingCalculator: (el: HTMLElement, opts?: Record<string, unknown>) => { destroy: () => void };
}

declare global {
  interface Window {
    Desmos?: DesmosGlobal;
  }
}

const DESMOS_SRC = "https://www.desmos.com/api/v1.10/calculator.js?apiKey=dcb31709b452b1cf9dc26972add0fda6";

let desmosLoadPromise: Promise<void> | null = null;
function loadDesmos(): Promise<void> {
  if (typeof window === "undefined") return Promise.resolve();
  if (window.Desmos) return Promise.resolve();
  if (desmosLoadPromise) return desmosLoadPromise;
  desmosLoadPromise = new Promise((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(`script[src="${DESMOS_SRC}"]`);
    if (existing) {
      existing.addEventListener("load", () => resolve());
      existing.addEventListener("error", () => reject(new Error("desmos load failed")));
      return;
    }
    const script = document.createElement("script");
    script.src = DESMOS_SRC;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error("desmos load failed"));
    document.head.appendChild(script);
  });
  return desmosLoadPromise;
}

export default function DesmosCalculator({ open, onClose }: DesmosCalculatorProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const calcRef = useRef<{ destroy: () => void } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [collapsed, setCollapsed] = useState(false);

  // Drag state — top-left position of the floating window.
  const [pos, setPos] = useState<{ x: number; y: number }>({ x: -1, y: -1 });
  const dragRef = useRef<{ dx: number; dy: number } | null>(null);

  // Mount Desmos when first opened.
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    loadDesmos()
      .then(() => {
        if (cancelled) return;
        if (!containerRef.current || !window.Desmos) {
          setError("Desmos failed to initialize");
          return;
        }
        if (!calcRef.current) {
          calcRef.current = window.Desmos.GraphingCalculator(containerRef.current, {
            keypad: true,
            graphpaper: true,
            expressions: true,
            settingsMenu: true,
            zoomButtons: true,
            border: false,
            // SAT-aligned look
            backgroundColor: "#ffffff",
          });
        }
        setLoading(false);
      })
      .catch((e: Error) => {
        if (!cancelled) setError(e.message);
      });
    return () => {
      cancelled = true;
    };
  }, [open]);

  // Tear down on full unmount.
  useEffect(() => {
    return () => {
      calcRef.current?.destroy();
      calcRef.current = null;
    };
  }, []);

  // Default position: bottom-right of viewport when first opened.
  useEffect(() => {
    if (!open || pos.x !== -1) return;
    const w = 480;
    const h = 420;
    const x = Math.max(16, window.innerWidth - w - 24);
    const y = Math.max(16, window.innerHeight - h - 96);
    setPos({ x, y });
  }, [open, pos.x]);

  // Drag handlers
  function onPointerDownHeader(e: React.PointerEvent) {
    if ((e.target as HTMLElement).closest("button")) return;
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    dragRef.current = { dx: e.clientX - pos.x, dy: e.clientY - pos.y };
  }
  function onPointerMoveHeader(e: React.PointerEvent) {
    if (!dragRef.current) return;
    const x = e.clientX - dragRef.current.dx;
    const y = e.clientY - dragRef.current.dy;
    const maxX = window.innerWidth - 200;
    const maxY = window.innerHeight - 60;
    setPos({
      x: Math.max(0, Math.min(x, maxX)),
      y: Math.max(0, Math.min(y, maxY)),
    });
  }
  function onPointerUpHeader(e: React.PointerEvent) {
    dragRef.current = null;
    (e.target as HTMLElement).releasePointerCapture(e.pointerId);
  }

  if (!open) return null;

  const w = 480;
  const h = collapsed ? 44 : 420;

  return (
    <div
      role="dialog"
      aria-label="Graphing calculator"
      className="fixed z-50 overflow-hidden rounded-2xl border border-border bg-white shadow-2xl"
      style={{
        left: pos.x === -1 ? "auto" : pos.x,
        top: pos.y === -1 ? "auto" : pos.y,
        right: pos.x === -1 ? 24 : "auto",
        bottom: pos.y === -1 ? 96 : "auto",
        width: w,
        height: h,
        transition: "height 0.18s cubic-bezier(0.16,1,0.3,1)",
      }}
    >
      {/* Drag handle / header */}
      <header
        onPointerDown={onPointerDownHeader}
        onPointerMove={onPointerMoveHeader}
        onPointerUp={onPointerUpHeader}
        className="flex h-11 cursor-grab items-center justify-between border-b border-border/60 bg-surface/60 px-3 active:cursor-grabbing"
      >
        <div className="flex items-center gap-2">
          <ArrowsOutCardinal size={12} weight="bold" className="text-muted/60" />
          <span className="text-[11px] font-black uppercase tracking-wider text-foreground">
            Graphing Calculator
          </span>
          <span className="font-mono text-[10px] uppercase tracking-wider text-muted/60">Desmos</span>
        </div>
        <div className="flex items-center gap-1">
          <button
            onClick={() => setCollapsed((c) => !c)}
            className="flex h-7 w-7 items-center justify-center rounded-lg text-muted transition-colors hover:bg-white hover:text-foreground"
            aria-label={collapsed ? "Expand calculator" : "Collapse calculator"}
            title={collapsed ? "Expand" : "Collapse"}
          >
            <Minus size={12} weight="bold" />
          </button>
          <button
            onClick={onClose}
            className="flex h-7 w-7 items-center justify-center rounded-lg text-muted transition-colors hover:bg-white hover:text-foreground"
            aria-label="Close calculator"
          >
            <X size={12} weight="bold" />
          </button>
        </div>
      </header>

      {/* Body */}
      <div className="relative h-[calc(100%-44px)] w-full">
        {loading && !error && (
          <div className="absolute inset-0 flex items-center justify-center bg-white">
            <div className="flex flex-col items-center gap-2">
              <div className="h-6 w-6 animate-spin rounded-full border-[3px] border-primary border-t-transparent" />
              <p className="text-[11px] font-bold text-muted">Loading calculator…</p>
            </div>
          </div>
        )}
        {error && (
          <div className="absolute inset-0 flex items-center justify-center px-4 text-center">
            <div>
              <p className="text-sm font-bold text-red-500">Couldn&apos;t load Desmos</p>
              <p className="mt-1 text-[11px] text-muted">{error}. Check your network and retry.</p>
            </div>
          </div>
        )}
        <div
          ref={containerRef}
          className="h-full w-full"
          style={{ visibility: loading || error ? "hidden" : "visible" }}
        />
      </div>
    </div>
  );
}
