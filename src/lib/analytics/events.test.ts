import { describe, expect, it } from "vitest";
import { FORBIDDEN_PROP_KEYS, POSTHOG_HOST, sanitizeProps } from "./events";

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
