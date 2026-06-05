/**
 * Seeds non-question Firestore content:
 *   - `flash_decks` and `flash_cards` (flash drills)
 *   - `practice_tests` (Practice Tests page cards)
 *
 * Run:
 *   npx tsx scripts/seed-content.ts
 *   npx tsx scripts/seed-content.ts --dry-run
 */

import { readFileSync } from "fs";
import { resolve } from "path";

function loadEnv() {
  try {
    const raw = readFileSync(resolve(process.cwd(), ".env.local"), "utf-8");
    for (const line of raw.split("\n")) {
      const t = line.trim();
      if (!t || t.startsWith("#")) continue;
      const i = t.indexOf("=");
      if (i === -1) continue;
      const k = t.slice(0, i).trim();
      let v = t.slice(i + 1).trim();
      if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
      if (process.env[k] === undefined) process.env[k] = v;
    }
  } catch {}
}
loadEnv();

import * as admin from "firebase-admin";

if (!admin.apps.length) {
  const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
  const privateKey = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, "\n");
  if (!projectId || !clientEmail || !privateKey) {
    console.error("Missing Firebase admin env vars.");
    process.exit(1);
  }
  admin.initializeApp({ credential: admin.credential.cert({ projectId, clientEmail, privateKey }) });
}
const db = admin.firestore();

const dryRun = process.argv.includes("--dry-run");

/* ─── Flash decks + cards ────────────────────────────────────────────────── */
interface FlashDeck {
  id: string;
  label: string;
  description: string;
  color: "fuchsia" | "blue" | "emerald" | "amber";
  iconKey: "book" | "math" | "brain" | "bulb";
  order: number;
}

interface FlashCard {
  id: string;
  deckId: string;
  front: string;
  back: string;
  order: number;
}

const DECKS: FlashDeck[] = [
  { id: "vocab", label: "Advanced Vocab", description: "500+ high-frequency SAT words to build your core lexicon.", color: "fuchsia", iconKey: "book", order: 0 },
  { id: "math", label: "Math Formulas", description: "Geometry, quadratic identities, and vital theorems.", color: "blue", iconKey: "math", order: 1 },
  { id: "grammar", label: "Grammar Rules", description: "Punctuation, pronouns, and sentence boundary basics.", color: "emerald", iconKey: "brain", order: 2 },
  { id: "mental", label: "Mental Math", description: "Rapid arithmetic and percentage estimations without a calculator.", color: "amber", iconKey: "bulb", order: 3 },
];

const VOCAB: { front: string; back: string }[] = [
  { front: "Abate", back: "To reduce in amount, degree, or severity; to lessen." },
  { front: "Acrimony", back: "Bitterness or ill feeling; harsh or biting sharpness in speech or manner." },
  { front: "Adulterate", back: "To make impure by adding inferior or forbidden ingredients." },
  { front: "Alacrity", back: "Brisk and cheerful readiness; eagerness and enthusiasm." },
  { front: "Amalgamate", back: "To combine or unite to form one organization or structure." },
  { front: "Ambiguous", back: "Open to more than one interpretation; not having one obvious meaning." },
  { front: "Ameliorate", back: "To make something bad or unsatisfactory better; to improve." },
  { front: "Anachronism", back: "A thing belonging or appropriate to a period other than that in which it exists." },
  { front: "Arduous", back: "Involving or requiring strenuous effort; difficult and tiring." },
  { front: "Banal", back: "So lacking in originality as to be obvious and boring; trite." },
];

const MATH: { front: string; back: string }[] = [
  { front: "Quadratic Formula", back: "x = (−b ± √(b²−4ac)) / 2a\nUsed to solve ax² + bx + c = 0" },
  { front: "Area of a Circle", back: "A = πr²\nwhere r is the radius" },
  { front: "Pythagorean Theorem", back: "a² + b² = c²\nwhere c is the hypotenuse" },
  { front: "Slope Formula", back: "m = (y₂ − y₁) / (x₂ − x₁)\nSlope between two points" },
  { front: "Distance Formula", back: "d = √((x₂−x₁)² + (y₂−y₁)²)" },
  { front: "SOHCAHTOA", back: "sin θ = opp/hyp\ncos θ = adj/hyp\ntan θ = opp/adj" },
  { front: "Difference of Squares", back: "a² − b² = (a + b)(a − b)" },
  { front: "Volume of a Cylinder", back: "V = πr²h\nwhere r is radius, h is height" },
  { front: "Percent Change", back: "% change = ((New − Old) / Old) × 100" },
  { front: "Sum of Interior Angles", back: "Sum = (n − 2) × 180°\nwhere n is the number of sides" },
];

const GRAMMAR: { front: string; back: string }[] = [
  { front: "When to use a semicolon", back: "Use a semicolon to join two independent clauses without a conjunction.\nEx: She studied hard; she aced the test." },
  { front: "Who vs. Whom", back: "Use 'who' as a subject (who runs).\nUse 'whom' as an object (to whom it belongs)." },
  { front: "Subject-Verb Agreement", back: "A singular subject takes a singular verb.\nA plural subject takes a plural verb.\nEx: The team is playing. / The players are ready." },
  { front: "Comma Splice", back: "A comma splice incorrectly joins two independent clauses with only a comma.\nFix with: semicolon, period, or conjunction." },
  { front: "Parallel Structure", back: "Items in a list must have the same grammatical form.\nEx: She likes running, swimming, and cycling. (not 'to cycle')" },
  { front: "Dangling Modifier", back: "A modifier that doesn't clearly refer to the word it's modifying.\nWrong: Running fast, the bus was missed.\nRight: Running fast, she missed the bus." },
  { front: "Restrictive vs. Nonrestrictive Clause", back: "Restrictive (no commas): defines the noun — 'The student who studied passed.'\nNonrestrictive (with commas): adds extra info — 'Sarah, who studied, passed.'" },
  { front: "Its vs. It's", back: "'Its' is possessive: The dog wagged its tail.\n'It's' means 'it is': It's a beautiful day." },
];

