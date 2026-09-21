import type { ReactNode } from "react";
import { Quotes, Target, ListChecks, ArrowSquareOut, CaretRight, Question } from "@phosphor-icons/react/dist/ssr";
import { markSpan } from "@/lib/books/citation";
import type { ChapterCorpus, CitedItem } from "@/data/books/types";

/**
 * The book blocks — what a chapter has that a lesson does not.
 *
 * All of them are server-rendered and take string-only props, like the lesson
 * blocks beside them, so they survive the MDX sanitizer. The difference is
 * that these three read the chapter's **corpus snapshot**: an author writes
 * `<Worked cite="drill:rd-tfng-immune-system#5">` and the item — statement,
 * options, key, the line of the passage that decides it — is filled in from
 * material this product already owns.
 *
 * That is the whole design argument. A generated example is a sentence a model
 * thought a test might contain; a cited one is a question with a real key, and
 * the student meets it again for marks in `/drills`. The book stops being
 * *about* the exam and becomes a guided tour of the material.
 *
 * `bookComponents` is a factory rather than a static map because the snapshot
 * arrives per chapter and must never be barrelled — one corpus file per
 * chapter, dynamically imported by the page (`docs/content-architecture.md`).
 */

const ENTER = "lesson-enter";

/** How the key prints: "NOT GIVEN", or "27 / gravity" for a multi-answer item. */
function answerText(a: CitedItem["answer"]): string {
  return Array.isArray(a) ? a.join(" / ") : String(a);
}

const TYPE_LABEL: Record<string, string> = {
  true_false_not_given: "True / False / Not Given",
  yes_no_not_given: "Yes / No / Not Given",
  matching_headings: "Matching Headings",
  matching_information: "Matching Information",
  matching_features: "Matching Features",
  matching_sentence_endings: "Matching Sentence Endings",
  multiple_choice: "Multiple Choice",
  multiple_choice_multi: "Multiple Choice (multi)",
  sentence_completion: "Sentence Completion",
  summary_completion: "Summary Completion",
  note_completion: "Note Completion",
  form_completion: "Form Completion",
  table_completion: "Table Completion",
  flow_chart_completion: "Flow Chart Completion",
  diagram_labeling: "Diagram Labelling",
  short_answer: "Short Answer",
  map_labeling: "Map Labelling",
};

/**
 * The evidence paragraph, with the deciding span marked inside it.
 *
 * The span is marked **in place, in its own paragraph**, never lifted out into
 * a pull quote. Lifting it teaches the wrong lesson: in the exam the line is
 * surrounded by four others that look just as relevant, and a student who has
 * only ever seen the answer already extracted has practised nothing. The
 * surrounding text is the difficulty.
 */
function EvidenceParagraph({
  item,
}: {
  item: CitedItem;
}) {
  const span = item.evidence ?? item.nearMiss;
  const para = item.paragraph;
  if (!span || !para) return null;
  const isNearMiss = !item.evidence && Boolean(item.nearMiss);
  const cut = markSpan(para.text, span);
  const mark = isNearMiss
    ? "bg-amber-400/25 underline decoration-amber-500/60 decoration-2 underline-offset-2"
    : "bg-emerald-400/25 underline decoration-emerald-500/60 decoration-2 underline-offset-2";

  return (
    <div className="mt-3">
      <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-muted-foreground">
        <Quotes size={13} weight="duotone" />
        {isNearMiss ? "The closest the passage comes" : "The line that decides it"}
        {para.label ? <span className="font-mono normal-case tracking-normal">· ¶{para.label}</span> : null}
      </div>
      <p className="rounded-xl border border-border bg-secondary/40 p-3 text-[14px] leading-relaxed text-foreground/75">
        {cut ? (
          <>
            {cut.before}
            <mark className={`rounded px-0.5 text-foreground ${mark}`}>{cut.match}</mark>
            {cut.after}
          </>
        ) : (
          para.text
        )}
      </p>
    </div>
  );
}

/**
 * One step of the reasoning, named.
 *
 * The name is the load-bearing part. A worked example whose steps are
 * unlabelled paragraphs reads as commentary; labelled, it reads as a procedure
 * the reader can run on the next question, which is the only reason to print
 * the reasoning at all.
 */
