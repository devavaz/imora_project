import { describe, it, expect } from "vitest";
import { formatDailyPlanMessage, escapeHtml } from "./format-telegram";
import type { PlanTask } from "./plan";

const task = (over: Partial<PlanTask> = {}): PlanTask => ({
  id: "pt-1",
  title: "Reading: Cambridge 18 Test 1",
  type: "reading",
  timeEstimate: "1h",
  href: "/tests/reading?book=cambridge-18&test=1",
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
  it("returns null for an empty day", () => {
    expect(formatDailyPlanMessage([])).toBeNull();
  });

  it("renders one line per task with an absolute deep link", () => {
    const msg = formatDailyPlanMessage([task()], { name: "Ali Valiev" })!;
    expect(msg).toContain("Good morning, Ali!");
    expect(msg).toContain("1 task");
    expect(msg).toContain('href="https://get9.uz/tests/reading?book=cambridge-18&amp;test=1"');
    expect(msg).toContain("Reading: Cambridge 18 Test 1");
  });

  it("shows exam countdown and target band when provided", () => {
    const msg = formatDailyPlanMessage([task()], { daysToExam: 12, targetBand: 7.5 })!;
    expect(msg).toContain("12 days to your exam");
    expect(msg).toContain("Band 7.5");
  });

  it("says exam is today at zero days", () => {
    const msg = formatDailyPlanMessage([task()], { daysToExam: 0 })!;
    expect(msg).toContain("Exam is today");
  });

  it("sums time estimates across tasks", () => {
    const msg = formatDailyPlanMessage(
      [task({ timeEstimate: "1h" }), task({ id: "pt-2", timeEstimate: "30m" })],
      {},
    )!;
    expect(msg).toContain("2 tasks");
    expect(msg).toContain("~1h 30m");
  });

  it("escapes HTML in task titles", () => {
    const msg = formatDailyPlanMessage([task({ title: "A & B <script>" })], {})!;
    expect(msg).toContain("A &amp; B &lt;script&gt;");
    expect(msg).not.toContain("<script>");
  });
});
