# Admission package generator — agy / Gemini CLI pipeline

Generate **admission package lessons** (evidence-grounded, Uzbek, block JSON)
with **`agy`** (antigravity-cli) by default, from one research dossier per
lesson. Goal: **a school leaver can make the university decision on official
data instead of an agent's pitch — and can check every figure themselves.**

This is a sibling of `scripts/courses/`, not a flag on it. It shares only
`courses/cli.mjs` (so `COURSES_CLI=gemini` switches both) and `lesson-clean.mjs`.

**Live packages:**
- `foundation` — *Tanlashdan oldin*, 15 lessons on **how to choose a
  university**, at `/admission/packages/foundation`.
- `italy` — *Italiyada o’qish*, 10 lessons on **how to apply to Italy**. The
  template the five country tracks below were built from.
- `germany`, `united-kingdom`, `switzerland`, `south-korea`, `turkiye` — 10
  lessons each, at `/admission/packages/<slug>`.
- `united-states` (13), `canada`, `australia`, `poland`, `china`, `japan` (10
  each), `austria` and `hungary` (9 each) — the second wave, sized to what the
  country actually imposes rather than to a house length.
- `france` (12), `netherlands`, `spain`, `ireland`, `czechia`, `latvia`,
  `lithuania`, `uae`, `malaysia` (11 each) — the third wave. They were drafted
  at a flat ten and then extended, which was the wrong way round: ten is a
  house length, and the second lesson-count rule below exists precisely to stop
  that. France earned two more because its parallel *grandes écoles* system and
  its first-year attrition are each a lesson; the rest earned one apiece.

All twenty-four ship from `ADMISSION_PACKAGES` in `packages.tsx`. Adding a country
track means a `plan/<pkg>.json`, a `briefs/<pkg>/_contract.md`, a run of the
pipeline, and three registrations: the barrel import in `packages.tsx`, the
package in `sources.ts`'s `REGISTRY`, and the slug in `admission:build`. The
per-package suite in `admission.test.ts` enumerates `plan/*.json`, so a plan
with no catalogue entry fails the tests rather than shipping invisible.

**A country track is not the previous country track with a different flag.**
The first five were built from the Italy template and came out structurally
parallel — system map, documents, language, cost, visa, arrival — which reads
as one course reskinned six times. The second wave is deliberately not: each
package is built around the single thing that actually decides the outcome in
that country, and the lesson list follows from it.

| package | the spine |
|---|---|
| `united-states` | admission is holistic and need-aware — money is part of the decision, so the list is built around aid before anything else |
| `canada` | the study permit cap and the provincial attestation letter that rations it; every rule dated because they all changed recently |
| `australia` | the Genuine Student requirement — the one destination that grades a written argument about the applicant's intent |
| `austria` | the *besondere Universitätsreife* rule: your certificate must already admit you to that same subject at home |
| `poland` | the recruiter is paid per enrolment, so the package teaches the POL-on register; the consular queue, not admission, sets the start date |
| `hungary` | a bilateral scholarship where the first deadline is in Uzbekistan and the sending side nominates |
| `china` | every claim has a government list behind it, and "scholarship" means two different things |
| `japan` | the real choice is apply-from-home versus enter through a language school; the COE, not the visa, is the gate |
| `netherlands` | two legally distinct systems that both say "university" in English, and a language law actively shrinking the English-taught catalogue |
| `france` | a compulsory pre-consular procedure that closes months before any university deadline, and a national fee most universities decline to charge |
| `spain` | admission is a number produced by a national body before the application, then seventeen regional systems with their own prices and dates |
| `ireland` | the framework level of the course decides the fee, the work rights and the length of the post-study stay — and a course off the eligible list carries none of them |
| `czechia` | study in Czech is free by law, so the whole decision is a language year against several years of paid foreign-language tuition |
| `latvia` | the cheapest visible Schengen route and therefore the most brokered; the package teaches the register checks the intermediary charges for |
| `lithuania` | the university admits quickly and the Migration Department decides separately whether the study purpose is genuine |
| `uae` | federal accreditation and free-zone authorisation are different documents, and the university sponsors the visa it can also end |
| `malaysia` | one agency processes every student pass, one register states a programme's real level, and twinning decides whose degree it is |

