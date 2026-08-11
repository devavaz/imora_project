import { Info } from "lucide-react";
import type { AdmissionLessonBlock } from "@/data/admission/packages";

/**
 * Renders the reading half of an admission lesson.
 *
 * The block union in `data/admission/packages` is closed, so this switch is
 * total — no MDX, no sanitizer, no `dangerouslySetInnerHTML`.
 */
export function LessonBody({
  blocks,
  accent,
}: {
  blocks: AdmissionLessonBlock[];
  accent: string;
}) {
  return (
    <div className="space-y-4">
      {blocks.map((block, i) => {
        switch (block.kind) {
          case "heading":
            return (
              <h2
                key={i}
                className="pt-3 text-base font-bold tracking-tight text-foreground first:pt-0"
              >
                {block.text}
              </h2>
            );

          case "paragraph":
            return (
              <p key={i} className="text-[15px] leading-relaxed text-foreground/85">
                {block.text}
              </p>
            );

          case "list":
            return block.ordered ? (
              <ol key={i} className="space-y-2">
                {block.items.map((item, j) => (
                  <li key={j} className="flex gap-3">
                    <span
                      aria-hidden
                      className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full text-[10px] font-black"
                      style={{
                        backgroundColor: `color-mix(in oklab, ${accent} 14%, transparent)`,
                        color: accent,
                      }}
                    >
                      {j + 1}
                    </span>
                    <span className="text-[15px] leading-relaxed text-foreground/85">{item}</span>
                  </li>
                ))}
              </ol>
            ) : (
              <ul key={i} className="space-y-2">
                {block.items.map((item, j) => (
                  <li key={j} className="flex gap-3">
                    <span
                      aria-hidden
                      className="mt-[9px] size-1.5 shrink-0 rounded-full"
                      style={{ backgroundColor: accent }}
                    />
                    <span className="text-[15px] leading-relaxed text-foreground/85">{item}</span>
                  </li>
                ))}
              </ul>
            );

          // Boxes stay empty: these are the reader's to-dos, not a record of
          // what they've already done.
          case "checklist":
            return (
              <ul key={i} className="grid gap-2 rounded-xl border border-border bg-surface p-4">
                {block.items.map((item, j) => (
                  <li key={j} className="flex items-start gap-2.5">
                    <span
                      aria-hidden
                      className="mt-0.5 size-4 shrink-0 rounded-[5px] border bg-background"
                      style={{
                        borderColor: `color-mix(in oklab, ${accent} 45%, var(--color-border))`,
                      }}
                    />
                    <span className="text-[13px] leading-relaxed text-foreground/85">{item}</span>
                  </li>
                ))}
              </ul>
            );

          case "callout":
            return (
              <aside
                key={i}
                className="rounded-xl border p-4"
                style={{
                  borderColor: `color-mix(in oklab, ${accent} 28%, var(--color-border))`,
                  backgroundColor: `color-mix(in oklab, ${accent} 7%, transparent)`,
                }}
              >
                <p
                  className="mb-1 flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider"
                  style={{ color: accent }}
                >
                  <Info size={13} strokeWidth={2.5} aria-hidden />
                  {block.title || "Note"}
                </p>
                <p className="text-[14px] leading-relaxed text-foreground/85">{block.text}</p>
              </aside>
            );
        }
      })}
    </div>
  );
}
