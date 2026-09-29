"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { Dialog } from "@base-ui/react/dialog";
import { ArrowUpRight, ChatCircleDots, Trash, X } from "@phosphor-icons/react";

import { cn } from "@/lib/utils";
import { COUNTRIES, FlagChip } from "@/components/admission/country-flags";
import { FOCUS_RING } from "@/components/admission/universities-shared";
import { formatDeadline } from "@/components/admission/UniversityList";
import {
  daysBetween,
  formatBand,
  progressOf,
  relativeDays,
  scheduleFor,
  tierFor,
  usd,
  bestCareer,
  careersFor,
  semesterTuition,
  type Application,
  type CareerIndex,
  type TaskKey,
} from "@/lib/admission/applications";
import { clearsBand, entryLabel, type UniRow } from "@/lib/admission/university-row";

import {
  ProgressRing,
  RIGHT_SHEET,
  SHEET_BACKDROP,
  STATUS_LABEL,
  StatusMark,
  TierBadge,
} from "./parts";

/**
 * One application, opened: its checklist first, then every cited figure.
 *
 * Two shapes, one body. On a wide screen it is `UniversityPanel`, the right
 * half of the board's split view, so the list stays in reach and switching
 * universities is one click rather than close-then-open. On a phone there is
 * no room for two columns, so it is `UniversityDrawer`: a full-height sheet
 * from the right — the panel shape `/job` and `/majors` use — over the board,
 * which stays exactly where the student left it when this closes.
 */
type BodyProps = {
  careers: CareerIndex;
  band: number | null;
  today: string;
  onTask: (key: TaskKey) => void;
  onRemove: () => void;
  onAsk: (about?: string) => void;
};