Lesson counts differ for the same reason (9 to 13). A fixed ten is itself a
form of sameness, and padding a short procedure to reach it is what the word
floor then fights.

The inverse is just as real and is what the third wave got wrong first: a
country whose system genuinely imposes more than ten things loses a lesson's
worth of teaching to the house length. Every one of those nine had at least one
load-bearing topic with nowhere to go — the Dutch *bindend studieadvies* that
expels a first-year, Ireland's accommodation crisis, the co-official language a
"Spanish-taught" degree in Catalonia is partly delivered in, whether a foreign
undergraduate can enter a Malaysian public university at all. **Size the list to
the country in the plan, before the pipeline runs**; adding a lesson afterwards
costs a dossier, a generation, a `--only` sources run and a rebuild.

A country track is not the primer with a flag on it. Foundation teaches the
decision; a country track teaches an application system — four bodies that do
not talk to each other (university, region, consulate, questura) and a calendar
that does not move. `plan.premise` is what carries that difference into the
prompts; without it the writer is told to teach "how to choose" while holding a
dossier about the permesso di soggiorno, and writes neither.

---

## Why this is not the courses pipeline

| | courses | admission |
|---|---|---|
| body format | MDX → Neon `lessons` | block JSON → static import |
| catalogue | `curriculum.json` → Neon | `packages.tsx` (ships with the build) |
| publish step | `npm run courses:publish` | none — a build is the publish |
| dossier is about | a study and its replication record | **where the number lives** |
| ships with | a knowledge check | note pad (no quiz surface) |

An admission lesson has no Neon row and no MDX. It is
`AdmissionLessonBlock[]` — a closed union rendered by a total switch in
`components/admission/LessonBody.tsx`. That is why the pipeline ends at
`admission:index` and not at a seed.

---

## The pipeline (in order)

```bash
# 1. Research one dossier per lesson (web-grounded, resumable, shardable)
npm run admission:dossiers                      # all 15
npm run admission:dossiers -- foundation --shard=1/5
npm run admission:dossiers -- foundation --only=country-tradeoffs --force

# 2. Write the lesson bodies (resumable, shardable)
npm run admission:gen -- foundation --shard=1/5

# 3. Lift each lesson's citations out of its dossier
npm run admission:sources -- foundation

# 4. Fold the per-lesson JSON into the typed barrel packages.tsx imports
npm run admission:index -- foundation

# 5. Check what shipped
npm run admission:validate -- foundation        # structure, language, sources
npm run admission:numbers -- foundation         # figures traced to the dossier
```

Steps 1 and 2 run five shards concurrently without contention: one lesson is one
file. The whole 15-lesson package researches in ~8 minutes and writes in ~4.

**Step 3 is the exception — run it single-threaded.** Every lesson's citations
land in one `sources/<pkg>.json`, so two concurrent runs each read the file at
startup and each write back only their own slice; the second to finish silently
discards the first's work. It takes about five minutes sequentially.

`npm run admission:build` runs 4 + 5 together — the two steps that must not be
forgotten, because the barrel is what the app reads.

Timeouts: `ADMISSION_DOSSIER_TIMEOUT_MS` (default 900s — research browses a dozen
government portals first), `ADMISSION_TIMEOUT_MS` (600s),
`ADMISSION_SOURCES_TIMEOUT_MS` (300s).

---

## Files

| File | Role |
|---|---|
| `briefs/<pkg>/_contract.md` | Written per package, never copied — the contract is where a track's own centre of gravity is declared, and a copied one produces a copied package |
| `plan/<pkg>.json` | **The spine** — lesson order, slugs, titles, summaries, minutes, each lesson's `shape` / `domain` / `must` / `hook`, and the package's `premise` |
| `briefs/<pkg>/_contract.md` | The package's teaching + honesty contract, injected into every prompt |
| `briefs/<pkg>/<slug>.md` | One lesson's evidence dossier |
| `plan.mjs` | Shared plumbing — plan loading, sharding, `BLOCK_KINDS` |
| `gen-dossiers.mjs` | Researches one dossier per lesson (web-grounded) |
| `gen-lessons.mjs` | Writes the block JSON from the dossier, with a re-ask gate |
| `lesson-check.mjs` | `checkBlocks` — the one structural contract, used by generation *and* validation |
| `gen-sources.mjs` | Lifts citations out of each dossier, verified back against it |
| `build-index.mjs` | Per-lesson JSON → `src/data/admission/lessons/<pkg>.ts` |
| `validate.mjs` | Static check over everything on disk |
| `check-numbers.mjs` | Flags figures a lesson attaches to a source its dossier does not support |

