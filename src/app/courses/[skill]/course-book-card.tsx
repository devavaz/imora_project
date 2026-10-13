"use client";

import Link from "next/link";
import { Fragment, type CSSProperties } from "react";
import {
  ArrowRight,
  CheckCircle,
  Lock,
  type Icon as PhIcon,
} from "@phosphor-icons/react";
import coverPlates from "@/data/courses/cover-plates.json";
import { COVER_FACES, COVER_TYPE, type CoverType } from "./cover-type";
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
  career: "var(--color-module-career)",
};

/**
 * Painted plates. A course may carry a generated cover under
 * `public/courses/<skill>/<slug>.webp`, and where one exists it *replaces* the
 * series board: the plate is the artwork, the alternation below no longer
 * applies, and the blind-stamped skill device comes off — a plate already has
 * a subject and a second mark on top of it is clutter.
 *
 * What stays DOM text is the title, for the reasons in the block above: the
 * plates are briefed as typographically blank precisely so the Uzbek can be
 * reworded, read aloud and indexed.
 *
 * **The three colours are measured off the plate, not typed beside it**, by
 * `scripts/courses/build-cover-plates.mjs` — run that and it writes both the
 * asset and the entry. Hand-picking them does not survive two dozen covers:
 * the ink has to clear AA against everything the type actually crosses, which
 * is not the same set as the swatches in the brief. Plate 01's brief names
 * Graphite #22252A, which reads 4.2:1 on that plate's own signal orange — fine
 * under the display size, short under the imprint set in the same colour.
 *
 *   ground     the plate's dominant colour; the spine is cut from it, and it
 *              is what stands behind the board before the image decodes.
 *   ink        black-ish or white-ish — the one the plate itself asks for (a
 *   footInk    dark cover takes light type), with the veil spent making that
 *              work and the other ink taken only when the preferred one cannot
 *              clear AA at all. Title and imprint choose separately;
 *              `footInk` is present only where they differ.
 *   scrim      how much of the plate to lay back under the title, in a tone
 *   footScrim  the plate already carries (`scrimTint` / `footTint`), raised
 *              only as far as the ink needed and absent where it cleared AA
 *              unaided — a wash over artwork that did not need one reads as a
 *              bad print run. The two are measured apart because a plate is
 *              often doing something different in its last tenth: plate 06
 *              runs midnight blue into a cyan block at the foot and needs a
 *              near-solid panel there while its title takes 0.30.
 */
interface CoverPlate {
  src: string;
  ground: string;
  ink: string;
  blur?: boolean;
  footBlur?: boolean;
  scrim?: number;
  scrimTint?: string;
  footInk?: string;
  footScrim?: number;
  footTint?: string;
  place?: "top" | "bottom";
}

/**
 * How far the plate is blurred under the type, as a fraction of the board's
 * width — the same `STROKE` (1.8%) `build-cover-plates.mjs` blurs by before it
 * measures anything.
 *
 * **A measurement and a render have to model the same field**, and until this
 * existed they did not. The script scores a *blurred* copy on purpose: type
 * does not have to clear a hairline, it has to clear the field the hairline is
 * drawn on, and pixel-for-pixel arithmetic concludes that no ink can be read
 * over a cover that is, to the eye, cream. But the plate was then rendered
 * sharp, so the hairlines the measurement had averaged away were all still
 * there, sawing through the letterforms at exactly the stroke width. That is
 * why the two hardest covers on the shelf — the black waveform grid and the
 * engraved border — were both measured as clearing AA *with no veil at all*
 * and are both unreadable: the number was true of a picture nobody was shown.
 *
 * Blurring the backdrop is the half that was missing, and it is a better fix
 * than more veil besides. What fights the type on those two plates is not
 * brightness, it is *detail*; a veil only pales the grid, while a blur at one
 * stroke width deletes it and keeps the plate's colour and depth.
 */
const PLATE_BLUR = "1.8cqw";

/**
 * Where a band stops being solid and starts feathering out.
 *
 * The blur needs a far longer ramp than the veil, and for a reason that only
 * shows up on screen: masking a backdrop filter does not *reduce* the blur
 * toward the edge, it cross-fades a blurred copy of the plate over the sharp
 * one. Over a short ramp that reads as a ghosted double image with a seam
 * through it — on the waveform plate the grid visibly snapped into focus
 * mid-cover, which is worse than the problem the blur was added to solve. Run
 * across a fifth of the board it reads as depth of field, which is what a
 * cover with a soft header actually looks like.
 */
const veilStop = (low: boolean, depth: number) =>
  `to ${low ? "top" : "bottom"}, #000 0%, #000 ${depth}%, transparent 100%`;

