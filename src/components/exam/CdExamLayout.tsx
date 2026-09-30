"use client";

import type React from "react";
import { C, useCdScale } from "./cd-exam-shared";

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

