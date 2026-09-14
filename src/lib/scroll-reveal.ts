/**
 * Gliding a newly revealed beat into view.
 *
 * Both reveal screens — `/courses`' `LessonShell` and `/grammar`'s `stage` —
 * park a new beat's top at the top of the pane, and both did it with
 * `scrollIntoView({ behavior: "auto" })`: a jump. The comment each carried
 * explains why, and it is true — Chrome silently refuses a *native* smooth
 * programmatic scroll on a scroll container carrying a `mask-image` (measured
 * on the grammar pane: `scrollTop` 0 under `"smooth"`, 1,857px under
 * `"auto"`), and a glide that never happens is worse than a jump that does.
 *
 * What that reasoning missed is that the refusal is of `behavior: "smooth"`,
 * not of scrolling. Setting `scrollTop` on each frame is an ordinary property
 * write and a mask has no opinion about it. So the glide is driven here, and
 * the reveal reads as one movement: the text arrives and the pane travels to
 * meet it.
 *
 * Three things it has to get right, all of which are the difference between a
 * glide and an annoyance:
 *
 * - **Duration follows distance.** A fixed 400ms is a crawl across 40px and a
 *   bolt across 1,800. It scales, and clamps at both ends.
 * - **The reader wins.** A wheel, a touch or a key during the glide cancels
 *   it. Fighting someone who has started scrolling is the single worst thing
 *   an animated scroll can do.
 * - **Reduced motion is a jump**, which is exactly what this used to be —
 *   correct then, correct now, for a reader who asked for it.
 */

/** Ease-out cubic: quick to leave, gentle to land. */
const ease = (t: number) => 1 - Math.pow(1 - t, 3);

const REDUCED = "(prefers-reduced-motion: reduce)";

/**
 * The nearest ancestor that actually scrolls, or the document.
 *
 * Found rather than passed: the scroll container belongs to `LessonChrome`,
 * and threading a ref out of it to two callers would make a private layout
 * detail part of its API.
 */
export function scrollParent(el: HTMLElement): HTMLElement {
  let node = el.parentElement;
  while (node) {
    const overflow = getComputedStyle(node).overflowY;
    if ((overflow === "auto" || overflow === "scroll") && node.scrollHeight > node.clientHeight) {
      return node;
    }
    node = node.parentElement;
  }
  return (document.scrollingElement as HTMLElement | null) ?? document.documentElement;
}

/**
 * Glide `scroller` to `top`. Returns a function that cancels the glide.
 *
 * `scroll-margin-top` is honoured by `scrollIntoView` and not by this, so the
 * offset a caller wants above the target is theirs to subtract.
 */
export function glideTo(scroller: HTMLElement, top: number): () => void {
  const from = scroller.scrollTop;
  const max = scroller.scrollHeight - scroller.clientHeight;
  const to = Math.max(0, Math.min(top, max));
  const distance = to - from;

  if (Math.abs(distance) < 2) return () => {};

  if (typeof matchMedia === "function" && matchMedia(REDUCED).matches) {
    scroller.scrollTop = to;
    return () => {};
  }

  // ~1px per ms over the first stretch, then flattening: 200px glides in
  // 300ms, 1,800px in 560ms rather than in nine seconds.
  const duration = Math.min(560, Math.max(280, 260 + Math.abs(distance) * 0.18));
  const start = performance.now();
  let frame = 0;
  let cancelled = false;

  const stop = () => {
    if (cancelled) return;
    cancelled = true;
    cancelAnimationFrame(frame);
    for (const event of ["wheel", "touchstart", "keydown"] as const) {
      scroller.removeEventListener(event, stop);
    }
  };

  // Passive: these listeners only ever cancel, so they must never hold up the
  // gesture that triggered them.
  for (const event of ["wheel", "touchstart", "keydown"] as const) {
    scroller.addEventListener(event, stop, { passive: true });
  }

  const step = (now: number) => {
    if (cancelled) return;
    const t = Math.min(1, (now - start) / duration);
    scroller.scrollTop = from + distance * ease(t);
    if (t < 1) frame = requestAnimationFrame(step);
    else stop();
  };
  frame = requestAnimationFrame(step);

  return stop;
}

/**
 * Bring `el`'s top to the top of its scroll pane, `offset` pixels below it.
 *
 * The offset is what the old `scroll-margin-top` bought: a line or two of the
 * previous beat stays on screen, so the reader can see what this one continues
 * from rather than being teleported to a fresh page of text.
 */
export function glideIntoView(el: HTMLElement, { offset = 52 }: { offset?: number } = {}): () => void {
  const scroller = scrollParent(el);
  const top =
    scroller === document.scrollingElement || scroller === document.documentElement
      ? scroller.scrollTop + el.getBoundingClientRect().top - offset
      : scroller.scrollTop + (el.getBoundingClientRect().top - scroller.getBoundingClientRect().top) - offset;
  return glideTo(scroller, top);
}
