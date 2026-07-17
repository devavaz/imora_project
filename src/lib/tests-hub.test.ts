import { describe, expect, it, beforeEach, afterEach, vi } from "vitest";
import {
  buildTestsHubPath,
  isSafeTestsHubPath,
  rememberTestsHub,
  readTestsHubHref,
  TESTS_HUB_STORAGE_KEY,
} from "./tests-hub";

describe("isSafeTestsHubPath", () => {
  it("allows hub paths only", () => {
    expect(isSafeTestsHubPath("/tests")).toBe(true);
    expect(isSafeTestsHubPath("/tests?page=3&skill=Listening")).toBe(true);
  });

  it("rejects exam routes and open redirects", () => {
    expect(isSafeTestsHubPath("/tests/reading/c18/1")).toBe(false);
    expect(isSafeTestsHubPath("//evil.com")).toBe(false);
    expect(isSafeTestsHubPath("https://evil.com")).toBe(false);
    expect(isSafeTestsHubPath("/home")).toBe(false);
    expect(isSafeTestsHubPath(null)).toBe(false);
  });
});

describe("buildTestsHubPath", () => {
  it("omits defaults for a clean bare path (All · Reading · Full Test)", () => {
    expect(
      buildTestsHubPath({
        category: "all",
        skill: "Reading",
        part: "Full Test",
        page: 1,
      }),
    ).toBe("/tests");
  });

  it("includes category when not All", () => {
    expect(
      buildTestsHubPath({
        category: "cambridge",
        skill: "Reading",
        part: "Full Test",
        page: 1,
      }),
    ).toBe("/tests?category=cambridge");
  });

  it("includes page, skill, category, and part when non-default", () => {
    expect(
      buildTestsHubPath({
        category: "trainer",
        skill: "Listening",
        part: "Part 2",
        page: 3,
      }),
    ).toBe("/tests?category=trainer&skill=Listening&part=2&page=3");
  });
});

describe("rememberTestsHub / readTestsHubHref", () => {
  const store = new Map<string, string>();

  beforeEach(() => {
    store.clear();
    vi.stubGlobal("sessionStorage", {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => {
        store.set(k, v);
      },
      removeItem: (k: string) => {
        store.delete(k);
      },
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("round-trips a hub path", () => {
    rememberTestsHub("/tests?page=2&skill=Writing");
    expect(readTestsHubHref()).toBe("/tests?page=2&skill=Writing");
    expect(store.get(TESTS_HUB_STORAGE_KEY)).toBe("/tests?page=2&skill=Writing");
  });

  it("ignores unsafe values", () => {
    rememberTestsHub("/tests/reading/c18/1");
    expect(readTestsHubHref()).toBe("/tests");
  });
});
