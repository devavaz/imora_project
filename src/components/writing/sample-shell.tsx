"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { X } from "@phosphor-icons/react";

/**
 * The reading frame for a marked sample — the `article` half of
 * `LessonChrome`, with the parts a lesson needs and a sample does not left
 * out.
 *
 * It is a separate component rather than a call into `LessonChrome` because
 * of what that component's header is *for*: a close button, two step arrows
 * and a pill per lesson in the course. A sample is not a step in anything, so
 * all three would render as furniture with nothing behind them — two dim
 * arrows that go nowhere and an empty progress row. What is left of the
 * pattern is exactly what a sample uses, and it is used identically:
 * `rail-escape w-screen` to cancel the body's sidebar gutter, a 56px sticky
 * header carrying the way out, and one 720px column under it.
 *
 * **No sidebar.** The page drops `<Navbar />` and escapes the gutter, so the
 * essay is the only thing on the screen. The close button is the way back —
 * the same contract the lesson and exam shells make.
 *
 * **The app's own surface.** `bg-background` / `text-foreground` / `border`,
 * the same tokens the lesson shell paints with, so the sample changes its
 * frame without changing its palette — and it follows the reader's theme
 * rather than pinning one look. It was briefly the Examination Hall stock
 * (`paper`/`ink`/`rule`): warm and handsome, and wrong twice over — a second
 * palette to keep in step, and no dark mode at all, since an exam paper does
 * not have one.
 */
export function SampleShell({
  closeHref,
  closeLabel,
  headerRight,
  children,
}: {
  /** Where the close button goes — the drill this sample belongs to. */
  closeHref: string;
  /** Named in the header so the way out says where it leads. */
  closeLabel: string;
  /** The one control this screen has, kept in the chrome rather than the page. */
  headerRight?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="min-h-screen w-screen rail-escape bg-background text-foreground">
      <header className="sticky top-0 z-50 flex h-14 items-center gap-3 border-b border-border bg-background/95 px-4 backdrop-blur-sm">
        <Link
          href={closeHref}
          aria-label={`Close — back to ${closeLabel}`}
          className="flex h-9 w-9 flex-none items-center justify-center rounded-lg text-foreground transition-colors hover:bg-secondary"
        >
          <X size={19} />
        </Link>

        <p className="min-w-0 flex-1 truncate text-xs font-semibold text-muted">
          {closeLabel}
        </p>

        {headerRight}
      </header>

      <main className="mx-auto max-w-[720px] px-6 pb-28 pt-10 max-md:px-4 max-md:pt-7">
        {children}
      </main>
    </div>
  );
}