The plan is the **only** source of slug, title, summary and minutes. The JSON
files hold blocks and nothing else, so a title is never declared twice.

---

## How accuracy is enforced

The risk in AI admission content is not staleness — it is **a confident wrong
number that costs a reader a year of their life**. A fabricated visa rule or an
invented minimum-funds figure is not a typo. Four layers:

1. **The dossier is the only permitted source.** `gen-lessons.mjs` hands the
   model one dossier and forbids everything else, including its own recollection.
   Anything the dossier lists under UNVERIFIED may not appear at all.
2. **The dossier's own contract.** Section 9 lists every number with its source
   and reference year; a figure absent from section 9 must not appear anywhere in
   the dossier. Without that rule an unsourced percentage drifts into a prose
   section and the writer, quite reasonably, teaches it as fact.
3. **`checkBlocks` gates generation**, and re-asks once with the specific
   complaint before failing the lesson. Nothing broken is written to disk.
4. **`check-numbers.mjs` traces figures in context.** For each sentence naming a
   source the dossier knows, every number in that sentence must appear near that
   source's mention. Checking whether a number appears *anywhere* in a 3,000-word
   dossier is worthless — such a dossier contains nearly every two- and
   four-digit number by accident.

### The hook is a research instruction, not a licence to embellish

`plan.hook` is the angle a lesson opens on, written by hand next to `shape`.
`shape` fixes how a lesson is *built*; `hook` fixes where it *starts*, and that
is the sentence deciding whether the lesson is read at all. Without it a
ten-lesson procedure package converges on ten lessons that open by announcing
their own topic, and readers leave at lesson three.

The thing that keeps this honest is that the hook goes into **both** prompts,
and into the research one first. `gen-dossiers.mjs` hands it over as a claim to
settle — confirm it with a primary source and put the figure in sections 4 and
9, or refute it in section 10 — and `gen-lessons.mjs` then tells the writer to
drop it entirely if the dossier did not support it. So a hook is a hypothesis
the pipeline checks, not a headline it has to justify. Writing hooks as
questions to be answered ("establish whether…", "find the published number of…")
rather than as assertions is what makes that work.

Two of Germany's hooks were written expecting one answer and came back with
another — the APS certificate does not apply to Uzbekistan at all, and one
Bundesland does charge non-EU tuition — and both corrections went straight into
the lesson. A refuted hook is a better outcome than a confirmed one.

### The word floor moved again on the third wave, and so did the fix

The nine third-wave packages reproduced the boundary problem the section above
describes, one band lower. Lessons clustered at **1,150-1,450 Uzbek words** where
the first two waves ran 1,300-1,600, and the tell was the same: re-running a
failed lesson returned a *tight* cluster (1,204 / 1,211 / 1,246 for one lesson),
not a rising one. The cause is subject, not writing — a procedure package spends
more of its budget in tables, checklists and figures, and `checkBlocks` counts
prose.

Two changes, in the order the AGENT already prescribes. Declared `minutes` came
down to 12-13 across all nine (the honest reading time of ~1,300 Uzbek words),
and `wordsPerMinute` was set to `[95, 135]` in those plans. **95 is the observed
floor of the failures, not a number picked to make them pass** — the same
discipline as "lower the estimate; never inflate the lesson".

One genuinely thin dossier still had to be re-researched rather than argued
with: two Netherlands dossiers came back at 2,040 and 2,344 words against a
package average of ~3,300, and `--force` returned 3,097 and 2,756. Both lessons
then wrote first time. Check the dossier's length before touching the plan.

### A straight apostrophe is a substitution, not a judgement call

`checkBlocks` rejects `\p{L}'\p{L}` because Uzbek wants `o’`, `g’`, `ta’lim`,
and that rule is right. It was also throwing away whole lessons over French and
Dutch elision — `l'universite`, `d'admission` — which the re-ask cannot reliably
fix, because the model is not doing anything wrong. Three lessons failed twice
each on nothing else.

