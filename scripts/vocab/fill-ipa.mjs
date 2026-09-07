#!/usr/bin/env node
/**
 * Fill the `ipa` field of a vocabulary deck from English Wiktionary.
 *
 * A deck is 60-odd cards and every card wants a pronunciation. Inventing IPA
 * at that scale is how a corpus ends up with plausible-looking nonsense on a
 * quarter of its cards, so this takes the transcription from a source that
 * has one, and leaves `ipa` empty where it does not — an empty string is
 * valid (`ipa: str`, not `nonEmpty`, in `lib/content/vocabulary.ts`) and an
 * honest gap is better than a guess. Run `--report` to list what is still
 * missing so it can be authored by hand.
 *
 * **Only notation is normalised, never the analysis.** Wiktionary writes /ɹ/
 * where the corpus writes /r/, ties its affricates (t͡ʃ), marks syllable
 * breaks with dots and uses ɛ for DRESS; those are four ways of writing the
 * same RP phonemes, and the maps below are spelling conversions. Nothing here
 * re-syllabifies or moves a stress mark, which is the line between converting
 * a notation and inventing a pronunciation.
 *
 * Measured against the 1,186 hand-authored entries already in the corpus:
 * 75% of headwords have a usable British transcription, and of those, 71%
 * match the existing entry outright or differ only in notation (optional-r
 * "(r)", secondary stress, ɪ/i in an unstressed syllable). The rest are the
 * ordinary disagreements between published dictionaries, not errors.
 *
 *   node scripts/vocab/fill-ipa.mjs environment          # fill one deck
 *   node scripts/vocab/fill-ipa.mjs --all                # every deck
 *   node scripts/vocab/fill-ipa.mjs --all --report       # list the gaps, write nothing
 *   node scripts/vocab/fill-ipa.mjs awl-2 --force        # re-fetch, overwriting
 *
 * Responses are cached in `.tmp/vocab-ipa-cache.json`, so a re-run costs no
 * requests. Wiktionary text is CC BY-SA 4.0.
 */
import fs from "node:fs";
import path from "node:path";

const DECKS = "content/vocabulary/decks";
const CACHE = ".tmp/vocab-ipa-cache.json";
const UA = "ImoraVocabBuild/1.0 (IELTS study app; one request per headword, cached)";
const DELAY_MS = 90;

/** Notation conversions only — see the header. */
export function normaliseIpa(raw) {
  return raw
    .replace(/͡/g, "") // tie bar: t͡ʃ -> tʃ
    .replace(/̩/g, "") // syllabic: ʃn̩ -> ʃn
    .replace(/̯/g, "") // non-syllabic: fəʊ̯ -> fəʊ
    .replace(/\./g, "") //    Wiktionary marks syllable breaks; the corpus does not
    .replace(/ɹ/g, "r")
    .replace(/ɛ/g, "e") //    OALD/Longman convention for DRESS
    .replace(/(^\/|[^aeiouəɪʊɔɑæɜː])a(?![ɪʊ])/g, "$1æ") // bare TRAP, never the aɪ/aʊ diphthongs
    .replace(/ᵻ/g, "ɪ")
    .replace(/ːː/g, "ː")
    .trim();
}

/**
 * Noun/verb pairs that move their stress, which this script must not guess at.
 *
 * English derives a noun from a verb by pulling the stress forward: the verb
 * is /kənˈdʌkt/ and the noun /ˈkɒndʌkt/. Wiktionary gives both, under whichever
 * etymology it lists first, and this parser takes the first — so on `conduct`
 * it returned the noun's stress for a card that defines the verb. That is a
 * wrong pronunciation shipped on a card, not a missing one, which is the worse
 * of the two failures. The class is closed and short, so these are skipped and
 * listed for a human to write.
 */
const STRESS_SHIFTING = new Set([
  "conduct", "construct", "contract", "contrast", "convert", "decrease", "default",
  "digest", "discount", "escort", "export", "extract", "import", "increase", "insert",
  "insult", "object", "permit", "present", "produce", "progress", "project", "protest",
  "rebel", "record", "refund", "reject", "subject", "survey", "suspect", "transfer",
  "transplant", "transport", "upset",
]);

/** Vowels and colourings that only occur in General American. */
const AMERICAN_ONLY = /[ɚɝ]|oʊ|ɑːr|ɑɹ/;
const AMERICAN_TAGS = ["GA", "US", "GenAm", "America", "American", "Canada", "Canadian", "CA"];
const BRITISH_TAGS = ["RP", "UK", "British", "Received Pronunciation"];

