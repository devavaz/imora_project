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
    expect(msg).toContain("Good morning, Ali!");
    expect(msg).toContain("Study plan");
    expect(msg).toContain("1 task");
    expect(msg).toContain('href="https://imora.uz/tests/reading/cambridge-18/1"');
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
    expect(msg).toContain("Daily challenges");
    expect(msg).toContain("Reading: True/False/Not Given");
    expect(msg).toContain("href=");
    expect(msg).not.toContain("Study plan");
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
    expect(msg).toContain("Study plan");
    expect(msg).toContain("Daily challenges");
    expect(msg).toContain("Map labelling");
  });

  it("shows exam countdown and target band when provided", () => {
    const msg = formatDailyPlanMessage([task()], { daysToExam: 12, targetBand: 7.5 })!;
    expect(msg).toContain("12 days to your exam");
    expect(msg).toContain("Band 7.5");
  });

  it("escapes HTML in task titles", () => {
    const msg = formatDailyPlanMessage([task({ title: "A & B <script>" })], {})!;
    expect(msg).toContain("A &amp; B &lt;script&gt;");
    expect(msg).not.toContain("<script>");
  });
});
