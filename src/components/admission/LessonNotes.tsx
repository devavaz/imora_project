"use client";

import { Check, NotebookPen, Trash2 } from "lucide-react";
import { useLessonNote } from "@/lib/admission/lesson-notes";

/**
 * Note pad for one admission lesson. Autosaves to localStorage (see
 * `lib/admission/lesson-notes`) — private to the device, never uploaded.
 *
 * Mount it exactly once per page — the hook holds the note in component state,
 * so a second copy behind a responsive `hidden` class would show whatever was
 * in storage when it mounted. The lesson grid instead moves this single node
 * from a sticky sidebar (lg+) to below the article (small screens).
 */
export function LessonNotes({
  packageSlug,
  lessonSlug,
  accent,
  className,
}: {
  packageSlug: string;
  lessonSlug: string;
  accent: string;
  className?: string;
}) {
  const { text, status, update, clear, maxLength } = useLessonNote(packageSlug, lessonSlug);

  return (
    <section className={className} aria-label="Sizning qaydlaringiz">
      <div className="rounded-xl border border-border bg-card p-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-foreground">
            <NotebookPen size={13} strokeWidth={2.5} style={{ color: accent }} aria-hidden />
            Qaydlaringiz
          </h2>

          {/* Reserve the row so the saved tick appearing doesn't shift the box */}
          <span className="flex h-4 items-center text-[10px] font-semibold text-muted-foreground/70">
            {status === "saving" ? (
              "Saving…"
            ) : status === "saved" ? (
              <span className="flex items-center gap-1 text-brand-primary">
                <Check size={11} strokeWidth={3} aria-hidden /> Saqlandi
              </span>
            ) : null}
          </span>
        </div>

        <textarea
          value={text}
          onChange={(e) => update(e.target.value)}
          maxLength={maxLength}
          rows={10}
          spellCheck={false}
          placeholder="Muhimini yozib boring — topgan raqamlaringiz, rasmiy sahifalar, muddatlar, mentoringizga savollar…"
          className="mt-3 w-full resize-y rounded-lg border border-border bg-background px-3 py-2.5 text-[13px] leading-relaxed text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-2"
          style={{ "--tw-ring-color": `color-mix(in oklab, ${accent} 45%, transparent)` } as React.CSSProperties}
        />

        <div className="mt-2 flex items-center justify-between gap-2">
          <p className="text-[10px] leading-snug text-muted-foreground/70">
            Faqat shu qurilmada saqlanadi.
          </p>
          {text.length > 0 && (
            <button
              type="button"
              onClick={clear}
              className="inline-flex shrink-0 items-center gap-1 rounded-md px-1.5 py-1 text-[10px] font-semibold text-muted-foreground transition-colors hover:text-coral"
            >
              <Trash2 size={11} strokeWidth={2.25} aria-hidden /> Clear
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
