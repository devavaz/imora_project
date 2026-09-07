/**
 * Patch cambridge_tests Firestore docs to:
 *  1. Add `answer` field to every listening item (all 3 books, all 4 tests each)
 *  2. Add missing Q41/Q42 items to Cambridge 1 Section 4 (old IELTS format)
 *  3. Update questionRange for Cambridge 1 Section 4 entries
 *
 * Run:
 *   node scripts/cambridge/patch-listening-answers.mjs
 *   node scripts/cambridge/patch-listening-answers.mjs --dry-run
 *   node scripts/cambridge/patch-listening-answers.mjs --books=cambridge-1
 */

import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import admin from "firebase-admin";

function loadEnv(file) {
  try {
    const raw = readFileSync(resolve(process.cwd(), file), "utf-8");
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
loadEnv(".env");
loadEnv(".env.local");

const dryRun = process.argv.includes("--dry-run");
const booksArg = process.argv.find((a) => a.startsWith("--books="));
const bookFilter = booksArg
  ? new Set(booksArg.slice("--books=".length).split(",").map((s) => s.trim()))
  : new Set(["cambridge-1", "cambridge-2", "cambridge-3"]);

const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
const privateKey = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, "\n");
if (!projectId || !clientEmail || !privateKey) {
  console.error("✗ Missing Firebase admin env vars.");
  process.exit(1);
}
if (!admin.apps.length) {
  admin.initializeApp({ credential: admin.credential.cert({ projectId, clientEmail, privateKey }) });
}
const db = admin.firestore();

// ── Answer keys extracted from official PDFs ──────────────────────────────────
// Format: ANSWERS[bookId][testNumber][questionNumber] = "answer string"
// For multiple acceptable answers, use " // " as separator.
// For items that must be chosen from a set (Q6-8 in cam2-t1), store the correct label(s).

const ANSWERS = {
  "cambridge-1": {
    1: {
      // Section 1 (Q1-10)
      1: "A", 2: "C", 3: "D", 4: "D", 5: "C",
      6: "Prescott", 7: "41", 8: "Fountain", 9: "752239", 10: "£65",
      // Section 2 (Q11-21)
      11: "E", 12: "F", 13: "H",
      14: "$250 million", 15: "roads // road system", 16: "too late",
      17: "school children // boys", 18: "3",
      19: "boats // pleasure craft // boats and pleasure craft", 20: "pilot", 21: "musical instruments",
      // Section 3 (Q22-31)
      22: "A", 23: "B", 24: "C", 25: "A",
      26: "talk // give a talk", 27: "write up work", 28: "can choose",
      29: "open book", 30: "closed reserve",
      31: "vocational subjects // preparing for work // employment",
      // Section 4 (Q32-41)
      32: "B", 33: "C", 34: "history and economics",
      35: "meeting deadlines // deadlines for essays", 36: "attendance",
      37: "B", 38: "C", 39: "B", 40: "D", 41: "A",
    },
    2: {
      // Section 1 (Q1-10)
      1: "student accommodation // hostel", 2: "awful food",
      3: "not friendly // kept to themselves",
      4: "lecturers too busy // lecturers busy",
      5: "regular meetings // meetings with lecturers // fortnightly meetings",
      6: "family // homestay",
      7: "lot of noise // children made noise // difficult to study",
      8: "student house", 9: "Bachelor of Computing // Computing", 10: "reserve computer time",
      // Section 2 (Q11-20)
      11: "mountain", 12: "quality", 13: "$2,000", 14: "short // casual rides",
      15: "town riding // shopping", 16: "serious touring",
      17: "similar // almost the same", 18: "better quality components",
      19: "buying clothes", 20: "frame",
      // Section 3 (Q21-32)
      21: "B", 22: "C", 23: "D", 24: "B",
      25: "one bunch", 26: "15 months", 27: "uphill // on hillsides",
      28: "lots of water // plenty of water", 29: "plastic bags",
      30: "bananas // ones to ripen", 31: "C", 32: "D",
      // Section 4 (Q33-41)
      33: "B", 34: "D", 35: "C",
      36: "cooking", 37: "regular daily intake // daily intake",
      38: "a variety // variety", 39: "the dark // the fridge // a cool place // a dark place",
      40: "eat in moderation // not too much", 41: "eat lots // eat most",
    },
    3: {
      // Section 1 (Q1-12)
      1: "B", 2: "D", 3: "C", 4: "A",
      5: "Richard Lee", 6: "30 Enmore Road", 7: "Newport", 8: "Architecture",
      9: "LJX 058K", 10: "Ford", 11: "C", 12: "front window // windscreen",
      // Section 2 (Q13-23)
      13: "November 1991", 14: "historic ships",
      15: "green arrows", 16: "information desk",
      17: "stairs to climb // lots of stairs", 18: "every hour",
      19: "Captain Cook", 20: "the sea", 21: "Australian artists // painters",
      22: "$70", 23: "souvenirs",
      // Section 3 (Q24-32)
      24: "B", 25: "C", 26: "D", 27: "A",
      28: "law has changed // law changes // changes in law",
      29: "powerful computer programs // computer programs",
      30: "from home // home computer", 31: "hotels // hotel beds // rooms", 32: "hire cars",
      // Section 4 (Q33-42)
      33: "displays // products // displays and products",
      34: "hidden TV cameras // TV cameras",
      35: "recorder // recording", 36: "Spaceman",
      37: "position // shelf // spot // place",
      38: "walk straight past // walk right past // ignore // pass",
      39: "at eye level // near customers' eyes",
      40: "hotspots", 41: "special offers", 42: "chocolates",
    },
    4: {
      // Section 1 (Q1-12)
      1: "C", 2: "A", 3: "B", 4: "D", 5: "D",
      6: "Julia Perkins", 7: "15 Waratah Road", 8: "Brisbane",
      9: "to be advised // not connected // no phone // none",
      10: "first year Law", 11: "C", 12: "D",
      // Section 2 (Q13-21)
      13: "Hope Street", 14: "evidence", 15: "passport",
      16: "current account // student account",
      17: "chequebook", 18: "withdraw // draw out // take out",
      19: "directly from // right out of", 20: "permission of bank // permission from bank",
      21: "4.30 pm // to 5 pm",
      // Section 3 (Q22-31)
      22: "300 million", 23: "paper clips", 24: "magazine pages // pieces of paper // pages",
      25: "three times", 26: "thicker", 27: "label", 28: "a dome // dome",
      29: "flange", 30: "25%", 31: "scored opening",
      // Section 4 (Q32-42)
      32: "a university lecture", 33: "Sports Studies programme // Sports Studies",
      34: "management", 35: "top athletes",
      36: "makes winners // makes them win // makes people win",
      37: "market forces", 38: "other leisure activities // leisure activities",
      39: "entertainment // to be entertained",
      40: "exercise science",
      41: "fitness testing // body measurements",
      42: "cellular research // cellular change // body cells",
    },
  },

  "cambridge-2": {
    1: {
      // Section 1 (Q1-10)
      1: "Black", 2: "2085", 3: "9456 1309", 4: "2020BD", 5: "July",
      6: "B", 7: "D", 8: "F",
      9: "$25 // twenty-five dollars",
      10: "next week // in a week // in one week // the following week",
      // Section 2 (Q11-20)
      11: "route book", 12: "900 miles // nine hundred miles", 13: "North Africa",
      14: "A", 15: "C", 16: "D", 17: "C", 18: "E", 19: "B", 20: "D",
      // Section 3 (Q21-30)
      21: "Friday", 22: "Biology", 23: "57 books // fifty-seven books",
      24: "43 books // forty-three books",
      25: "Wednesday // Wed",
      26: "she records them // she uses a cassette recorder // recorder",
      27: "skimming // skim the book first // skim reading",
      28: "French Revolution // The French Revolution",
      29: "Why study history",
      30: "animal language // language of animals",
      // Section 4 (Q31-40)
      31: "four-month certificate course // 4-month certificate",
      32: "current employment // job", 33: "one-year diploma // 1-year diploma",
      34: "none // no prior qualifications", 35: "six-month certificate // 6-month certificate",
      36: "C", 37: "F", 38: "B", 39: "G", 40: "D",
    },
    2: {
      // Section 1 (Q1-10)
      1: "B", 2: "A", 3: "fridge // refrigerator", 4: "stereo system // stereo",
      5: "books", 6: "184 // $184", 7: "Murray", 8: "16C", 9: "South Hills",
      10: "English // British",
      // Section 2 (Q11-20)
      11: "B", 12: "north // N", 13: "2nd floor // second floor",
      14: "room number // room", 15: "8 pm and 7 am // 8 pm",
      16: "fire doors // emergency doors", 17: "laundry // washing",
      18: "balconies", 19: "meal times", 20: "elected floor senior // floor senior",
      // Section 3 (Q21-30)
      21: "newspapers // newspaper", 22: "maps // map", 23: "radio // radios",
      24: "television // TV", 25: "computers // computer",
      26: "B", 27: "B", 28: "C", 29: "A", 30: "B",
      // Section 4 (Q31-40)
      31: "A", 32: "training", 33: "technology",
      34: "cool and wet", 35: "wool and timber",
      36: "fertile soil // fertile land // fertile ground",
      37: "high quality vegetables // vegetables",
      38: "warm and wet", 39: "800 // eight hundred", 40: "B",
    },
    3: {
      // Section 1 (Q1-10) — multi-select items; store as combined string
      1: "B", 2: "C", 3: "A", 4: "B",
      5: "A // E", 6: "A // C", 7: "C // E", 8: "B", 9: "C", 10: "B",
      // Section 2 (Q11-20) — multi-select (circle FOUR / circle TWO)
      11: "A", 12: "C", 13: "E", 14: "G",
      15: "B // E", 16: "B // E",
      17: "C", 18: "A", 19: "A", 20: "B",
      // Section 3 (Q21-30)
      21: "21 May", 22: "18,000-20,000 // 18000-20000",
      23: "research methods", 24: "draft plan // plan",
      25: "conduct research // carry out research // do research",
      26: "March to May", 27: "A", 28: "A", 29: "C", 30: "B",
      // Section 4 (Q31-40)
      31: "C", 32: "B", 33: "C", 34: "B", 35: "B",
      36: "C", 37: "A", 38: "B", 39: "D", 40: "F",
    },
    4: {
      // Section 1 (Q1-10)
      1: "16 Rose Lane", 2: "27th June // 27 June",
      3: "door broken // broken door", 4: "C",
      5: "no locks // need locks", 6: "bathroom light", 7: "A",
      8: "kitchen curtains", 9: "B", 10: "1 pm and 5 pm // 1(pm) and 5(pm)",
      // Section 2 (Q11-20)
      11: "B", 12: "C", 13: "waterfall // waterfalls",
      14: "eleven // 11 am // 11.00",
      15: "Spotlight tour // Spotlight",
      16: "walking boots", 17: "socks", 18: "long trousers",
      19: "venomous snakes // poisonous snakes // snakes",
      20: "certain plants // plants",
      // Section 3 (Q21-30)
      21: "B", 22: "B", 23: "A", 24: "C", 25: "C",
      26: "check your work // check work for errors // revise work",
      27: "record // recording", 28: "a friend", 29: "general interest", 30: "dictionary",
      // Section 4 (Q31-40)
      31: "B", 32: "A", 33: "A", 34: "B", 35: "C",
      36: "B", 37: "A", 38: "B", 39: "D", 40: "F",
    },
  },

  "cambridge-3": {
    1: {
      // Section 1 (Q1-10)
      1: "city centre", 2: "£250 to £500 // 250 to 500 pounds",
      3: "a garden", 4: "£325 // 325 pounds",
      5: "water bill // water bills", 6: "telephone rental // phone rental",
      7: "Wednesday afternoon // Wed afternoon",
      8: "your employer // employer", 9: "two weeks // fortnight // 14 days",
      10: "one month's rent // 1 month's rent",
      // Section 2 (Q11-20)
      11: "her daughter // Anna // her child",
      12: "a practice // practices",
      13: "6 doctors // six doctors", 14: "4 doctors // four doctors",
      15: "better // more efficient // faster",
      16: "elderly // old // older",
      17: "back problems // bad backs", 18: "9 am // nine o'clock",
      19: "B // E", // unemployed people // pregnant women (either order)
      20: "£5 // five pounds",
      // Section 3 (Q21-30)
      21: "Politics", 22: "West Africa", 23: "1990 to 1992",
      24: "Teach South", 25: "rural cooperative // rural co-operative",
      26: "Geography", 27: "Form 5 // Form Five",
      28: "very homesick // missed family // homesickness",
      29: "favourite subject", 30: "many useful applications // useful applications",
      // Section 4 (Q31-40)
      31: "A", 32: "B", 33: "B", 34: "C", 35: "A", 36: "B", 37: "B", 38: "A", 39: "B", 40: "C",
    },
    2: {
      // Section 1 (Q1-10)
      1: "Main Hall", 2: "Director of Studies // DOS",
      3: "Student Advisor // Student Adviser",
      4: "eleven o'clock // 11 o'clock // 11.00 am",
      5: "placement test // English test", 6: "Library // L",
      7: "Main Hall // MH", 8: "Computer Laboratory // CL",
      9: "Staff Room // SR", 10: "Student Common Room // SCR",
      // Section 2 (Q11-20)
      11: "tuition fees // overseas tuition fees",
      12: "domestic area", 13: "essay deadlines // deadlines",
      14: "social life", 15: "outings // trips",
      16: "KOUACHI", 17: "3269940",
      18: "10 am to 4 pm // ten to four",
      19: "appointments // an appointment", 20: "waiting list",
      // Section 3 (Q21-30)
      21: "B", 22: "C", 23: "A", 24: "C",
      25: "selection procedure // selection",
      26: "ancient Chinese", 27: "military // army",
      28: "almost two thirds // two thirds", 29: "experts", 30: "A",
      // Section 4 (Q31-40)
      31: "secondary", 32: "14 // fourteen year olds",
      33: "overlap // overlapping", 34: "underside // underneath // bottom",
      35: "on paper // in two dimensions", 36: "three-dimensional // 3D",
      37: "white // grey // brown", 38: "C", 39: "D", 40: "A",
    },
    3: {
      // Section 1 (Q1-10)
      1: "Rajdoot", 2: "Park View Hotel", 3: "London Arms",
      4: "208657", 5: "no smoking section // non-smoking area",
      6: "Lentil curry", 7: "£50 deposit // fifty pounds deposit",
      8: "choose the menu // select the menu", 9: "4 November",
      10: "the Newsletter // Newsletter",
      // Section 2 (Q11-20)
      11: "£9.50", 12: "year // per annum",
      13: "reception", 14: "card", 15: "book",
      16: "weekdays", 17: "Reception Area", 18: "Dance Studio",
      19: "Squash Courts", 20: "Fitness Room",
      // Section 3 (Q21-30)
      21: "Anne Rea", 22: "16 years old // both 16",
      23: "Blind Jigsaw Puzzle",
      24: "20 cm // 50 cm // 2.5 cm",
      25: "safe for children", 26: "educational",
      27: "good price // inexpensive // cheap",
      28: "electrics", 29: "plastic pieces // in plastic", 30: "1 July",
      // Section 4 (Q31-40)
      31: "rabbit", 32: "rather tough // tough",
      33: "beef", 34: "feather fans // ladies feather fans",
      35: "delicate leather // fine leather // good quality leather",
      36: "meat",
      37: "A", 38: "C", 39: "C", 40: "B",
    },
    4: {
      // Section 1 (Q1-10)
      1: "4.25 // four and a quarter // 4 1/4",
      2: "46 // forty-six",
      3: "A", 4: "D", 5: "C",
      6: "a box of chocolates // chocolates",
      7: "a soft toy // a teddy bear // a bear",
      8: "at the market // the market",
      9: "at the market // the market",
      10: "$35 // thirty-five dollars",
      // Section 2 (Q11-20)
      11: "glass", 12: "18 hours // eighteen hours",
      13: "a strange taste // strange taste",
      14: "the size // small", 15: "metal", 16: "A",
      17: "outdoor activities // outdoors",
      18: "underwater // under water // beneath water",
      19: "a weak light // weak light", 20: "flashing light",
      // Section 3 (Q21-30)
      21: "B", 22: "C", 23: "C", 24: "C", 25: "B", 26: "C",
      27: "Sight and Sound", 28: "Support Tutor",
      29: "proof reading // proof read", 30: "10 July",
      // Section 4 (Q31-40)
      31: "7.30 pm to 5.30 am // 7.30pm and 5.30am",
      32: "housewives",
      33: "Sunday // Sundays",
      34: "$25,000 // twenty-five thousand dollars",
      35: "C", 36: "C", 37: "W", 38: "C", 39: "D", 40: "C",
    },
  },
};

// ── Missing items to ADD to Cambridge 1 Section 4 ────────────────────────────
// These items exist in the official test but were omitted from the Firestore data.
// Derived from tapescripts and answer keys.
const MISSING_ITEMS = {
  "cambridge-1": {
    1: { // Test 1 Section 4: add Q41
      sectionNumber: 4,
      items: [
        {
          number: 41,
          prompt: "Which statement about studying arts subjects is correct? (Q41)",
          answer: "A",
        },
      ],
      newQuestionRange: [32, 41],
    },
    2: { // Test 2 Section 4: add Q41
      sectionNumber: 4,
      items: [
        {
          number: 41,
          prompt: "Complete the notes: The best foods to eat in large quantities are ___ (41)",
          answer: "eat lots // eat most",
        },
      ],
      newQuestionRange: [33, 41],
    },
    3: { // Test 3 Section 4: add Q41, Q42
      sectionNumber: 4,
      items: [
        {
          number: 41,
          prompt: "Complete the notes: Eye-level shelf area used for ___ (41)",
          answer: "special offers",
        },
        {
          number: 42,
          prompt: "Complete the notes: End-of-aisle display items include ___ (42)",
          answer: "chocolates",
        },
      ],
      newQuestionRange: [33, 42],
    },
    4: { // Test 4 Section 4: add Q41, Q42
      sectionNumber: 4,
      items: [
        {
          number: 41,
          prompt: "Complete the notes: Macro level of Exercise Science covers ___ (41)",
          answer: "fitness testing // body measurements",
        },
        {
          number: 42,
          prompt: "Complete the notes: Micro level / cellular side covers ___ (42)",
          answer: "cellular research // cellular change // body cells",
        },
      ],
      newQuestionRange: [32, 42],
    },
  },
};

// ── Firebase init ─────────────────────────────────────────────────────────────

console.log(`${dryRun ? "DRY-RUN " : ""}Patching listening answers → books: ${[...bookFilter].join(", ")}\n`);

let patched = 0;
let skipped = 0;
let errors = 0;

const snap = await db.collection("cambridge_tests").get();

for (const doc of snap.docs) {
  const x = doc.data();
  const bookId = x.book_id;
  const testNum = x.test_number;

  if (!bookFilter.has(bookId)) continue;

  const bookAnswers = ANSWERS[bookId];
  if (!bookAnswers) {
    console.log(`  ⚠  ${doc.id}: no answer data for book ${bookId}`);
    continue;
  }

  const testAnswers = bookAnswers[testNum];
  if (!testAnswers) {
    console.log(`  ⚠  ${doc.id}: no answer data for test ${testNum}`);
    continue;
  }

  const data = x.data;
  if (!data?.listening?.length) {
    console.log(`  ⚠  ${doc.id}: no listening sections`);
    continue;
  }

  let changed = false;
  let itemsPatched = 0;
  let itemsAdded = 0;

  const newListening = data.listening.map((section) => {
    const missInfo = MISSING_ITEMS[bookId]?.[testNum];
    const isMissSection = missInfo?.sectionNumber === section.number;

    const newGroups = section.groups.map((group) => {
      const newItems = group.items.map((item) => {
        const ans = testAnswers[item.number];
        if (ans !== undefined && item.answer !== ans) {
          changed = true;
          itemsPatched++;
          return { ...item, answer: ans };
        }
        return item;
      });
      return { ...group, items: newItems };
    });

    // Append missing items to the last group of the target section
    let finalGroups = newGroups;
    let newQuestionRange = section.questionRange;

    if (isMissSection && missInfo.items.length > 0) {
      const lastGroupIdx = newGroups.length - 1;
      const lastGroup = { ...newGroups[lastGroupIdx] };

      const existingNums = new Set(lastGroup.items.map((i) => i.number));
      const toAdd = missInfo.items.filter((i) => !existingNums.has(i.number));

      if (toAdd.length > 0) {
        changed = true;
        itemsAdded += toAdd.length;
        const addedWithAnswers = toAdd.map((item) => ({
          ...item,
          answer: testAnswers[item.number] ?? item.answer,
        }));
        lastGroup.items = [...lastGroup.items, ...addedWithAnswers];
        // Also update the group range to reflect new max
        if (Array.isArray(lastGroup.range)) {
          const maxNew = Math.max(...addedWithAnswers.map((i) => i.number));
          lastGroup.range = [lastGroup.range[0], maxNew];
        }
        finalGroups = [...newGroups.slice(0, lastGroupIdx), lastGroup];
        newQuestionRange = missInfo.newQuestionRange;
        console.log(`  + ${doc.id} Section ${section.number}: added Q${toAdd.map((i) => i.number).join(", Q")}`);
      }
    }

    return { ...section, groups: finalGroups, questionRange: newQuestionRange };
  });

  if (!changed) {
    skipped++;
    console.log(`  ⏭  ${doc.id} (already up to date)`);
    continue;
  }

  const newData = { ...data, listening: newListening };

  if (dryRun) {
    console.log(
      `  · ${doc.id} — would patch ${itemsPatched} answer(s)${itemsAdded ? `, add ${itemsAdded} item(s)` : ""}`,
    );
    patched++;
    continue;
  }

  try {
    await doc.ref.update({ data: newData });
    patched++;
    console.log(
      `  ✓ ${doc.id} (patched ${itemsPatched} answer(s)${itemsAdded ? `, added ${itemsAdded} item(s)` : ""})`,
    );
  } catch (err) {
    errors++;
    console.error(`  ✗ ${doc.id}: ${err.message}`);
  }
}

console.log(
  `\n${dryRun ? "Would patch" : "Patched"} ${patched} doc(s), skipped ${skipped}${errors ? `, errors ${errors}` : ""}`,
);
process.exit(errors > 0 ? 1 : 0);
