"use client";

import Link from "next/link";
import { Fragment, type CSSProperties } from "react";
import {
  ArrowRight,
  CheckCircle,
  Lock,
  type Icon as PhIcon,
} from "@phosphor-icons/react";
import { SKILL_META, type CurriculumCourse, type SkillKey } from "@/data/courses/ielts-curriculum";
import { cn } from "@/lib/utils";

/**
 * A course rendered as a standing hardback, in a *series*: one ground colour
 * per skill, the title set large in real text, the imprint at the foot.
 *
 * Why type and not generated artwork: the titles are Uzbek and carry `oʻ`/`gʻ`
 * digraphs and they get reworded. A cover with its title baked into a raster
 * can't be re-worded,
 * translated, read by a screen reader or indexed — and 24 generated images
 * would cost ~1.4MB on a route that ships none today. Each book below is ~2KB
 * of DOM.
 *
 * Two things carry the whole effect and should not be undone casually:
 *
 * 1. **Everything is sized in `cqw`** against the book's own `@container`, so
 *    a cover fills identically at 2-up on a phone and 4-up on a laptop with no
 *    breakpoints. Swap to `px`/`rem` and the covers stop being covers at one
 *    end of the range or the other.
 * 2. **The title is set at two sizes, not one.** A real cover breaks its title
 *    typographically — "Design" huge over "of the 20th Century" small. One
 *    uniform block of text is a label; the size jump is what reads as designed.
 */

/** Per-skill series hue — the module colours, not the card-chip tints. */
const HUE: Record<SkillKey, string> = {
  start: "var(--color-module-start)",
  mindset: "var(--color-module-mindset)",
  listening: "var(--color-module-listening)",
  reading: "var(--color-module-reading)",
  writing: "var(--color-module-writing)",
  speaking: "var(--color-module-speaking)",
  software: "var(--color-module-software)",
};

/**
 * Two board treatments per series. A shelf of 24 books in one value is a
 * swatch, not a shelf — publishers alternate within a series for the same
 * reason, and the reference shelf that prompted this reads because it runs
 * cream / black / black / blue / yellow rather than five of anything.
 *
 * Alternated on the course's position *within its own section*, so a series
 * runs deep/pale/deep down the grid and a course keeps its board in every tab.
 * A slug hash was the first cut and is not the same thing: it handed the two
 * Mindset courses that sit side by side the same board, which is precisely the
 * case the alternation exists to break up.
 */
function boardVariant(index: number, slug: string): "deep" | "pale" {
  if (index >= 0) return index % 2 === 0 ? "deep" : "pale";
  let h = 0;
  for (let i = 0; i < slug.length; i++) h = (h * 31 + slug.charCodeAt(i)) | 0;
  return (h & 1) === 0 ? "deep" : "pale";
}

/**
 * "IELTS 101: Imtihonga to'liq kirish" is a kicker and a title, and a cover
 * sets those as two things. Only split on a colon that leaves both halves
 * worth setting — otherwise the whole string is the title.
 */
function splitKicker(title: string): { kicker?: string; main: string } {
  const at = title.indexOf(":");
  if (at < 2 || at > 26) return { main: title };
  const kicker = title.slice(0, at).trim();
  const main = title.slice(at + 1).trim();
  if (!main || main.length < 4) return { main: title };
  return { kicker, main };
}

/**
 * The size jump, which is the whole of what makes a cover read as designed
 * rather than labelled. It marks *grammar*, not position: content words are
 * set large, the handful of free-standing function words small — which is
 * exactly Don Norman's cover, "The DESIGN of EVERYDAY THINGS".
 *
 * The first cut set the opening word huge and the remainder small, copied off
 * "Design / of the 20th Century". That is English word order. English is
 * head-first — the noun that matters leads — and Uzbek is head-final, so the
 * rule emphasised the wrong word every time: "dalilga" (to-evidence) over
 * "fikrlash" (thinking), "IELTS" over "metodika", and "til va" as a display
 * line ending in "and". Eleven of the titles are `X va Y` coordinations, which
 * have no head word for a hero to be in the first place.
 */
