import { cn } from "@/lib/utils";

/**
 * Indeterminate spinner — an SVG arc that rotates *and* breathes its dash
 * length, so it reads as progress rather than a border ring flicking around.
 * Colour comes from `currentColor` (track = same hue at 20%), so callers set it
 * with a text class. Keyframes live in globals.css (`spinner-rotate` /
 * `spinner-dash`); under reduced motion the dash freezes and the arc turns
 * slowly instead of stopping dead, which would look like a broken page.
 */
export function Spinner({
  size = 24,
  strokeWidth = 2.5,
  className,
  label = "Loading",
}: {
  size?: number;
  strokeWidth?: number;
  className?: string;
  /** Screen-reader text; pass "" when a visible label already says it. */
  label?: string;
}) {
  return (
    <span
      role="status"
      aria-live="polite"
      className={cn("inline-flex text-brand-primary", className)}
      style={{ width: size, height: size }}
    >
      <svg viewBox="0 0 24 24" width={size} height={size} className="spinner-svg">
        <circle
          cx="12"
          cy="12"
          r="9"
          fill="none"
          stroke="currentColor"
          strokeWidth={strokeWidth}
          opacity={0.18}
        />
        <circle
          cx="12"
          cy="12"
          r="9"
          fill="none"
          stroke="currentColor"
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          className="spinner-arc"
        />
      </svg>
      {label ? <span className="sr-only">{label}</span> : null}
    </span>
  );
}

/**
 * Centred loading state for a whole route pane — spinner plus an optional line
 * of copy, so a slow profile/content read doesn't look like a blank page.
 */
export function LoadingPane({
  message,
  className,
}: {
  message?: string;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex min-h-[60vh] w-full flex-col items-center justify-center gap-3 p-6",
        className,
      )}
    >
      <Spinner size={30} label={message || "Loading"} />
      {message && (
        <p className="text-sm text-muted-foreground animate-pulse">{message}</p>
      )}
    </div>
  );
}
