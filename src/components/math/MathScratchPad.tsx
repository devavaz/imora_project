"use client";

import { useEffect, useRef, useState } from "react";
import { X, Trash } from "@phosphor-icons/react";

/**
 * Floating scratch pad. Persists per-question via localStorage so leaving and
 * coming back to a question keeps the work. One global slot is also kept so
 * notes on the way through carry over until the user explicitly clears them.
 */

interface MathScratchPadProps {
  open: boolean;
  onClose: () => void;
  questionId: number | null;
}

const GLOBAL_KEY = "imora-scratch-global";
const perQKey = (id: number) => `imora-scratch-q-${id}`;

export default function MathScratchPad({ open, onClose, questionId }: MathScratchPadProps) {
  const [text, setText] = useState("");
  const taRef = useRef<HTMLTextAreaElement>(null);

  // Hydrate from storage when question changes or pad opens.
  useEffect(() => {
    if (!open) return;
    try {
      const perQ = questionId !== null ? localStorage.getItem(perQKey(questionId)) : null;
      const fallback = localStorage.getItem(GLOBAL_KEY) ?? "";
      setText(perQ ?? fallback);
    } catch {
      setText("");
    }
  }, [open, questionId]);

  // Persist on every change (debounced via the next tick).
  useEffect(() => {
    if (!open) return;
    const id = setTimeout(() => {
      try {
        if (questionId !== null) localStorage.setItem(perQKey(questionId), text);
        localStorage.setItem(GLOBAL_KEY, text);
      } catch {
        /* localStorage unavailable — silently drop */
      }
    }, 150);
    return () => clearTimeout(id);
  }, [text, open, questionId]);

  // Focus the textarea each time the pad opens.
  useEffect(() => {
    if (open) taRef.current?.focus();
  }, [open]);

  if (!open) return null;

  return (
    <aside
      role="dialog"
      aria-label="Scratch pad"
      className="fixed bottom-20 right-4 z-40 flex h-[60vh] max-h-[480px] w-[320px] flex-col rounded-2xl border border-border bg-white shadow-2xl animate-[slideUp_0.18s_cubic-bezier(0.16,1,0.3,1)]"
    >
      <header className="flex items-center justify-between border-b border-border/60 px-4 py-2.5">
        <div>
          <h2 className="text-xs font-black uppercase tracking-wider">Scratch</h2>
          <p className="text-[10px] text-muted">Saved per question</p>
        </div>
        <div className="flex items-center gap-1">
          <button
            onClick={() => {
              setText("");
              try {
                if (questionId !== null) localStorage.removeItem(perQKey(questionId));
                localStorage.removeItem(GLOBAL_KEY);
              } catch {
                /* noop */
              }
              taRef.current?.focus();
            }}
            className="flex h-7 w-7 items-center justify-center rounded-lg text-muted transition-colors hover:bg-surface hover:text-red-500"
            aria-label="Clear scratch"
            title="Clear"
          >
            <Trash size={12} weight="bold" />
          </button>
          <button
            onClick={onClose}
            className="flex h-7 w-7 items-center justify-center rounded-lg text-muted transition-colors hover:bg-surface hover:text-foreground"
            aria-label="Close scratch"
          >
            <X size={12} weight="bold" />
          </button>
        </div>
      </header>

      <textarea
        ref={taRef}
        value={text}
        onChange={(e) => setText(e.target.value)}
        spellCheck={false}
        placeholder="Work it out…"
        className="flex-1 resize-none bg-white px-4 py-3 font-mono text-[13px] leading-relaxed text-foreground outline-none placeholder:text-muted/40"
      />

      <footer className="flex items-center justify-between border-t border-border/40 px-4 py-1.5 text-[10px] text-muted/70">
        <span>{text.length} chars</span>
        <span>Auto-saved</span>
      </footer>
    </aside>
  );
}
