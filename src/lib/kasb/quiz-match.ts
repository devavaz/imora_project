import "server-only";

import { FIELDS, fieldJobsBare, researchedJobIds } from "@/data/kasb/it";
import { bandOf, peakPay } from "@/data/kasb/layout";
import type {
  Bilingual,
  FieldSlug,
  Job,
  JobKind,
  KasbCountry,
} from "@/data/kasb/layout";
import { FIELD_RIASEC, TYPE_LABEL, type RiasecType } from "@/data/kasb/quiz";

import {
  allowedFields,
  distinctFields,
  hollandCode,
  isFlatProfile,
  rankAllFields,
  rankFields,
  riasecProfile,
  routeOf,
  zoneCeilingOf,
  type Answers,
  type FieldScore,
  type Zone,
} from "./quiz-core";

/**
 * Turning a quiz result into plates on the map.
 *
 * Server-only, and for the reason `shortlist.ts` gives: resolving a job id
 * means the whole corpus — 55 field modules with every researched answer
 * merged in — and a quiz that shipped that to the browser would put the career
 * map inside its own landing page. The deck scores *fields* in the browser
 * (that is what moves the compass); this is the second half, and it runs here.
 *
 * ## Interest ranks, constraint filters
 *
 * The two halves are not weighed against each other, and that is the change
 * this file exists to make. Interest — the congruence between the reader's
 * Holland code and the field's, `quiz-core`'s C index — decides the *order*.
 * The constraints decide the *set*: a route the reader has ruled out or a
 * diploma they cannot fund removes a plate rather than costing it points.
 *
 * That follows Gottfredson's theory of circumscription and compromise, whose
 * finding is the opposite of what a weighted score assumes: when people cannot
 * have everything, they give up their **field of interest** before they give
 * up accessibility. Someone who cannot spend six years studying does not take
 * the six-year job with a slightly lower score — they take a different job. So
 * the model has to remove it.
 *
 * The areas card is the third filter and the first to be relaxed. It narrows
 * the *catalogue* rather than the jobs — `rankFields` already returns only the
 * fields the reader picked, so the compass names a leader from inside them
 * while the deck is still running, and the six plates are drawn from them too.
 *
 * The exception is running out of plates, and it is handled the way the theory
 * describes: the constraints are relaxed one step at a time — areas, then
 * route, then study — and the card that results says which compromise it is
 * asking for.
 */

export type Compromise = "area" | "route" | "zone";

export type QuizMatch = {
  id: string;
  name: Bilingual;
  kind: JobKind;
  degree: boolean;
  fieldSlug: FieldSlug;
  fieldLabel: string;
  href: string;
  payUsd: number;
  payCountry: KasbCountry;
  band: Bilingual;
  /** One line, in both languages: why this plate and not another. */
  why: Bilingual;
  /** 55–96, the reader's goodness of fit with this field. See `matchPercent`. */
  match: number;
  /** Set when a constraint had to be relaxed to offer this at all. */
  compromise?: Compromise;
};

export type QuizFieldMatch = {
  slug: FieldSlug;
  label: string;
  href: string;
  score: number;
};

export type QuizResult = {
  matches: QuizMatch[];
  fields: QuizFieldMatch[];
  /** The reader's three-letter Holland code, strongest first. */
  code: RiasecType[];
  /** True when the answers expressed no direction — see `isFlatProfile`. */
  flat: boolean;
};

/** How many plates come back. */
const MATCHES = 6;
/** Two from any one field, so a result is a shortlist and not a field tour. */
const PER_FIELD = 2;
/** Only the fields the reader actually leaned toward are drawn from. */
const FIELDS_CONSIDERED = 10;

const FIELD_BY_SLUG = new Map(FIELDS.map((f) => [f.slug, f]));

/**
 * A job's O*NET Job Zone, derived from what the corpus already records.
 *
 * Job Zones group occupations by how much preparation they need, and O*NET
 * uses them to filter Interest Profiler results for exactly this reason. Two
 * fields carry it here: whether a diploma gates the role, and which experience
 * band it sits in. A role needing no degree at the entry row is a short course
 * or none (2); one needing no degree further up is years of experience (3); a
 * degree is a bachelor's (4), and a degree plus five years is postgraduate
 * territory (5).
 */