const FUNCTION_WORDS = new Set([
  // Uzbek conjunctions, postpositions and quantifiers that stand as words
  "va", "hamda", "yoki", "uchun", "bilan", "ham", "eng", "bir", "kabi", "haqida",
  // the English that survives in these titles
  "and", "or", "of", "the", "for", "with", "a", "an", "to", "in",
]);

function isFunctionWord(word: string): boolean {
  return FUNCTION_WORDS.has(word.toLowerCase().replace(/[^\p{L}']/gu, ""));
}

/**
 * A function word is bound to the word it introduces, and the pair never
 * breaks across lines. Left to wrap freely a small "va" lands at the end of a
 * line beside type twice its size and reads as a superscript rather than as a
 * word — "Ilmiy ma'ruzalar ᵥₐ / ilg'or strategiyalar". Bound, it always opens
 * the line its phrase begins on.
 */
function titleGroups(main: string): { lead?: string; word: string }[] {
  const groups: { lead?: string; word: string }[] = [];
  let pending: string | undefined;
  for (const word of main.split(/\s+/).filter(Boolean)) {
    if (isFunctionWord(word) && !pending) {
      pending = word;
      continue;
    }
    groups.push({ lead: pending, word });
    pending = undefined;
  }
  // A trailing function word has nothing to bind to; give it its own group.
  if (pending) groups.push({ word: pending });
  return groups;
}

/**
 * Editorial size — covers are sized by hand at this scale in the real world
 * and the step function is the honest version of that. In % of the book's
 * width, so it holds at every column count.
 */
function titleScale(len: number): number {
  if (len <= 10) return 22;
  if (len <= 18) return 17;
  if (len <= 28) return 13.5;
  if (len <= 40) return 11;
  return 9;
}

/**
 * Physical size. A word cannot be broken across lines on a cover, so the type
 * can only be as large as the longest word fits across the board. Character
 * count of the whole string is not that measure — "Imtihonga" is nine letters
 * and ran clean off the trim at the step its title's length asked for.
 */
const TYPE_AREA_CQW = 82;
const AVG_ADVANCE_EM = 0.6; // Geist bold, mixed lower-case, with a hair of slack

function fitScale(text: string): number {
  const longest = text.split(/\s+/).reduce((m, w) => Math.max(m, w.length), 1);
  return TYPE_AREA_CQW / (longest * AVG_ADVANCE_EM);
}

export interface CourseBookCardProps {
  skillKey: SkillKey;
  course: CurriculumCourse;
  SkillIcon: PhIcon;
  href: string;
  /** 0-based position within the section; -1 when the caller has no position. */
  index: number;
  /** Show the skill name on the cover (used by the "all" tab). */
  showSkillLabel?: boolean;
  total: number;
  done: number;
  locked: boolean;
  isFree: boolean;
}

export function CourseBookCard({
  skillKey,
  course,
  SkillIcon,
  href,
  index,
  showSkillLabel = false,
  total,
  done,
  locked,
  isFree,
}: CourseBookCardProps) {
  const meta = SKILL_META[skillKey] ?? SKILL_META.start;
  const pct = total ? Math.round((done / total) * 100) : 0;
  const complete = total > 0 && done === total;
  const hue = HUE[skillKey] ?? HUE.start;
  const deep = boardVariant(index, course.slug) === "deep";

  const { kicker, main } = splitKicker(course.title);
  const titleCqw = Math.min(titleScale(main.length), fitScale(main));

  // Board: a saturated ground in the series hue, lit from the spine the way a
  // cased board catches light, over a fine cloth weave. `oklab` keeps the
  // mixes off the grey axis — sRGB mixing turns the coral series to mud.
  // A pale board is a *colour* with near-black type on it — Norman's canary
  // yellow, Munari's cream — not a 14% wash with hue-tinted ink. The first cut
  // did the latter and every light book in the grid read as unfinished.
  const ink = deep ? "#ffffff" : "#17140e";
  const ground = deep
    ? `color-mix(in oklab, ${hue} 78%, #100e14)`
    : `color-mix(in oklab, ${hue} 48%, #fff9e9)`;

  const coverStyle: CSSProperties = {
    backgroundColor: ground,
    backgroundImage: [
      // light rolling off the spine edge, shade gathering at the fore-edge
      `linear-gradient(96deg, rgb(255 255 255 / ${deep ? 0.15 : 0.55}) 0%, transparent 24%, transparent 76%, rgb(0 0 0 / ${deep ? 0.22 : 0.07}) 100%)`,
      // cloth weave
      `repeating-linear-gradient(45deg, rgb(255 255 255 / ${deep ? 0.03 : 0.5}) 0 1px, transparent 1px 3px)`,
      `repeating-linear-gradient(-45deg, rgb(0 0 0 / 0.022) 0 1px, transparent 1px 3px)`,
    ].join(", "),
    color: ink,
  };

  return (
    <Link
      href={href}
      aria-label={`${course.title} — ${total} lessons${locked ? " (Pro)" : ""}`}
      className="group relative block [perspective:1700px] hover:z-10 focus-visible:z-10"
    >
      {/* Book body. `@container` is what lets the cover's type be sized in
          `cqw` — the whole reason this reads as a cover at every width. */}
      <div
        className={cn(
          "@container relative aspect-[3/4] [transform-style:preserve-3d]",
          "transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)]",
          "group-hover:-translate-y-2 group-focus-visible:-translate-y-2",
          "motion-reduce:transition-none motion-reduce:group-hover:translate-y-0",
        )}
      >
        {/* Page block — the stack the cover is cased onto, showing past the
            fore-edge because the book stands a few degrees off square. */}
        <div className="absolute inset-y-[1.5%] left-[4%] right-[-3.4%] overflow-hidden rounded-l-[2px] rounded-r-[6px] bg-paper shadow-[0_1px_2px_rgb(0_0_0/0.08),inset_-1px_0_0_rgb(0_0_0/0.10)]">
          <span
            aria-hidden
            className="absolute inset-y-0 right-0 w-[8px] opacity-70"
            style={{
              backgroundImage:
                "repeating-linear-gradient(90deg, var(--color-rule) 0 1px, var(--color-paper) 1px 3px)",
            }}
          />
          {/* What the opening board uncovers. The swing is deliberately small
              (34°, was 58°): now that the cover is the artwork, throwing it
              across the grid to show a percentage hides the thing the reader
              came to look at. */}
          <div
            className={cn(
              "absolute inset-y-0 right-0 flex w-[27%] flex-col items-center justify-center gap-2 pr-2 text-center",
              "opacity-0 transition-opacity duration-300",
              "group-hover:opacity-100 group-hover:delay-150 group-focus-visible:opacity-100",
            )}
          >
            <span className="font-mono text-[10px] font-semibold text-ink-faint">
              {complete ? "done" : `${pct}%`}
            </span>
            <span
              className={cn(
                "flex items-center gap-1 rounded-full px-2 py-1 text-[10px] font-bold tracking-tight",
                locked ? "bg-amber-500/15 text-amber-700" : "bg-brand-primary text-white",
              )}
            >
              {locked ? "Ochish" : done > 0 ? "Davom" : "Boshlash"}
              <ArrowRight size={10} weight="bold" />
            </span>
          </div>
        </div>

        {/* Cover board — hinged on the spine. */}
        <div
          className={cn(
            "absolute inset-0 origin-left overflow-hidden rounded-l-[3px] rounded-r-[7px]",
            "shadow-[0_0_0_1px_rgb(0_0_0/0.09),0_14px_26px_-14px_rgb(0_0_0/0.45),0_2px_5px_-2px_rgb(0_0_0/0.18)]",
            "transition-[transform,box-shadow] duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] [backface-visibility:hidden]",
            "group-hover:shadow-[0_0_0_1px_rgb(0_0_0/0.12),0_26px_44px_-18px_rgb(0_0_0/0.5)]",
            "group-hover:[transform:rotateY(-34deg)] group-focus-visible:[transform:rotateY(-34deg)]",
            "motion-reduce:transition-none motion-reduce:group-hover:[transform:none]",
            locked && "saturate-[0.55]",
          )}
          style={coverStyle}
        >
          {/* Series device, running well off the trim the way a cover lets its
              object bleed. Deliberately cropped past recognition and held near
              the ground's own tone: at half this size and full opacity it read
              as a stray icon parked in the corner rather than as a mark
              blind-stamped into the cloth. */}
          <SkillIcon
            aria-hidden
            weight="duotone"
            className="pointer-events-none absolute -bottom-[16cqw] -right-[14cqw] h-[64cqw] w-[64cqw]"
            style={{ opacity: deep ? 0.11 : 0.13 }}
          />

          <div className="relative flex h-full flex-col p-[7cqw] pl-[10cqw]">
            {/* Title, top of the board. */}
            <div>
              {kicker && (
                <span
                  className="mb-[2.5cqw] block font-bold uppercase leading-none tracking-[0.16em] opacity-60"
                  style={{ fontSize: "clamp(7px, 2.9cqw, 12px)" }}
                >
                  {kicker}
                </span>
              )}
              <h3
                className="font-bold leading-[0.98] tracking-[-0.035em]"
                style={{ fontSize: `clamp(15px, ${titleCqw}cqw, 60px)` }}
              >
                {titleGroups(main).map((g, i) => (
                  <Fragment key={i}>
                    {/* The break opportunity has to sit *outside* the nowrap
                        span, or the groups fuse into one unbreakable line. */}
                    {i > 0 && " "}
                    <span className="whitespace-nowrap">
                      {g.lead && (
                      // Set down, not hidden: the word still has to be read, it
                      // just stops competing with the ones carrying the title.
                        <span className="text-[0.55em] font-normal tracking-normal opacity-75">
                          {g.lead}{" "}
                        </span>
                      )}
                      {g.word}
                    </span>
                  </Fragment>
                ))}
              </h3>
            </div>

            {/* Imprint, at the foot — where a publisher's mark lives. */}
            <div className="mt-auto flex items-center gap-[2cqw] opacity-65">
              <span
                aria-hidden
                className="h-px w-[6cqw] shrink-0"
                style={{ backgroundColor: "currentColor" }}
              />
              <span className="truncate text-[max(7px,2.4cqw)] font-black uppercase leading-none tracking-[0.2em]">
                Imora{showSkillLabel ? ` · ${meta.label}` : ""}
              </span>
            </div>
          </div>

          {/* Spine — the cased edge, darker than the board and lit on its lip. */}
          <span
            aria-hidden
            className="pointer-events-none absolute inset-y-0 left-0 w-[6%]"
            style={{
              backgroundImage: `linear-gradient(90deg, color-mix(in oklab, ${ground} 72%, #000) 0%, color-mix(in oklab, ${ground} 88%, #000) 55%, ${ground} 100%)`,
            }}
          />
          <span
            aria-hidden
            className="pointer-events-none absolute inset-y-0 left-[6%] w-px bg-white/12"
          />
        </div>
      </div>

      {/* Caption — title, then state. Title and author is all the reference
          gives a book, and it is all this needs: the blurb and the second
          progress bar came off, because the cover carries the subject and
          three renderings of "how far along am I" in one tile is furniture. */}
      <div className="mt-4 space-y-1 px-0.5">
        <p className="line-clamp-2 text-[13px] font-semibold leading-snug tracking-tight text-foreground">
          {course.title}
        </p>
        <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground/75">
          <span>{total} dars</span>
          <span aria-hidden className="opacity-40">·</span>
          {complete ? (
            <span className="flex items-center gap-0.5 font-semibold text-brand-primary">
              <CheckCircle size={11} weight="fill" />
              Tugallandi
            </span>
          ) : locked ? (
            <span className="flex items-center gap-0.5 font-semibold text-amber-600">
              <Lock size={10} weight="bold" />
              Pro
            </span>
          ) : done > 0 ? (
            <span className="font-semibold text-foreground/70">{done}/{total}</span>
          ) : isFree ? (
            <span className="font-semibold text-emerald-600">Bepul</span>
          ) : (
            <span>{meta.label}</span>
          )}
        </div>
        {/* Only when there is progress to report — an empty rail under every
            book is a status bar, not a signal. */}
        {pct > 0 && !complete && (
          <div className="h-1 overflow-hidden rounded-full bg-secondary">
            <div
              className={cn("h-full rounded-full transition-all duration-700", meta.bar)}
              style={{ width: `${pct}%` }}
            />
          </div>
        )}
      </div>
    </Link>
  );
}
