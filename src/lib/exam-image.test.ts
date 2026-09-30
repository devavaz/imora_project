import { describe, expect, it } from "vitest";

import { canOptimizeExamImage } from "./exam-image";

describe("canOptimizeExamImage", () => {
  it("optimizes the hosts next.config allows, and same-origin files", () => {
    expect(canOptimizeExamImage("https://pub-abc.r2.dev/cambridge/c14/map.png")).toBe(true);
    expect(canOptimizeExamImage("https://upload.wikimedia.org/a/b.jpg")).toBe(true);
    expect(canOptimizeExamImage("https://firebasestorage.googleapis.com/v0/b/x/o/y.png?alt=media")).toBe(true);
    expect(canOptimizeExamImage("/cambridge/cambridge-14/test-2/map.png")).toBe(true);
  });

  // An unlisted host throws inside next/image and takes the question down.
  it("leaves anything else unoptimized rather than crashing", () => {
    expect(canOptimizeExamImage("https://example.com/map.png")).toBe(false);
    expect(canOptimizeExamImage("http://pub-abc.r2.dev/map.png")).toBe(false);
    expect(canOptimizeExamImage("//pub-abc.r2.dev/map.png")).toBe(false);
    expect(canOptimizeExamImage("blob:https://imora.uz/123")).toBe(false);
    expect(canOptimizeExamImage("data:image/png;base64,AAAA")).toBe(false);
    expect(canOptimizeExamImage("not a url")).toBe(false);
  });

  it("passes SVG through untouched", () => {
    expect(canOptimizeExamImage("https://upload.wikimedia.org/a/diagram.svg")).toBe(false);
    expect(canOptimizeExamImage("/drills/maps/harbour.svg?v=2")).toBe(false);
  });
});
