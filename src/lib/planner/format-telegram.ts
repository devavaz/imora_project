// Pure formatter: turns a day's study-plan tasks into a Telegram message.
//
// Kept dependency-free (no server/firebase imports) so it's unit-testable and
// can run anywhere. The bot webhook and the daily cron both call this so the
// morning push and the on-demand `/today` reply never drift apart.

import type { PlanTask, TaskType } from "./plan";

const APP_URL = (process.env.NEXT_PUBLIC_APP_URL ?? "https://get9.uz").replace(/\/$/, "");

const TYPE_EMOJI: Record<TaskType, string> = {
  listening: "🎧",
  reading: "📖",
  writing: "✍️",
  speaking: "🗣️",
  vocab: "🔤",
};

/** Escape the five characters Telegram's HTML parse_mode treats specially. */
export function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * Absolute, HTML-attribute-safe URL for a plan task's relative href
 * (`/drills/...`, `/tests/...`). The `&` in query strings must be `&amp;` for
 * Telegram's HTML parse_mode, or the link truncates at the first `&`.
 */
function absolute(href: string): string {
  const full = /^https?:\/\//i.test(href)
    ? href
    : `${APP_URL}${href.startsWith("/") ? "" : "/"}${href}`;
  return escapeHtml(full);
}

export interface DailyMessageOptions {
  /** The user's display name, for the greeting. */
  name?: string;
  /** Human date label, e.g. "Thursday, 9 Jul" (already localised by caller). */
  dateLabel?: string;
  /** Whole days until the exam; omit/negative to hide the countdown. */
  daysToExam?: number | null;
  /** Target band, e.g. 7.5 — shown next to the countdown when present. */
  targetBand?: number | null;
  /** Optional band-gap path headline, e.g. "Band 6.0 → 7.0 · Writing is the lever". */
  pathHeadline?: string | null;
}

/**
 * Build the HTML message body for a day of tasks. Returns `null` when there are
 * no tasks (caller decides whether to send a rest-day note or stay silent).
 */
export function formatDailyPlanMessage(
  tasks: PlanTask[],
  opts: DailyMessageOptions = {},
): string | null {
  if (!tasks || tasks.length === 0) return null;

  const lines: string[] = [];
  const hi = opts.name ? `, ${escapeHtml(opts.name.split(" ")[0])}` : "";
  lines.push(`☀️ <b>Good morning${hi}!</b>`);

  const meta: string[] = [];
  if (opts.dateLabel) meta.push(escapeHtml(opts.dateLabel));
  if (typeof opts.daysToExam === "number" && opts.daysToExam >= 0) {
    meta.push(opts.daysToExam === 0 ? "🎯 Exam is today!" : `🎯 ${opts.daysToExam} days to your exam`);
  }
  if (opts.targetBand) meta.push(`Band ${opts.targetBand.toFixed(1)}`);
  if (meta.length) lines.push(`<i>${meta.join(" · ")}</i>`);
  if (opts.pathHeadline) {
    lines.push(`🎯 <i>${escapeHtml(opts.pathHeadline)}</i>`);
  }

  const totalMins = tasks.reduce((sum, t) => sum + parseMinutes(t.timeEstimate), 0);
  lines.push("");
  lines.push(`Today's plan — <b>${tasks.length} task${tasks.length === 1 ? "" : "s"}</b>${totalMins ? ` · ~${formatMinutes(totalMins)}` : ""}:`);
  lines.push("");

  tasks.forEach((t, i) => {
    const emoji = TYPE_EMOJI[t.type] ?? "•";
    const time = t.timeEstimate ? ` <i>(${escapeHtml(t.timeEstimate)})</i>` : "";
    lines.push(`${i + 1}. ${emoji} <a href="${absolute(t.href)}">${escapeHtml(t.title)}</a>${time}`);
    if (t.reason) lines.push(`    <i>${escapeHtml(t.reason)}</i>`);
  });

  lines.push("");
  lines.push(`👉 <a href="${absolute("/home")}">Open your study plan</a>`);
  lines.push("<i>You've got this. One task at a time.</i>");

  return lines.join("\n");
}

/** "20m" | "1h" | "1h 30m" → minutes. Best-effort; unknown → 0. */
function parseMinutes(estimate?: string): number {
  if (!estimate) return 0;
  let mins = 0;
  const h = estimate.match(/(\d+)\s*h/i);
  const m = estimate.match(/(\d+)\s*m/i);
  if (h) mins += parseInt(h[1], 10) * 60;
  if (m) mins += parseInt(m[1], 10);
  return mins;
}

function formatMinutes(mins: number): string {
  if (mins < 60) return `${mins}m`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m ? `${h}h ${m}m` : `${h}h`;
}
