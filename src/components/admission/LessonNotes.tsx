"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Check, CloudOff, Copy, NotebookPen, Trash2 } from "lucide-react";
import { useLessonNote } from "@/lib/admission/lesson-notes";

/**
 * Note pad for one admission lesson. Autosaves to localStorage and, for a
 * signed-in reader, to their account (see `lib/admission/lesson-notes`).
 *
 * It is the *second* thing in this pane now, not the only one. A blank box was
 * the wrong ask to lead with: the lesson already lists what to do, and
 * `LessonSteps` now sits above this with those items in it. What is left for
 * the pad is what a checklist cannot hold — the fee you were quoted, the
 * officer you spoke to, the question for your mentor.
 *
 * Mount it exactly once per page — the hook holds the note in component state,
 * so a second copy behind a responsive `hidden` class would show whatever was
 * in storage when it mounted. `LessonChrome` moves this single node between the
 * split layout's right pane and the mobile "Qaydlar" tab.
 *
 * Three things the first version got wrong, each of which a reader meets:
 *
 *  - **It was a small box in a tall pane.** `rows={10}` inside a full-height
 *    scrolling column left most of the pane empty while the writing area stayed
 *    the size of a comment field. The pad now grows with the viewport.
 *  - **It was half in English.** "Saving…" above "Saqlandi", "Clear" beside
 *    "Faqat shu qurilmada saqlanadi". Admission is written in Uzbek; the chrome
 *    around it has to be too.
 *  - **Clear was one tap from losing everything.** These notes exist on exactly
 *    one device and nowhere else, so an accidental tap is unrecoverable. It
 *    asks now, and there is a copy button so the writing can leave the device
 *    at all.
 */

/** How long "Aniqmi?" and "Nusxalandi" stay up before reverting. */
const REVERT_MS = 4_000;