export function UniversityDrawer({
  uni,
  app,
  onClose,
  ...rest
}: BodyProps & {
  uni: UniRow | null;
  app: Application | null;
  onClose: () => void;
}) {
  const open = uni !== null && app !== null;

  return (
    <Dialog.Root open={open} onOpenChange={(next) => !next && onClose()}>
      <Dialog.Portal>
        <Dialog.Backdrop className={SHEET_BACKDROP} />
        <Dialog.Popup className={cn(RIGHT_SHEET, "max-w-xl")}>
          {open && <DrawerBody variant="sheet" uni={uni} app={app} {...rest} />}
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

export function UniversityPanel({
  uni,
  app,
  className,
  ...rest
}: BodyProps & {
  uni: UniRow;
  app: Application;
  className?: string;
}) {
  return (
    <aside
      aria-label={uni.name}
      className={cn("flex flex-col overflow-hidden", className)}
    >
      <DrawerBody key={uni.id} variant="panel" uni={uni} app={app} {...rest} />
    </aside>
  );
}

function DrawerBody({
  variant,
  uni,
  app,
  careers,
  band,
  today,
  onTask,
  onRemove,
  onAsk,
}: BodyProps & {
  variant: "sheet" | "panel";
  uni: UniRow;
  app: Application;
}) {
  const country = COUNTRIES[uni.country];
  const tasks = scheduleFor(uni, app, today);
  const progress = progressOf(app);
  const days = daysBetween(today, uni.deadline);
  const programs = careersFor(uni, careers);
  const best = bestCareer(uni, careers);
  const passed = days < 0;
  const sheet = variant === "sheet";
  const place = `${uni.city}, ${country.name} · ${uni.level === "bachelor" ? "Bachelor's" : "Master's"}`;

  return (
    <>
      <header className={cn("relative border-b border-border/60 px-6 pb-4 pt-5", sheet && "pr-14")}>
        <div className="flex items-start gap-3">
          <FlagChip code={uni.country} className="mt-1 h-[17px] w-[26px] flex-none" />
          <div className="min-w-0">
            {sheet ? (
              <>
                <Dialog.Title className={TITLE}>{uni.name}</Dialog.Title>
                <Dialog.Description className={SUBTITLE}>{place}</Dialog.Description>
              </>
            ) : (
              <>
                <h2 className={TITLE}>{uni.name}</h2>
                <p className={SUBTITLE}>{place}</p>
              </>
            )}
            <div className="mt-2.5 flex flex-wrap items-center gap-2">
              <TierBadge tier={tierFor(uni, band)} />
              <span
                className={cn(
                  "rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ring-inset",
                  passed
                    ? "bg-secondary text-muted-foreground ring-border"
                    : days <= 30
                      ? "bg-red-50 text-red-700 ring-red-200"
                      : "bg-card text-foreground/75 ring-border",
                )}
              >
                {passed
                  ? "Deadline passed"
                  : `${uni.deadlineExpected ? "Expected deadline" : "Deadline"} ${relativeDays(days)}`}
              </span>
            </div>
          </div>
        </div>
        {sheet && (
          <Dialog.Close
            className={cn(
              "absolute right-4 top-4 flex h-8 w-8 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-black/[0.04] hover:text-foreground",
              FOCUS_RING,
            )}
          >
            <X className="h-4 w-4" />
            <span className="sr-only">Close</span>
          </Dialog.Close>
        )}
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">
        {/* The checklist leads: it is the work, and the reason this page
            exists. Everything under it is reference. */}
        <section>
          <div className="flex items-center justify-between gap-4">
            <div className="min-w-0">
              <h3 className="text-[15px] font-semibold tracking-tight text-foreground">Checklist</h3>
              <p className="mt-0.5 text-[12px] text-muted-foreground">
                <span className="font-semibold tabular-nums text-foreground/80">
                  {progress.done} of {progress.total} done
                </span>
                {" · "}dates counted back from the {formatDeadline(uni.deadline)}
                {uni.deadlineExpected ? " expected" : ""} deadline
              </p>
            </div>
            <ProgressRing done={progress.done} total={progress.total} size={42} />
          </div>

          <ul className="mt-3 space-y-1">
            {tasks.map((t) => (
              <li key={t.key} className="group flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onTask(t.key)}
                  className={cn(
                    "flex min-w-0 flex-1 items-center gap-3 rounded-xl px-2.5 py-2.5 text-left transition-colors hover:bg-secondary/70",
                    FOCUS_RING,
                  )}
                  aria-label={`${t.label}: ${STATUS_LABEL[t.status]}. Tap to change.`}
                >
                  <StatusMark status={t.status} />
                  <span className="min-w-0 flex-1">
                    <span
                      className={cn(
                        "block text-[13.5px] font-medium leading-snug",
                        t.status === "done" ? "text-muted-foreground line-through" : "text-foreground",
                      )}
                    >
                      {t.label}
                    </span>
                    <span className="block text-[11.5px] leading-snug text-muted-foreground">{t.hint}</span>
                  </span>
                  <span
                    className={cn(
                      "shrink-0 text-[11.5px] font-medium tabular-nums",
                      t.late && !passed ? "text-red-600" : "text-muted-foreground",
                    )}
                  >
                    {t.status === "done" ? "Done" : formatDeadline(t.due).replace(/ \d{4}$/, "")}
                  </span>
                </button>
                {t.key === "essay" && (
                  <Link
                    href={`/admission/applications/essay/${uni.id}`}
                    className={cn(
                      "flex h-8 shrink-0 items-center gap-1 rounded-full px-3 text-[12px] font-semibold text-foreground transition-colors hover:bg-secondary/70",
                      FOCUS_RING,
                    )}
                  >
                    Write
                  </Link>
                )}
                <button
                  type="button"
                  onClick={() => onAsk(t.label)}
                  title="Ask your mentor about this"
                  className={cn(
                    "flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-muted-foreground/60 opacity-100 transition hover:bg-brand-surface hover:text-brand-primary md:opacity-0 md:group-hover:opacity-100 md:focus-visible:opacity-100",
                    FOCUS_RING,
                  )}
                >
                  <ChatCircleDots className="h-4 w-4" />
                  <span className="sr-only">Ask mentor about {t.label}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>

        {/* Facts */}
        <h3 className="mt-7 text-[13px] font-semibold text-foreground">At a glance</h3>
        <dl className="mt-1 divide-y divide-border/40 border-y border-border/40 px-1">
          <Fact label="Entry band">
            {entryLabel(uni)}
            {band !== null && uni.band !== null && (
              <span className={cn("ml-1.5 text-[12px] font-medium", clearsBand(uni, band) ? "text-brand-primary" : "text-amber-700")}>
                {clearsBand(uni, band) ? "you clear it" : `${formatBand(uni.band - band)} to go`}
              </span>
            )}
          </Fact>
          {uni.altProof.length > 0 && <Fact label="Also accepts">{uni.altProof.join(", ")}</Fact>}
          <Fact label="Tuition">
            {usd(semesterTuition(uni))}
            <span className="font-medium text-muted-foreground"> / semester</span>
          </Fact>
          {uni.scholarship && (
            <Fact label="Scholarship">
              <span className="text-brand-primary">Covers up to {uni.scholarship.coveragePercent}%</span>
              <span className="block text-[12px] font-normal text-muted-foreground">{uni.scholarship.name}</span>
            </Fact>
          )}
          <Fact label="Intake">{uni.intake}</Fact>
          <Fact label="Taught in">{uni.language}</Fact>
        </dl>

        {/* What the degree leads to, below the facts: useful for choosing,
            but not what a student opens an application to do. */}
        {programs.length > 0 && (
          <>
            <h3 className="mt-7 text-[13px] font-semibold text-foreground">What you can study</h3>
            {best && (
              <p className="mt-1 text-[12px] leading-snug text-muted-foreground">
                Best starting pay in {country.name}:{" "}
                <span className="font-semibold tabular-nums text-[#357F03]">{usd(best.usd)}/mo</span> as{" "}
                <span className="font-medium text-foreground/80">{best.job}</span> · after {best.program}
              </p>
            )}
            <ul className="mt-1 divide-y divide-border/40 border-y border-border/40">
              {programs.map((p) => (
                <li key={p.name}>
                  {p.top ? (
                    <Link
                      href={p.top.href}
                      className={cn("group flex items-center gap-3 px-1 py-2.5 hover:bg-secondary/50", FOCUS_RING)}
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[13.5px] font-medium text-foreground">{p.name}</span>
                        <span className="block truncate text-[11.5px] text-muted-foreground">→ {p.top.name}</span>
                      </span>
                      <span className="link-logo shrink-0 text-[14px] font-bold tabular-nums">
                        {usd(p.top.usd)}
                        <span className="text-[11.5px] font-medium text-muted-foreground">/mo</span>
                      </span>
                    </Link>
                  ) : (
                    <span className="flex items-center px-1 py-2.5 text-[13.5px] font-medium text-foreground/75">
                      {p.name}
                    </span>
                  )}
                </li>
              ))}
            </ul>
            <p className="mt-2 text-[11.5px] text-muted-foreground">
              First-year pay for that role in {country.name}, estimated from the Job Map.
            </p>
          </>
        )}

        {uni.sources && uni.sources.length > 0 && (
          <>
            <h3 className="mt-6 text-[13px] font-semibold text-foreground">Sources</h3>
            <ul className="mt-2 space-y-1.5">
              {/* One page can back several fields, so a URL repeats. */}
              {uni.sources.map((s, i) => (
                <li key={`${s.url}-${i}`}>
                  <a
                    href={s.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="group flex items-start gap-1.5 text-[12px] leading-snug text-muted-foreground hover:text-foreground"
                  >
                    <ArrowUpRight className="mt-0.5 h-3 w-3 shrink-0" />
                    <span>
                      <span className="group-hover:underline">{s.title}</span>
                      <span className="text-muted-foreground/60"> · checked {formatDeadline(s.checked)}</span>
                    </span>
                  </a>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>

      <footer className="flex items-center gap-2 border-t border-border/60 px-5 pb-3 pt-3.5">
        <button
          type="button"
          onClick={() => onAsk()}
          className="btn-solid btn-solid-sm inline-flex flex-1 items-center justify-center gap-2 px-4 text-sm font-bold"
        >
          <ChatCircleDots weight="bold" className="h-4 w-4" /> Message mentor
        </button>
        <a
          href={uni.website}
          target="_blank"
          rel="noopener noreferrer"
          className="btn-ghost btn-ghost-sm inline-flex items-center gap-1.5 px-4 text-sm font-bold"
        >
          Apply page <ArrowUpRight weight="bold" className="h-3.5 w-3.5" />
        </a>
        <button
          type="button"
          onClick={onRemove}
          title="Remove from my list"
          className={cn(
            "mb-[3px] flex h-[38px] w-[38px] items-center justify-center rounded-[10px] text-muted-foreground transition hover:bg-red-50 hover:text-red-600",
            FOCUS_RING,
          )}
        >
          <Trash className="h-4 w-4" />
          <span className="sr-only">Remove from my list</span>
        </button>
      </footer>
    </>
  );
}

const TITLE = "text-[16px] font-semibold leading-snug tracking-tight text-foreground";
const SUBTITLE = "mt-0.5 text-[12px] text-muted-foreground";

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-2.5">
      <dt className="shrink-0 text-[12.5px] text-muted-foreground">{label}</dt>
      <dd className="text-right text-[13px] font-semibold tabular-nums text-foreground">{children}</dd>
    </div>
  );
}