`gen-lessons.mjs` now normalises U+0027 to U+2019 between two letters before
`checkBlocks` runs. Both causes want the same glyph, so there is no ambiguity to
resolve; the check still holds the invariant, and it no longer costs a lesson.

### Nothing checks that two lessons agree with each other

Every guard in this pipeline is per-lesson. `checkBlocks` sees one body,
`check-numbers.mjs` traces one lesson against one dossier, and `validate.mjs`
loops but never compares. A figure can therefore be correct against its own
dossier and still contradict the lesson next to it, because the two lessons were
researched by separate runs that made different — individually defensible —
choices about which variant of a number to carry.

Switzerland shipped exactly that and it had to be caught by hand. The fees
lesson correctly taught that international students at ETH and EPFL pay CHF
2,190 per semester from Herbstsemester 2025; the cost-of-living lesson opened on
CHF 730, which is the domestic rate, because its own dossier had recorded the
base fee with the surcharge only mentioned in passing. Both lessons were
faithful to their dossiers. Together they were wrong, and the reader comparing
them would have trusted the cheaper number.

The fix was to pin the variant in the plan — the `must` and the `hook` for that
lesson now say *the amount an international student actually pays, not the
domestic or pre-increase rate* — then re-force the dossier and regenerate the
lesson. **When two lessons in a package both touch one figure, name in the plan
which variant each is to carry.** Where a package has a headline number that
several lessons will reach for (a tuition rate, a maintenance requirement, a
blocked-account amount), grep the built bodies for it before shipping; a
five-second grep is the whole check that does not exist.

### Section 10 holds two different things

The dossier's UNVERIFIED section collects both *facts the research could not
confirm* and *myths recorded in order to refute them*, because the prompt asks
for both. They cannot be handled the same way: an unconfirmed fact must not
appear in the lesson at all, while a debunked myth is exactly what a lesson
about agent marketing exists to teach. `gen-lessons.mjs` spells out the
difference and tells the writer to treat an ambiguous entry as a fact and leave
it out. Before that, the blanket "anything under UNVERIFIED does not appear"
would have suppressed the strongest correction in the Germany package.

### Teach the lookup, not just the number

Every figure in this package rots: tuition changes each intake, visa rules change
mid-year, scholarship counts change annually. So the dossier's most valuable
section is **(2) WHERE THE NUMBER LIVES** — the register, the URL, and what the
field is *called* on that page. A lesson that only states a number leaves the
reader helpless the day it changes.

This is also why `LessonSource.url` exists and why the admission provenance modal
renders it as a link: the reader is meant to open the register and check whether
the figure has already expired.

### Four guards that were wrong on the first run

Each of these rejected — or accused — correct work, and each fix is why the
current numbers can be trusted.

- **The guarantee check matched its own cure.** A regex for any form of
  *kafolat* near *qabul* / *viza* rejected four correct lessons, because the
  sentence the contract most wants is *"hech kim qabulni kafolatlay olmaydi"*.
  It now matches first-person promise constructions only, and skips reported
  speech — the red-flags lesson has to be able to quote an agent's
  "100% qabul kafolatlaymiz" verbatim, since spotting it is the lesson.
- **One word floor for every lesson.** A 13-minute lesson and a 15-minute one
  are not the same length, and holding both to the longer number rejects the
  short one for being correctly short. Bounds now derive from each lesson's
  `minutes` via the plan's `wordsPerMinute` band (100–135 words per declared
  minute, measured across this package), and the re-ask names the deficit and
  tells the model to add substance from the dossier rather than pad.
- **`check-numbers` treated any capitalised word as a source.** "Oliy",
  "Davlat", "Continuation" and every currency code became anchors, each one
  vouching for — or falsely accusing — every figure in its sentence: 34 flags,
  almost all noise. Anchors are now multi-word names or non-currency acronyms.
- **The currency blocklist only covered the countries that shipped first.** The
  anchor heuristic excludes currency codes precisely because they sit beside
  every figure in a package — but the list held EUR, USD, GBP, CHF, TRY, KRW.
  Adding eight destinations put CAD, AUD, PLN, HUF, RMB and JPY back in as
  anchors and took the tracer from 3 flags to 57 overnight, almost all noise.
  **Add the currency to `CURRENCY` in `check-numbers.mjs` whenever a package is
  added**; without it the tracer's signal is buried and the two real defects in
  that run would have been missed.