/** The counter is noise until the cap is actually in view. */
const COUNTER_AT = 0.8;
const COUNTER_WARN_AT = 0.95;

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
  const { text, status, update, clear, maxLength, signedIn } = useLessonNote(
    packageSlug,
    lessonSlug,
  );
  const [confirming, setConfirming] = useState(false);
  const [copied, setCopied] = useState(false);
  const timers = useRef<Array<ReturnType<typeof setTimeout>>>([]);

  const later = useCallback((fn: () => void) => {
    const id = setTimeout(fn, REVERT_MS);
    timers.current.push(id);
  }, []);

  useEffect(() => {
    const running = timers.current;
    return () => running.forEach(clearTimeout);
  }, []);

  // Moving to a sibling lesson swaps the note under us, and an armed "Aniqmi?"
  // would then be pointed at text the reader has not seen. Adjusted during
  // render rather than in an effect: React re-runs the component immediately
  // and commits once, where an effect would paint the stale confirm state
  // first. This is the documented shape for resetting state on a prop change,
  // and the route changes params without remounting, so a `key` cannot do it.
  const lessonId = `${packageSlug}/${lessonSlug}`;
  const [seenLesson, setSeenLesson] = useState(lessonId);
  if (seenLesson !== lessonId) {
    setSeenLesson(lessonId);
    setConfirming(false);
    setCopied(false);
  }

  const onCopy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      later(() => setCopied(false));
    } catch {
      /* insecure context or denied — the note is still on screen to select */
    }
  };

  const onClear = () => {
    if (!confirming) {
      setConfirming(true);
      later(() => setConfirming(false));
      return;
    }
    clear();
    setConfirming(false);
  };

  const used = text.length;
  const ratio = used / maxLength;
  const showCounter = ratio >= COUNTER_AT;
  const nearCap = ratio >= COUNTER_WARN_AT;
  const hasText = used > 0;

  return (
    <section className={className} aria-label="Sizning qaydlaringiz">
      <div className="flex flex-col rounded-2xl border border-border bg-card">
        <header className="flex items-center justify-between gap-2 border-b border-border/60 px-4 py-3">
          <h2 className="flex items-center gap-2 text-[13px] font-black tracking-tight text-foreground">
            <span
              className="flex size-6 shrink-0 items-center justify-center rounded-lg"
              style={{ backgroundColor: `color-mix(in oklab, ${accent} 14%, transparent)` }}
            >
              <NotebookPen size={13} strokeWidth={2.5} style={{ color: accent }} aria-hidden />
            </span>
            Qaydlaringiz
          </h2>

          {/* The row keeps its height either way, so the tick arriving cannot
              nudge the textarea down mid-sentence. */}
          <span
            role="status"
            aria-live="polite"
            className="flex h-5 items-center text-[11px] font-semibold text-muted-foreground/70"
          >
            {status === "saving" ? (
              "Saqlanmoqda…"
            ) : status === "saved" ? (
              <span className="flex items-center gap-1 text-brand-primary">
                <Check size={12} strokeWidth={3} aria-hidden /> Saqlandi
              </span>
            ) : status === "local" ? (
              /* Deliberately not a tick. The account has not got this text, so
                 claiming "saved" would promise the one thing that fails —
                 losing the note with the browser. */
              <span className="flex items-center gap-1" title="Hisobingizga hali yuborilmadi">
                <CloudOff size={12} strokeWidth={2.5} aria-hidden /> Qurilmada
              </span>
            ) : null}
          </span>
        </header>

        <div className="p-3">
          <textarea
            value={text}
            onChange={(e) => update(e.target.value)}
            maxLength={maxLength}
            spellCheck={false}
            placeholder="Muhimini shu yerga yozib boring…"
            /* Height comes from the viewport, not a row count: this sits in a
               full-height pane on desktop and a tab on a phone, and a fixed ten
               rows was wrong in both. Smaller than it was, because the pane is
               now shared with the lesson's steps and the pad is the second
               thing in it. */
            className="min-h-[clamp(9rem,26vh,22rem)] w-full resize-y rounded-xl border border-border bg-background px-3.5 py-3 text-sm leading-relaxed text-foreground transition-shadow placeholder:text-muted-foreground/50 focus:outline-none focus:ring-2"
            style={
              { "--tw-ring-color": `color-mix(in oklab, ${accent} 45%, transparent)` } as React.CSSProperties
            }
          />

          {/* The prompt that used to be a four-line placeholder — which vanished
              on the first keystroke, exactly when a reader might want it. */}
          {!hasText && (
            <p className="mt-2 px-0.5 text-[11.5px] leading-relaxed text-muted-foreground/70">
              Topgan raqamlaringiz, rasmiy sahifalar, muddatlar, mentoringizga savollar.
            </p>
          )}
        </div>

        <footer className="flex items-center justify-between gap-2 border-t border-border/60 px-4 py-2.5">
          <p className="flex min-w-0 items-center gap-2 text-[11px] leading-snug text-muted-foreground/70">
            <span className="truncate">
              {signedIn ? "Hisobingizga saqlanadi." : "Faqat shu qurilmada saqlanadi."}
            </span>
            {showCounter && (
              <span
                className={`shrink-0 tabular-nums font-semibold ${
                  nearCap ? "text-coral" : "text-muted-foreground"
                }`}
              >
                {used.toLocaleString("uz-UZ")} / {maxLength.toLocaleString("uz-UZ")}
              </span>
            )}
          </p>

          {hasText && (
            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                onClick={onCopy}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-[11px] font-semibold text-muted-foreground transition-colors hover:bg-surface hover:text-foreground"
              >
                {copied ? (
                  <>
                    <Check size={12} strokeWidth={2.75} aria-hidden /> Nusxalandi
                  </>
                ) : (
                  <>
                    <Copy size={12} strokeWidth={2.25} aria-hidden /> Nusxalash
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={onClear}
                aria-label={confirming ? "Qaydlarni o’chirishni tasdiqlang" : "Qaydlarni o’chirish"}
                className={`inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-[11px] font-semibold transition-colors ${
                  confirming
                    ? "bg-coral/10 text-coral"
                    : "text-muted-foreground hover:bg-surface hover:text-coral"
                }`}
              >
                <Trash2 size={12} strokeWidth={2.25} aria-hidden />
                {confirming ? "Aniqmi?" : "Tozalash"}
              </button>
            </div>
          )}
        </footer>
      </div>
    </section>
  );
}
