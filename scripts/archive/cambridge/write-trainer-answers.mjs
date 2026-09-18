#!/usr/bin/env node
/**
 * Write clean answerKey for real-ielts-trainer tests 4–6.
 * Merges into existing test-N.json (creates skeleton if missing).
 *
 *   node scripts/cambridge/write-trainer-answers.mjs --test=4
 *   node scripts/cambridge/write-trainer-answers.mjs --test=all
 */
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";

function arg(k, d) {
  const a = process.argv.find((x) => x.startsWith(`--${k}=`));
  return a ? a.slice(k.length + 3) : d;
}

const bookId = "real-ielts-trainer";
const ROOT = process.cwd();
const outDir = join(ROOT, "src/data/cambridge/books", bookId);
mkdirSync(outDir, { recursive: true });

/** Normalize multi-answer forms for the answer key. */
function multi(...forms) {
  return forms.length === 1 ? forms[0] : forms;
}

const KEYS = {
  4: {
    listening: {
      1: "Oskar",
      2: "52C",
      3: "Avenue",
      4: "cash",
      5: "city",
      6: "Living",
      7: "collect",
      8: "green",
      9: "lock",
      10: multi("3rd October", "3 October", "October 3", "3rd October / 3 October / October 3"),
      11: multi("A", "D"),
      12: multi("A", "D"),
      13: multi("C", "E"),
      14: multi("C", "E"),
      15: "E",
      16: "A",
      17: "C",
      18: "H",
      19: "F",
      20: "B",
      21: "A",
      22: "H",
      23: "B",
      24: "G",
      25: "D",
      26: "E",
      27: "B",
      28: "A",
      29: "B",
      30: "C",
      31: "violin",
      32: "blues",
      33: multi("steel", "metal"),
      34: multi("Frying Pan", "frying pan"),
      35: "magnets",
      36: "plastic",
      37: "solid",
      38: "mass production",
      39: multi("Precision", "precision"),
      40: "gold",
    },
    reading: {
      1: "identical",
      2: "balls of paper",
      3: "female",
      4: "fruit flies",
      5: "mosquitofish",
      6: "surface area",
      7: "sugar water",
      8: "TRUE",
      9: "FALSE",
      10: "NOT GIVEN",
      11: "TRUE",
      12: "NOT GIVEN",
      13: "TRUE",
      14: "vi",
      15: "i",
      16: "v",
      17: "iii",
      18: "vii",
      19: "C",
      20: "A",
      21: "B",
      22: "D",
      23: "A",
      24: "industrial",
      25: "indestructible",
      26: "seasons",
      27: "A",
      28: "B",
      29: "D",
      30: "B",
      31: "NO",
      32: "YES",
      33: "NO",
      34: "YES",
      35: "NOT GIVEN",
      36: "NO",
      37: "C",
      38: "A",
      39: "E",
      40: "I",
    },
  },
  5: {
    listening: {
      1: "743002",
      2: "international",
      3: multi(
        "6.45 am",
        "6.45 a.m.",
        "06.45",
        "6.15 pm",
        "6.15 p.m.",
        "18.15",
        "(0)6.45 (a.m.) / 6.15 (p.m.) / 18.15"
      ),
      4: multi("thirty", "30"),
      5: "Echo",
      6: "credit card",
      7: multi("seven days", "7 days", "one week", "1 week", "a week"),
      8: multi("1000", "1,000", "a thousand", "one thousand", "1 thousand"),
      9: multi("luggage", "his luggage", "the luggage"),
      10: "pavement",
      11: "A",
      12: "C",
      13: "B",
      14: "C",
      15: "A",
      16: "F",
      17: "A",
      18: "G",
      19: "E",
      20: "D",
      21: multi("B", "D"),
      22: multi("B", "D"),
      23: multi("A", "E"),
      24: multi("A", "E"),
      25: "F",
      26: "H",
      27: "C",
      28: "D",
      29: "B",
      30: "A",
      31: "beach erosion",
      32: multi("camera", "fixed camera"),
      33: "storm",
      34: "continent",
      35: "geology",
      36: multi("rounded", "round"),
      37: "spoon",
      38: "permanent marker",
      39: multi("newspaper", "layers of newspaper"),
      40: multi("label", "identification label"),
    },
    reading: {
      1: "FALSE",
      2: "TRUE",
      3: "NOT GIVEN",
      4: "TRUE",
      5: "NOT GIVEN",
      6: "TRUE",
      7: "FALSE",
      8: "reptiles",
      9: "monkeys",
      10: multi("habitat", "habitats"),
      11: multi("behavior", "behaviour"),
      12: "vets",
      13: "conservation",
      14: "E",
      15: "B",
      16: "E",
      17: "F",
      18: "A",
      19: "birch trees",
      20: multi("Russian rivers", "rivers"),
      21: "pumps",
      22: "cables",
      23: "volcanic explosions",
      24: "C",
      25: "D",
      26: "A",
      27: "B",
      28: "A",
      29: "D",
      30: "NO",
      31: "YES",
      32: "NOT GIVEN",
      33: "NO",
      34: "YES",
      35: "NOT GIVEN",
      36: "NO",
      37: "C",
      38: "E",
      39: "A",
      40: "B",
    },
  },
  6: {
    listening: {
      1: "41",
      2: "museums",
      3: "hour",
      4: "Elliscoat",
      5: "ferry",
      6: "summer",
      7: "1887",
      8: multi("scooter", "scooters"),
      9: "entertainment",
      10: "kitchen",
      11: "B",
      12: "H",
      13: "C",
      14: "E",
      15: "A",
      16: "A",
      17: "C",
      18: "C",
      19: "B",
      20: "B",
      21: "C",
      22: "B",
      23: "A",
      24: "C",
      25: "A",
      26: "A",
      27: "B",
      28: "C",
      29: "B",
      30: "A",
      31: "cans",
      32: "lime",
      33: "tasteless",
      34: "returns",
      35: "warm",
      36: multi("soundproof", "soundproofed"),
      37: "fresher",
      38: multi("texture", "thickness"),
      39: "liquids",
      40: "strawberry",
    },
    reading: {
      1: "tropical",
      2: multi("a twig snake", "twig snake", "a snake", "snake"),
      3: multi(
        "forest of Magombera",
        "the forest of Magombera",
        "a forest of Magombera",
        "Magombera forest",
        "Magombera"
      ),
      4: multi("the nose", "nose"),
      5: "TRUE",
      6: "FALSE",
      7: "FALSE",
      8: "FALSE",
      9: "NOT GIVEN",
      10: "TRUE",
      11: "TRUE",
      12: "NOT GIVEN",
      13: "FALSE",
      14: "F",
      15: "D",
      16: "C",
      17: "A",
      18: "B",
      19: "B",
      20: multi("B", "D"),
      21: multi("B", "D"),
      22: multi("C", "D"),
      23: multi("C", "D"),
      24: "moods",
      25: "milestone",
      26: "pessimistic",
      27: "C",
      28: "A",
      29: "C",
      30: "A",
      31: "NO",
      32: "YES",
      33: "YES",
      34: "NOT GIVEN",
      35: "NOT GIVEN",
      36: "YES",
      37: "E",
      38: "D",
      39: "B",
      40: "H",
    },
  },
};

