import { describe, expect, it } from "vitest";
import {
  buildPodcastListPath,
  isSafeListPath,
  readListReturnPath,
  withListReturn,
} from "./list-return";

describe("isSafeListPath", () => {
  it("allows hub paths under prefix", () => {
    expect(isSafeListPath("/podcast", "/podcast")).toBe(true);
    expect(isSafeListPath("/podcast?show=6min&page=2", "/podcast")).toBe(true);
  });

  it("rejects detail routes and open redirects", () => {
    expect(isSafeListPath("/podcast/ep-1", "/podcast")).toBe(false);
    expect(isSafeListPath("//evil.com", "/podcast")).toBe(false);
    expect(isSafeListPath("/tests", "/podcast")).toBe(false);
  });
});

describe("readListReturnPath", () => {
  it("reads from plain object and URLSearchParams-like get()", () => {
    const path = "/podcast?show=news&page=3";
    expect(readListReturnPath({ from: path }, "/podcast")).toBe(path);
    expect(
      readListReturnPath(
        { get: (k: string) => (k === "from" ? encodeURIComponent(path) : null) },
        "/podcast",
      ),
    ).toBe(path);
  });

  it("rejects unsafe from values", () => {
    expect(readListReturnPath({ from: "/podcast/evil" }, "/podcast")).toBe(null);
    expect(readListReturnPath({ from: "https://x.com" }, "/podcast")).toBe(null);
  });
});

describe("withListReturn / buildPodcastListPath", () => {
  it("appends from and builds list URLs", () => {
    expect(buildPodcastListPath("6min", 1)).toBe("/podcast?show=6min");
    expect(buildPodcastListPath("news", 2)).toBe("/podcast?show=news&page=2");
    expect(withListReturn("/podcast/ep-1", "/podcast?show=6min&page=2")).toBe(
      "/podcast/ep-1?from=%2Fpodcast%3Fshow%3D6min%26page%3D2",
    );
  });
});
