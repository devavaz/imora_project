"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  BookmarkSimple,
  Check,
  Highlighter,
  ListChecks,
  TextAa,
  Trash,
  X,
} from "@phosphor-icons/react";
import { cn } from "@/lib/utils";
import type { ArticleBody } from "../bodies";
import { findArticleQuestions } from "../questions";
import type { ArticleCardItem } from "../types";
import { ArticlePracticePanel } from "../article-practice-panel";

/**
 * Article reader — an editorial reading view, not an exam screen.
 *
 * The exam shells (CdExamShell) deliberately reproduce test-day chrome; this
 * is the opposite surface. A learner reads the piece the way they would read
 * the magazine, with two study tools available inline, and only meets the
 * question set once they reach the end.
 *
 * Text model: every paragraph is tokenised into word spans keyed `p:w`, so a
 * highlight is just a set of those keys. That makes highlights trivial to
 * persist, to restore, and to hand to the question set later — no DOM ranges
 * to serialise.
 */

/** Word plus the whitespace that follows it, so highlight runs join up. */
function tokenize(paragraph: string): string[] {
  return paragraph.match(/\S+\s*/g) ?? [];
}

/** Bare word for lookups — strips punctuation and the trailing space. */
function normalize(token: string): string {
  return token.trim().replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "").toLowerCase();
}

/**
 * Contiguous runs of highlighted words. A learner thinks in passages marked,
 * not in words shaded, so this is the number worth showing back to them.
 */
function countPassages(keys: Set<string>): number {
  const byParagraph = new Map<string, number[]>();
  for (const key of keys) {
    const [p, w] = key.split(":");
    const list = byParagraph.get(p) ?? [];
    list.push(Number(w));
    byParagraph.set(p, list);
  }
  let runs = 0;
  for (const list of byParagraph.values()) {
    list.sort((a, b) => a - b);
    runs += list.filter((w, i) => i === 0 || w !== list[i - 1] + 1).length;
  }
  return runs;
}

/**
 * Stub glossary so the word popover demonstrates something real. The shipping
 * version reads from the dictionary service that backs the vocabulary decks.
 */
const DEMO_GLOSSARY: Record<string, string> = {
  aquifer: "an underground layer of rock or gravel that holds water",
  basin: "the whole area of land drained by one river and its tributaries",
  delta: "the fan of land and channels where a river meets the sea",
  snowmelt: "water produced when snow thaws in spring",
  withdrawals: "the amounts of water taken out of a river or aquifer",
  irrigated: "supplied with water artificially, for growing crops",
  reservoir: "a lake, usually artificial, where water is stored",
  evaporation: "the process by which liquid water becomes vapour",
  allocation: "an official share of something, decided in advance",
  entitlement: "a legal right to a fixed amount of something",
  dormant: "inactive for a time, but still capable of reviving",
  germinated: "began to grow from a seed",
  compact: "a formal agreement between states or parties",
  hydrologists: "scientists who study the movement of water",
};

type Selection = {
  /** Word keys covered, in document order. */
  keys: string[];
  /** Text the learner actually selected. */
  text: string;
  /** Viewport position to anchor the menu to. */
  x: number;
  y: number;
  /** Single word — show the definition line. */
  single: boolean;
  /** Already highlighted — offer removal instead. */
  highlighted: boolean;
};

/**
 * Reading sizes. Leading is bundled with each size and listed *after* it:
 * tailwind-merge treats an arbitrary `text-[18px]` as conflicting with
 * `leading-*` and silently drops a `leading-…` that appears earlier in the
 * same cn() call.
 */
const TEXT_SIZES = [
  {
    label: "S",
    body: "text-[16px] leading-[1.7]",
    cap: "first-letter:text-[50px] first-letter:leading-[0.82]",
  },
  {
    label: "M",
    body: "text-[18px] leading-[1.72]",
    cap: "first-letter:text-[56px] first-letter:leading-[0.82]",
  },
  {
    label: "L",
    body: "text-[20px] leading-[1.75]",
    cap: "first-letter:text-[62px] first-letter:leading-[0.82]",
  },
] as const;

export interface ArticleReaderProps {
  article: ArticleCardItem;
  body: ArticleBody;
}

