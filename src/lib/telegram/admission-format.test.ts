import { describe, expect, it } from "vitest";

import { admissionNudgeDue, focusPackage, formatAdmissionPlanMessage } from "./admission-format";
import { lessonActionItems, planItemKey } from "@/lib/admission/plan-items";
import { packageBodies } from "@/data/admission/bodies";
import { findAdmissionPackage, isLessonPublished } from "@/data/admission/packages";

/** Real content, so the message is exercised against what actually ships. */
async function firstLessonWithItems(slug: string) {
  const pkg = findAdmissionPackage(slug)!;
  const bodies = await packageBodies(slug);
  for (const lesson of pkg.lessons.filter(isLessonPublished)) {
    const items = lessonActionItems(bodies[lesson.slug] ?? []);
    if (items.length > 0) return { lesson, items };
  }
  throw new Error(`no action items in ${slug}`);
}

describe("focusPackage", () => {
  const packages = {
    italy: { done: 2, total: 10 },
    germany: { done: 1, total: 30 },
    finland: { done: 4, total: 4 },
  };

  it("prefers the package the reader last touched", async () => {
    expect(focusPackage(packages, "italy")).toBe("italy");
  });

  it("falls past a finished package to the one with the most left", async () => {
    // Nudging about a package with nothing outstanding is the one message that
    // is guaranteed to be useless.
    expect(focusPackage(packages, "finland")).toBe("germany");
  });

  it("falls back to the most outstanding when nothing is preferred", async () => {
    expect(focusPackage(packages, null)).toBe("germany");
  });

  it("has nothing to say when every package is done", async () => {
    expect(focusPackage({ finland: { done: 4, total: 4 } }, "finland")).toBeNull();
    expect(focusPackage({}, null)).toBeNull();
  });
});

describe("formatAdmissionPlanMessage", () => {
  it("is null once the package has nothing outstanding", async () => {
    const pkg = findAdmissionPackage("italy")!;
    const ticked: Record<string, true> = {};
    const bodies = await packageBodies("italy");
    for (const lesson of pkg.lessons.filter(isLessonPublished)) {
      for (const item of lessonActionItems(bodies[lesson.slug] ?? [])) {
        ticked[planItemKey("italy", lesson.slug, item.id)] = true;
      }
    }
    expect(await formatAdmissionPlanMessage("italy", ticked)).toBeNull();
  });

  it("lists outstanding steps under their lesson, and fits Telegram's limit", async () => {
    const { lesson, items } = await firstLessonWithItems("italy");
    const msg = (await formatAdmissionPlanMessage("italy", {}, { name: "Aziz Karimov" }))!;

    expect(msg).toContain("Aziz");
    expect(msg).toContain(lesson.title);
    expect(msg).toContain(items[0].text);
    expect(msg).toContain("/admission/packages/italy");
    expect(msg.length).toBeLessThanOrEqual(4096);
  });

  it("caps the list and says how many it left out", async () => {
    const msg = (await formatAdmissionPlanMessage("italy", {}))!;
    const listed = msg.split("\n").filter((line) => line.startsWith("— ")).length;
    expect(listed).toBeLessThanOrEqual(6);
    expect(msg).toMatch(/…va yana \d+ ta\./);
  });

  it("escapes item text rather than letting it close a tag", async () => {
    // Item text is authored content, but it reaches Telegram under
    // parse_mode HTML, so an `&` or a `<` in a lesson must not break the
    // message for every reader who has that lesson outstanding.
    const msg = (await formatAdmissionPlanMessage("italy", {}))!;
    expect(msg).not.toMatch(/&(?!amp;|lt;|gt;|quot;|#39;)/);
  });

  it("says nothing about a package that does not exist", async () => {
    expect(await formatAdmissionPlanMessage("atlantis", {})).toBeNull();
  });
});

describe("admissionNudgeDue", () => {
  it("stays quiet when there is nothing outstanding", async () => {
    expect(admissionNudgeDue({ admissionOpenTasks: 0 }, "2026-09-08")).toBe(false);
    expect(admissionNudgeDue({}, "2026-09-08")).toBe(false);
  });

  it("sends the first one immediately", async () => {
    expect(admissionNudgeDue({ admissionOpenTasks: 3 }, "2026-09-08")).toBe(true);
  });

  it("waits out the gap, then sends", async () => {
    const profile = { admissionOpenTasks: 3, admissionNudgeDate: "2026-09-05" };
    expect(admissionNudgeDue(profile, "2026-09-06")).toBe(false);
    expect(admissionNudgeDue(profile, "2026-09-07")).toBe(false);
    expect(admissionNudgeDue(profile, "2026-09-08")).toBe(true);
  });

  it("does not fire twice on one local day", async () => {
    // The "send it to me now" button stamps today; the sweep must not follow it
    // an hour later with the same six lines.
    const profile = { admissionOpenTasks: 3, admissionNudgeDate: "2026-09-08" };
    expect(admissionNudgeDue(profile, "2026-09-08")).toBe(false);
  });

  it("survives a clock that has gone backwards", async () => {
    const profile = { admissionOpenTasks: 3, admissionNudgeDate: "2026-09-20" };
    expect(admissionNudgeDue(profile, "2026-09-08")).toBe(false);
  });

  it("crosses a month boundary by days, not by digits", async () => {
    const profile = { admissionOpenTasks: 3, admissionNudgeDate: "2026-08-31" };
    expect(admissionNudgeDue(profile, "2026-09-02")).toBe(false);
    expect(admissionNudgeDue(profile, "2026-09-03")).toBe(true);
  });
});
