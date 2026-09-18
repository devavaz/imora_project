import { describe, expect, it } from "vitest";
import { isPlanSurface, readPlanReturn, withPlanReturn } from "./plan-return";

const params = (from?: string) => new URLSearchParams(from ? { from } : {});

describe("isPlanSurface", () => {
  it("accepts the two surfaces a plan task is launched from", () => {
    expect(isPlanSurface("/planner")).toBe(true);
    expect(isPlanSurface("/home")).toBe(true);
    expect(isPlanSurface("/home?tab=week")).toBe(true);
  });

  it("refuses anything else, including a lookalike prefix", () => {
    // `/homepage` starts with `/home` and is not the home page.
    expect(isPlanSurface("/homepage")).toBe(false);
    expect(isPlanSurface("/courses")).toBe(false);
    expect(isPlanSurface("/planner/../admin")).toBe(false);
  });

  it("refuses anything that could leave the site", () => {
    expect(isPlanSurface("https://evil.test/planner")).toBe(false);
    expect(isPlanSurface("//evil.test")).toBe(false);
    expect(isPlanSurface("/home\\@evil.test")).toBe(false);
    expect(isPlanSurface("")).toBe(false);
    expect(isPlanSurface(null)).toBe(false);
    expect(isPlanSurface(undefined)).toBe(false);
  });
});

describe("withPlanReturn", () => {
  it("tags a plain href", () => {
    expect(withPlanReturn("/courses/writing/a/b", "/planner")).toBe(
      "/courses/writing/a/b?from=%2Fplanner",
    );
  });

  it("tags an href that already has a query", () => {
    expect(withPlanReturn("/drills/x?id=1", "/home")).toBe("/drills/x?id=1&from=%2Fhome");
  });

  it("leaves the href alone when there is nowhere safe to return to", () => {
    expect(withPlanReturn("/courses/a/b/c", "/courses")).toBe("/courses/a/b/c");
    expect(withPlanReturn("/courses/a/b/c", null)).toBe("/courses/a/b/c");
    expect(withPlanReturn("/courses/a/b/c", "https://evil.test")).toBe("/courses/a/b/c");
  });

  it("never adds a second `from`", () => {
    const once = withPlanReturn("/courses/a/b/c", "/planner");
    expect(withPlanReturn(once, "/home")).toBe(once);
  });
});

describe("readPlanReturn", () => {
  it("reads a tagged href back, from either shape of params", () => {
    expect(readPlanReturn(params("%2Fplanner"))).toBe("/planner");
    expect(readPlanReturn({ from: "/home" })).toBe("/home");
    expect(readPlanReturn({ from: ["/planner"] })).toBe("/planner");
  });

  it("round-trips whatever withPlanReturn wrote", () => {
    for (const surface of ["/planner", "/home", "/home?x=1"]) {
      const href = withPlanReturn("/courses/a/b/c", surface);
      const sp = new URL(href, "https://imora.uz").searchParams;
      expect(readPlanReturn(sp)).toBe(surface);
    }
  });

  it("returns null for a `from` that names anywhere else", () => {
    expect(readPlanReturn(params("%2Fcourses"))).toBeNull();
    expect(readPlanReturn(params("https%3A%2F%2Fevil.test"))).toBeNull();
    expect(readPlanReturn(params())).toBeNull();
    expect(readPlanReturn(null)).toBeNull();
  });

  it("survives a `from` that is not valid percent-encoding", () => {
    expect(readPlanReturn(params("%"))).toBeNull();
  });
});
