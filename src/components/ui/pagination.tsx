"use client";

import Link from "next/link";
import { CaretLeft, CaretRight } from "@phosphor-icons/react";
import { cn } from "@/lib/utils";

interface PaginationProps {
  page: number;
  totalPages: number;
  /** URL-based navigation — renders <Link> tags. */
  getHref?: (page: number) => string;
  /** State-based navigation — renders <button> tags. */
  onPageChange?: (page: number) => void;
  className?: string;
}

function buildPages(current: number, total: number): (number | "…")[] {
  return Array.from({ length: total }, (_, i) => i + 1)
    .filter((p) => p === 1 || p === total || Math.abs(p - current) <= 1)
    .reduce<(number | "…")[]>((acc, p, idx, arr) => {
      if (idx > 0 && p - (arr[idx - 1] as number) > 1) acc.push("…");
      acc.push(p);
      return acc;
    }, []);
}

const navCls =
  "inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-2 text-xs font-semibold text-foreground hover:bg-secondary transition-colors disabled:opacity-30 disabled:pointer-events-none";

function PageNum({
  p,
  active,
  getHref,
  onPageChange,
}: {
  p: number;
  active: boolean;
  getHref?: (n: number) => string;
  onPageChange?: (n: number) => void;
}) {
  const cls = cn(
    "inline-flex h-9 min-w-9 items-center justify-center rounded-lg px-2 text-sm font-bold tabular-nums transition-colors",
    active
      ? "bg-primary text-white"
      : "border border-border text-foreground hover:bg-secondary",
  );
  if (getHref) return <Link href={getHref(p)} className={cls}>{p}</Link>;
  return <button onClick={() => onPageChange?.(p)} className={cls}>{p}</button>;
}

export function Pagination({
  page,
  totalPages,
  getHref,
  onPageChange,
  className,
}: PaginationProps) {
  if (totalPages <= 1) return null;

  const pages = buildPages(page, totalPages);
  const canPrev = page > 1;
  const canNext = page < totalPages;

  return (
    <div className={cn("flex items-center justify-between pt-2 pb-4", className)}>
      {/* Previous */}
      {getHref ? (
        canPrev ? (
          <Link href={getHref(page - 1)} className={navCls}>
            <CaretLeft size={13} weight="bold" /> Previous
          </Link>
        ) : (
          <span />
        )
      ) : (
        <button
          onClick={() => onPageChange?.(page - 1)}
          disabled={!canPrev}
          className={navCls}
        >
          <CaretLeft size={13} weight="bold" /> Previous
        </button>
      )}

      {/* Page numbers */}
      <div className="flex items-center gap-1">
        {pages.map((p, i) =>
          p === "…" ? (
            <span key={`e-${i}`} className="px-1 text-xs text-muted-foreground">
              …
            </span>
          ) : (
            <PageNum
              key={p}
              p={p as number}
              active={p === page}
              getHref={getHref}
              onPageChange={onPageChange}
            />
          ),
        )}
      </div>

      {/* Next */}
      {getHref ? (
        canNext ? (
          <Link href={getHref(page + 1)} className={navCls}>
            Next <CaretRight size={13} weight="bold" />
          </Link>
        ) : (
          <span />
        )
      ) : (
        <button
          onClick={() => onPageChange?.(page + 1)}
          disabled={!canNext}
          className={navCls}
        >
          Next <CaretRight size={13} weight="bold" />
        </button>
      )}
    </div>
  );
}