/** The British transcription in a page's English section, or null. */
export function pickBritish(wikitext) {
  const start = wikitext.indexOf("==English==");
  const en = start === -1 ? wikitext : wikitext.slice(start + "==English==".length);
  const next = en.search(/\n==[^=\n][^=\n]*==\n/); // the next language
  const body = next === -1 ? en : en.slice(0, next);

  const entries = body
    .split("\n")
    .filter((l) => l.includes("{{IPA|en|"))
    .map((line) => {
      const m = line.match(/\{\{IPA\|en\|([^}]*)\}\}/);
      if (!m) return null;
      const parts = m[1].split("|");
      const forms = parts.map((p) => p.trim()).filter((p) => /^\/.+\/$/.test(p));
      const accents = parts
        .filter((p) => p.startsWith("a="))
        .flatMap((p) => p.slice(2).split(","))
        .map((a) => a.trim());
      const inline = (line.match(/\{\{a\|([^}]*)\}\}/) || [])[1];
      return { forms, accents: [...accents, ...(inline ? inline.split("|") : [])] };
    })
    .filter((e) => e && e.forms.length);

  const tagged = (e, tags) => e.accents.some((a) => tags.includes(a));
  const british = entries.filter((e) => tagged(e, BRITISH_TAGS));
  const unlabelled = entries.filter((e) => !tagged(e, AMERICAN_TAGS));
  for (const e of [...british, ...unlabelled]) {
    const form = e.forms.find((f) => !AMERICAN_ONLY.test(f));
    if (form) return normaliseIpa(form);
  }
  return null;
}

/**
 * Hand-authored transcriptions that win over anything fetched.
 *
 * Two cases put a word here: Wiktionary has no British form at all, or it has
 * the wrong member of a pair for the sense the card teaches — the noun
 * /ˈkɒnstrʌkt/ where the card defines the verb /kənˈstrʌkt/. Keeping them in a
 * file rather than editing the deck means a `--force` re-run cannot quietly
 * undo the correction.
 */
const OVERRIDES = JSON.parse(
  fs.readFileSync(path.join(path.dirname(new URL(import.meta.url).pathname), "ipa-overrides.json"), "utf8"),
);

const cache = fs.existsSync(CACHE) ? JSON.parse(fs.readFileSync(CACHE, "utf8")) : {};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function lookup(word) {
  if (word in cache) return cache[word];
  const url = `https://en.wiktionary.org/w/index.php?title=${encodeURIComponent(word)}&action=raw`;
  // Wiktionary answers 429 under sustained load; wait it out rather than
  // failing half way through a corpus and leaving the decks half filled.
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(url, { headers: { "User-Agent": UA } });
    if (res.status === 429 && attempt < 5) {
      await sleep(2000 * 2 ** attempt);
      continue;
    }
    if (!res.ok && res.status !== 404) throw new Error(`${word}: HTTP ${res.status}`);
    cache[word] = res.status === 404 ? null : pickBritish(await res.text());
    await sleep(DELAY_MS);
    return cache[word];
  }
}

async function run() {
  const args = process.argv.slice(2);
  const report = args.includes("--report");
  const force = args.includes("--force");
  if (force && args.includes("--all")) {
    // Re-fetching the whole corpus overwrites hand-authored transcriptions with
    // whatever the wiki happens to say today, and the decks are the only copy.
    console.error("--force is per-deck: name the decks to re-fetch, not --all");
    process.exit(1);
  }
  const ids = args.includes("--all")
    ? fs.readdirSync(DECKS).filter((f) => f.endsWith(".json")).map((f) => f.replace(/\.json$/, ""))
    : args.filter((a) => !a.startsWith("--"));
  if (!ids.length) {
    console.error("usage: fill-ipa.mjs <deck-id...> | --all  [--report] [--force]");
    process.exit(1);
  }

  let filled = 0;
  const gaps = [];
  const shifting = [];
  for (const id of ids) {
    const file = path.join(DECKS, `${id}.json`);
    const deck = JSON.parse(fs.readFileSync(file, "utf8"));
    let touched = false;
    for (const w of deck.words) {
      if (w.ipa && !force) continue;
      const key = w.word.toLowerCase();
      if (OVERRIDES[key]) {
        if (!report) {
          w.ipa = OVERRIDES[key];
          touched = true;
        }
        filled++;
        continue;
      }
      if (STRESS_SHIFTING.has(key)) {
        shifting.push(`${id}: ${w.word} (${w.pos}) — stress depends on the part of speech`);
        continue;
      }
      // A multi-word headword has no dictionary entry of its own.
      const found = w.word.includes(" ") ? null : await lookup(key);
      if (found) {
        if (!report) {
          w.ipa = found;
          touched = true;
        }
        filled++;
      } else {
        gaps.push(`${id}: ${w.word}`);
      }
    }
    if (touched) fs.writeFileSync(file, `${JSON.stringify(deck, null, 2)}\n`);
  }
  fs.mkdirSync(path.dirname(CACHE), { recursive: true });
  fs.writeFileSync(CACHE, JSON.stringify(cache));

  console.log(
    `${report ? "would fill" : "filled"} ${filled}; ` +
      `${gaps.length} without a Wiktionary transcription; ` +
      `${shifting.length} skipped as stress-shifting`,
  );
  if (gaps.length) console.log(gaps.join("\n"));
  if (shifting.length) console.log(shifting.join("\n"));
}

run().catch((e) => {
  console.error(e);
  process.exit(1);
});
