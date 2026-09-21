import { describe, it, expect } from "vitest";
import { formatDailyPlanMessage, escapeHtml } from "./format-telegram";
import type { PlanTask } from "./plan";

const task = (over: Partial<PlanTask> = {}): PlanTask => ({
  id: "pt-1",
  title: "Reading: Cambridge 18 Test 1",
  type: "reading",
  timeEstimate: "1h",
  href: "/tests/reading/cambridge-18/1",
  ...over,
});

describe("escapeHtml", () => {
  it("escapes the five special characters", () => {
    expect(escapeHtml(`a & b < c > d " e ' f`)).toBe(
      "a &amp; b &lt; c &gt; d &quot; e &#39; f",
    );
  });
});

describe("formatDailyPlanMessage", () => {
  it("returns null when both plan and challenges are empty", () => {
    expect(formatDailyPlanMessage([])).toBeNull();
    expect(formatDailyPlanMessage([], { challenges: [] })).toBeNull();
  });

  it("renders plan tasks with absolute deep links", () => {
    const msg = formatDailyPlanMessage([task()], { name: "Ali Valiev" })!;
    expect(msg).toContain("Good morning, Ali");
    expect(msg).toContain("<b>Today</b>");
    expect(msg).toContain('href="https://imora.uz/tests/reading/cambridge-18/1"');
  });

  it("summarises count and time only once there is more than one task", () => {
    // A "1 task · 1h" header above a single line reading "· 1h" is the header
    // describing itself; the summary has to add something to be worth a row.
    expect(formatDailyPlanMessage([task()], {})!).not.toContain("1 task");
    const two = formatDailyPlanMessage(
      [task(), task({ id: "pt-2", timeEstimate: "30m" })],
      {},
    )!;
    expect(two).toContain("2 tasks");
    expect(two).toContain("1h 30m");
  });

  it("drops a skill prefix the emoji already states", () => {
    const msg = formatDailyPlanMessage([task({ title: "Reading: Cambridge 18 Test 1" })], {})!;
    expect(msg).toContain(">Cambridge 18 Test 1<");
    expect(msg).not.toContain(">Reading: Cambridge 18 Test 1<");
  });

  it("keeps a prefix that does not match the item's own skill", () => {
    // A listening task titled "Reading: …" is a cross-skill drill; the label is
    // information there, not repetition.
    const msg = formatDailyPlanMessage(
      [task({ type: "listening", title: "Reading: transcript follow-along" })],
      {},
    )!;
    expect(msg).toContain(">Reading: transcript follow-along<");
  });

  it("keeps a title that is nothing but its prefix", () => {
    const msg = formatDailyPlanMessage([task({ title: "Reading" })], {})!;
    expect(msg).toContain(">Reading<");
  });

  it("renders daily challenges even without plan tasks", () => {
    const msg = formatDailyPlanMessage([], {
      challenges: [
        {
          title: "Reading: True/False/Not Given",
          href: "/drills/true-false-not-given?source=daily",
          desc: "A fresh Daily reading drill",
          category: "reading",
        },
      ],
    })!;
    // With no plan, the challenges ARE today — they do not read as an extra.
    expect(msg).toContain("<b>Today</b>");
    expect(msg).not.toContain("Also today");
    expect(msg).toContain("True/False/Not Given");
    expect(msg).toContain("href=");
  });

  it("renders both study plan and challenges", () => {
    const msg = formatDailyPlanMessage([task()], {
      challenges: [
        {
          title: "Listening: Map labelling",
          href: "/drills/map-labeling?skill=listening",
          category: "listening",
        },
      ],
    })!;
    expect(msg).toContain("<b>Today</b>");
    expect(msg).toContain("<b>Also today</b>");
    expect(msg).toContain("Map labelling");
  });

  it("shows exam countdown and target band when provided", () => {
    const msg = formatDailyPlanMessage([task()], { daysToExam: 12, targetBand: 7.5 })!;
    expect(msg).toContain("12 days to exam");
    expect(msg).toContain("Band 7.5");
  });

  it("says exam today rather than counting zero days", () => {
    expect(formatDailyPlanMessage([task()], { daysToExam: 0 })!).toContain("exam today");
  });

  it("puts every item on one tappable line and no fake indentation", () => {
    const msg = formatDailyPlanMessage([task({ reason: "Your weakest type" })], {
      name: "Ali",
      challenges: [{ title: "Map labelling", href: "/drills/map-labeling", category: "listening" }],
    })!;
    // Leading spaces render inconsistently across Telegram clients; the link
    // and italic contrast is what separates a reason from a task.
    for (const line of msg.split("\n")) expect(line).toBe(line.trimStart());
    // Numbering as well as an emoji indexes the same line twice.
    expect(msg).not.toMatch(/^\d+\.\s/m);
  });

  it("always ends with a link back into the app", () => {
    // The inline keyboard button does not survive a forward and is easy to miss
    // under a long message; the text link always travels with the message.
    const msg = formatDailyPlanMessage([task()], {})!;
    expect(msg).toContain('<a href="https://imora.uz/home">Open Imora</a>');
    expect(msg.trimEnd().endsWith("</a>")).toBe(true);
  });

  it("escapes HTML in task titles", () => {
    const msg = formatDailyPlanMessage([task({ title: "A & B <script>" })], {})!;
    expect(msg).toContain("A &amp; B &lt;script&gt;");
    expect(msg).not.toContain("<script>");
  });

  it("puts the coach note first, escaped, with the drill it points at", () => {
    const msg = formatDailyPlanMessage([task()], {
      name: "Ali",
      coach: {
        text: "Your Matching Headings accuracy is 42% over 19 questions. Read first & last lines.",
        href: "/drills/matching-headings",
        hrefLabel: "Matching Headings drill",
      },
    })!;
    expect(msg.indexOf("Your coach")).toBeLessThan(msg.indexOf("<b>Today</b>"));
    expect(msg).toContain("Read first &amp; last lines.");
    expect(msg).toContain(
      '<a href="https://imora.uz/drills/matching-headings">Matching Headings drill</a>',
    );
  });

  it("sends a coach note even on a day with no plan and no challenges", () => {
    const msg = formatDailyPlanMessage([], { coach: { text: "Your Task Response average is band 5.5." } });
    expect(msg).toContain("Your Task Response average is band 5.5.");
    expect(formatDailyPlanMessage([], { coach: { text: "   " } })).toBeNull();
  });
});
