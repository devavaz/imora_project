// Pure formatter: study-plan tasks + daily challenges → Telegram HTML.
//
// Kept dependency-free (no server/firebase imports) so it's unit-testable.
// Bot webhook (/today) and the daily cron both use this.

import type { PlanTask, TaskType } from "./plan";

const APP_URL = (process.env.NEXT_PUBLIC_APP_URL ?? "https://get9.uz").replace(/\/$/, "");

const TYPE_EMOJI: Record<TaskType, string> = {
  listening: "🎧",
  reading: "📖",
  writing: "✍️",
  speaking: "🗣️",
  vocab: "🔤",
};

const CHALLENGE_EMOJI: Record<string, string> = {
  reading: "📖",
  listening: "🎧",
  writing: "✍️",
  speaking: "🗣️",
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
 * Absolute, HTML-attribute-safe URL. `&` in query strings must be `&amp;` for
 * Telegram HTML parse_mode.
 */
function absolute(href: string): string {
  const full = /^https?:\/\//i.test(href)
    ? href
    : `${APP_URL}${href.startsWith("/") ? "" : "/"}${href}`;
  return escapeHtml(full);
}

export interface TelegramChallengeLine {
  title: string;
  href: string;
  /** Short tip, e.g. "Your weak type" */
  desc?: string;
  category?: string;
}

export interface DailyMessageOptions {
  name?: string;
  dateLabel?: string;
  daysToExam?: number | null;
  targetBand?: number | null;
  pathHeadline?: string | null;
  /** Home daily challenges (optional). */
  challenges?: TelegramChallengeLine[];
}

/**
 * Build the HTML morning message. Returns `null` only when there are neither
 * plan tasks nor challenges (caller may send a rest-day note).
 */
export function formatDailyPlanMessage(
  tasks: PlanTask[],
  opts: DailyMessageOptions = {},
): string | null {
  const planTasks = tasks ?? [];
  const challenges = opts.challenges ?? [];
  if (planTasks.length === 0 && challenges.length === 0) return null;

  const lines: string[] = [];
  const hi = opts.name ? `, ${escapeHtml(opts.name.split(" ")[0])}` : "";
  lines.push(`☀️ <b>Good morning${hi}!</b>`);

  const meta: string[] = [];
  if (opts.dateLabel) meta.push(escapeHtml(opts.dateLabel));
  if (typeof opts.daysToExam === "number" && opts.daysToExam >= 0) {
    meta.push(
      opts.daysToExam === 0
        ? "🎯 Exam is today!"
        : `🎯 ${opts.daysToExam} days to your exam`,
    );
  }
  if (opts.targetBand) meta.push(`Band ${opts.targetBand.toFixed(1)}`);
  if (meta.length) lines.push(`<i>${meta.join(" · ")}</i>`);
  if (opts.pathHeadline) {
    lines.push(`🎯 <i>${escapeHtml(opts.pathHeadline)}</i>`);
  }

  if (planTasks.length > 0) {
    const totalMins = planTasks.reduce(
      (sum, t) => sum + parseMinutes(t.timeEstimate),
      0,
    );
    lines.push("");
    lines.push(
      `📋 <b>Study plan</b> — ${planTasks.length} task${planTasks.length === 1 ? "" : "s"}${
        totalMins ? ` · ~${formatMinutes(totalMins)}` : ""
      }:`,
    );
    lines.push("");

    planTasks.forEach((t, i) => {
      const emoji = TYPE_EMOJI[t.type] ?? "•";
      const time = t.timeEstimate ? ` <i>(${escapeHtml(t.timeEstimate)})</i>` : "";
      lines.push(
        `${i + 1}. ${emoji} <a href="${absolute(t.href)}">${escapeHtml(t.title)}</a>${time}`,
      );
      if (t.reason) lines.push(`    <i>${escapeHtml(t.reason)}</i>`);
    });
  }

  if (challenges.length > 0) {
    lines.push("");
    lines.push(`⚡ <b>Daily challenges</b> — ${challenges.length}:`);
    lines.push("");
    challenges.forEach((c, i) => {
      const emoji = CHALLENGE_EMOJI[c.category ?? ""] ?? "•";
      lines.push(
        `${i + 1}. ${emoji} <a href="${absolute(c.href)}">${escapeHtml(c.title)}</a>`,
      );
      if (c.desc) lines.push(`    <i>${escapeHtml(c.desc)}</i>`);
    });
  }

  lines.push("");
  lines.push(`👉 <a href="${absolute("/home")}">Open Get9 home</a>`);
  lines.push("<i>You've got this. One task at a time.</i>");

  return lines.join("\n");
}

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
