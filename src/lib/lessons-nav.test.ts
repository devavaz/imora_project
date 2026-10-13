import { existsSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import { TRACKS, isNavGroup, groupItems, type NavGroup } from "./tracks";
import {
  CATEGORY_META,
  CATEGORY_ORDER,
  isCategoryKey,
} from "@/data/courses/categories";
import curriculum from "@/data/courses/curriculum.json";

/**
 * The Lessons flyout and the category layer are two files that have to agree,
 * and the failure when they don't is silent: a category ships, the hub draws
 * it, and the rail — where readers actually navigate — never mentions it. That
 * is exactly how Mindset spent four courses and 77 lessons unreachable.
 */

const ielts = TRACKS.find((t) => t.id === "ielts")!;
const lessons =
  ielts.sections
    .flatMap((s) => s.items)
    .find((e): e is NavGroup => isNavGroup(e) && e.label === "Lessons") ?? null;

type Skill = { key: string; internal?: boolean };
const authored = (curriculum as { skills: Skill[] }).skills;

describe("the Lessons flyout", () => {
  it("is a group, not a flat row", () => {
    expect(lessons, "no Lessons group in the IELTS rail").not.toBeNull();
    expect(lessons!.panel).toHaveLength(1);
  });

  it("names every publicly visible category", () => {
    const hrefs = groupItems(lessons!).map((i) => i.href);
    const publicCategories = CATEGORY_ORDER.filter((key) =>
      // Internal all the way down = no public door. Software's only section is
      // held back from the published curriculum, so a row for it would 404.
      CATEGORY_META[key].sections.some(
        (s) => !authored.find((a) => a.key === s)?.internal,
      ),
    );
    for (const key of publicCategories) {
      expect(hrefs, `no rail row opens /courses/${key}`).toContain(`/courses/${key}`);
    }
  });

  it("never names an internal one", () => {
    const internal = authored.filter((s) => s.internal).map((s) => s.key);
    expect(internal.length).toBeGreaterThan(0);
    for (const key of internal) {
      for (const href of groupItems(lessons!).map((i) => i.href)) {
        expect(href).not.toBe(`/courses/${key}`);
      }
    }
  });

  it("points every row at a route the courses page can resolve", () => {
    // /courses/[skill] renders a category, a section, or a not-found. A row
    // whose slug is neither is a rail row onto an error page — unless the slug
    // has a route of its own under src/app/courses/, as the Varaq Writing book
    // does (a route handler serving Varaq's page, not a page.tsx). There is no
    // longer an `all` hub to exempt — that URL redirects to /courses/ielts.
    const ownPage = (slug: string) =>
      existsSync(path.resolve(__dirname, "../app/courses", slug));
    for (const item of groupItems(lessons!)) {
      const slug = item.href.replace("/courses/", "");
      const known = isCategoryKey(slug) || authored.some((s) => s.key === slug) || ownPage(slug);
      expect(known, `${item.href} resolves to nothing`).toBe(true);
    }
    expect(groupItems(lessons!).map((i) => i.href)).not.toContain("/courses/all");
  });

  it("lights exactly one row for any /courses path", () => {
    const paths = [
      // The first two redirect to /courses/ielts, but a row still has to own
      // them: the rail renders before the redirect lands.
      "/courses",
      "/courses/all",
      "/courses/ielts",
      "/courses/reading",
      "/courses/reading/task-1/intro",
      "/courses/mindset",
      "/courses/mindset/habits/one",
      "/courses/career",
      // The Writing book and a lesson inside it, which is a static page
      // served under the same prefix rather than a /courses/[skill] route.
      "/courses/writing-lessons",
      "/courses/ielts-writing",
      "/courses/ielts-writing/ch03/index.html",
    ];
    for (const path of paths) {
      const lit = groupItems(lessons!).filter((i) =>
        i.match ? i.match(path, null) : path === i.href,
      );
      expect(lit.map((i) => i.label), `${path} lights ${lit.length} rows`).toHaveLength(1);
    }
  });

  it("does not badge a category whose shelf now has a course", () => {
    const career = groupItems(lessons!).find((i) => i.href === "/courses/career")!;
    expect(career.badge).toBeUndefined();
    expect(authored.some((s) => s.key === "career")).toBe(true);
  });
});