const PLATES = coverPlates as Record<string, CoverPlate | undefined>;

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
 * Function words, which no longer change size but still change where a line
 * breaks. The title used to be set at two sizes — content words large, the
 * free-standing function words small, after Don Norman's "The DESIGN of
 * EVERYDAY THINGS" — on top of a kicker split at the colon that set the first
 * half of the title in 11px caps. Between them, three quarters of some titles
 * arrived shrunk. A cover states its title; deciding on the reader's behalf
 * which third of it matters is a liberty, and across twenty-four books the
 * same rule applied twenty-four times reads as a template rather than as a
 * shelf. One size, whole title.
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
 * breaks across lines, so "va" always opens the line its phrase begins on
 * rather than stranding at the end of the one before it.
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
  if (len <= 14) return 20;
  if (len <= 24) return 16;
  if (len <= 34) return 13;
  if (len <= 44) return 11;
  if (len <= 56) return 9.5;
  return 8.5;
}

/**
 * Physical size. A word cannot be broken across lines on a cover, so the type
 * can only be as large as the longest word fits across the board. Character
 * count of the whole string is not that measure — "Imtihonga" is nine letters
 * and ran clean off the trim at the step its title's length asked for.
 */
const TYPE_AREA_CQW = 82;

/**
 * The advance is the face's, not a constant. A condensed grotesque sets the
 * same word two thirds the width of the grotesque this was tuned for, and caps
 * set it wider than lower-case — so a single 0.6 either wastes a third of the
 * board or runs the longest word off the trim.
 */
function fitScale(text: string, type?: CoverType): number {
  const face = COVER_FACES[type?.face ?? "sans"];
  const advance = type?.upper ? face.upper : face.lower;
  const longest = text.split(/\s+/).reduce((m, w) => Math.max(m, w.length), 1);
  return TYPE_AREA_CQW / (longest * advance);
}

interface CourseBookCardProps {
  skillKey: SkillKey;
  course: CurriculumCourse;
  SkillIcon: PhIcon;
  href: string;
  /** 0-based position within the section; -1 when the caller has no position. */
  index: number;
  /**
   * 0-based position in the rendered grid, across sections. Only the top row
   * loads its plate eagerly, and `index` cannot express that — it restarts at
   * every section, so on the "all" tab it marks the first four books of all six
   * as above the fold, which is every cover on the page.
   */
  gridIndex?: number;
  /** Show the skill name on the cover (used by the "all" tab). */
  showSkillLabel?: boolean;
  total: number;
  done: number;
  locked: boolean;
  isFree: boolean;
  /** Drop the caption under the cover, for a page that already prints the title beside it. */
  hideCaption?: boolean;
  /**
   * `href` is a document outside the App Router (the Varaq Writing book, served
   * by a route handler), so the card is a plain anchor: a `Link` would prefetch
   * and soft-navigate to something that has no RSC payload.
   */
  document?: boolean;
}

