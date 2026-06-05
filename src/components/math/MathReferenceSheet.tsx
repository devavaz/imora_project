"use client";

import { X } from "@phosphor-icons/react";
import MathText from "./MathText";

/**
 * Official Digital SAT math reference sheet — same formulas the College Board
 * surfaces inside the Bluebook app. Slide-out drawer; close on backdrop click.
 */

interface Formula {
  label: string;
  /** ASCII math, fed through MathText so it renders identically to questions. */
  formula: string;
  /** Optional unicode/SVG diagram label drawn next to the formula. */
  diagram?: React.ReactNode;
}

const FORMULAS: { section: string; items: Formula[] }[] = [
  {
    section: "Areas",
    items: [
      { label: "Rectangle", formula: "A = lw" },
      { label: "Triangle", formula: "A = (1/2)bh" },
      { label: "Circle", formula: "A = pi r^2" },
    ],
  },
  {
    section: "Perimeter & circumference",
    items: [
      { label: "Rectangle", formula: "P = 2l + 2w" },
      { label: "Circle (circumference)", formula: "C = 2 pi r" },
    ],
  },
  {
    section: "Volumes",
    items: [
      { label: "Rectangular prism", formula: "V = lwh" },
      { label: "Cylinder", formula: "V = pi r^2 h" },
      { label: "Sphere", formula: "V = (4/3) pi r^3" },
      { label: "Cone", formula: "V = (1/3) pi r^2 h" },
      { label: "Pyramid", formula: "V = (1/3) lwh" },
    ],
  },
  {
    section: "Right triangles",
    items: [
      { label: "Pythagorean theorem", formula: "a^2 + b^2 = c^2" },
      { label: "Special right (30-60-90)", formula: "sides 1 : sqrt(3) : 2" },
      { label: "Special right (45-45-90)", formula: "sides 1 : 1 : sqrt(2)" },
    ],
  },
  {
    section: "Trigonometry",
    items: [
      { label: "Sine", formula: "sin(theta) = opp / hyp" },
      { label: "Cosine", formula: "cos(theta) = adj / hyp" },
      { label: "Tangent", formula: "tan(theta) = opp / adj" },
    ],
  },
  {
    section: "Constants & rules",
    items: [
      { label: "Sum of angles in triangle", formula: "180 deg" },
      { label: "Sum of angles around a point", formula: "360 deg" },
      { label: "Arc length (radians)", formula: "s = r theta" },
      { label: "Number of degrees in a circle", formula: "360" },
      { label: "Number of radians in a circle", formula: "2 pi" },
    ],
  },
];

interface MathReferenceSheetProps {
  open: boolean;
  onClose: () => void;
}

export default function MathReferenceSheet({ open, onClose }: MathReferenceSheetProps) {
  if (!open) return null;

  return (
    <>
      {/* Backdrop */}
      <div
        className="fixed inset-0 z-40 bg-black/30 backdrop-blur-[2px] animate-[fadeIn_0.15s_ease-out]"
        onClick={onClose}
      />

      {/* Drawer */}
      <aside
        role="dialog"
        aria-label="Math reference sheet"
        className="fixed right-0 top-0 z-50 flex h-full w-full max-w-md flex-col border-l border-border bg-white shadow-2xl animate-[slideUp_0.18s_cubic-bezier(0.16,1,0.3,1)]"
      >
        <header className="flex items-center justify-between border-b border-border/60 px-5 py-3">
          <div>
            <h2 className="text-sm font-black tracking-tight">Math Reference Sheet</h2>
            <p className="text-[11px] text-muted">Official SAT formulas — same as Bluebook</p>
          </div>
          <button
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-muted transition-colors hover:bg-surface hover:text-foreground"
            aria-label="Close reference sheet"
          >
            <X size={14} weight="bold" />
          </button>
        </header>

        <div className="flex-1 overflow-y-auto px-5 py-4">
          {FORMULAS.map((section) => (
            <section key={section.section} className="mb-5">
              <h3 className="mb-2 text-[10px] font-bold uppercase tracking-[0.18em] text-muted">
                {section.section}
              </h3>
              <ul className="space-y-1.5">
                {section.items.map((f) => (
                  <li
                    key={f.label}
                    className="flex items-center justify-between gap-3 rounded-xl border border-border/50 bg-surface/40 px-3 py-2"
                  >
                    <span className="text-[12px] font-medium text-muted">{f.label}</span>
                    <span className="font-mono text-[13px] font-semibold text-foreground">
                      <MathText>{f.formula}</MathText>
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          ))}

          <p className="mt-2 px-1 text-[10px] leading-relaxed text-muted/70">
            l, w, h = length, width, height · b = base · r = radius · θ = angle · deg = degrees
          </p>
        </div>
      </aside>
    </>
  );
}
