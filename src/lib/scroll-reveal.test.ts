import { afterEach, describe, expect, it, vi } from "vitest";

import { glideTo } from "./scroll-reveal";

/**
 * The glide is animation, which is exactly the kind of code that looks right
 * in a screenshot and is wrong in the two cases nobody screenshots: a reader
 * who scrolls during it, and a reader who has asked for reduced motion. It
 * runs on a fake scroller and a hand-driven clock, so those are testable
 * rather than hopeful.
 *
 * A fake rather than jsdom because this suite runs in `node` — and because the
 * three things worth pinning (does it move, does it land, does it stop) are
 * about `scrollTop` and nothing else.
 */

interface Fake {
  el: HTMLElement;
  listeners: Map<string, Set<() => void>>;
}

function fakeScroller({ height = 4000, view = 800 } = {}): Fake {
  const listeners = new Map<string, Set<() => void>>();
  const el = {
    scrollTop: 0,
    scrollHeight: height,
    clientHeight: view,
    addEventListener(type: string, fn: () => void) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type)!.add(fn);
    },
    removeEventListener(type: string, fn: () => void) {
      listeners.get(type)?.delete(fn);
    },
  } as unknown as HTMLElement;
  return { el, listeners };
}

/** A clock and a frame queue we advance by hand. */
function fakeFrames(reducedMotion = false) {
  let now = 0;
  let queued: FrameRequestCallback | null = null;
  vi.stubGlobal("performance", { now: () => now });
  vi.stubGlobal("requestAnimationFrame", (fn: FrameRequestCallback) => {
    queued = fn;
    return 1;
  });
  vi.stubGlobal("cancelAnimationFrame", () => {
    queued = null;
  });
  vi.stubGlobal("matchMedia", () => ({ matches: reducedMotion }));
  return {
    /** Run one frame `ms` after the last. */
    advance(ms: number) {
      now += ms;
      const fn = queued;
      queued = null;
      fn?.(now);
    },
    get pending() {
      return queued !== null;
    },
  };
}

afterEach(() => vi.unstubAllGlobals());

describe("glideTo", () => {
  it("travels to the target instead of cutting to it", () => {
    const frames = fakeFrames();
    const { el } = fakeScroller();
    glideTo(el, 1200);

    const seen: number[] = [];
    for (let i = 0; i < 20 && frames.pending; i++) {
      frames.advance(40);
      seen.push(el.scrollTop);
    }

    // It moved in steps, never backwards, and every step landed inside the
    // range — a tween that overshoots reads as a bounce nobody asked for.
    expect(seen.length).toBeGreaterThan(4);
    expect(seen[0]).toBeGreaterThan(0);
    expect(seen[0]).toBeLessThan(1200);
    expect([...seen].sort((a, b) => a - b)).toEqual(seen);
    expect(el.scrollTop).toBe(1200);
  });

  it("stops where the content stops", () => {
    const frames = fakeFrames();
    const { el } = fakeScroller({ height: 1000, view: 800 });
    glideTo(el, 5000);
    while (frames.pending) frames.advance(60);
    // 200px is all there is to scroll; asking for 5,000 must not park the pane
    // past its own content — a scroller left beyond its range snaps back on
    // the next paint, which is the jank this whole file exists to remove.
    expect(el.scrollTop).toBe(200);
  });

  it("hands control back the moment the reader scrolls", () => {
    const frames = fakeFrames();
    const { el, listeners } = fakeScroller();
    glideTo(el, 1200);
    frames.advance(40);
    const interrupted = el.scrollTop;

    for (const fn of listeners.get("wheel") ?? []) fn();

    frames.advance(40);
    expect(el.scrollTop).toBe(interrupted);
    expect(frames.pending).toBe(false);
    // And it unhooks itself — a cancelled glide that keeps listening leaks a
    // handler per press.
    expect(listeners.get("wheel")?.size ?? 0).toBe(0);
  });

  it("jumps for a reader who asked for reduced motion", () => {
    const frames = fakeFrames(true);
    const { el, listeners } = fakeScroller();
    glideTo(el, 1200);
    expect(el.scrollTop).toBe(1200);
    expect(frames.pending).toBe(false);
    expect(listeners.size).toBe(0);
  });

  it("does nothing when it is already there", () => {
    const frames = fakeFrames();
    const { el } = fakeScroller();
    el.scrollTop = 500;
    glideTo(el, 501);
    expect(frames.pending).toBe(false);
    expect(el.scrollTop).toBe(500);
  });

  it("is cancellable by the caller, which is what the effect cleanup does", () => {
    const frames = fakeFrames();
    const { el } = fakeScroller();
    const cancel = glideTo(el, 1200);
    frames.advance(40);
    const stoppedAt = el.scrollTop;
    cancel();
    frames.advance(40);
    expect(el.scrollTop).toBe(stoppedAt);
  });
});
