import { Children, cloneElement, isValidElement, type ReactNode, type ReactElement } from "react";
import {
  Lightbulb,
  Info,
  Warning,
  Sparkle,
  ArrowRight,
  CheckCircle,
  XCircle,
} from "@phosphor-icons/react/dist/ssr";

// Visual building blocks usable inside lesson MDX. All take string-only props so
// they survive the lesson page's MDX sanitizer. Server-renderable.
// Enter animations: .lesson-enter / .lesson-enter-delay-* in globals.css
// (prefers-reduced-motion disables them).

const ENTER = "lesson-enter";
const ENTER_D1 = "lesson-enter lesson-enter-delay-1";
const ENTER_D2 = "lesson-enter lesson-enter-delay-2";

const CALLOUT = {
  tip: { icon: Lightbulb, ring: "border-primary/30", bg: "bg-primary/[0.06]", tint: "text-primary", label: "Tip" },
  note: { icon: Info, ring: "border-blue-400/30", bg: "bg-blue-500/[0.06]", tint: "text-blue-600", label: "Note" },
  warning: { icon: Warning, ring: "border-amber-400/40", bg: "bg-amber-500/[0.08]", tint: "text-amber-600", label: "Watch out" },
  example: { icon: Sparkle, ring: "border-violet-400/30", bg: "bg-violet-500/[0.06]", tint: "text-violet-600", label: "Example" },
} as const;

export type CalloutType = keyof typeof CALLOUT;

export function Callout({ type = "tip", title, children }: { type?: CalloutType; title?: string; children: ReactNode }) {
  const c = CALLOUT[type] ?? CALLOUT.tip;
  const Icon = c.icon;
  return (
    <div className={`my-5 rounded-xl border ${c.ring} ${c.bg} p-4 ${ENTER}`}>
      <div className={`mb-1.5 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide ${c.tint}`}>
        <Icon size={15} weight="duotone" /> {title || c.label}
      </div>
      <div className="text-[14px] leading-relaxed text-foreground/85 [&>p]:mb-2 [&>p:last-child]:mb-0">{children}</div>
    </div>
  );
}

/** A horizontal step/flow diagram: <Flow steps="Predict|Listen|Check|Transfer" /> */
export function Flow({ steps }: { steps?: string }) {
  const items = (steps || "").split("|").map((s) => s.trim()).filter(Boolean);
  if (!items.length) return null;
  return (
    <div className={`my-5 flex flex-wrap items-center gap-2 ${ENTER}`}>
      {items.map((s, i) => (
        <div
          key={i}
          className={`flex items-center gap-2 ${i === 0 ? "" : i === 1 ? ENTER_D1 : ENTER_D2}`}
        >
          <span className="rounded-lg border border-border bg-secondary/50 px-3 py-1.5 text-xs font-semibold text-foreground">{s}</span>
          {i < items.length - 1 && <ArrowRight size={14} weight="bold" className="text-muted-foreground/60" />}
        </div>
      ))}
    </div>
  );
}

/** Numbered step list. <Steps><Step>…</Step><Step>…</Step></Steps> */
export function Steps({ children }: { children: ReactNode }) {
  const steps = Children.toArray(children).filter(isValidElement) as ReactElement<{ n?: number; delay?: number }>[];
  return (
    <div className={`my-5 flex flex-col gap-3 ${ENTER}`}>
      {steps.map((s, i) => cloneElement(s, { n: i + 1, delay: i, key: i }))}
    </div>
  );
}

export function Step({ n, delay = 0, children }: { n?: number; delay?: number; children: ReactNode }) {
  const delayClass =
    delay === 1 ? ENTER_D1 : delay >= 2 ? ENTER_D2 : ENTER;
  return (
    <div className={`flex gap-3 ${delayClass}`}>
      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-black text-primary">{n ?? "•"}</span>
      <div className="pt-0.5 text-[14px] leading-relaxed text-foreground/85 [&>p]:m-0">{children}</div>
    </div>
  );
}

/** Side-by-side do / don't. <Compare><Do>…</Do><Dont>…</Dont></Compare> */
export function Compare({ children }: { children: ReactNode }) {
  return <div className={`my-5 grid grid-cols-2 gap-3 max-sm:grid-cols-1 ${ENTER}`}>{children}</div>;
}

export function Do({ children }: { children: ReactNode }) {
  return (
    <div className={`rounded-xl border border-emerald-400/30 bg-emerald-500/[0.06] p-3 ${ENTER_D1}`}>
      <div className="mb-1 flex items-center gap-1.5 text-xs font-bold text-emerald-600">
        <CheckCircle size={14} weight="fill" /> Do
      </div>
      <div className="text-[13px] leading-relaxed text-foreground/85 [&>p]:m-0">{children}</div>
    </div>
  );
}

export function Dont({ children }: { children: ReactNode }) {
  return (
    <div className={`rounded-xl border border-coral/30 bg-coral/[0.07] p-3 ${ENTER_D2}`}>
      <div className="mb-1 flex items-center gap-1.5 text-xs font-bold text-coral">
        <XCircle size={14} weight="fill" /> Don&apos;t
      </div>
      <div className="text-[13px] leading-relaxed text-foreground/85 [&>p]:m-0">{children}</div>
    </div>
  );
}

/** A 0-9 band meter: <BandScale band="7" /> */
export function BandScale({ band }: { band?: string }) {
  const n = Math.max(0, Math.min(9, parseFloat(band || "0") || 0));
  const pct = (n / 9) * 100;
  return (
    <div className={`my-5 ${ENTER}`}>
      <div className="mb-1 flex justify-between font-mono text-[10px] text-muted-foreground">
        <span>Band 0</span>
        <span>Band 9</span>
      </div>
      <div className="relative h-3 rounded-full bg-secondary">
        <div
          className="absolute inset-y-0 left-0 rounded-full bg-gradient-to-r from-amber-400 to-emerald-500 lesson-bar-fill"
          style={{ width: `${pct}%` }}
        />
        <span className="absolute -top-5 -translate-x-1/2 rounded bg-foreground px-1.5 py-0.5 text-[10px] font-black text-white" style={{ left: `${pct}%` }}>
          {n}
        </span>
      </div>
    </div>
  );
}

/** Inline highlighted key term. <KeyTerm>paraphrasing</KeyTerm> */
export function KeyTerm({ children }: { children: ReactNode }) {
  return <strong className="rounded bg-primary/10 px-1 py-0.5 font-semibold text-primary">{children}</strong>;
}

/**
 * Illustrative figure for lessons (Task 1 charts, maps, processes, etc.).
 * String-only props so it survives the MDX sanitizer.
 * <Figure src="/courses/writing/task-1/line-energy.svg" alt="Line graph of electricity use" caption="Electricity consumption in four countries, 1990–2020" />
 */
export function Figure({
  src,
  alt,
  caption,
}: {
  src?: string;
  alt?: string;
  caption?: string;
}) {
  if (!src) return null;
  return (
    <figure className="my-6 overflow-hidden rounded-xl border border-border bg-secondary/20">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt={alt || caption || "Lesson figure"}
        className="mx-auto max-h-[420px] w-full object-contain bg-white p-3 dark:bg-white"
        loading="lazy"
      />
      {caption ? (
        <figcaption className="border-t border-border/60 px-3 py-2 text-center text-[12px] leading-snug text-muted-foreground">
          {caption}
        </figcaption>
      ) : null}
    </figure>
  );
}