export function Trace({ step, children }: { step?: string; children: ReactNode }) {
  return (
    <li className="relative pl-6 text-[15px] leading-relaxed text-foreground/80 marker:content-none">
      <span className="absolute left-0 top-[0.55rem] h-1.5 w-1.5 rounded-full bg-primary/70" />
      {step ? <strong className="font-bold text-foreground">{step}. </strong> : null}
      {children}
    </li>
  );
}

function WorkedFrame({
  item,
  ask,
  children,
}: {
  item: CitedItem;
  ask?: string;
  children: ReactNode;
}) {
  return (
    <figure className={`my-6 overflow-hidden rounded-2xl border border-border ${ENTER}`}>
      <figcaption className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-secondary/50 px-4 py-2.5">
        <span className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-primary">
          <Target size={14} weight="duotone" /> Worked example
        </span>
        <span className="font-mono text-[10px] text-muted-foreground">
          {TYPE_LABEL[item.questionType] ?? item.questionType} · Q{item.number}
        </span>
      </figcaption>

      <div className="px-4 py-4">
        {/* The statement, set apart the way the paper sets it apart. */}
        <p className="rounded-xl border border-border bg-background p-3 text-[15px] font-medium leading-relaxed text-foreground">
          {item.prompt}
        </p>
        {item.options?.length ? (
          <ul className="mt-2 space-y-1">
            {item.options.map((o) => (
              <li key={o.label} className="text-[14px] leading-relaxed text-foreground/75">
                <span className="font-mono font-bold text-foreground/60">{o.label}</span> {o.text}
              </li>
            ))}
          </ul>
        ) : null}

        {/*
          The self-explanation prompt, and the disclosure that makes it bite.

          Chi, Bassok, Lewis, Reimann & Glaser (1989) found the students who
          learned from worked examples were the ones explaining each step to
          themselves as they read — 52 idea statements against 18 — and Chi et
          al. (1994) showed prompting for it *causes* the gain rather than
          merely marking the students who would have won anyway. Wittwer &
          Renkl (2010), over 21 studies, found the opposite move — handing the
          learner a fuller explanation — adds almost nothing.

          So the reasoning is behind a disclosure. A worked example printed
          open is read; the eye takes in the answer, everything that follows
          feels obvious, and nothing was retrieved. One <details> costs no
          JavaScript and converts a paragraph the reader skims into a question
          they answer. The prompt names *what* to decide, because "think about
          it" is not a prompt.
        */}
        <div className="mt-3 rounded-xl border border-amber-400/40 bg-amber-500/[0.08] p-3">
          <div className="mb-1 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-amber-700 dark:text-amber-500">
            <Question size={13} weight="duotone" /> Decide before you open
          </div>
          <p className="m-0 text-[14px] leading-relaxed text-foreground/85">
            {ask ?? "What is your answer, and which single word in the statement decides it?"}
          </p>
        </div>

        <details className="group mt-3">
          <summary className="flex cursor-pointer list-none items-center gap-1.5 rounded-lg bg-secondary/60 px-3 py-2 text-[13px] font-bold text-foreground marker:content-none hover:bg-secondary">
            <CaretRight
              size={14}
              weight="bold"
              className="text-muted-foreground transition-transform group-open:rotate-90"
            />
            How it is decided
          </summary>

          <ol className="mt-3 space-y-2">{children}</ol>

          <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-border pt-3">
            <span className="text-[11px] font-bold uppercase tracking-wide text-muted-foreground">Key</span>
            <span className="rounded-lg bg-emerald-500/15 px-2.5 py-1 font-mono text-xs font-bold text-emerald-700 dark:text-emerald-400">
              {answerText(item.answer)}
            </span>
          </div>

          <EvidenceParagraph item={item} />
        </details>

        <p className="mt-3 text-[11px] text-muted-foreground">
          {item.sourceTitle} · <span className="font-mono">{item.sourceRef}</span>
        </p>
      </div>
    </figure>
  );
}

/**
 * The end-of-chapter problems: the real drill, by citation.
 *
 * It links rather than embeds on purpose. `/drills` already grades, records
 * the attempt against the question type, and feeds `type-accuracy.ts` — the
 * per-type ledger the next chapter's opening line reads back to the student.
 * A copy of the questions inside the book would score nothing and teach the
 * app nothing.
 */
