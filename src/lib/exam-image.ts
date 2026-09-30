/**
 * Whether an exam/drill picture can go through `next/image`'s optimizer.
 *
 * Maps, diagrams and Task 1 charts are stored at scan resolution — up to 2,400px
 * wide and 4 MB — and were served that way to a phone drawing them ~400px wide.
 * The optimizer hands back a WebP at the width the layout needs, but it only
 * accepts hosts listed in `images.remotePatterns` (next.config.ts): any other
 * host throws at render and takes the question with it. So anything this
 * cannot vouch for is drawn unoptimized, exactly as before.
 *
 * SVG is left alone too: the optimizer passes it through untouched, and a
 * vector has no resolution to save.
 */
const OPTIMIZABLE_HOSTS = [
  /\.r2\.dev$/,
  /^upload\.wikimedia\.org$/,
  /^firebasestorage\.googleapis\.com$/,
  /^storage\.googleapis\.com$/,
];

export function canOptimizeExamImage(url: string): boolean {
  if (/\.svg(\?|#|$)/i.test(url)) return false;
  // Same-origin files under /public.
  if (url.startsWith("/") && !url.startsWith("//")) return true;
  try {
    const { protocol, hostname } = new URL(url);
    return protocol === "https:" && OPTIMIZABLE_HOSTS.some((h) => h.test(hostname));
  } catch {
    return false;
  }
}
