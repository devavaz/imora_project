// Pure formatter: study-plan tasks + daily challenges → Telegram HTML.
//
// Kept dependency-free (no server/firebase imports) so it's unit-testable.
// Bot webhook (/today) and the daily cron both use this.

import type { PlanTask, TaskType } from "./plan";

const APP_URL = (process.env.NEXT_PUBLIC_APP_URL ?? "https://imora.uz").replace(/\/$/, "");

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
  /** Today's coach note (`lib/ai/coach.ts`), with the drill it points at. */
  coach?: { text: string; href?: string | null; hrefLabel?: string | null } | null;
}

/**
 * Strip a skill prefix the emoji already conveys.
 *
 * Titles arrive as "Reading: Cambridge 18 Test 1", and the line renders with a
 * 📖 in front of it — so the word "Reading" is said twice before the reader
 * reaches anything specific to the task. Only ever strips a prefix that matches
 * the item's OWN type, so "Reading: ..." on a listening task (a cross-skill
 * drill) keeps its label, and a title that is nothing but its prefix is left
 * alone rather than reduced to an empty link.
 */
const PREFIX: Record<string, RegExp> = {
  listening: /^listening\s*[:\u2014-]\s*/i,
  reading: /^reading\s*[:\u2014-]\s*/i,
  writing: /^writing\s*[:\u2014-]\s*/i,
  speaking: /^speaking\s*[:\u2014-]\s*/i,
  vocab: /^vocab(ulary)?\s*[:\u2014-]\s*/i,
};

function trimLabel(title: string, kind?: string): string {
  const re = kind ? PREFIX[kind] : undefined;
  if (!re) return title;
  const short = title.replace(re, "").trim();
  return short.length > 0 ? short : title;
}

/** `emoji <a>title</a> · time` — one tappable line per thing to do. */
function itemLine(opts: {
  emoji: string;
  title: string;
  href: string;
  kind?: string;
  time?: string;
}): string {
  const title = escapeHtml(trimLabel(opts.title, opts.kind));
  const time = opts.time ? ` · ${escapeHtml(opts.time)}` : "";
  return `${opts.emoji} <a href="${absolute(opts.href)}">${title}</a>${time}`;
}

/**
 * Build the HTML morning message. Returns `null` only when there are no plan
 * tasks, no challenges and no coach note (caller may send a rest-day note).
 *
 * Shape is deliberately flat. This is read on a phone, half-awake, and its only
 * job is to get one thing tapped — so the layout leans on what Telegram renders
 * natively rather than on characters pretending to be layout:
 *
 *   • Titles are links (blue) and reasons are italic (grey). That contrast
 *     already separates them, so neither needs a number, a bullet or leading
 *     spaces — Telegram collapses fake indentation inconsistently across
 *     clients anyway.
 *   • The per-item emoji IS the marker. Numbering as well as an icon indexes
 *     the same line twice, and with two lists both restarting at 1 the numbers
 *     stopped identifying anything.
 *   • Counts live in the section header, where they set expectations, and
 *     nowhere else.
 */
export function formatDailyPlanMessage(
  tasks: PlanTask[],
  opts: DailyMessageOptions = {},
): string | null {
  const planTasks = tasks ?? [];
  const challenges = opts.challenges ?? [];
  const coach = opts.coach?.text?.trim() ? opts.coach : null;
  if (planTasks.length === 0 && challenges.length === 0 && !coach) return null;

  const lines: string[] = [];

  const hi = opts.name ? `, ${escapeHtml(opts.name.split(" ")[0])}` : "";
  lines.push(`☀️ <b>Good morning${hi}</b>`);

  // One quiet context line instead of three. Date, target and countdown are
  // reference, not instruction — they earn a single grey row between them.
  const meta: string[] = [];
  if (opts.dateLabel) meta.push(escapeHtml(opts.dateLabel));
  if (opts.targetBand) meta.push(`Band ${opts.targetBand.toFixed(1)}`);
  if (typeof opts.daysToExam === "number" && opts.daysToExam >= 0) {
    meta.push(
      opts.daysToExam === 0 ? "🎯 exam today" : `🎯 ${opts.daysToExam} days to exam`,
    );
  }
  if (meta.length) lines.push(`<i>${meta.join(" · ")}</i>`);

  // The coach note goes first: it is the one part written for this reader
  // from their own numbers, and it ends on the drill it wants tapped.
  if (coach) {
    lines.push("");
    lines.push("🎙️ <b>Your coach</b>");
    lines.push(escapeHtml(coach.text.trim()));
    if (coach.href && coach.hrefLabel) {
      lines.push(`▶️ <a href="${absolute(coach.href)}">${escapeHtml(coach.hrefLabel)}</a>`);
    }
  }

  if (planTasks.length > 0) {
    // "1 task · 30m" above a single line that already reads "· 30m" is the
    // header describing itself. The summary only informs once there is more
    // than one thing to add up.
    const totalMins = planTasks.reduce((sum, t) => sum + parseMinutes(t.timeEstimate), 0);
    const summary =
      planTasks.length > 1
        ? ` <i>· ${planTasks.length} tasks${totalMins ? ` · ${formatMinutes(totalMins)}` : ""}</i>`
        : "";
    lines.push("");
    lines.push(`📋 <b>Today</b>${summary}`);
    for (const t of planTasks) {
      lines.push(
        itemLine({
          emoji: TYPE_EMOJI[t.type] ?? "•",
          title: t.title,
          href: t.href,
          kind: t.type,
          time: t.timeEstimate,
        }),
      );
      if (t.reason) lines.push(`<i>${escapeHtml(t.reason)}</i>`);
    }
  }

  if (challenges.length > 0) {
    lines.push("");
    lines.push(planTasks.length > 0 ? "⚡ <b>Also today</b>" : "📋 <b>Today</b>");
    for (const c of challenges) {
      lines.push(
        itemLine({
          emoji: CHALLENGE_EMOJI[c.category ?? ""] ?? "•",
          title: c.title,
          href: c.href,
          kind: c.category,
        }),
      );
      if (c.desc) lines.push(`<i>${escapeHtml(c.desc)}</i>`);
    }
  }

  // The path headline is the one piece of narrative worth keeping, and it reads
  // as encouragement at the end where the old fixed sign-off used to sit.
  if (opts.pathHeadline) {
    lines.push("");
    lines.push(`🧭 <i>${escapeHtml(opts.pathHeadline)}</i>`);
  }

  // The inline keyboard already carries an "Open Imora" button, but a button is
  // easy to miss under a long message and does not survive a forward. A plain
  // link costs one line and always travels with the text.
  lines.push("");
  lines.push(`📚 <a href="${absolute("/home")}">Open Imora</a>`);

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
