/**
 * The rules a hand-edited university deadline has to satisfy.
 *
 * Pure and dependency-free: the API route validates with it, the tests pin it,
 * and no part of it touches the database or the corpus.
 *
 * ## Why a deadline may be edited by hand at all, when nothing else may
 *
 * Every other figure on a university row — band, tuition, scholarship — is
 * researched and stays researched, because a hand-typed fee beside a "Sources"
 * button citing a page that says something else is the exact failure this
 * corpus was built to replace. A deadline is different in one respect that
 * matters: it is the only figure that *expires on its own*. The research run
 * that was correct in March is wrong in September with nobody having touched
 * it, and on 2026-09-16 four records were advertising dates that had already
 * passed, one of them in the first row of the page.
 *
 * So this is a repair valve for a figure that rots, not an editing surface for
 * the corpus. It is deliberately the narrowest thing that fixes the problem.
 *
 * ## The citation travels with the edit
 *
 * The page's whole promise is that every figure is cited to the university's
 * own page, so a new date arrives with the URL it was read on and that URL
 * must be on the university's own domain — the same `sameSite` rule
 * `uni-schema.mjs` enforces on researched records. The alternative was to keep
 * the old citation, which would leave a Sources list pointing at a page
 * showing a different date: a citation that quietly no longer backs its own
 * figure, which is worse than no citation.
 */

/** `2027-04-30`. The corpus's date shape; `formatDeadline` parses this. */
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * `www.tum.de` and `tum.de` are the same site; `tum.de.agency.uz` is not.
 *
 * A copy of `sameSite` in `scripts/admission/uni-schema.mjs`, and it has to be
 * a copy: `next.config.ts` excludes `scripts/**` from output file tracing, so
 * a route importing that module would resolve in dev and throw in production.
 * `university-deadline.test.ts` pins the cases that matter to both.
 */
export function sameSite(hostname: string, host: string): boolean {
  const a = hostname.replace(/^www\./, "").toLowerCase();
  const b = String(host).replace(/^www\./, "").toLowerCase();
  return a === b || a.endsWith(`.${b}`);
}

/** The registrable host of a university's own site, from its `website`. */
export function siteHost(website: string): string | null {
  try {
    return new URL(website).hostname;
  } catch {
    return null;
  }
}

export type DeadlineEditInput = {
  /** The new deadline, `YYYY-MM-DD`. */
  deadline: unknown;
  /** The page it was read on. */
  sourceUrl: unknown;
  /** The university's own `website`, to validate the URL against. */
  website: string;
  /** Today, as `YYYY-MM-DD`. Injected so the rule is testable. */
  today: string;
};

export type DeadlineEdit = { deadline: string; sourceUrl: string };

/**
 * Validate one edit. Returns the clean values or the reason it was refused —
 * a result rather than a throw, because every one of these is a message the
 * admin needs to read and act on, not an exception.
 */
export function validateDeadlineEdit(
  input: DeadlineEditInput,
): { ok: true; value: DeadlineEdit } | { ok: false; error: string } {
  const { deadline, sourceUrl, website, today } = input;

  if (typeof deadline !== "string" || !ISO_DATE.test(deadline)) {
    return { ok: false, error: "Deadline must be a date in YYYY-MM-DD form." };
  }
  // A real calendar day, not merely a well-shaped string: "2027-02-31" passes
  // the pattern and is not a date. Round-tripping through Date catches it
  // without accepting the rollover Date would otherwise perform silently.
  const parsed = new Date(`${deadline}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== deadline) {
    return { ok: false, error: `${deadline} is not a real date.` };
  }

  // The entire point of the feature. Saving a date that is already behind us
  // would replace one expired deadline with another and read as success.
  if (deadline < today) {
    return {
      ok: false,
      error: `${deadline} has already passed — a deadline must be in the future.`,
    };
  }

  if (typeof sourceUrl !== "string" || !sourceUrl.trim()) {
    return { ok: false, error: "A source URL is required." };
  }
  let url: URL;
  try {
    url = new URL(sourceUrl.trim());
  } catch {
    return { ok: false, error: "The source is not a URL." };
  }
  if (url.protocol !== "https:") {
    return { ok: false, error: "The source URL must be https." };
  }

  const host = siteHost(website);
  if (!host) {
    return { ok: false, error: "This record has no usable website to check the source against." };
  }
  if (!sameSite(url.hostname, host)) {
    return {
      ok: false,
      error: `The source must be on ${host} — an agency or aggregator page is exactly what the corpus exists to replace (got ${url.hostname}).`,
    };
  }

  return { ok: true, value: { deadline, sourceUrl: url.toString() } };
}

/** Today in the corpus's own date shape, in UTC. */
export function todayIso(now: Date = new Date()): string {
  return now.toISOString().slice(0, 10);
}

/**
 * Lay one hand-set deadline over a researched row.
 *
 * Pure, and separated from the loader that reads the store, because the
 * interesting behaviour is not the lookup — it is what happens to `sources`.
 * The new date arrives with the page it was read on, and that page *replaces*
 * the deadline's citation instead of joining it: leaving the researched one in
 * place would leave the Sources list pointing at a page showing a different
 * date, a citation that no longer backs its own figure, which is worse than
 * having none.
 *
 * A source cited only for the deadline is dropped once that claim moves off
 * it. One cited for several figures keeps the rest.
 */
export function applyDeadlineOverride<
  R extends { deadline: string; sources?: { fields: string[]; title: string; url: string; checked: string }[] },
>(row: R, override: { deadline: string; sourceUrl: string; checked: string }): R {
  if (override.deadline === row.deadline) return row;
  return {
    ...row,
    deadline: override.deadline,
    sources: [
      ...(row.sources ?? [])
        .map((s) => ({ ...s, fields: s.fields.filter((f) => f !== "deadline") }))
        .filter((s) => s.fields.length > 0),
      {
        fields: ["deadline"],
        title: "Application deadline",
        url: override.sourceUrl,
        checked: override.checked,
      },
    ],
  };
}

/** Whether a stored deadline is behind us — what the row shows a warning for. */
export function isPastDeadline(deadline: string, today: string = todayIso()): boolean {
  return deadline < today;
}

/**
 * "Deadline: soonest", with expired rows at the bottom.
 *
 * Soonest means *the next one a reader can still apply to*. A deadline that
 * has gone is not soon, it is over — and ordering it by its own date put the
 * four most useless rows in the corpus at the very top of the one view that
 * exists to answer "what can I still catch?".
 *
 * Extracted from the component because a sort is chosen in client state and
 * cannot be selected in static markup, so this is the only place the rule can
 * actually be asserted. ISO dates compare correctly as strings — no parsing,
 * no timezone.
 */
export function compareByDeadline(
  a: { deadline: string; name: string },
  b: { deadline: string; name: string },
  today: string,
): number {
  const ap = isPastDeadline(a.deadline, today) ? 1 : 0;
  const bp = isPastDeadline(b.deadline, today) ? 1 : 0;
  return ap - bp || a.deadline.localeCompare(b.deadline) || a.name.localeCompare(b.name);
}
