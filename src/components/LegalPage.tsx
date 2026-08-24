import type { ReactNode } from "react";
import Link from "next/link";
import { CaretLeft, EnvelopeSimple } from "@phosphor-icons/react/dist/ssr";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";

/** The three legal documents, used for the switcher tabs. */
const DOCS = [
  { key: "privacy", label: "Privacy Policy", href: "/privacy" },
  { key: "terms", label: "Terms of Service", href: "/terms" },
  { key: "refund", label: "Refund Policy", href: "/refund-policy" },
] as const;

export type LegalDocKey = (typeof DOCS)[number]["key"];

export type TocEntry = { id: string; title: string };

/** Shared bullet style for legal lists — em-dash marker in muted ink. */
export const legalLi = "flex gap-2.5 before:content-['—'] before:shrink-0 before:text-primary/60";

export function LegalPage({
  doc,
  title,
  updated,
  readMinutes,
  lede,
  toc,
  children,
}: {
  /** Which document this is — highlights the switcher tab. */
  doc: LegalDocKey;
  title: string;
  /** Human-readable last-updated date, e.g. "24 August 2026". */
  updated: string;
  /** Approximate reading time in minutes. */
  readMinutes: number;
  /** One-sentence plain-language framing under the title. */
  lede: string;
  /** Section anchors for the table of contents. */
  toc: TocEntry[];
  children: ReactNode;
}) {
  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col">
      <Navbar />

      <main className="mx-auto w-full max-w-[1060px] flex-1 px-8 pt-7 pb-24 max-md:px-4 max-md:pt-5">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-muted hover:text-primary transition-colors"
        >
          <CaretLeft size={16} weight="bold" />
          Back to Imora
        </Link>

        {/* ── Document header ── */}
        <header className="mt-8 border-b border-border pb-8">
          <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-primary">
            Imora Legal
          </p>

          <nav aria-label="Legal documents" className="mt-4 flex flex-wrap gap-2">
            {DOCS.map((d) =>
              d.key === doc ? (
                <span
                  key={d.key}
                  aria-current="page"
                  className="rounded-full bg-foreground px-3.5 py-1.5 text-[13px] font-bold text-background"
                >
                  {d.label}
                </span>
              ) : (
                <Link
                  key={d.key}
                  href={d.href}
                  className="rounded-full border border-border bg-white px-3.5 py-1.5 text-[13px] font-semibold text-muted transition-colors hover:border-primary/40 hover:text-foreground"
                >
                  {d.label}
                </Link>
              ),
            )}
          </nav>

          <h1 className="mt-6 text-[2.6rem] font-black leading-[1.05] tracking-tight max-md:text-3xl">
            {title}
          </h1>
          <p className="mt-4 max-w-[640px] text-[15px] leading-relaxed text-muted">{lede}</p>

          <p className="mt-5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[13px] font-medium text-muted/80">
            <span>
              Last updated <time className="font-semibold text-foreground/80">{updated}</time>
            </span>
            <span aria-hidden className="text-border">|</span>
            <span>{readMinutes} min read</span>
            <span aria-hidden className="text-border">|</span>
            <span>Applies to imora.uz and the Imora mobile apps</span>
          </p>
        </header>

        {/* ── Body: sticky contents rail + document ── */}
        <div className="mt-10 grid grid-cols-[220px_minmax(0,1fr)] gap-14 max-lg:grid-cols-1 max-lg:gap-0">
          <aside className="max-lg:hidden">
            <nav aria-label="On this page" className="sticky top-24">
              <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-muted/70">
                Contents
              </p>
              <ol className="mt-3 space-y-0.5 border-l border-border">
                {toc.map((entry, i) => (
                  <li key={entry.id}>
                    <a
                      href={`#${entry.id}`}
                      className="-ml-px flex gap-2 border-l-2 border-transparent py-1 pl-3.5 text-[13px] leading-snug text-muted transition-colors hover:border-primary hover:text-foreground"
                    >
                      <span className="font-semibold tabular-nums text-muted/50">
                        {String(i + 1).padStart(2, "0")}
                      </span>
                      {entry.title}
                    </a>
                  </li>
                ))}
              </ol>
            </nav>
          </aside>

          <div className="max-w-[680px]">
            {/* Mobile contents */}
            <details className="mb-8 rounded-xl border border-border bg-white lg:hidden">
              <summary className="cursor-pointer select-none px-4 py-3 text-sm font-bold">
                On this page
              </summary>
              <ol className="border-t border-border px-4 py-3 space-y-1.5">
                {toc.map((entry, i) => (
                  <li key={entry.id}>
                    <a href={`#${entry.id}`} className="flex gap-2 text-sm text-muted">
                      <span className="font-semibold tabular-nums text-muted/50">
                        {String(i + 1).padStart(2, "0")}
                      </span>
                      {entry.title}
                    </a>
                  </li>
                ))}
              </ol>
            </details>

            {children}

            {/* ── Contact card ── */}
            <div className="mt-14 flex items-center justify-between gap-4 rounded-2xl border border-border bg-white p-6 max-md:flex-col max-md:items-start">
              <div>
                <p className="text-sm font-black">Questions about this document?</p>
                <p className="mt-1 text-sm text-muted">
                  Write to us from the email on your account — we usually reply within 3 business
                  days.
                </p>
              </div>
              <a
                href="mailto:support@imora.uz"
                className="inline-flex shrink-0 items-center gap-2 rounded-full bg-primary px-4 py-2 text-sm font-bold text-white transition-colors hover:bg-primary-hover"
              >
                <EnvelopeSimple size={16} weight="bold" />
                support@imora.uz
              </a>
            </div>
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
}

/** A numbered, anchor-linkable section within a legal page. */
export function LegalSection({
  id,
  index,
  title,
  summary,
  children,
}: {
  id: string;
  /** 1-based position — rendered as the section numeral. */
  index: number;
  title: string;
  /** Optional plain-language gloss rendered as an "In short" callout. */
  summary?: string;
  children: ReactNode;
}) {
  return (
    <section id={id} className="mt-12 scroll-mt-24 first:mt-0">
      <div className="flex items-baseline gap-3.5">
        <span
          aria-hidden
          className="text-[13px] font-black tabular-nums tracking-tight text-primary"
        >
          {String(index).padStart(2, "0")}
        </span>
        <h2 className="text-xl font-black tracking-tight">{title}</h2>
      </div>

      {summary && (
        <div className="mt-4 rounded-r-xl border-l-2 border-primary bg-brand-surface/60 px-4 py-3">
          <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-primary-hover">
            In short
          </p>
          <p className="mt-1 text-sm leading-relaxed text-foreground/80">{summary}</p>
        </div>
      )}

      <div className="mt-4 space-y-3.5 text-[15px] leading-[1.75] text-muted [&_strong]:font-semibold [&_strong]:text-foreground">
        {children}
      </div>
    </section>
  );
}