function toStringKeys(obj) {
  const out = {};
  for (const [k, v] of Object.entries(obj)) {
    out[String(k)] = v;
  }
  return out;
}

function writeTest(n) {
  const outPath = join(outDir, `test-${n}.json`);
  let existing = {
    bookId,
    testNumber: n,
    reading: [],
    listening: [],
    writing: [],
    speaking: [],
    answerKey: { reading: {}, listening: {} },
  };
  if (existsSync(outPath)) {
    try {
      existing = JSON.parse(readFileSync(outPath, "utf8"));
    } catch {
      /* keep skeleton */
    }
  }
  const keys = KEYS[n];
  existing.bookId = bookId;
  existing.testNumber = n;
  existing.answerKey = {
    reading: toStringKeys(keys.reading),
    listening: toStringKeys(keys.listening),
  };
  writeFileSync(outPath, JSON.stringify(existing, null, 2) + "\n");
  const r = Object.keys(existing.answerKey.reading).length;
  const l = Object.keys(existing.answerKey.listening).length;
  console.log(`test-${n}: reading ${r}/40 listening ${l}/40 → ${outPath}`);
}

const which = arg("test", "all");
if (which === "all") {
  for (const n of [4, 5, 6]) writeTest(n);
} else {
  writeTest(parseInt(which, 10));
}
