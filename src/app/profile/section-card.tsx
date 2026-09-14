"use client";

/**
 * The profile page's card chrome, shared by `page.tsx` and
 * `TelegramReminderCard` so the two can never drift — they sit one above the
 * other in the same column, and a header measured twice is a header measured
 * wrong.
 *
 * **The header is a micro-label, not a badge.** Every section used to open
 * with a 32px green-tinted tile carrying a duotone icon, over a full-width
 * rule. Six of those stacked down one page is the same ornament printed six
 * times: the tiles were the loudest thing on a screen of quiet grey rows, and
 * because they were all one colour they carried no information — nothing about
 * "Support" is greener than "Preferences". They also cost 3.5rem of vertical
 * chrome per card before a single value appeared.
 *
 * So the page runs one typographic rule instead: **uppercase micro-labels are
 * structure, sentence case is content.** A section title, a stat label and the
 * tier strip are all set the same way — 11px, bold, tracked — and everything
 * the reader actually came for is the only sentence-case text on screen. The
 * icon survives at its natural size in muted ink, as a glyph beside the label
 * rather than an object in a box.
 *
 * The rule under the header went with the tile. Two cards separated by their
 * own edges do not also need internal horizontal rules to say where they
 * start; whitespace says it, and says it more quietly.
 */
export function SectionHead({
  icon: Icon,
  title,
  action,
}: {
  icon: React.ElementType;
  title: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="mb-4 flex items-center gap-2">
      <Icon size={14} weight="bold" aria-hidden className="shrink-0 text-muted/55" />
      <h2 className="text-[11px] font-bold uppercase tracking-[0.11em] text-muted">{title}</h2>
      {action && <div className="ml-auto flex items-center">{action}</div>}
    </div>
  );
}

export function SectionCard({
  icon,
  title,
  action,
  children,
  id,
}: {
  icon: React.ElementType;
  title: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  id?: string;
}) {
  return (
    <section id={id} className="pane p-5 max-md:p-4">
      <SectionHead icon={icon} title={title} action={action} />
      {children}
    </section>
  );
}