- **It also checked only the first name a source goes by.** A dossier states
  HESA's figures next to "HESA" while the lesson writes "Higher Education
  Statistics Agency (HESA)"; matching whichever sorted first searched the wrong
  half of the dossier. All names in a sentence are now checked. Together the two
  fixes took the run from 34 flags to 4, and all 4 verified correct by hand.

- **The word floor is a coin flip at the boundary, and the fix is the estimate.** Writing Italy's ten
  lessons, five passed at 104–135 words per declared minute and five failed at
  96–99 — same prompts, same package, split right on the 100 floor. Four of the
  five cleared it on a re-run. Two never did: `how-isee-fees-work` and
  `entry-requirements-and-documents` landed at ~1,350 words across four attempts
  each, because their dossiers are dense but narrow and the re-ask forbids
  padding. The fix there is the declared `minutes`, not the prose — both were
  cut to 13, which is what 1,350 Uzbek words actually reads as. Lower the
  estimate; never inflate the lesson to meet it.

  The five country tracks reproduced this exactly. Germany's
  `student-visa-and-appointment` returned 1,010 / 1,229 / 1,299 / 1,137 words
  across four attempts against a moving floor — one of them missing by a single
  word — and `anabin-and-your-certificate` sat at 1,257–1,392. Both were
  declared at 14–15 minutes and are 12. The tell that it is the estimate and not
  the writing: re-running produces a tight cluster of word counts, not a rising
  one. A lesson that could genuinely say more says more on the re-ask.

  One genuinely thin dossier is worth re-researching instead. Germany's anabin
  dossier came back at 1,875 words where the rest of the package ran
  2,400–3,700, and `--force` on it returned 2,162. Do that **before** the lesson
  exists, never after — re-forcing a dossier under a written lesson is the
  staleness trap described at the end of this file.

### Rule 10c, and the defect that produced it

Once the currency noise was gone, the second wave's 32 flags reduced to two real
defects, and both were the same shape: **a real institution named, with a figure
attached that the dossier does not give it.** The US money lesson wrote Amherst
College's cost of attendance as USD 90,000 where its dossier says 95,000; the
Australian course lesson invented AUD 52,000 for a named Monash programme when
the dossier carried 42,000, 45,000 and 58,000 for other institutions.

Neither is a lie about the world — both are plausible, both sit in the right
range. They are fabricated *citations*, because naming the institution is what
turns a figure into a claim about that institution. Rule 10b already forbade
attaching invented figures to a real source; it was not specific enough about
the two ways this actually happens, which are rounding a real figure to a
friendlier one and borrowing a figure from a different institution's range. Rule
10c names both and tells the writer to use an unnamed institution and label the
example *namuna* when the dossier has no figure for the named one.

### What the tracer actually caught

Once the noise was gone, three real defects surfaced, all of the same family —
**a fabricated citation, not a fabricated fact**: an invented decree number
(*"Vazirlar Mahkamasining 620-sonli qarori"* — the dossier names the regulation
but not a number), and an illustrative comparison table whose made-up salaries
were attributed to Discover Uni. Rules 10a and 10b in `gen-lessons.mjs` exist
for exactly these: never invent the number of a law, and never attach an
invented figure to a real source's name. A hypothetical must be labelled one and
credited to nobody.

---

## Blocks (and only these)

Lessons render through `components/admission/LessonBody.tsx`. The union lives in
`src/data/admission/packages.tsx`:

`heading` · `paragraph` · `list` · `checklist` · `callout` · `table` · `stats` ·
`compare` · `task` · `quote`

Adding one means editing **three** places: the union, the renderer's switch, and
`BLOCK_KINDS` in `plan.mjs`. The bodies are `.json` cast on import, so tsc cannot
see inside them — a kind the union knows and the renderer does not renders as
nothing at all, silently. `admission:validate` is what stands in for the
compiler; `admission.test.ts` pins the three lists together.

Every lesson must carry at least one `task` block, and at least two of
`table` / `stats` / `compare` / `task`. That requirement is the difference
between a package a student finishes and one they abandon in lesson three.

