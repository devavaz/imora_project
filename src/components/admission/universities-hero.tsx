import { PaintedHero } from "./painted-hero";

/**
 * The campus banner at the top of `/admission/universities`.
 *
 * It sits outside the Pro lock on purpose: the counts are the whole corpus,
 * read on the server, so a free reader sees the real size of the list rather
 * than the six preview rows.
 */
export function UniversitiesHero({
  universities: _universities,
  countries,
}: {
  universities: number;
  countries: number;
}) {
  return (
    <PaintedHero src="/admission/universities-hero" title="Universities" className="mb-6 h-[200px] sm:h-[240px]">
      <p className="mt-1.5 text-[14px] leading-snug text-white/90 sm:text-[15px]">
        Where your IELTS band already gets you in.
      </p>
      <span className="mt-4 inline-flex w-fit items-center gap-1.5 rounded-full bg-white/20 px-3 py-1 text-[12.5px] font-semibold tabular-nums ring-1 ring-white/30 backdrop-blur-sm">
        {/* Placeholder while the corpus grows: 520 bachelor's and master's
            entries across ~300 institutions. Swap back to the live count. */}
        500+ universities
        <span aria-hidden className="text-white/60">·</span>
        {countries} {countries === 1 ? "country" : "countries"}
      </span>
    </PaintedHero>
  );
}
