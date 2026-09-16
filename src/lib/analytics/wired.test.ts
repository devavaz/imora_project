import fs from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

/**
 * Every declared event must actually be sent from somewhere.
 *
 * `events.ts` is the taxonomy and reads as a funnel — account, activation, the
 * AI wall, money, invites. Three of its names had never been fired from
 * anywhere: `exam_started`, `drill_completed` and `onboarding_completed`. The
 * result was not a missing dashboard, it was a *plausible* one: the funnel
 * rendered, the surviving steps had numbers under them, and the two activation
 * steps in the middle simply read as zero — indistinguishable from a product
 * nobody was using. The taxonomy is the thing that makes a gap invisible,
 * because declaring the name feels like most of the work.
 *
 * So the union is parsed out of the source rather than imported: a type is
 * erased at runtime, and the whole point is to check the *text* of one file
 * against the text of the rest.
 */

const ROOT = process.cwd();
const EVENTS_FILE = "src/lib/analytics/events.ts";

/** Pull the string literals out of the `AnalyticsEvent` union. */
function declaredEvents(): string[] {
  const src = fs.readFileSync(path.join(ROOT, EVENTS_FILE), "utf8");
  const union = src.match(/export type AnalyticsEvent =([\s\S]*?);/);
  if (!union) throw new Error("AnalyticsEvent union not found — did it move?");
  return [...union[1].matchAll(/"([a-z_]+)"/g)].map((m) => m[1]);
}

/** Every `.ts`/`.tsx` under src, except the taxonomy and the tests. */
function sourceFiles(dir: string, out: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      sourceFiles(full, out);
      continue;
    }
    if (!/\.tsx?$/.test(entry.name)) continue;
    if (/\.test\.tsx?$/.test(entry.name)) continue;
    if (path.relative(ROOT, full) === EVENTS_FILE) continue;
    out.push(full);
  }
  return out;
}

const CORPUS = sourceFiles(path.join(ROOT, "src"))
  .map((f) => fs.readFileSync(f, "utf8"))
  .join("\n");

const DECLARED = declaredEvents();

describe("the analytics taxonomy", () => {
  it("found the union", () => {
    expect(DECLARED.length).toBeGreaterThan(10);
    expect(DECLARED).toContain("payment_confirmed");
  });

  it.each(DECLARED)("fires %s from somewhere", (event) => {
    expect(CORPUS).toContain(`"${event}"`);
  });

  /**
   * The funnel this module exists to answer — of the people who sign up, how
   * many reach the paywall and how many pay — needs every step between its
   * ends, not just the ends. Named explicitly so deleting a call site is a
   * decision someone has to make here rather than an accident.
   */
  it("keeps every step of the signup → payment funnel instrumented", () => {
    const funnel = [
      "signed_up",
      "onboarding_completed",
      "drill_completed",
      "paywall_viewed",
      "checkout_started",
      "payment_confirmed",
    ];
    for (const step of funnel) {
      expect(DECLARED, `${step} left the taxonomy`).toContain(step);
      expect(CORPUS, `${step} is declared but never sent`).toContain(`"${step}"`);
    }
  });

  /** Abandonment is `exam_started` minus `exam_submitted`; one is useless alone. */
  it("keeps both halves of the exam-abandonment pair", () => {
    expect(CORPUS).toContain('"exam_started"');
    expect(CORPUS).toContain('"exam_submitted"');
  });
});
