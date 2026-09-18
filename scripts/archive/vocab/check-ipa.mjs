#!/usr/bin/env node
/**
 * Flag transcriptions that need a human eye, deck by deck.
 *
 * `fill-ipa.mjs` takes what Wiktionary has, and Wiktionary is a wiki: a few
 * entries carry notation the corpus does not use, or give the wrong member of
 * a pair. Neither is common enough to justify more parsing, and both are
 * obvious once listed — so they are listed.
 *
 *   node scripts/vocab/check-ipa.mjs --all
 */
import fs from "node:fs";
import path from "node:path";

const DECKS = "content/vocabulary/decks";

/**
 * A headword of one word. The corpus also holds phrases ("brain drain") and
 * hyphenated compounds ("park-and-ride"), which legitimately carry spaces in
 * their transcription and often no primary stress on the first element — so
 * the single-word checks below would flag every one of them.
 */
const isSingleWord = (w) => !/[\s-]/.test(w.word);

const CHECKS = [
  {
    // /kənˈt(ʃ)rɪbjuːt/ — an affrication detail, not a phoneme the corpus writes.
    name: "optional consonant in brackets",
    test: (w) => /\([^ə)]+\)/.test(w.ipa) && !/\(r\)/.test(w.ipa),
  },
  {
    // A verb in -ate is /eɪt/; /ət/ or /ɪt/ is the noun or adjective.
    name: "-ate verb given the noun/adjective vowel",
    // The vowel must not be the /eɪ/ of the verb — /ˈkweɪt/ is right, /ɪnɪt/ is not.
    test: (w) => /verb/.test(w.pos) && /ate$/.test(w.word) && /(?<![e])[əɪ]t\/$/.test(w.ipa),
  },
  {
    // Wiktionary often gives the coalesced /tʃuː, dʒuː/ heard in casual speech;
    // the corpus writes the conservative /tjuː, djuː/ that the spelling shows.
    name: "yod coalescence where the spelling has tu-/du-",
    // "virtue" and "actual" genuinely coalesce in RP; the rule is for the
    // conservative /tjuː/ words where Wiktionary offers the casual form.
    test: (w) =>
      /t[uü]|du/.test(w.word) &&
      /tʃuː|dʒuː/.test(w.ipa) &&
      !/ch|j/.test(w.word) &&
      !["virtue", "actual", "mutual", "ritual", "virtual"].includes(w.word.toLowerCase()),
  },
  {
    name: "no stress mark on a word of two syllables or more",
    // Syllables, not letters: "freight" is long and monosyllabic.
    test: (w) =>
      isSingleWord(w) &&
      w.ipa &&
      !w.ipa.includes("ˈ") &&
      (w.ipa.match(/[aeiouəɪʊeɜɔɑæʌ]+/g) || []).length > 1,
  },
  { name: "empty", test: (w) => !w.ipa },
  { name: "doubled length mark", test: (w) => /ːː/.test(w.ipa) },
  { name: "syllable dots the corpus does not use", test: (w) => w.ipa.includes(".") },
  { name: "stray space", test: (w) => isSingleWord(w) && /\s/.test(w.ipa.replace(/^\/|\/$/g, "")) },
];

const ids = process.argv.includes("--all")
  ? fs.readdirSync(DECKS).filter((f) => f.endsWith(".json")).map((f) => f.replace(/\.json$/, ""))
  : process.argv.slice(2).filter((a) => !a.startsWith("--"));

let flagged = 0;
for (const id of ids) {
  const deck = JSON.parse(fs.readFileSync(path.join(DECKS, `${id}.json`), "utf8"));
  for (const w of deck.words) {
    for (const c of CHECKS) {
      if (c.test(w)) {
        console.log(`${id}: ${w.word} (${w.pos}) ${w.ipa || "—"}  ← ${c.name}`);
        flagged++;
        break;
      }
    }
  }
}
console.log(`${flagged} to review`);
