// Pure half of the admission nudge: which package to talk about, what is left
// in it, and the message that says so.
//
// Kept free of `db` and the Bot API — like `planner/format-telegram` one folder
// over — so the wording and the cadence rule are unit-testable without standing
// up a database. The sending half is `./admission`.

import { escapeHtml } from "@/lib/planner/format-telegram";
import { findAdmissionPackage } from "@/data/admission/packages";
import { planItemKey } from "@/lib/admission/plan-items";
import { packageLessons } from "@/lib/admission/plan-server";

const APP_URL = (process.env.NEXT_PUBLIC_APP_URL ?? "https://imora.uz").replace(/\/$/, "");

/**
 * This message is written in Uzbek while the daily study-plan message is in
 * English, and that is deliberate rather than an oversight: every line of it is
 * lesson text, and the admission library is Uzbek. Wrapping Uzbek steps in
 * English chrome is the exact mistake the note pad shipped with — "Saving…"
 * above "Saqlandi" — so each message stays in one language end to end instead
 * of the two meeting inside a sentence.
 */

/** Long enough to be useful in a notification, short enough to act on. */
const MAX_ITEMS = 6;

export interface AdmissionSendResult {
  sent: boolean;
  reason?: "not-linked" | "nothing-open" | "send-failed";
}

interface OpenLesson {
  title: string;
  href: string;
  items: string[];
}

/** The outstanding steps of one package, in lesson order. */
export async function openStepsFor(
  packageSlug: string,
  items: Record<string, true>,
): Promise<{ title: string; lessons: OpenLesson[]; open: number } | null> {
  const pkg = findAdmissionPackage(packageSlug);
  if (!pkg) return null;

  const lessons: OpenLesson[] = [];
  let open = 0;

  // One package's bodies, loaded because this reader is working on it — the
  // reminder used to reach the whole 4.2MB library to write one message.
  for (const lesson of await packageLessons(pkg)) {
    const outstanding = lesson.items
      .filter((item) => !items[planItemKey(pkg.slug, lesson.slug, item.id)])
      .map((item) => item.text);
    open += outstanding.length;
    if (outstanding.length > 0) {
      lessons.push({
        title: lesson.title,
        href: `/admission/packages/${pkg.slug}/${lesson.slug}`,
        items: outstanding,
      });
    }
  }

  return { title: pkg.title, lessons, open };
}

/**
 * Which package a nudge should be about.
 *
 * The one the reader last ticked something in, when it still has work left —
 * that is the thread they are actually pulling. Otherwise whichever has the
 * most outstanding, which is where a reminder does the most good.
 */
export function focusPackage(
  packages: Record<string, { done: number; total: number }>,
  preferred?: string | null,
): string | null {
  if (preferred && packages[preferred] && packages[preferred].total > packages[preferred].done) {
    return preferred;
  }
  let best: string | null = null;
  let bestOpen = 0;
  for (const [slug, progress] of Object.entries(packages)) {
    const open = progress.total - progress.done;
    if (open > bestOpen) {
      best = slug;
      bestOpen = open;
    }
  }
  return best;
}

/** The message body, or null when there is nothing outstanding to send. */
export async function formatAdmissionPlanMessage(
  packageSlug: string,
  items: Record<string, true>,
  opts: { name?: string | null } = {},
): Promise<string | null> {
  const pkg = await openStepsFor(packageSlug, items);
  if (!pkg || pkg.open === 0) return null;

  const hi = opts.name ? `, ${escapeHtml(opts.name.split(" ")[0])}` : "";
  const lines: string[] = [
    `🎓 <b>${escapeHtml(pkg.title)}${hi ? ` —${hi}` : ""}</b>`,
    `<i>${pkg.open} ta qadam qoldi</i>`,
  ];

  let shown = 0;
  for (const lesson of pkg.lessons) {
    if (shown >= MAX_ITEMS) break;
    lines.push("");
    lines.push(`<a href="${APP_URL}${lesson.href}">${escapeHtml(lesson.title)}</a>`);
    for (const item of lesson.items) {
      if (shown >= MAX_ITEMS) break;
      // Telegram has no checkbox, and a "☐" renders as tofu on several
      // clients — a dash reads as a list everywhere.
      lines.push(`— ${escapeHtml(item)}`);
      shown++;
    }
  }

  if (pkg.open > shown) {
    lines.push("");
    lines.push(`<i>…va yana ${pkg.open - shown} ta.</i>`);
  }

  lines.push("");
  // The steps live inside the lessons themselves — there is no plan page to
  // send anyone to any more — so the closing link opens the package whose steps
  // this message just listed.
  lines.push(`✅ <a href="${APP_URL}/admission/packages/${packageSlug}">Paketni ochish</a>`);

  return lines.join("\n");
}

/** Days between admission nudges. A checklist does not move daily. */
export const NUDGE_GAP_DAYS = 3;

/**
 * Whether today is a day to nudge this reader.
 *
 * Gated on the profile's own scalars so the sweep can decide without reading
 * the plan document for everyone it passes — only for the few it will send to.
 */
export function admissionNudgeDue(
  profile: Record<string, unknown>,
  localDate: string,
  gapDays: number = NUDGE_GAP_DAYS,
): boolean {
  const open = profile.admissionOpenTasks;
  if (typeof open !== "number" || open <= 0) return false;

  const last = profile.admissionNudgeDate;
  if (typeof last !== "string" || !last) return true;
  if (last >= localDate) return false;

  const days = Math.round(
    (Date.parse(`${localDate}T00:00:00Z`) - Date.parse(`${last}T00:00:00Z`)) / 86_400_000,
  );
  return Number.isFinite(days) && days >= gapDays;
}
