/**
 * The rack's reading — ten numbers the instrument can draw.
 *
 * `/kasb/test` watches a compass because RIASEC is a circumplex: the career
 * model produces a *direction*, and a needle carries direction and strength in
 * one form nobody has to be taught. This deck produces nothing of the kind. It
 * produces `P(major | answers)` over eighty-five programmes, and what a reader
 * is actually watching happen is a **field of eighty-five narrowing to one
 * corner of the map**. So the instrument is ten tubes filling, one per ISCED
 * broad field, in the order the map itself is laid out.
 *
 * ## Mass is the wrong number, and the reason is in the corpus
 *
 * The obvious quantity — the posterior mass sitting in each field — is
 * unusable, because the ten fields are not the same size:
 *
 * ```
 * engineering 15   arts     10   science   9   business 8   ict      6
 * health      12   services  9   social    6   agri     5   education 5
 * ```
 *
 * A flat prior over eighty-five majors therefore puts **17.6%** in engineering
 * and **5.9%** in agriculture *before the reader has said anything at all*. Draw
 * that and card one shows a rack already three times deeper at one end than the
 * other — a reader would read the machine as having made up its mind about them
 * on the strength of nothing, and it would be the catalogue's shape they were
 * looking at, not their own.
 *
 * So each tube shows the field's mass **against its own share of what is still
 * on offer**:
 *
 * ```
 * share = P(field | answers) / (majors in field / majors still allowed)
 * level = share / (share + 1)
 * ```
 *
 * `share` is a likelihood ratio against no opinion, and the squash puts it on
 * the tube: **1 → half full**, evidence for a field fills it, evidence against
 * drains it. Every tube therefore starts at exactly half whatever the corpus
 * looks like, which is the honest picture of having said nothing — the same job
 * the compass's stubbed needle does, and the same reason it has to be visible
 * rather than argued about.
 *
 * The squash is also what keeps a small field reachable. Agriculture holds five
 * majors; on raw mass it can only ever be a fifth as tall as engineering, so a
 * reader who belongs there would watch the rack say otherwise. On the ratio it
 * fills like anything else.
 *
 * ## The constraints deliberately do not move it
 *
 * `allowed` is the Gottfredson filter — route, budget, years, English — and it
 * divides out of both halves of `share`, so answering the four constraint cards
 * leaves every level at one half. That is correct and it is the point: those
 * cards say what is *on offer* to this reader, not what *suits* them, and a
 * rack that lurched while they were answered would be claiming the second.
 *
 * What the filter does own is `survivors`. A field the constraints have emptied
 * has no tube to fill and is struck out instead, and the count under the rack
 * is the same `survivors` figure the result screen prints — so the two can
 * never disagree about how much of the map is left.
 */

import { MAJORS } from "@/data/majors/majors";
import { CLUSTER_ORDER, type ClusterSlug } from "@/data/majors/layout";
import { majorPosterior, type MajorAnswers } from "./quiz-model";

const CLUSTER_OF = new Map(MAJORS.map((m) => [m.id, m.cluster]));

export interface RackReading {
  /** One per `CLUSTER_ORDER`. 0–1, and 0.5 is "no opinion" — see the header. */
  levels: number[];
  /** How many majors in each field survived the constraints. 0 is struck out. */
  survivors: number[];
  /** How many are still on offer in all — the sum of `survivors`. */
  left: number;
  /** And how many there were to begin with. The two make the "n of N" line. */
  corpus: number;
  /** The field pulling hardest, or `null` while nothing is ahead of the datum. */
  lead: ClusterSlug | null;
}

/**
 * `allowed` is the surviving major ids, or `null` for the whole corpus — the
 * same argument `majorPosterior` takes, and passed straight through so the two
 * can never be looking at different populations.
 */
export function readRack(
  answers: MajorAnswers,
  allowed: ReadonlySet<string> | null,
): RackReading {
  const index = new Map(CLUSTER_ORDER.map((slug, i) => [slug, i]));
  const survivors = CLUSTER_ORDER.map(() => 0);

  for (const major of MAJORS) {
    if (allowed && !allowed.has(major.id)) continue;
    survivors[index.get(major.cluster)!]++;
  }
  const left = survivors.reduce((a, b) => a + b, 0);
  const corpus = MAJORS.length;

  // An empty filter is the compromise ladder's business, not the rack's: draw a
  // level rack rather than ten struck tubes, and let the ladder speak.
  if (left === 0) {
    return { levels: CLUSTER_ORDER.map(() => 0.5), survivors, left, corpus, lead: null };
  }

  const mass = CLUSTER_ORDER.map(() => 0);
  for (const row of majorPosterior(answers, allowed)) {
    mass[index.get(CLUSTER_OF.get(row.id)!)!] += row.p;
  }

  const levels = CLUSTER_ORDER.map((_, i) => {
    if (survivors[i] === 0) return 0;
    const share = mass[i] / (survivors[i] / left);
    return share / (share + 1);
  });

  // Strictly ahead of the datum, so a rack nobody has moved names nothing, and
  // a tie keeps the earlier field — `CLUSTER_ORDER`'s own order rather than
  // whichever one the scan happened to reach second.
  let lead: ClusterSlug | null = null;
  let best = 0.5 + 1e-9;
  for (let i = 0; i < levels.length; i++) {
    if (survivors[i] > 0 && levels[i] > best) {
      best = levels[i];
      lead = CLUSTER_ORDER[i];
    }
  }

  return { levels, survivors, left, corpus, lead };
}
