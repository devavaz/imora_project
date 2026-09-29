import { CalendarBlank, CheckCircle, Lightbulb } from "@phosphor-icons/react/dist/ssr";
import type { Icon } from "@phosphor-icons/react";
import type { ReactNode } from "react";
import type { AdmissionGlance } from "@/data/admission/packages";

/**
 * The one screen a student reads before deciding whether a country is worth
 * ten lessons: what decides it, three figures, the deadline, the thing people
 * get wrong, and who it suits. Before this, finding out Italy was wrong for
 * you took the package.
 *
 * It reads as a brief, not a warning sign. The deadline and the common mistake
 * used to sit in amber boxes labelled "Deadline to watch" and "Biggest trap",
 * which made every country open on an alarm; they are the same facts, set as
 * quiet rows under calmer labels. Colour is the country's accent, on the icons
 * only — figures stay in ink.
 *
 * Labels are page chrome (English, like every label on the site); the values
 * are package content (Uzbek, like the lessons they summarise).
 */
export function PackageGlance({
  glance,
  accent,
  showSpine = true,
  footer,
}: {
  glance: AdmissionGlance;
  accent: string;
  /** False when the page's painted banner already carries the spine line. */
  showSpine?: boolean;
  /** Last row of the card — the package's green sources strip, when it has any. */
  footer?: ReactNode;
}) {
  const notes: { label: string; text: string; icon: Icon }[] = [
    { label: "Plan ahead", text: glance.deadline, icon: CalendarBlank },
    { label: "Good to know", text: glance.trap, icon: Lightbulb },
    { label: "Best for", text: glance.fit, icon: CheckCircle },
  ];

  return (
    <section aria-label="At a glance" className="rounded-2xl border border-border bg-background p-5 sm:p-6">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">At a glance</h2>
        <span className="text-[11px] font-semibold tabular-nums text-muted-foreground/60">{glance.year}</span>
      </div>

      {showSpine ? (
        <p className="mt-3 max-w-2xl text-[15px] font-medium leading-relaxed text-foreground text-pretty">{glance.spine}</p>
      ) : null}

      <dl className="mt-4 grid gap-4 border-y border-border py-4 sm:grid-cols-3 sm:gap-0 sm:divide-x sm:divide-border">
        {glance.facts.map((f) => (
          <div key={f.label} className="min-w-0 sm:px-4 sm:first:pl-0 sm:last:pr-0">
            <dt className="text-[11px] font-medium text-muted-foreground">{f.label}</dt>
            <dd className="mt-0.5 text-[17px] font-semibold tabular-nums tracking-tight text-foreground">{f.value}</dd>
            <dd className="mt-1 text-[12px] leading-snug text-muted-foreground">{f.note}</dd>
          </div>
        ))}
      </dl>

      <dl className="mt-4 space-y-3.5">
        {notes.map(({ label, text, icon: NoteIcon }) => (
          <div key={label} className="flex gap-3">
            <NoteIcon size={18} weight="duotone" className="mt-px shrink-0" style={{ color: accent }} aria-hidden />
            <div className="min-w-0">
              <dt className="text-[12px] font-semibold text-foreground">{label}</dt>
              <dd className="mt-0.5 max-w-2xl text-[13px] leading-relaxed text-muted-foreground">{text}</dd>
            </div>
          </div>
        ))}
      </dl>

      {footer ? <div className="mt-5">{footer}</div> : null}
    </section>
  );
}
