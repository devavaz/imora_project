"use client";

import { useCallback, useState } from "react";
import { SquarePen, Trash2, X } from "lucide-react";
import { C } from "./cd-exam-shared";

export function ExamNotesPad({
  storageKey,
  open,
  onClose,
}: {
  storageKey: string;
  open: boolean;
  onClose: () => void;
}) {
  const id = `imora:exam-notes:${storageKey}`;
  // Read once at mount. The pad is closed on first paint, so the lazy
  // initialiser can touch storage without a hydration mismatch.
  const [text, setText] = useState(() => {
    if (typeof window === "undefined") return "";
    try {
      return window.localStorage.getItem(id) ?? "";
    } catch {
      return "";
    }
  });

  const write = useCallback(
    (next: string) => {
      setText(next);
      try {
        if (next) window.localStorage.setItem(id, next);
        else window.localStorage.removeItem(id);
      } catch {
        // private mode — notes stay in memory only
      }
    },
    [id],
  );

  if (!open) return null;

  return (
    <div
      className="absolute z-40 flex w-[22rem] max-w-[calc(100vw-2rem)] flex-col overflow-hidden rounded-lg bg-white shadow-[0_20px_60px_rgba(0,0,0,0.18)] animate-in fade-in slide-in-from-top-2 duration-200"
      style={{ right: 16, top: 68, border: `1px solid ${C.bannerRule}` }}
      role="dialog"
      aria-label="Notes"
    >
      <div
        className="flex items-center gap-2 px-3 py-2"
        style={{ borderBottom: "1px solid #e6e6e6" }}
      >
        <SquarePen size={16} strokeWidth={2.2} color={C.inkSoft} />
        <p className="font-bold" style={{ fontSize: 13 }}>
          Notes
        </p>
        <button
          type="button"
          onClick={() => write("")}
          disabled={!text}
          className="ml-auto inline-flex h-7 w-7 items-center justify-center rounded text-[#767676] transition-colors hover:bg-black/[0.06] hover:text-[#111] disabled:opacity-30"
          title="Clear notes"
        >
          <Trash2 size={14} strokeWidth={2.2} />
        </button>
        <button
          type="button"
          onClick={onClose}
          className="inline-flex h-7 w-7 items-center justify-center rounded text-[#767676] transition-colors hover:bg-black/[0.06] hover:text-[#111]"
          title="Close notes"
        >
          <X size={16} strokeWidth={2.2} />
        </button>
      </div>
      <textarea
        value={text}
        onChange={(e) => write(e.target.value)}
        placeholder="Jot down names, numbers, spellings…"
        spellCheck={false}
        className="h-56 w-full resize-none px-3 py-2.5 outline-none placeholder:text-[#a3a3a3]"
        style={{ fontSize: 13, lineHeight: 1.6 }}
      />
      <p
        className="px-3 py-1.5"
        style={{ fontSize: 11, color: C.inkMuted, borderTop: "1px solid #e6e6e6" }}
      >
        Saved on this device · not marked
      </p>
    </div>
  );
}