const MENTAL: { front: string; back: string }[] = [
  { front: "25% of any number", back: "Divide by 4.\nEx: 25% of 80 = 80 ÷ 4 = 20" },
  { front: "Multiply by 5 quickly", back: "Multiply by 10, then divide by 2.\nEx: 5 × 48 = 480 ÷ 2 = 240" },
  { front: "Square numbers ending in 5", back: "Multiply the tens digit by (tens digit + 1), then append 25.\nEx: 35² → 3 × 4 = 12, answer = 1225" },
  { front: "Finding 10% quickly", back: "Move the decimal point one place to the left.\nEx: 10% of 345 = 34.5" },
  { front: "Multiplying by 11", back: "For two-digit numbers: add the digits and place the sum in the middle.\nEx: 11 × 53 = 5(5+3)3 = 583" },
  { front: "Percentages shortcut", back: "x% of y = y% of x\nEx: 8% of 50 = 50% of 8 = 4" },
  { front: "Estimating square roots", back: "Find the perfect squares on either side.\nEx: √50 is between 7 (49) and 8 (64), closer to 7." },
  { front: "Divisibility by 3", back: "A number is divisible by 3 if the sum of its digits is divisible by 3.\nEx: 123 → 1+2+3 = 6 ✓" },
];

function buildCards(deckId: string, items: { front: string; back: string }[]): FlashCard[] {
  return items.map((it, i) => ({ id: `${deckId}-${i + 1}`, deckId, front: it.front, back: it.back, order: i }));
}

const ALL_CARDS: FlashCard[] = [
  ...buildCards("vocab", VOCAB),
  ...buildCards("math", MATH),
  ...buildCards("grammar", GRAMMAR),
  ...buildCards("mental", MENTAL),
];

/* ─── Practice tests ─────────────────────────────────────────────────────── */
interface PracticeTest {
  id: string;
  kind: "predicted" | "preppy";
  name: string;
  modules: number;
  duration: string;
  difficulty: "Easy" | "Medium" | "Hard";
  topicFilter: string | null; // matches runner ?topic= param; null = mixed
  iconKey: "rocket" | "target" | "trophy" | "sparkle" | "star";
  palette: "blue" | "coral" | "amber" | "violet" | "emerald";
  description: string;
  order: number;
}

const TESTS: PracticeTest[] = [
  { id: "predicted-1", kind: "predicted", name: "Predicted Test 1", modules: 4, duration: "2h 14m", difficulty: "Hard", topicFilter: null, iconKey: "rocket", palette: "blue", description: "Calibrated to recent Digital SAT difficulty.", order: 0 },
  { id: "predicted-2", kind: "predicted", name: "Predicted Test 2", modules: 4, duration: "2h 14m", difficulty: "Hard", topicFilter: null, iconKey: "target", palette: "coral", description: "Calibrated to recent Digital SAT difficulty.", order: 1 },
  { id: "predicted-3", kind: "predicted", name: "Predicted Test 3", modules: 4, duration: "2h 14m", difficulty: "Hard", topicFilter: null, iconKey: "trophy", palette: "amber", description: "Calibrated to recent Digital SAT difficulty.", order: 2 },
  { id: "predicted-4", kind: "predicted", name: "Predicted Test 4", modules: 4, duration: "2h 14m", difficulty: "Hard", topicFilter: null, iconKey: "sparkle", palette: "violet", description: "Calibrated to recent Digital SAT difficulty.", order: 3 },
  ...Array.from({ length: 10 }, (_, i): PracticeTest => ({
    id: `preppy-${i + 1}`,
    kind: "preppy",
    name: `Preppy Paper – Practice ${i + 1}`,
    modules: 4,
    duration: "2h 14m",
    difficulty: "Medium",
    topicFilter: null,
    iconKey: "star",
    palette: "emerald",
    description: "Classic practice format.",
    order: i,
  })),
];

/* ─── Write helpers ──────────────────────────────────────────────────────── */
async function batchWrite(coll: string, docs: { id: string; data: any }[]) {
  if (dryRun) {
    console.log(`  [dry-run] would write ${docs.length} docs to ${coll}`);
    return;
  }
  const CHUNK = 400;
  for (let i = 0; i < docs.length; i += CHUNK) {
    const slice = docs.slice(i, i + CHUNK);
    const batch = db.batch();
    for (const d of slice) batch.set(db.collection(coll).doc(d.id), d.data, { merge: true });
    await batch.commit();
  }
}

async function main() {
  console.log(`\n→ Seeding non-question content (${dryRun ? "DRY RUN" : "LIVE"})\n`);

  console.log(`flash_decks: ${DECKS.length}`);
  await batchWrite("flash_decks", DECKS.map((d) => ({ id: d.id, data: d })));

  console.log(`flash_cards: ${ALL_CARDS.length}`);
  await batchWrite("flash_cards", ALL_CARDS.map((c) => ({ id: c.id, data: c })));

  console.log(`practice_tests: ${TESTS.length}`);
  await batchWrite("practice_tests", TESTS.map((t) => ({ id: t.id, data: t })));

  console.log(`\n✓ Done.\n`);
}

main().catch((e) => {
  console.error("FATAL:", e);
  process.exit(1);
});
