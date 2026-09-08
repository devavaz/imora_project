"use client";

import type React from "react";
import { cn } from "@/lib/utils";
import { C, useCdScale } from "./cd-exam-shared";

/**
 * The player is one scroll region below the header with a 16px inset and a
 * native scrollbar. Exams with their own panes (Reading, Writing) skip this.
 */
export function CdScrollArea({
  children,
  className,
  scrollRef,
  style,
}: {
  children: React.ReactNode;
  className?: string;
  scrollRef?: React.Ref<HTMLDivElement>;
  style?: React.CSSProperties;
}) {
  return (
    <div
      ref={scrollRef}
      className={cn("min-h-0 flex-1 overflow-y-auto", className)}
      style={{ padding: 16, ...style }}
    >
      {children}
    </div>
  );
}

/** The grey instruction strip that opens every part. Square corners. */
export function CdPartBanner({
  title,
  description,
  className,
}: {
  title: string;
  description?: React.ReactNode;
  className?: string;
}) {
  // Instructions are body copy, so they follow the text-size control with the
  // passage rather than staying pinned at 15px beside a 19px extract.
  const scale = useCdScale();
  return (
    <div
      className={className}
      style={{
        background: C.bannerBg,
        border: `1px solid ${C.bannerRule}`,
        padding: "14px 18px 14px",
      }}
    >
      <p
        className="font-bold"
        style={{ fontSize: 15 * scale, lineHeight: `${18 * scale}px` }}
      >
        {title}
      </p>
      {description != null && (
        <p
          style={{
            fontSize: 15 * scale,
            lineHeight: `${20 * scale}px`,
            marginTop: 4,
            color: C.inkSoft,
          }}
        >
          {description}
        </p>
      )}
    </div>
  );
}