---

## Plain-reading rewrite (`admission:plain`)

The generated lessons were accurate and unreadable: ~1,600 words, a decree number
in every other sentence, one skeleton for every lesson in every country. Readers
could not come away with the main ideas. `plain-rewrite.mjs` rewrites a package
for reading, not research:

- The only fact source is the lesson body as verified, frozen to
  `.tmp/admission-plain/<pkg>/source/` on first run. A figure the source never
  states rejects the reply; so does copying more than 20% of its 6-word runs
  (the first trial came back as a paraphrase — same tables, same order).
- Each lesson declares `plain.form` (a Q&A, a month-by-month calendar, a budget
  built line by line, myth versus reality…) and `plain.owns` (the topics only it
  teaches) in the plan. Without both, the model converges on one shape again and
  re-teaches the same fact in three lessons.
- 750–1,050 words, one table *or* one stats block, minutes derived from words.
  The per-package test floor went from 12 to 5 minutes for this reason.
- Review the dry run by hand before `--write`, then `admission:build`. On Italy
  the review caught one meaning shift (a Universitaly deadline restated as an
  admission deadline) and one garbled transit rule; neither guard can see those.

Italy is done, and restructured: 7 lessons instead of 10, each tagged with a
`stage` (choose / fund / apply / arrive) that the package page draws as "Your
application year". Lessons merged with `plain.from` keep their facts and their
citations. A country package also gets an optional `glance` in `packages.tsx`
(the "At a glance" card); every figure on it must already be in a lesson.

**The lesson count follows the content, with a floor of 7.** Italy's 7 is not a
target: the planner (`admission:plain-plan`) sees each lesson's research size —
words, key facts, sources — and keeps a lesson whose research is rich and its own.
Early plans without a `why` came from a prompt that anchored on Italy's 7 and
folded rich lessons together.

**Check what the rewrite lost with `admission:plain-coverage -- <pkg>`** before
`--write`. The guards stop a rewrite adding facts, never losing them; this lists
every fee, sum, deadline and language level from the verified lessons whose
figure appears nowhere in the rewrite. Some hits are noise (an address, an
example); a real loss is redone with `--only=<slug> --force`, and the writer's
prompt now carries that lesson's key facts.

The steps every country shares — the 12-month plan, English certificates, bank
statements, apostille and translation, the visa file — now live once, in the
`application-path` package ("Ariza yo’li"). A country lesson points there in one
sentence instead of re-teaching them; `plainShared` in the plan tells the writer.

**Fact-check the load-bearing claims with Parallel before `--write`.** On the
first two packages it caught what no guard here can: Italy's visa money figure
was the previous year's (EUR 6,079.45 is 2024/25; embassies list EUR 10,179.85
for 2026/27), the DSU minimum grant and two regional deadlines were a year or a
day off, the Tashkent embassy takes study visas itself through Prenot@Mi (not
through a visa centre), and several shared-lesson figures (a refusal rate, a
student count, test prices) had no official source at all. Send each claim as
its own Parallel task, concurrently, and add the official URL it returns to
`sources/<pkg>.json` when a figure changes.

Countries without a `plain` plan still carry the dense original.

## Rules

- **No visible citations in the prose.** A "Manbalar" footer breaks the reading
  voice, and a model writing references inline is precisely how fabricated ones
  appear. The citations sit beside the prose in the provenance modal
  (`LessonProvenance`, `variant="official"`), keyed by
  `src/data/admission/sources/<pkg>.json`.
- **Never name an agency, consultancy or private service.** Registers and
  official portals only.
- **Resumable** — a dossier over 1KB and a lesson JSON over 800 bytes are
  skipped. `--force` overwrites; `--only=a,b` scopes; `--shard=i/n` parallelises.
- **Re-running `--force` over a dossier can legitimately change its facts** (a
  second research pass may find a newer release with different figures). The
  lesson written against the old one is then wrong. Regenerate the lesson too, or
  do not force the dossier.
- **Slugs are permanent.** Lesson progress and notes are keyed by
  `<package>/<slug>` in localStorage (`lib/admission/lesson-notes`), so renaming
  a slug silently resets a reader's progress. Rewrite a lesson in place instead.