function ProblemsCard({
  set,
}: {
  set: ChapterCorpus["sets"][string];
}) {
  return (
    <a
      href={`/drills/${set.drillId}`}
      className={`my-5 flex items-center justify-between gap-3 rounded-2xl border border-primary/30 bg-primary/[0.06] px-4 py-3.5 no-underline transition-colors hover:bg-primary/[0.1] ${ENTER}`}
    >
      <span>
        <span className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-primary">
          <ListChecks size={14} weight="duotone" /> Problems
        </span>
        <span className="mt-0.5 block text-[15px] font-semibold text-foreground">{set.title}</span>
        <span className="text-xs text-muted-foreground">
          {set.count} questions · {TYPE_LABEL[set.questionType] ?? set.questionType}
        </span>
      </span>
      <ArrowSquareOut size={18} weight="bold" className="shrink-0 text-primary" />
    </a>
  );
}

/**
 * The official raw-score anchors, and the gap between them.
 *
 * THE COMPONENT ENFORCES THE ACCURACY RULE RATHER THAN TRUSTING THE AUTHOR.
 *
 * `ACCURACY_RULES` in the course pipeline bans exact raw→band tables, and it is
 * right to: ielts.org publishes anchors at **whole bands only** — Academic
 * Reading Band 7 = 30/40, Band 8 = 35/40 — and states in the same breath that
 * "the precise number of marks needed to achieve these band scores will vary
 * slightly from test version to test version." There is no official Band 7.5
 * figure at all. Every "33 for a 7.5" circulating in prep material is a third
 * party's interpolation.
 *
 * A book aimed at 7.5 has to print numbers anyway — the reader needs to know
 * what they are chasing. So the caveat is not left to the author to remember:
 * it renders every time, underneath, and cannot be turned off. The author
 * supplies two published anchors and the component supplies the honesty.
 */
/** One published anchor: a raw score and the band it is published against. */
function Anchor({ raw, band, of, tone }: { raw?: string; band?: string; of: number; tone: string }) {
  return (
    <div className="flex-1 rounded-xl border border-border bg-secondary/40 px-4 py-3">
      <div className={`font-mono text-2xl font-black ${tone}`}>
        {raw}
        <span className="text-base font-bold text-muted-foreground">/{of}</span>
      </div>
      <div className="text-xs text-muted-foreground">Band {band}</div>
    </div>
  );
}

export function MarkBudget({
  from,
  fromBand,
  to,
  toBand,
  of = "40",
  paper,
}: {
  from?: string;
  fromBand?: string;
  to?: string;
  toBand?: string;
  of?: string;
  paper?: string;
}) {
  const fromN = Number(from);
  const toN = Number(to);
  const ofN = Number(of) || 40;
  const gap = Number.isFinite(fromN) && Number.isFinite(toN) ? toN - fromN : null;

  return (
    <div className={`my-5 ${ENTER}`}>
      <div className="flex flex-wrap items-stretch gap-2">
        <Anchor raw={from} band={fromBand} of={ofN} tone="text-foreground" />
        <Anchor raw={to} band={toBand} of={ofN} tone="text-emerald-600 dark:text-emerald-400" />
        {gap !== null && (
          <div className="flex-1 rounded-xl border border-primary/30 bg-primary/[0.07] px-4 py-3">
            <div className="font-mono text-2xl font-black text-primary">+{gap}</div>
            <div className="text-xs text-muted-foreground">marks between them</div>
          </div>
        )}
      </div>
      <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">
        Published by IELTS as indicative anchors for{paper ? ` ${paper}` : ""} whole bands only: &ldquo;the precise
        number of marks needed to achieve these band scores will vary slightly from test version to test
        version.&rdquo; No official raw score is published for a half band, so treat any single number for 7.5 as
        somebody&rsquo;s estimate and aim above it.
      </p>
    </div>
  );
}

/** The MDX component map for a chapter, closed over that chapter's corpus. */
export function bookComponents(corpus: ChapterCorpus) {
  function Worked({ cite, ask, children }: { cite?: string; ask?: string; children: ReactNode }) {
    const item = cite ? corpus.items[cite] : undefined;
    // A citation that did not resolve renders its reasoning as plain prose
    // rather than taking the page down. `books:validate` is where this is
    // meant to be caught, loudly, before anybody reads it.
    if (!item) return <ol className="my-5 space-y-2">{children}</ol>;
    return <WorkedFrame item={item} ask={ask}>{children}</WorkedFrame>;
  }

  function Problems({ cite }: { cite?: string }) {
    const set = cite ? corpus.sets[cite] : undefined;
    if (!set) return null;
    return <ProblemsCard set={set} />;
  }

  return { Worked, Trace, Problems, MarkBudget };
}