export function ArticleReader({ article, body }: ArticleReaderProps) {
  const hue = article.source.hue;
  const ruleHue = article.source.rule ?? hue;
  const questionSet = findArticleQuestions(article.id);

  const proseRef = useRef<HTMLDivElement>(null);
  const articleColumnRef = useRef<HTMLDivElement>(null);
  const questionsRef = useRef<HTMLDivElement>(null);
  const [highlights, setHighlights] = useState<Set<string>>(new Set());
  const [saved, setSaved] = useState<string[]>([]);
  const [sel, setSel] = useState<Selection | null>(null);
  const [sizeIdx, setSizeIdx] = useState(1);
  const [progress, setProgress] = useState(0);
  const [practiceOpen, setPracticeOpen] = useState(false);
  const [answers, setAnswers] = useState<Record<string, string>>({});

  const size = TEXT_SIZES[sizeIdx];

  const startPractice = useCallback(() => {
    setPracticeOpen(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
    window.setTimeout(() => {
      questionsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 320);
  }, []);

  const closePractice = useCallback(() => {
    setPracticeOpen(false);
  }, []);

  const onAnswer = useCallback((id: string, value: string) => {
    setAnswers((prev) => ({ ...prev, [id]: value }));
  }, []);

  /* ── Reading progress ── */
  useEffect(() => {
    const onScroll = () => {
      const el = proseRef.current;
      if (!el) return;
      const scrollRoot = practiceOpen ? articleColumnRef.current : null;
      const scrollTop = scrollRoot?.scrollTop ?? window.scrollY;
      const viewport = scrollRoot?.clientHeight ?? window.innerHeight;
      const start = scrollRoot ? el.offsetTop : el.offsetTop;
      const span = el.offsetHeight - viewport * 0.7;
      const p = span <= 0 ? 1 : (scrollTop - start + viewport * 0.5) / span;
      setProgress(Math.min(1, Math.max(0, p)));
    };
    onScroll();
    const scrollRoot = practiceOpen ? articleColumnRef.current : null;
    scrollRoot?.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      scrollRoot?.removeEventListener("scroll", onScroll);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [practiceOpen]);

  /** All word spans in document order — the index space highlights live in. */
  const wordSpans = useCallback(
    () => Array.from(proseRef.current?.querySelectorAll<HTMLElement>("[data-k]") ?? []),
    [],
  );

  /* ── Drag to select a phrase ── */
  const onMouseUp = useCallback(() => {
    const s = window.getSelection();
    if (!s || s.isCollapsed || !s.rangeCount) return;

    const range = s.getRangeAt(0);
    const spans = wordSpans().filter((el) => range.intersectsNode(el));
    if (!spans.length) return;

    const rect = range.getBoundingClientRect();
    const keys = spans.map((el) => el.dataset.k!).filter(Boolean);

    setSel({
      keys,
      text: s.toString().trim(),
      x: rect.left + rect.width / 2,
      y: rect.top,
      single: keys.length === 1,
      highlighted: keys.every((k) => highlights.has(k)),
    });
  }, [highlights, wordSpans]);

  /* ── Tap a single word ── */
  const onWordClick = useCallback(
    (event: React.MouseEvent<HTMLSpanElement>, key: string, token: string) => {
      // A click that ends a drag is handled by onMouseUp instead.
      const s = window.getSelection();
      if (s && !s.isCollapsed) return;

      event.stopPropagation();
      const rect = event.currentTarget.getBoundingClientRect();
      setSel({
        keys: [key],
        text: normalize(token),
        x: rect.left + rect.width / 2,
        y: rect.top,
        single: true,
        highlighted: highlights.has(key),
      });
    },
    [highlights],
  );

  /* ── Dismiss ── */
  useEffect(() => {
    if (!sel) return;
    const close = (e: Event) => {
      if ((e.target as HTMLElement)?.closest?.("[data-menu]")) return;
      setSel(null);
    };
    document.addEventListener("mousedown", close);
    window.addEventListener("scroll", close, { passive: true });
    return () => {
      document.removeEventListener("mousedown", close);
      window.removeEventListener("scroll", close);
    };
  }, [sel]);

  const applyHighlight = () => {
    if (!sel) return;
    setHighlights((prev) => {
      const next = new Set(prev);
      if (sel.highlighted) sel.keys.forEach((k) => next.delete(k));
      else sel.keys.forEach((k) => next.add(k));
      return next;
    });
    window.getSelection()?.removeAllRanges();
    setSel(null);
  };

  const saveWord = () => {
    if (!sel) return;
    const word = normalize(sel.text);
    if (word && !saved.includes(word)) setSaved((prev) => [...prev, word]);
    window.getSelection()?.removeAllRanges();
    setSel(null);
  };

  // The text inflects; the glossary doesn't. Fall back through the common
  // English plural endings before giving up.
  const lookup = (word: string) =>
    DEMO_GLOSSARY[word] ??
    DEMO_GLOSSARY[word.replace(/ies$/, "y")] ??
    DEMO_GLOSSARY[word.replace(/es$/, "")] ??
    DEMO_GLOSSARY[word.replace(/s$/, "")];

  const definition = sel?.single ? lookup(normalize(sel.text)) : undefined;
  const highlightCount = highlights.size;
  const passageCount = countPassages(highlights);

  return (
    // Ground and full-bleed escape match LessonShell: the reader is an
    // immersive surface with its own top bar, so it clears the sidebar gutter
    // the same way the lesson player does.
    <div className="min-h-screen w-screen bg-background min-[901px]:-ml-[180px]">
      {/* Reading progress */}
      <div
        aria-hidden
        className="fixed inset-x-0 top-0 z-40 h-[3px] origin-left transition-transform duration-150"
        style={{ backgroundColor: ruleHue, transform: `scaleX(${progress})` }}
      />

      {/* ── Study bar ── */}
      <div className="sticky top-0 z-30 border-b border-border/50 bg-background/90 backdrop-blur-sm">
        <div className="mx-auto flex h-12 max-w-[860px] items-center gap-3 px-5">
          <Link
            href="/articles"
            className="flex items-center gap-1.5 text-[12px] font-semibold text-muted transition-colors hover:text-foreground"
          >
            <ArrowLeft size={13} weight="bold" />
            Articles
          </Link>

          <span className="ml-auto flex items-center gap-3">
            {practiceOpen && (
              <span
                className="hidden items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.08em] sm:inline-flex"
                style={{ backgroundColor: `color-mix(in oklab, ${hue} 12%, transparent)`, color: hue }}
              >
                <ListChecks size={12} weight="bold" />
                Practice open
              </span>
            )}

            {practiceOpen && (
              <button
                type="button"
                onClick={closePractice}
                className="flex items-center gap-1 rounded-lg border border-border px-2 py-1 text-[10px] font-semibold text-muted transition-colors hover:bg-surface hover:text-foreground"
              >
                <X size={11} weight="bold" />
                Close
              </button>
            )}

            <span className="hidden items-center gap-1.5 text-[11px] tabular-nums text-muted sm:flex">
              <Highlighter size={13} weight="duotone" style={{ color: hue }} />
              {passageCount}
              <i aria-hidden className="not-italic text-muted/40">·</i>
              <BookmarkSimple size={13} weight="duotone" style={{ color: hue }} />
              {saved.length}
            </span>

            {highlightCount > 0 && (
              <button
                type="button"
                onClick={() => setHighlights(new Set())}
                className="flex items-center gap-1 rounded-lg border border-border px-1.5 py-1 text-[10px] font-semibold text-muted transition-colors hover:bg-surface hover:text-foreground"
              >
                <Trash size={11} weight="bold" />
                Clear
              </button>
            )}

            <div className="flex items-center gap-0.5 rounded-lg border border-border p-0.5">
              <TextAa size={13} weight="duotone" className="mx-1 text-muted" />
              {TEXT_SIZES.map((t, i) => (
                <button
                  key={t.label}
                  type="button"
                  onClick={() => setSizeIdx(i)}
                  aria-pressed={i === sizeIdx}
                  className={cn(
                    "h-5 w-5 rounded-md text-[10px] font-bold transition-colors",
                    i === sizeIdx
                      ? "bg-foreground text-background"
                      : "text-muted hover:text-foreground",
                  )}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </span>
        </div>
      </div>

      <div
        className={cn(
          "mx-auto transition-[max-width] duration-500 ease-out",
          practiceOpen ? "max-w-none lg:grid lg:grid-cols-2 lg:gap-0" : "max-w-[860px]",
        )}
      >
        <div
          ref={articleColumnRef}
          className={cn(
            "min-w-0 px-5 pb-28 pt-10 transition-all duration-500 ease-out",
            practiceOpen && "lg:sticky lg:top-12 lg:max-h-[calc(100vh-3rem)] lg:overflow-y-auto lg:border-r lg:border-border/60 lg:pb-16",
          )}
        >
          <article className={cn(!practiceOpen && "mx-auto max-w-[860px]")}>
        {/* ── Masthead ── */}
        <header className="mx-auto max-w-[680px]">
          <div className="text-center">
            <h2
              className="font-display text-[13px] font-bold uppercase tracking-[0.16em]"
              style={{ color: hue }}
            >
              {article.source.name}
            </h2>
            <span aria-hidden className="mt-2 block h-px bg-foreground/15" />
            <span aria-hidden className="mt-[3px] block h-px bg-border" />
          </div>

          <p
            className="mt-5 text-[11px] font-bold uppercase tracking-[0.14em]"
            style={{ color: hue }}
          >
            {article.section}
          </p>

          <h1 className="mt-2 font-display text-[34px] font-bold leading-[1.1] tracking-[-0.02em] text-balance text-foreground sm:text-[42px]">
            {article.title}
          </h1>

          <p className="mt-4 font-reading text-[18px] leading-[1.5] text-foreground/75">
            {article.standfirst}
          </p>

          <div className="mt-6 flex flex-wrap items-center gap-x-2 gap-y-1 border-y border-border py-2.5 text-[11px] uppercase tracking-[0.08em] text-muted">
            <span className="tabular-nums">{article.date}</span>
            <i aria-hidden className="not-italic text-muted/40">·</i>
            <span className="tabular-nums">{article.words.toLocaleString()} words</span>
            <i aria-hidden className="not-italic text-muted/40">·</i>
            <span className="tabular-nums">{article.minutes} min</span>
            <i aria-hidden className="not-italic text-muted/40">·</i>
            <span className="font-bold" style={{ color: hue }}>
              Band {article.band}
            </span>
            {article.isFree && (
              <span className="ml-auto rounded-[2px] bg-brand-surface px-1.5 py-[2px] text-[10px] font-bold tracking-[0.06em] text-brand-wine">
                Free
              </span>
            )}
          </div>

          <p className="mt-2.5 flex items-center gap-1.5 text-[11px] text-muted">
            <Highlighter size={13} weight="duotone" style={{ color: hue }} />
            Select any phrase to highlight it, or tap a single word to save it.
          </p>
        </header>

        {/* ── Body ── */}
        <div
          ref={proseRef}
          onMouseUp={onMouseUp}
          className={cn(
            "mx-auto mt-9 max-w-[680px] font-reading text-foreground",
            size.body,
          )}
        >
          {body.paragraphs.map((paragraph, pi) => (
            <div key={pi}>
              {body.subheads?.[pi] && (
                <h3
                  className="mb-3 mt-9 font-display text-[13px] font-bold uppercase tracking-[0.13em]"
                  style={{ color: hue }}
                >
                  {body.subheads[pi]}
                </h3>
              )}
              <p
                className={cn(
                  pi > 0 && "mt-5",
                  pi === 0 &&
                    // Drop cap, three lines deep, in the publication's hue.
                    cn(
                      "first-letter:float-left first-letter:mr-2 first-letter:mt-1 first-letter:font-display first-letter:font-bold first-letter:[color:var(--dropcap)]",
                      size.cap,
                    ),
                )}
                style={pi === 0 ? ({ "--dropcap": hue } as React.CSSProperties) : undefined}
              >
                {tokenize(paragraph).map((token, wi) => {
                  const key = `${pi}:${wi}`;
                  const on = highlights.has(key);
                  return (
                    <span
                      key={key}
                      data-k={key}
                      onClick={(e) => onWordClick(e, key, token)}
                      className={cn(
                        "cursor-text transition-colors duration-150",
                        on && "rounded-[1px]",
                      )}
                      style={
                        on
                          ? { backgroundColor: `color-mix(in oklab, ${hue} 22%, transparent)` }
                          : undefined
                      }
                    >
                      {token}
                    </span>
                  );
                })}
              </p>
            </div>
          ))}

          {/* End mark — the square a magazine closes a feature with. */}
          <p className="mt-6">
            <span
              aria-hidden
              className="inline-block h-2.5 w-2.5 align-middle"
              style={{ backgroundColor: hue }}
            />
          </p>
        </div>

        {/* ── Handoff ── */}
        {!practiceOpen && questionSet && (
          <section className="mx-auto mt-14 max-w-[680px]">
            <div className="border-t-2 border-foreground pt-5">
              <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted">
                End of article
              </p>

              <h2 className="mt-3 font-display text-[26px] font-bold leading-[1.15] tracking-[-0.015em] text-foreground">
                {article.questions} questions on this piece
              </h2>
              <p className="mt-2 font-reading text-[15px] leading-[1.55] text-foreground/75">
                Exam-style groups written against the text you just read — matching headings,
                True&nbsp;/&nbsp;False&nbsp;/&nbsp;Not&nbsp;Given, and summary completion. The article
                stays open beside them.
              </p>

              {(highlightCount > 0 || saved.length > 0) && (
                <div className="mt-5 flex flex-wrap gap-2">
                  {highlightCount > 0 && (
                    <span className="flex items-center gap-1.5 rounded-[3px] border border-border bg-surface px-2.5 py-1.5 text-[12px] text-foreground/80">
                      <Highlighter size={14} weight="duotone" style={{ color: hue }} />
                      {passageCount} {passageCount === 1 ? "passage" : "passages"} highlighted
                    </span>
                  )}
                  {saved.length > 0 && (
                    <span className="flex items-center gap-1.5 rounded-[3px] border border-border bg-surface px-2.5 py-1.5 text-[12px] text-foreground/80">
                      <BookmarkSimple size={14} weight="duotone" style={{ color: hue }} />
                      {saved.length} saved: <em className="not-italic font-semibold text-foreground">{saved.slice(0, 3).join(", ")}</em>
                      {saved.length > 3 && ` +${saved.length - 3}`}
                    </span>
                  )}
                </div>
              )}

              <div className="mt-6 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={startPractice}
                  className="flex items-center gap-2 rounded-lg bg-brand-primary px-5 py-3 text-[14px] font-bold text-white transition-all duration-200 hover:scale-[1.02] hover:bg-brand-wine active:scale-[0.98]"
                >
                  <ListChecks size={17} weight="bold" />
                  Start practice
                  <ArrowRight size={15} weight="bold" />
                </button>
                <Link
                  href="/articles"
                  className="text-[13px] font-semibold text-muted transition-colors hover:text-foreground"
                >
                  Back to Articles
                </Link>
              </div>
            </div>
          </section>
        )}
          </article>
        </div>

        {practiceOpen && questionSet && (
          <div
            ref={questionsRef}
            className={cn(
              "min-w-0 bg-surface/40 transition-all duration-500 ease-out",
              "animate-in fade-in slide-in-from-right-8 duration-500",
              "lg:sticky lg:top-12 lg:max-h-[calc(100vh-3rem)] lg:overflow-y-auto",
            )}
          >
            <ArticlePracticePanel
              questions={questionSet}
              hue={hue}
              answers={answers}
              onAnswer={onAnswer}
            />
          </div>
        )}
      </div>

      {/* ── Selection menu ── */}
      {sel && (
        <div
          data-menu
          className="fixed z-50 -translate-x-1/2 -translate-y-full pb-2"
          style={{ left: sel.x, top: sel.y }}
        >
          <div className="min-w-[184px] rounded-lg border border-border bg-white p-1 shadow-[0_10px_28px_-12px_rgb(26_26_46/0.4)]">
            {sel.single && (
              <div className="border-b border-border px-2.5 pb-2 pt-1.5">
                <p className="font-display text-[13px] font-bold text-foreground">{normalize(sel.text)}</p>
                <p className="mt-0.5 font-reading text-[11.5px] leading-[1.4] text-muted">
                  {definition ?? "No definition cached — saving still adds it to your deck."}
                </p>
              </div>
            )}

            <button
              type="button"
              onClick={applyHighlight}
              className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-[12.5px] font-semibold text-foreground transition-colors hover:bg-surface"
            >
              {sel.highlighted ? (
                <>
                  <X size={14} weight="bold" className="text-muted" />
                  Remove highlight
                </>
              ) : (
                <>
                  <Highlighter size={14} weight="duotone" style={{ color: hue }} />
                  Highlight
                </>
              )}
            </button>

            <button
              type="button"
              onClick={saveWord}
              disabled={saved.includes(normalize(sel.text))}
              className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-[12.5px] font-semibold text-foreground transition-colors hover:bg-surface disabled:text-muted disabled:hover:bg-transparent"
            >
              {saved.includes(normalize(sel.text)) ? (
                <>
                  <Check size={14} weight="bold" className="text-brand-primary" />
                  Saved to vocabulary
                </>
              ) : (
                <>
                  <BookmarkSimple size={14} weight="duotone" style={{ color: hue }} />
                  Save to vocabulary
                </>
              )}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