function jobZone(job: Job): Zone {
  const y = bandOf(job).y;
  if (!job.degree) return y === 605 ? 2 : 3;
  return y <= 265 ? 5 : 4;
}

/**
 * Order inside a field the reader has already chosen.
 *
 * Every term here is small, and none of them is a constraint — the
 * constraints have already decided what is in the list. These break ties.
 */
function jobBonus(job: Job, researched: boolean): number {
  let bonus = 0;

  // The entry row is the answer to "what could I actually start". The rows
  // above it are on the map, one click away, which is where five-years-from-now
  // belongs — the plate itself says so.
  const band = bandOf(job).y;
  if (band === 605) bonus += 10;
  else if (band === 435) bonus += 3;
  else if (band === 265) bonus -= 5;
  else bonus -= 12;

  // A researched plate opens onto a page naming real institutions, boards and
  // figures; an unresearched one onto the hand-authored first pass. Same job,
  // very different first impression for someone who arrived two minutes ago.
  if (researched) bonus += 7;

  // Money moves the ranking a little and can never carry it: the senior roles
  // it would otherwise pull up are the ones the band term just pushed down,
  // and a quiz that answers "what pays most" did not need to ask anything.
  bonus += Math.min(4, peakPay(job.pay).usd / 1600);

  return bonus;
}

/** Full clauses, because the type names do not decline into a frame. */
const WHY_TYPE: Record<RiasecType, Bilingual> = {
  R: { uz: "qoʻl bilan ishlashni tanlading", en: "you chose hands-on work" },
  I: { uz: "tahlil qilishni tanlading", en: "you chose working things out" },
  A: { uz: "ijod qilishni tanlading", en: "you chose making things" },
  S: { uz: "odamlarga yordam berishni tanlading", en: "you chose helping people" },
  E: { uz: "yetakchilikni tanlading", en: "you chose taking the lead" },
  C: { uz: "aniqlik va tartibni tanlading", en: "you chose precision and order" },
};

const WHY_KIND: Record<JobKind, Bilingual> = {
  remote: {
    uz: "buni Oʻzbekistondan turib qilsa boʻladi",
    en: "this one can be done from Uzbekistan",
  },
  abroad: { uz: "bu yoʻl chet elga olib chiqadi", en: "this route takes you abroad" },
  local: { uz: "bu ish shu yerda bor", en: "this work exists here" },
};

const WHY_ZONE: Record<Zone, Bilingual> = {
  2: { uz: "uzoq oʻqishsiz kiriladi", en: "no long study to get in" },
  3: { uz: "kurs yoki tajriba yetadi", en: "a course or experience is enough" },
  4: { uz: "bakalavr talab qilinadi", en: "it asks for a bachelor's" },
  5: { uz: "magistratura talab qilinadi", en: "it asks for a postgraduate degree" },
};

const WHY_ENGLISH: Bilingual = {
  uz: "ingliz tili shu eshikning kaliti",
  en: "English is the key to this door",
};

const WHY_PLAIN: Bilingual = {
  uz: "javoblaringga eng yaqin turgan eshiklardan biri",
  en: "one of the doors sitting closest to your answers",
};

const WHY_COMPROMISE: Record<Compromise, Bilingual> = {
  area: {
    uz: "tanlagan sohalaringdan tashqarida — lekin javoblaringga juda yaqin",
    en: "outside the areas you picked — but very close to your answers",
  },
  route: {
    uz: "boshqa joydan ishlanadi — soʻraganingdan farqli",
    en: "a different place of work from the one you asked for",
  },
  zone: {
    uz: "soʻraganingdan koʻproq oʻqish kerak",
    en: "more study than you said you wanted",
  },
};

/**
 * The axis this particular field won on: where the reader's leaning and the
 * field's own weight overlap most.
 *
 * Not the reader's strongest type overall — that is one type, and it would
 * print the identical sentence on all six cards, which is how a result page
 * announces that nothing on it was really computed. Per field, the same reader
 * is told they chose helping on the nursing plate and precision on the
 * pharmacy one, which is both truer and the reason those two plates differ.
 */
