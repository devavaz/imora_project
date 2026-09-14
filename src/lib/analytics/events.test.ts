import { describe, expect, it } from "vitest";
import {
  FORBIDDEN_PROP_KEYS,
  navigationTimingProps,
  POSTHOG_HOST,
  sanitizeProps,
} from "./events";

describe("sanitizeProps", () => {
  it("never lets the reader's own work leave the app", () => {
    // The essay, the transcript and the speaking prompt are the product. They
    // belong in Neon, not in an analytics warehouse — and the easiest way for
    // one to end up there is a call site spreading a request body into props.
    const props = sanitizeProps({
      module: "writing",
      band: 6.5,
      text: "The chart illustrates…",
      transcript: "Well, I think that…",
      prompt: "Describe a place you visited",
      email: "someone@example.com",
    });

    expect(props).toEqual({ module: "writing", band: 6.5 });
    for (const key of FORBIDDEN_PROP_KEYS) {
      expect(props).not.toHaveProperty(key);
    }
  });

  it("drops undefined so an optional property is absent, not null", () => {
    expect(sanitizeProps({ plan: "6month", amount_som: undefined })).toEqual({
      plan: "6month",
    });
  });

  it("keeps falsy values that mean something", () => {
    expect(sanitizeProps({ duplicate: false, correct: 0, from: null })).toEqual({
      duplicate: false,
      correct: 0,
      from: null,
    });
  });

  it("handles no props at all", () => {
    expect(sanitizeProps()).toEqual({});
    expect(sanitizeProps(undefined)).toEqual({});
  });
});

describe("POSTHOG_HOST", () => {
  it("has no trailing slash, so `${host}/i/v0/e/` is a real path", () => {
    expect(POSTHOG_HOST).not.toMatch(/\/$/);
    expect(POSTHOG_HOST).toMatch(/^https?:\/\//);
  });
});

describe("navigationTimingProps", () => {
  /** A plausible Tashkent → Frankfurt load: ~95ms round trip, TLS on top. */
  const tashkent = {
    type: "navigate",
    domainLookupStart: 12,
    domainLookupEnd: 30,
    connectStart: 30,
    secureConnectionStart: 125,
    connectEnd: 220,
    requestStart: 220,
    responseStart: 316,
    responseEnd: 480,
  };

  it("reduces a navigation entry to the phases that compare regions", () => {
    expect(navigationTimingProps(tashkent)).toEqual({
      nav_type: "navigate",
      dns_ms: 18,
      tcp_ms: 190,
      tls_ms: 95,
      ttfb_ms: 96,
      response_ms: 164,
    });
  });

  it("keeps a reused connection's zero-width phases, which are real readings", () => {
    // Every mark collapses onto requestStart when the socket is already open.
    const props = navigationTimingProps({
      type: "navigate",
      domainLookupStart: 100,
      domainLookupEnd: 100,
      connectStart: 100,
      connectEnd: 100,
      secureConnectionStart: 0,
      requestStart: 100,
      responseStart: 190,
      responseEnd: 240,
    });
    expect(props.dns_ms).toBe(0);
    expect(props.tcp_ms).toBe(0);
    expect(props.ttfb_ms).toBe(90);
    // 0 means "no handshake here", not "a handshake that took 100ms".
    expect(props).not.toHaveProperty("tls_ms");
  });

  it("drops a backgrounded tab rather than letting it move a median", () => {
    const props = navigationTimingProps({
      ...tashkent,
      responseStart: 220 + 600_000,
    });
    expect(props).not.toHaveProperty("ttfb_ms");
  });

  it("survives a browser that measured nothing", () => {
    expect(navigationTimingProps()).toEqual({});
    expect(navigationTimingProps(null)).toEqual({});
    expect(navigationTimingProps({})).toEqual({});
  });
});