export function CourseBookCard({
  skillKey,
  course,
  SkillIcon,
  href,
  index,
  gridIndex,
  showSkillLabel = false,
  total,
  done,
  locked,
  isFree,
  hideCaption = false,
  document: asDocument = false,
}: CourseBookCardProps) {
  const Anchor = asDocument ? "a" : Link;
  const meta = SKILL_META[skillKey] ?? SKILL_META.start;
  const pct = total ? Math.round((done / total) * 100) : 0;
  const complete = total > 0 && done === total;
  const hue = HUE[skillKey] ?? HUE.start;
  const deep = boardVariant(index, course.slug) === "deep";

  const plate = PLATES[course.slug];
  const low = plate?.place === "bottom";
  // Art direction only where a plate carries it; an unplated series board and
  // any cover without an entry keep the app's own grotesque.
  const type = plate ? COVER_TYPE[course.slug] : undefined;
  const titleCqw =
    Math.min(titleScale(course.title.length), fitScale(course.title, type)) * (type?.scale ?? 1);

  // Board: a saturated ground in the series hue, lit from the spine the way a
  // cased board catches light, over a fine cloth weave. `oklab` keeps the
  // mixes off the grey axis — sRGB mixing turns the coral series to mud.
  // A pale board is a *colour* with near-black type on it — Norman's canary
  // yellow, Munari's cream — not a 14% wash with hue-tinted ink. The first cut
  // did the latter and every light book in the grid read as unfinished.
  const ink = plate ? plate.ink : deep ? "#ffffff" : "#17140e";
  const ground = plate
    ? plate.ground
    : deep
      ? `color-mix(in oklab, ${hue} 78%, #100e14)`
      : `color-mix(in oklab, ${hue} 48%, #fff9e9)`;

  // Light rolling off the spine edge, shade gathering at the fore-edge. On a
  // plate this rides *over* the artwork rather than under it, so it is a
  // separate layer below; a printed sheet still has to catch the light the way
  // the boards beside it do, or the plated books read as flat stickers on a
  // shelf of cased ones.
  const lighting = plate
    ? "linear-gradient(96deg, rgb(255 255 255 / 0.30) 0%, transparent 22%, transparent 78%, rgb(0 0 0 / 0.14) 100%)"
    : `linear-gradient(96deg, rgb(255 255 255 / ${deep ? 0.15 : 0.55}) 0%, transparent 24%, transparent 76%, rgb(0 0 0 / ${deep ? 0.22 : 0.07}) 100%)`;

  const coverStyle: CSSProperties = {
    backgroundColor: ground,
    // The weave is the series board's own material and has no business showing
    // through plate 01's alpha, which is briefed as flat offset ink.
    backgroundImage: plate
      ? undefined
      : [
          lighting,
          // cloth weave
          `repeating-linear-gradient(45deg, rgb(255 255 255 / ${deep ? 0.03 : 0.5}) 0 1px, transparent 1px 3px)`,
          `repeating-linear-gradient(-45deg, rgb(0 0 0 / 0.022) 0 1px, transparent 1px 3px)`,
        ].join(", "),
    color: ink,
  };

  return (
    <Anchor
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
          {plate ? (
            <>
              {/* The plate, full bleed, straight from `/public` — no
                  `/_next/image` hop. The files are pre-compressed to the size
                  a book actually fills (720x960, ~9KB — the widest card the
                  layout can produce is the 2-up one on a small tablet, not the
                  4-up one on a desktop, which `max-w-5xl` caps at 219 CSS px;
                  the arithmetic is in `build-cover-plates.mjs`), and two dozen
                  of them paint on this one page, so the optimizer has nothing
                  left to win and costs a round trip per cover on a cold CDN.

                  The `width`/`height` below are a 3:4 aspect hint against
                  layout shift, not a claim about any one file: the plate is
                  absolutely positioned at `h-full w-full object-cover`, and
                  eleven covers whose source artwork no longer exists are still
                  480x640. It is
                  also what bit us once already: its AVIF re-encode of a plate
                  rebuilt under the same filename kept the previous alpha, and
                  the whole board flooded with `ground`.

                  `alt=""` on purpose: the artwork is typographically blank and
                  says nothing the title beneath the card does not, and the
                  link's own aria-label names the course. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={plate.src}
                alt=""
                width={720}
                height={960}
                decoding="async"
                loading={gridIndex !== undefined && gridIndex < 4 ? "eager" : "lazy"}
                className="pointer-events-none absolute inset-0 h-full w-full select-none object-cover"
              />
              {/* The plate, blurred under the type at the radius the palette
                  was measured with. Rendered for every plate, not only the
                  ones that ended up with a veil — the blur is not a rescue, it
                  is the field the ink was chosen against, and a cover that
                  cleared AA unaided cleared it *blurred*. Masked so the blur
                  and the veil share one feathered edge; two edges at different
                  depths read as a printing fault. */}
              {plate.blur ? (
              <span
                aria-hidden
                className={cn(
                  // Solid across the whole measured title band (6-46% of the
                  // board, or 52-86% on a low-title cover) and feathering for
                  // a fifth of the board past it.
                  "pointer-events-none absolute inset-x-0 h-[72%]",
                  low ? "bottom-0" : "top-0",
                )}
                style={{
                  backdropFilter: `blur(${PLATE_BLUR})`,
                  WebkitBackdropFilter: `blur(${PLATE_BLUR})`,
                  maskImage: `linear-gradient(${veilStop(low, 70)})`,
                  WebkitMaskImage: `linear-gradient(${veilStop(low, 70)})`,
                }}
              />
              ) : null}
              {/* The imprint's strip gets its own, except on a low-title cover
                  where the band above already reaches the foot — backdrop
                  filters stack, and a second pass there would blur the mark's
                  ground twice as far as it was measured. */}
              {plate.footBlur && !low ? (
                <span
                  aria-hidden
                  className="pointer-events-none absolute inset-x-0 bottom-0 h-[30%]"
                  style={{
                    backdropFilter: `blur(${PLATE_BLUR})`,
                    WebkitBackdropFilter: `blur(${PLATE_BLUR})`,
                    maskImage: `linear-gradient(${veilStop(true, 40)})`,
                    WebkitMaskImage: `linear-gradient(${veilStop(true, 40)})`,
                  }}
                />
              ) : null}
              {/* The scrim holds at full strength across the band the script
                  measured (the top 46%) and feathers out below it. It used to
                  be a gradient that was already gone by half that depth, which
                  meant the rendered veil was nothing like the flat one the
                  contrast arithmetic had assumed — plate 04's last line landed
                  past the fade, in black caps, on a black bar. A measurement
                  and a render have to model the same thing. */}
              {plate.scrim ? (
                <span
                  aria-hidden
                  className={cn(
                    "pointer-events-none absolute inset-x-0 h-[58%]",
                    low ? "bottom-0" : "top-0",
                  )}
                  style={{
                    backgroundImage: `linear-gradient(to ${low ? "top" : "bottom"}, ${plate.scrimTint} 0%, ${plate.scrimTint} 80%, transparent 100%)`,
                    opacity: plate.scrim,
                  }}
                />
              ) : null}
              {/* The imprint's own strip. Measured separately from the title's
                  because a plate is often doing something different in its
                  last tenth, and pinning both to one figure would veil half a
                  cover to fix a band of it. */}
              {plate.footScrim ? (
                <span
                  aria-hidden
                  className="pointer-events-none absolute inset-x-0 bottom-0 h-[22%]"
                  style={{
                    backgroundImage: `linear-gradient(to top, ${plate.footTint} 0%, ${plate.footTint} 66%, transparent 100%)`,
                    opacity: plate.footScrim,
                  }}
                />
              ) : null}
              <span
                aria-hidden
                className="pointer-events-none absolute inset-0"
                style={{ backgroundImage: lighting }}
              />
            </>
          ) : (
            /* Series device, running well off the trim the way a cover lets its
               object bleed. Deliberately cropped past recognition and held near
               the ground's own tone: at half this size and full opacity it read
               as a stray icon parked in the corner rather than as a mark
               blind-stamped into the cloth. */
            <SkillIcon
              aria-hidden
              weight="duotone"
              className="pointer-events-none absolute -bottom-[16cqw] -right-[14cqw] h-[64cqw] w-[64cqw]"
              style={{ opacity: deep ? 0.11 : 0.13 }}
            />
          )}

          <div className="relative flex h-full flex-col p-[7cqw] pl-[10cqw]">
            {/* Title. Top of the board unless the plate was measured for a
                low title (`--place=bottom`), in which case it drops to the
                foot and the imprint follows underneath it — the order a
                sixteenth-century title page sets: device, title, printer. */}
            <div className={cn(low && "mt-auto")}>
              <h3
                className={cn(
                  "leading-[0.98]",
                  !type && "font-bold tracking-[-0.035em]",
                )}
                style={{
                  fontSize: `clamp(15px, ${titleCqw}cqw, 60px)`,
                  ...(type && {
                    fontFamily: COVER_FACES[type.face].css,
                    fontWeight: type.weight,
                    letterSpacing: `${type.tracking}em`,
                    // `textTransform`, not an upper-cased string: the accessible
                    // name, the caption under the card and any find-on-page all
                    // want the title as it was written.
                    textTransform: type.upper ? "uppercase" : undefined,
                    lineHeight: type.upper ? 1.08 : type.face === "serif" ? 1.04 : 0.98,
                  }),
                }}
              >
                {titleGroups(course.title).map((g, i) => (
                  <Fragment key={i}>
                    {/* The break opportunity has to sit *outside* the nowrap
                        span, or the groups fuse into one unbreakable line. */}
                    {i > 0 && " "}
                    <span className="whitespace-nowrap">
                      {g.lead && <>{g.lead} </>}
                      {g.word}
                    </span>
                  </Fragment>
                ))}
              </h3>
            </div>

            {/* Imprint, at the foot — where a publisher's mark lives. */}
            <div
              className={cn(
                "flex items-center gap-[2cqw]",
                low ? "mt-[3cqw]" : "mt-auto",
                plate ? "opacity-100" : "opacity-65",
              )}
              // The mark is measured separately from the title and may not
              // share its colour — a cover setting white over a dark sky and
              // black on a pale foot is a cover, not an inconsistency.
              style={plate?.footInk ? { color: plate.footInk } : undefined}
            >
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

          {/* Spine — the cased edge, darker than the board and lit on its lip.
              On a series board that is a colour mixed from the ground; on a
              plate it has to be *shading*, because the artwork already runs
              through this strip and a ground-coloured wash would paint over
              whatever the plate has there — a flat orange band down the edge
              of an arc that was already orange, and a bone band down the edge
              of an engraving that was not. */}
          <span
            aria-hidden
            className="pointer-events-none absolute inset-y-0 left-0 w-[6%]"
            style={{
              backgroundImage: plate
                ? "linear-gradient(90deg, rgb(0 0 0 / 0.26) 0%, rgb(0 0 0 / 0.10) 55%, transparent 100%)"
                : `linear-gradient(90deg, color-mix(in oklab, ${ground} 72%, #000) 0%, color-mix(in oklab, ${ground} 88%, #000) 55%, ${ground} 100%)`,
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
      {!hideCaption && (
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
      )}
    </Anchor>
  );
}