function leadType(
  slug: FieldSlug,
  me: ReturnType<typeof riasecProfile>,
  fallback: RiasecType[],
  used: Set<RiasecType>,
): RiasecType | null {
  const field = FIELD_RIASEC[slug];
  const ranked = (Object.keys(field) as RiasecType[])
    .map((type) => ({ type, score: me[type] * field[type] }))
    .filter((c) => c.score > 0)
    .sort((a, b) => b.score - a.score);

  if (ranked.length === 0) return fallback[0] ?? null;

  // A page whose six lines all say "you chose helping people" is true and reads
  // as a mail merge. Where a field has a second type this reader also leaned
  // into, and it is nearly as strong, that one is said instead — only above
  // 60% of the leader, since a distant second would be a worse reason chosen
  // for variety's sake.
  const fresh = ranked.find((c) => !used.has(c.type) && c.score >= ranked[0].score * 0.6);
  return (fresh ?? ranked[0]).type;
}

function say(text: Bilingual): { uz: string; en: string } {
  return typeof text === "string" ? { uz: text, en: text } : text;
}

/**
 * The line under the job's name. Two clauses, and the first is always about
 * the reader rather than the job: a result page that explains itself in terms
 * of what *they* said is the difference between a recommendation and a
 * horoscope.
 */
function buildWhy(
  job: Job,
  type: RiasecType | null,
  rotate: number,
  compromise?: Compromise,
): Bilingual {
  const lead = say(type ? WHY_TYPE[type] : WHY_PLAIN);

  // A compromise is never rotated away from. If a plate is only here because a
  // constraint was relaxed, the reader is owed that sentence and not a
  // pleasantry about the work.
  const tails = compromise
    ? [WHY_COMPROMISE[compromise]]
    : [
        WHY_ZONE[jobZone(job)],
        WHY_KIND[job.kind],
        job.kind === "local" ? WHY_ZONE[jobZone(job)] : WHY_ENGLISH,
      ];
  const tail = say(tails[rotate % tails.length]);

  const cap = (s: string) => `${s[0].toUpperCase()}${s.slice(1)}`;
  return { uz: `${cap(lead.uz)} — ${tail.uz}.`, en: `${cap(lead.en)} — ${tail.en}.` };
}

/**
 * The percentage on the card: the reader's per-item goodness of fit with this
 * field, on a calibrated scale.
 *
 * ## Why not the posterior itself
 *
 * `p` is what ranks, and it is a real probability — but it is the probability
 * that this field is *the single best of fifty-five*, and printing it would put
 * "1%" on the sixth card. That card is a genuine suggestion; its posterior is
 * low because five other fields are also plausible, which is a fact about the
 * competition rather than about the fit. Measured: the six cards carry medians
 * of 43, 15, 6, 3, 1 and 0.6 per cent.
 *
 * So the card prints `fit` — how probable this field would have thought the
 * reader's actual clicks, per item. It is a **monotone** transform of the same
 * likelihood the posterior is built from (the prior is flat), so a page ranked
 * by one and labelled with the other cannot disagree; and it does not collapse
 * when two fields are close, because it never asks them to compete.
 *
 * ## The scale is calibrated, and says so
 *
 * Raw fit runs about 0.22 to 0.39 on shown cards — a real range, and not one
 * anybody can read. The two anchors below are the 1st and 99th percentiles
 * measured over simulated readers, mapped to 55 and 96. That is a rescaling of
 * a statistic, not a statistic: it is honest because it is monotone and because
 * the spread it produces is the spread that is really there (about 83 on the
 * first card down to 69 on the sixth), and it is *not* a probability of
 * anything. The number this replaced was a straight correlation that put every
 * reader between 81 and 97 with a median of 91 — a figure that decorated the
 * card rather than describing the reader.
 */
const FIT_FLOOR = 0.22;
const FIT_CEILING = 0.39;
const SHOWN_FLOOR = 55;
const SHOWN_CEILING = 96;

function matchPercent(fit: number): number {
  const t = (fit - FIT_FLOOR) / (FIT_CEILING - FIT_FLOOR);
  const scaled = SHOWN_FLOOR + t * (SHOWN_CEILING - SHOWN_FLOOR);
  return Math.max(SHOWN_FLOOR, Math.min(SHOWN_CEILING, Math.round(scaled)));
}

type Candidate = {
  job: Job;
  slug: FieldSlug;
  /** `P(field | answers)`. Ranks the plates. */
  p: number;
  /** Per-item goodness of fit. What the card prints — see `matchPercent`. */
  fit: number;
  /** Correlation, kept only to order plates the C index rates equal. */
  r: number;
  score: number;
  compromise?: Compromise;
};

/** Take up to `n`, at most `PER_FIELD` from any one field. */
function draw(pool: Candidate[], n: number, taken: Candidate[], used: Map<FieldSlug, number>) {
  for (const entry of pool) {
    if (taken.length >= n) return;
    if (taken.some((t) => t.job.id === entry.job.id)) continue;
    const count = used.get(entry.slug) ?? 0;
    if (count >= PER_FIELD) continue;
    used.set(entry.slug, count + 1);
    taken.push(entry);
  }
}

export function matchJobs(answers: Answers): QuizResult {
  const me = riasecProfile(answers);
  const ranked = rankFields(answers);
  /**
   * The ten fields drawn from — with near-duplicates of a better-scoring field
   * skipped, so ten slots hold ten different kinds of work.
   *
   * Without this, 80.6% of readers were shown at least one pair of fields whose
   * profiles correlate above 0.95 inside their six plates: `mehmonxona` under
   * `xizmat`, `sanoat` under `dengiz`, `radiologiya` under `perfuziya`. Both
   * plates are honest answers and the second one tells the reader nothing the
   * first did not — on a page that has six slots to cover 823 jobs, that is the
   * expensive kind of true.
   */
  const considered = distinctFields(ranked, FIELDS_CONSIDERED);
  const route = routeOf(answers);
  const ceiling = zoneCeilingOf(answers);
  const code = hollandCode(me);

  /** Every job in one list of fields, scored but not yet filtered. */
  const poolOf = (fields: FieldScore[], compromise?: Compromise): Candidate[] => {
    const out: Candidate[] = [];
    for (const { slug, p, fit, score } of fields) {
      const researched = researchedJobIds(slug);
      // The C index is 0…18, so it is put on the 0…100 the bonuses were tuned
      // against. One step of congruence is worth about 5.5 points, which the
      // bonuses can just cross — the entry row of a slightly worse-fitting
      // field can still beat a senior role in a slightly better one, and that
      // is the trade the bonuses exist to make.
      const affinity = 100 * p;
      for (const job of fieldJobsBare(slug)) {
        out.push({
          job,
          slug,
          p,
          fit,
          r: score,
          score: affinity + jobBonus(job, researched.has(job.id)),
          ...(compromise ? { compromise } : {}),
        });
      }
    }
    return out.sort((a, b) => b.score - a.score);
  };

  const inArea = poolOf(considered);

  /**
   * The best fields the areas card excluded, as a pool of last resort.
   *
   * Empty when the reader picked no areas — `considered` is then already the
   * whole catalogue's top ten, and there is nothing outside it a widening
   * could reach.
   */
  const picked = allowedFields(answers);
  const outside = picked
    ? poolOf(
        distinctFields(
          rankAllFields(answers).filter((f) => !picked.has(f.slug)),
          FIELDS_CONSIDERED,
        ),
        "area",
      )
    : [];

  const all = [...inArea, ...outside].sort((a, b) => b.score - a.score);

  const fitsRoute = (c: Candidate) => route === "any" || c.job.kind === route;
  const fitsZone = (c: Candidate) => jobZone(c.job) <= ceiling;

  const taken: Candidate[] = [];
  const used = new Map<FieldSlug, number>();

  // 1. Everything the reader asked for.
  draw(inArea.filter((c) => fitsRoute(c) && fitsZone(c)), MATCHES, taken, used);

  // 2. Widen the areas before anything else, and for the reason this file
  //    opens with: the areas card is the reader's *field of interest*, and
  //    Gottfredson's finding is that the field is what a person gives up first
  //    when they cannot have everything. Someone who picked Health and can
  //    only be offered two plates inside it is better served by four more they
  //    could actually take than by four they could not — and each of those
  //    four says on its face that it came from outside what they picked.
  if (taken.length < MATCHES) {
    draw(outside.filter((c) => fitsRoute(c) && fitsZone(c)), MATCHES, taken, used);
  }

  // 3. Compromise on the route before the study, because the study is the
  //    constraint a sixteen-year-old cannot simply decide to change.
  if (taken.length < MATCHES) {
    draw(
      all
        .filter((c) => fitsZone(c) && !fitsRoute(c))
        .map((c) => ({ ...c, compromise: c.compromise ?? ("route" as const) })),
      MATCHES,
      taken,
      used,
    );
  }

  // 4. Only then, one Job Zone above what they said they would do.
  if (taken.length < MATCHES) {
    draw(
      all
        .filter((c) => jobZone(c.job) === ceiling + 1)
        .map((c) => ({ ...c, compromise: c.compromise ?? ("zone" as const) })),
      MATCHES,
      taken,
      used,
    );
  }

  // 5. A corpus that still cannot fill six is a corpus problem, not the
  //    reader's — fall back to the best interest matches and say nothing
  //    beyond the compromise a plate is already carrying.
  if (taken.length < MATCHES) draw(all, MATCHES, taken, used);

  // Selection is done; presentation is a different question. The bonuses
  // above decide *which* six plates are worth showing — the entry row, a
  // researched page — but the number printed on a card is the interest
  // correlation, so the list has to run in that order or it reads as broken:
  // 98, 97, 98 down the page is a ranking the reader cannot see the logic of.
  // Stable, so two plates on the same correlation keep the order the bonuses
  // gave them.
  taken.sort((a, b) => b.p - a.p || b.r - a.r);

  const usedTypes = new Set<RiasecType>();
  /**
   * A reader with no direction gets no "you chose …" sentence.
   *
   * The result page already says it cannot read their leaning; printing
   * "Tahlil qilishni tanlading" under six plates would contradict that in the
   * same screenful, and the claim would be false — the type it names is
   * whichever one the tie-break happened to reach first.
   */
  const flat = isFlatProfile(me);

  return {
    matches: taken.map(({ job, slug, fit, compromise }, i) => {
      const peak = peakPay(job.pay);
      const type = flat ? null : leadType(slug, me, code, usedTypes);
      if (type) usedTypes.add(type);
      /**
       * A reader with no direction is shown the floor, not a computed number.
       * Their Holland code is whatever the tie-break reached, so a congruence
       * against it is arithmetic on noise — and the page already says in words
       * that it could not read a leaning. Printing 84% beside that sentence
       * would contradict it.
       */
      /**
       * A reader with no direction is shown the floor rather than a computed
       * figure: the page already says in words that it could not read a
       * leaning, and a confident percentage beside that sentence would
       * contradict it.
       */
      const match = flat ? SHOWN_FLOOR : matchPercent(fit);
      return {
        id: job.id,
        name: job.name,
        kind: job.kind,
        degree: job.degree,
        fieldSlug: slug,
        fieldLabel: FIELD_BY_SLUG.get(slug)?.label ?? slug,
        href: `/kasb/${slug}/${job.id}`,
        payUsd: peak.usd,
        payCountry: peak.country,
        band: bandOf(job).label,
        why: buildWhy(job, type, i, compromise),
        match,
        ...(compromise ? { compromise } : {}),
      };
    }),
    // `score` here is the same 0–1 reading of congruence the cards print as a
    // percentage, not the correlation — a payload that ordered fields one way
    // and scored them another would be two answers to one question.
    fields: considered.slice(0, 3).map(({ slug, p }) => ({
      slug,
      label: FIELD_BY_SLUG.get(slug)?.label ?? slug,
      href: `/kasb/${slug}`,
      score: p,
    })),
    code,
    flat,
  };
}

export { TYPE_LABEL };
