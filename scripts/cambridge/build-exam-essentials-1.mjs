#!/usr/bin/env node
/**
 * Build gold-exam-essentials-1 tests (Exam Essentials IELTS Practice Tests 1).
 * Academic tests 1–6. Listening audio already in public/cambridge/gold-exam-essentials-1/.
 *
 * Answers curated from book answer key OCR. Listening/reading stems from page OCR
 * (guided Tests 1–2 mix pedagogy with items; Tests 3–6 are cleaner exam-only pages).
 *
 *   node scripts/cambridge/build-exam-essentials-1.mjs
 */
import { writeFileSync, mkdirSync, readFileSync, existsSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(fileURLToPath(new URL(".", import.meta.url)), "../..");
const BOOK = "gold-exam-essentials-1";
const DIR = join(ROOT, "src/data/cambridge/books", BOOK);

function audio(t, s) {
  return `/cambridge/${BOOK}/test-${t}/listening-section-${s}.mp3`;
}

function shortItems(from, to, prompts) {
  const items = [];
  for (let n = from; n <= to; n++) {
    items.push({
      number: n,
      prompt: prompts[n] || `Question ${n}`,
    });
  }
  return items;
}

function mcqItems(from, to, stems) {
  return shortItems(from, to, stems);
}

/** Clean answer key: strings, letter multi as arrays, slash OR as arrays. */
const ANSWERS = {
  1: {
    listening: {
      1: "90",
      2: "6 months",
      3: "4pm",
      4: ["internet", "the internet"],
      5: ["B", "F", "G"],
      6: ["B", "F", "G"],
      7: ["B", "F", "G"],
      8: "B",
      9: "H",
      10: "E",
      11: ["A", "C"],
      12: ["B", "D"],
      13: ["28 August", "28th August"],
      14: "People at Work",
      15: "careers advice",
      16: "Land from Air",
      17: "balloon trip",
      18: "B",
      19: "E",
      20: "C",
      21: "B",
      22: "C",
      23: "C",
      24: "A",
      25: "A",
      26: "C",
      27: "C",
      28: "B",
      29: "C",
      30: "A",
      31: "Norway",
      32: "organic",
      33: "disease",
      34: "plastic",
      35: "mass manufacturing",
      36: "packaging",
      37: "disposable goods",
      38: "C",
      39: "E",
      40: "D",
    },
    reading: {
      1: "song collections",
      2: "Library of Congress",
      3: "portable recording machine",
      4: "rural areas",
      5: "prisons and penitentiaries",
      6: "D",
      7: "F",
      8: "D",
      9: "B",
      10: "E",
      11: ["D", "E", "F"],
      12: ["D", "E", "F"],
      13: ["D", "E", "F"],
      14: "vi",
      15: "x",
      16: "iii",
      17: "viii",
      18: "i",
      19: "iv",
      20: "ix",
      21: "NOT GIVEN",
      22: "NO",
      23: "YES",
      24: "NO",
      25: "YES",
      26: "NOT GIVEN",
      27: "Stone Age technology",
      28: ["genetic", "genetics"],
      29: "tools",
      30: "engravings",
      31: ["permanent villages", "agriculture"],
      32: ["mathematics", "written language"],
      33: "C",
      34: "A",
      35: "B",
      36: "B",
      37: "D",
      38: "A",
      39: "B",
      40: "A",
    },
  },
  2: {
    listening: {
      1: "Andrew Sharpe",
      2: "Beaconsfield House",
      3: "0374 55793",
      4: "MH66G4",
      5: "credit card",
      6: "Gold Star",
      7: "Mid-winter",
      8: "16 January",
      9: "taxi",
      10: "bicycle",
      11: "D",
      12: "A",
      13: "C",
      14: "F",
      15: "E",
      16: "personal information",
      17: "skills",
      18: "general",
      19: "role-play",
      20: "video",
      21: "following the plan",
      22: "individual responsibilities",
      23: "advice service",
      24: "reference section",
      25: "methodology",
      26: "websites",
      27: "H",
      28: "B",
      29: "G",
      30: "E",
      31: "competition",
      32: "British Airways",
      33: "invented",
      34: "tides",
      35: "distilled water",
      36: "tension",
      37: "base cap",
      38: "A-frame",
      39: "rings",
      40: "boarding platform",
    },
    reading: {
      1: "C",
      2: ["armies", "navies"],
      3: "taxes",
      4: "mass conscription",
      5: "peasants",
      6: "free trade",
      7: "literacy",
      8: "New states",
      9: "new industries",
      10: "E",
      11: "C",
      12: "G",
      13: "MISSING",
      14: "MISSING",
      15: "MISSING",
      16: "MISSING",
      17: "MISSING",
      18: "MISSING",
      19: "MISSING",
      20: "MISSING",
      21: "MISSING",
      22: "MISSING",
      23: "MISSING",
      24: "MISSING",
      25: "MISSING",
      26: "MISSING",
      27: "MISSING",
      28: "MISSING",
      29: "MISSING",
      30: "MISSING",
      31: "MISSING",
      32: "MISSING",
      33: "MISSING",
      34: "MISSING",
      35: "MISSING",
      36: "MISSING",
      37: "MISSING",
      38: "MISSING",
      39: "MISSING",
      40: "MISSING",
    },
  },
  3: {
    listening: {
      1: "76",
      2: "£30 per year",
      3: ["teacher", "parent", "teacher or parent"],
      4: "3 weeks",
      5: "every month",
      6: "60 km",
      7: ["safety certificate", "a safety certificate"],
      8: ["July 14", "on July 14"],
      9: ["picnic", "a picnic"],
      10: "15%",
      11: ["2.30", "7.30 pm", "2.30 and 7.30"],
      12: "CD",
      13: "separate programme",
      14: "dance festival",
      15: "4 continents",
      16: "MISSING",
      17: "MISSING",
      18: "MISSING",
      19: "MISSING",
      20: "MISSING",
      21: "MISSING",
      22: "MISSING",
      23: "MISSING",
      24: "MISSING",
      25: "MISSING",
      26: "MISSING",
      27: "MISSING",
      28: "MISSING",
      29: "MISSING",
      30: "MISSING",
      31: "MISSING",
      32: "MISSING",
      33: "MISSING",
      34: "MISSING",
      35: "MISSING",
      36: "MISSING",
      37: "MISSING",
      38: "MISSING",
      39: "MISSING",
      40: "MISSING",
    },
    reading: {
      1: "timing",
      2: ["insert", "delete"],
      3: ["manual review", "a manual review"],
      4: "synchronisation",
      5: "spotting list",
      6: "TRUE",
      7: "TRUE",
      8: "FALSE",
      9: "NOT GIVEN",
      10: "the source language",
      11: "MISSING",
      12: "MISSING",
      13: "MISSING",
      14: "MISSING",
      15: "MISSING",
      16: "MISSING",
      17: "MISSING",
      18: "MISSING",
      19: "MISSING",
      20: "MISSING",
      21: "MISSING",
      22: "MISSING",
      23: "MISSING",
      24: "MISSING",
      25: "MISSING",
      26: "MISSING",
      27: "MISSING",
      28: "MISSING",
      29: "MISSING",
      30: "MISSING",
      31: "MISSING",
      32: "MISSING",
      33: "MISSING",
      34: "MISSING",
      35: "MISSING",
      36: "MISSING",
      37: "MISSING",
      38: "MISSING",
      39: "MISSING",
      40: "MISSING",
    },
  },
  4: {
    listening: {
      1: "James Bowen",
      2: "4 Lion Road",
      3: "09954 721 822",
      4: "history diploma",
      5: "computer skills certificate",
      6: "hospital",
      7: "tour guide",
      8: "swimming club",
      9: "playing piano",
      10: "June 28",
      11: "breakfast",
      12: "paintings",
      13: "castle",
      14: "famous people",
      15: "antiques show",
      16: "MISSING",
      17: "MISSING",
      18: "MISSING",
      19: "MISSING",
      20: "MISSING",
      21: "MISSING",
      22: "MISSING",
      23: "MISSING",
      24: "MISSING",
      25: "MISSING",
      26: "MISSING",
      27: "MISSING",
      28: "MISSING",
      29: "MISSING",
      30: "MISSING",
      31: "entertainment",
      32: "illusion",
      33: "ability",
      34: "participation",
      35: "conviction",
      36: "permanence",
      37: "H",
      38: "C",
      39: "B",
      40: "E",
    },
    reading: {
      1: "NOT GIVEN",
      2: "YES",
      3: "NO",
      4: "NOT GIVEN",
      5: "no input",
      6: "editorial assistance",
      7: "Sheekman compositions",
      8: "his own style",
      9: "E",
      10: "G",
      11: "MISSING",
      12: "MISSING",
      13: "MISSING",
      14: "MISSING",
      15: "MISSING",
      16: "MISSING",
      17: "MISSING",
      18: "MISSING",
      19: "MISSING",
      20: "MISSING",
      21: "MISSING",
      22: "MISSING",
      23: "MISSING",
      24: "MISSING",
      25: "MISSING",
      26: "MISSING",
      27: "MISSING",
      28: "MISSING",
      29: "MISSING",
      30: "MISSING",
      31: "MISSING",
      32: "MISSING",
      33: "MISSING",
      34: "MISSING",
      35: "MISSING",
      36: "MISSING",
      37: "MISSING",
      38: "MISSING",
      39: "MISSING",
      40: "MISSING",
    },
  },
  5: {
    listening: {
      1: "2 km",
      2: "www.cheapstay.com",
      3: "street festival",
      4: "local musicians",
      5: "natural history",
      6: ["sports centre", "sports center"],
      7: "C",
      8: "A",
      9: "B",
      10: "C",
      11: "A",
      12: "B",
      13: "B",
      14: "creating value",
      15: "line manager",
      16: "positive",
      17: "special offer",
      18: "newsletter",
      19: "progress meetings",
      20: ["B", "E"],
      21: "A",
      22: "E",
      23: "F",
      24: "G",
      25: "standing",
      26: "stick out",
      27: "white patches",
      28: "find food",
      29: "calm",
      30: "social nature",
      31: "demolish",
      32: "real consultation",
      33: "self-help",
      34: "services",
      35: "invest money",
      36: "community values",
      37: "employment",
      38: "freedom",
      39: "specialist activities",
      40: "understanding",
    },
    reading: {
      1: "rock doves",
      2: "stale bread",
      3: ["fly-lines", "fly lines"],
      4: ["building work", "tree-felling", "tree felling"],
      5: "friend",
      6: "lose body heat",
      7: ["occupied building", "an occupied building"],
      8: "sociability",
      9: "interrogation",
      10: "D",
      11: "B",
      12: "F",
      13: "A",
      14: "vi",
      15: "ix",
      16: "iii",
      17: "vii",
      18: "ii",
      19: "viii",
      20: "v",
      21: ["C", "D", "E"],
      22: "YES",
      23: "NOT GIVEN",
      24: "YES",
      25: "YES",
      26: "NO",
      27: "C",
      28: "B",
      29: "D",
      30: "FALSE",
      31: "NOT GIVEN",
      32: "NOT GIVEN",
      33: "TRUE",
      34: "FALSE",
      35: "sophistication",
      36: "accuracy",
      37: "cost",
      38: "use",
      39: "influence",
      40: "cost-effectiveness",
    },
  },
  6: {
    listening: {
      1: ["Grieves", "Anna Grieves"],
      2: "Holiday World",
      3: "FT4551",
      4: "3",
      5: "August 16",
      6: "11",
      7: "Super",
      8: "G",
      9: "A",
      10: "F",
      11: "1992",
      12: "hospital",
      13: "numbers",
      14: "train",
      15: "food and drink",
      16: "main square",
      17: "minister for health",
      18: "C",
      19: "A",
      20: "H",
      21: "A",
      22: "B",
      23: "A",
      24: "C",
      25: "B",
      26: "A",
      27: "meaningless words",
      28: "capital letters",
      29: ["colour", "color"],
      30: "associations",
      31: "spies",
      32: "maps",
      33: "collect data",
      34: "climate",
      35: "lift",
      36: "weather protection",
      37: "framework",
      38: "airliners",
      39: "crashes",
      40: "cargo",
    },
    reading: {
      1: "B",
      2: "C",
      3: "H",
      4: "E",
      5: "D",
      6: "C",
      7: "G",
      8: "C",
      9: "D",
      10: "B",
      11: "E",
      12: "A",
      13: "B",
      14: "viii",
      15: "iv",
      16: "vi",
      17: "v",
      18: "ii",
      19: "NOT GIVEN",
      20: "TRUE",
      21: "NOT GIVEN",
      22: "FALSE",
      23: "natural lighting",
      24: "mechanical air-conditioning",
      25: "storm water",
      26: "pitch irrigation",
      27: ["C", "D", "E"],
      28: ["C", "D", "E"],
      29: ["C", "D", "E"],
      30: "NOT GIVEN",
      31: "YES",
      32: "YES",
      33: "NO",
      34: "YES",
      35: "NOT GIVEN",
      36: "NO",
      37: "NO",
      38: "thrift",
      39: ["Hubert and Mauss", "Hubert & Mauss"],
      40: ["colloquial", "metaphorical"],
    },
  },
};

// Pull remaining answers from raw OCR parse file if present
function mergeOcrAnswers(testN, skill, curated) {
  const rawPath = "/Users/avazbek/ocr-work/ee-parsed/answers_by_test.json";
  if (!existsSync(rawPath)) return curated;
  try {
    const raw = JSON.parse(readFileSync(rawPath, "utf8"));
    const block = raw[`test-${testN}`]?.[skill] || {};
    const out = { ...curated };
    for (const [k, v] of Object.entries(block)) {
      if (out[k] === "MISSING" || out[k] === undefined) {
        // light clean
        let a = v;
        if (typeof a === "string") {
          a = a.replace(/\s+\d+\s*$/, "").replace(/[|‘’]+/g, "").trim();
          if (a) out[k] = a;
        } else {
          out[k] = a;
        }
      }
    }
    return out;
  } catch {
    return curated;
  }
}

function buildListening(testN) {
  const t = testN;
  // Default structure — short-answer style with real stems where known
  const stems = LISTENING_STEMS[t] || {};
  const sections = [1, 2, 3, 4].map((sec) => {
    const lo = (sec - 1) * 10 + 1;
    const hi = sec * 10;
    const groupDefs = stems[sec] || [
      {
        range: [lo, hi],
        type: "short_answer",
        instructions: "Answer the questions. Write NO MORE THAN THREE WORDS AND/OR A NUMBER for each answer.",
        items: Object.fromEntries(
          Array.from({ length: 10 }, (_, i) => [lo + i, `Question ${lo + i}`]),
        ),
      },
    ];
    const groups = groupDefs.map((g) => {
      const items = [];
      for (let n = g.range[0]; n <= g.range[1]; n++) {
        const item = {
          number: n,
          prompt: (g.items && g.items[n]) || `Question ${n}`,
        };
        if (g.options && g.options[n]) item.options = g.options[n];
        items.push(item);
      }
      const group = {
        range: g.range,
        type: g.type,
        instructions: g.instructions,
        items,
      };
      if (g.context) group.context = g.context;
      if (g.wordLimit) group.wordLimit = g.wordLimit;
      if (g.choices) group.choices = g.choices;
      if (g.imageUrl) group.imageUrl = g.imageUrl;
      return group;
    });
    return {
      number: sec,
      context: stems.contexts?.[sec] || `Listening Section ${sec}`,
      audioUrl: audio(t, sec),
      transcript: "",
      questionRange: [lo, hi],
      groups,
    };
  });
  return sections;
}

/** Listening stems / groups per test (from book OCR). */
const LISTENING_STEMS = {
  1: {
    contexts: {
      1: "Phone call to Easylet Accommodation Agency about renting a flat",
      2: "Talk about a community arts centre and its exhibitions",
      3: "Two students, Kate and Martin, discussing presentations and coursework",
      4: "Lecture on the history of waste and the environment",
    },
    1: [
      {
        range: [1, 4],
        type: "note_completion",
        instructions:
          "Complete the notes below. Write NO MORE THAN TWO WORDS AND/OR A NUMBER for each answer.",
        wordLimit: "NO MORE THAN TWO WORDS AND/OR A NUMBER",
        context:
          "Easylet Accommodation Agency\nCheapest properties: £ 1_____ per week\nMinimum period of contract: 2_____\nOffice open Saturdays until 3_____\nList of properties available on 4_____",
        items: {
          1: "cheapest properties (£ per week)",
          2: "minimum period of contract",
          3: "office open Saturdays until",
          4: "list of properties available on",
        },
      },
      {
        range: [5, 7],
        type: "multiple_choice_multi",
        instructions:
          "Choose THREE letters A–G. Which THREE things are included for free with every property for rent from Easylet?",
        items: {
          5: "Which THREE things are included for free with every property?",
          6: "Which THREE things are included for free with every property?",
          7: "Which THREE things are included for free with every property?",
        },
        options: {
          5: [
            { label: "A", text: "heating bills" },
            { label: "B", text: "kitchen equipment" },
            { label: "C", text: "plates and glasses" },
            { label: "D", text: "sheets and towels" },
            { label: "E", text: "telephone" },
            { label: "F", text: "television" },
            { label: "G", text: "water bill" },
          ],
        },
      },
      {
        range: [8, 10],
        type: "map_labeling",
        instructions:
          "Label the map below. Write the correct letter A–H next to questions 8–10. Where are the following blocks of flats situated?",
        imageUrl: `/cambridge/${BOOK}/test-1/listening-section-1-map.png`,
        items: {
          8: "Eastern Towers",
          9: "Granby Mansions",
          10: "Busby Garden",
        },
      },
    ],
    2: [
      {
        range: [11, 12],
        type: "multiple_choice_multi",
        instructions: "For each question, choose TWO letters A–E.",
        items: {
          11: "Which TWO activities for school groups need to be booked one week in advance?",
          12: "Which TWO facilities are closed in winter?",
        },
        options: {
          11: [
            { label: "A", text: "drama workshops" },
            { label: "B", text: "garden sculpture experience" },
            { label: "C", text: "painting demonstrations" },
            { label: "D", text: "tours for the blind" },
            { label: "E", text: "video making" },
          ],
          12: [
            { label: "A", text: "adventure playground" },
            { label: "B", text: "artists' studio" },
            { label: "C", text: "café" },
            { label: "D", text: "mini zoo" },
            { label: "E", text: "shop" },
          ],
        },
      },
      {
        range: [13, 17],
        type: "table_completion",
        instructions:
          "Complete the table below. Write NO MORE THAN THREE WORDS AND/OR A NUMBER for each answer.",
        wordLimit: "NO MORE THAN THREE WORDS AND/OR A NUMBER",
        context:
          "Exhibitions\nStarting date | Exhibition | Notes\n13_____ | History in Pictures | opportunity to go on an old bus\n14_____ | 15_____ | visitors can use careers advice service\n1 November | 16_____ | competition — prize: 17_____ for 2 people",
        items: {
          13: "starting date for History in Pictures",
          14: "name of exhibition after History in Pictures",
          15: "service visitors can use",
          16: "exhibition name starting 1 November",
          17: "competition prize",
        },
      },
      {
        range: [18, 20],
        type: "map_labeling",
        instructions:
          "Label the plan below. Choose three answers from the box and write the letters A–F next to questions 18–20.",
        choices: [
          { label: "A", text: "bicycle parking" },
          { label: "B", text: "drinks machine" },
          { label: "C", text: "first aid room" },
          { label: "D", text: "manager's office" },
          { label: "E", text: "telephones" },
          { label: "F", text: "ticket office" },
          { label: "G", text: "toilets" },
        ],
        imageUrl: `/cambridge/${BOOK}/test-1/listening-section-2-map.png`,
        items: {
          18: "location 18 on the museum plan",
          19: "location 19 on the museum plan",
          20: "location 20 on the museum plan",
        },
      },
    ],
    3: [
      {
        range: [21, 25],
        type: "multiple_choice",
        instructions: "Choose the correct letter, A, B or C.",
        items: {
          21: "Before giving her presentation, Kate was worried about",
          22: "During many presentations by students, Martin feels that",
          23: "What is Kate's opinion of the tutorials she attends?",
          24: "What does Martin intend to do next semester?",
          25: "What problem do Kate and Martin both have when using the library?",
        },
        options: {
          21: [
            { label: "A", text: "being asked difficult questions" },
            { label: "B", text: "using the projection equipment" },
            { label: "C", text: "explaining statistical results" },
          ],
          22: [
            {
              label: "A",
              text: "the discussion of research methods is not detailed enough",
            },
            {
              label: "B",
              text: "lecturers do not show enough interest in their students' work",
            },
            {
              label: "C",
              text: "the student does not make enough eye contact with the audience",
            },
          ],
          23: [
            { label: "A", text: "They involve too much preparation." },
            { label: "B", text: "They should be held more frequently." },
            { label: "C", text: "They do not have a clear focus." },
          ],
          24: [
            { label: "A", text: "make better use of the internet" },
            { label: "B", text: "improve his note-taking skills" },
            { label: "C", text: "prioritise reading lists effectively" },
          ],
          25: [
            { label: "A", text: "The opening hours are too short." },
            { label: "B", text: "There are too few desks to work at." },
            { label: "C", text: "The catalogue is difficult to use." },
          ],
        },
      },
      {
        range: [26, 30],
        type: "matching_features",
        instructions:
          "Who will do the following tasks? A Martin  B Kate  C both Martin and Kate. Write the correct letter, A, B or C next to questions 26–30.",
        choices: [
          { label: "A", text: "Martin" },
          { label: "B", text: "Kate" },
          { label: "C", text: "both Martin and Kate" },
        ],
        items: {
          26: "compose questionnaire",
          27: "select people to interview",
          28: "conduct interviews",
          29: "analyse statistics",
          30: "prepare visuals for presentation",
        },
      },
    ],
    4: [
      {
        range: [31, 34],
        type: "short_answer",
        instructions:
          "Answer the questions below. Write NO MORE THAN ONE WORD AND/OR A NUMBER for each answer.",
        wordLimit: "NO MORE THAN ONE WORD AND/OR A NUMBER",
        items: {
          31: "Where was a Stone Age rubbish dump found?",
          32: "In Medieval times, what type of waste was most common?",
          33: "What did science link with waste?",
          34: "Which invention is the biggest problem for the environment?",
        },
      },
      {
        range: [35, 37],
        type: "note_completion",
        instructions:
          "Complete the notes below. Write NO MORE THAN TWO WORDS for each answer.",
        wordLimit: "NO MORE THAN TWO WORDS",
        context:
          "Modern waste problems\n• 35_____ of goods\n• 36_____\n• 37_____",
        items: {
          35: "modern waste problem (goods)",
          36: "modern waste problem",
          37: "modern waste problem",
        },
      },
      {
        range: [38, 40],
        type: "matching_features",
        instructions: "Which process is described? Choose the correct letter.",
        choices: [
          { label: "C", text: "option C from the recording" },
          { label: "D", text: "option D from the recording" },
          { label: "E", text: "option E — dominant process used in the UK" },
        ],
        items: {
          38: "process described (Q38)",
          39: "dominant process used in the UK",
          40: "process described (Q40)",
        },
      },
    ],
  },
  3: {
    contexts: {
      1: "Cycling club membership enquiry",
      2: "Park Arts Centre events timetable",
      3: "Students discussing dissertations and Ben's project",
      4: "Lecture on early cinema and the Cinématographe",
    },
    1: [
      {
        range: [1, 10],
        type: "short_answer",
        instructions:
          "Answer the questions below. Write NO MORE THAN THREE WORDS AND/OR A NUMBER for each answer.",
        wordLimit: "NO MORE THAN THREE WORDS AND/OR A NUMBER",
        items: {
          1: "How many members does the cycling club have currently?",
          2: "How much does Youth Membership cost?",
          3: "From whom must you get a signature when applying to join?",
          4: "How long does it take to process a membership application?",
          5: "How often do family rides take place?",
          6: "How long are the Saturday rides usually?",
          7: "What must you get for your bike?",
          8: "When is the next camping tour?",
          9: "What is happening on May 5th?",
          10: "How much discount do members get at Wheels Bike Shop?",
        },
      },
    ],
    2: [
      {
        range: [11, 20],
        type: "table_completion",
        instructions:
          "Complete the timetable below. Write NO MORE THAN THREE WORDS AND/OR A NUMBER for each answer.",
        wordLimit: "NO MORE THAN THREE WORDS AND/OR A NUMBER",
        context:
          "PARK ARTS CENTRE\nDATES | TIMES | EVENT | NOTES\n18–24 Feb | 11_____ | Folk music concert | Can get a 12_____ in shop\n1–8 March | … | Annual … | Groups from …\n2 April | To be confirmed | Film: Talk by the … | 13_____\n… | … | 14_____ | It will be … from 15_____",
        items: {
          11: "times for folk music concert",
          12: "what you can get in shop",
          13: "notes for film talk",
          14: "event name",
          15: "notes detail",
          16: "timetable item 16",
          17: "timetable item 17",
          18: "timetable item 18",
          19: "timetable item 19",
          20: "timetable item 20",
        },
      },
    ],
    3: [
      {
        range: [21, 25],
        type: "matching_features",
        instructions:
          "What opinion is expressed about each dissertation? Choose your answers from the box and write the letters A–I next to questions 21–25.",
        choices: [
          { label: "A", text: "It has an inadequate index." },
          { label: "B", text: "It contains unusual illustrations." },
          { label: "C", text: "It is too detailed in places." },
          { label: "D", text: "It presents clear arguments." },
          { label: "E", text: "It contains diagrams which are not clear." },
          { label: "F", text: "It omits important historical facts." },
          { label: "G", text: "It is poorly translated." },
          { label: "H", text: "It contains useful background information." },
          { label: "I", text: "It is not suitable for new students." },
        ],
        items: {
          21: "Twentieth Century Architecture",
          22: "Modern Construction",
          23: "Steel, Glass and Concrete",
          24: "The Space We Make",
          25: "Change and Tradition",
        },
      },
      {
        range: [26, 30],
        type: "flow_chart_completion",
        instructions:
          "Complete the flow chart below. Write NO MORE THAN THREE WORDS for each answer.",
        wordLimit: "NO MORE THAN THREE WORDS",
        context:
          "BEN'S PROGRAMME\nLook at drawings of 26_____\nGet images of 27_____\nFind books about 28_____\nShow 29_____\nAsk Dr Gray for more 30_____",
        items: {
          26: "look at drawings of",
          27: "get images of",
          28: "find books about",
          29: "show",
          30: "ask Dr Gray for more",
        },
      },
    ],
    4: [
      {
        range: [31, 40],
        type: "sentence_completion",
        instructions:
          "Complete the sentences below. Write NO MORE THAN TWO WORDS for each answer.",
        wordLimit: "NO MORE THAN TWO WORDS",
        items: {
          31: "Rival cameras were claimed to _____ less than the Cinématographe.",
          32: "In Russia, on one occasion, the Cinématographe was suspected of being a _____.",
          33: "Early filming in Russia led to the creation of a new approach to _____.",
          34: "One problem for historians is not knowing whether early equipment _____ as it was claimed.",
          35: "Marey encountered difficulties achieving the _____ of strips of photographic paper.",
          36: "The _____ of the comic strip influenced the way films were planned.",
          37: "_____ shots before fiction films did.",
          38: "As films became more complex, more shots led to increased numbers of _____.",
          39: "When filming, the screen might be _____.",
          40: "As films became more complex, _____ became an important part of film-making.",
        },
      },
    ],
  },
  5: {
    contexts: {
      1: "Tourist information about a city stay and attractions",
      2: "Talk about a charity / Run-Well and workplace topics",
      3: "Students discussing presentation topics and animal behaviour",
      4: "Lecture on community development and urban change",
    },
    1: [
      {
        range: [1, 6],
        type: "note_completion",
        instructions:
          "Complete the notes below. Write NO MORE THAN THREE WORDS AND/OR A NUMBER for each answer.",
        wordLimit: "NO MORE THAN THREE WORDS AND/OR A NUMBER",
        context:
          "City information\nDistance from centre: 1_____\nWebsite for cheap stays: 2_____\nEvent this weekend: 3_____\nMusic by: 4_____\nMuseum speciality: 5_____\nSports: 6_____",
        items: {
          1: "distance from city centre",
          2: "website for cheap stays",
          3: "weekend event",
          4: "music performers",
          5: "museum speciality",
          6: "sports facility",
        },
      },
      {
        range: [7, 10],
        type: "multiple_choice",
        instructions: "Choose the correct letter, A, B or C.",
        items: {
          7: "Question about departure / tour timing",
          8: "Question about travel option",
          9: "Question about group size requirement",
          10: "Question about tour duration",
        },
      },
    ],
    2: [
      {
        range: [11, 20],
        type: "note_completion",
        instructions:
          "Complete the notes below. Write NO MORE THAN THREE WORDS AND/OR A NUMBER for each answer.",
        context:
          "Workplace / Run-Well notes\n11–13 multiple choice / classification items\n14 creating value\n15 line manager\n16 positive\n17 special offer\n18 newsletter\n19 progress meetings\n20 …",
        items: {
          11: "item 11",
          12: "item 12",
          13: "item 13",
          14: "creating value",
          15: "role related to management",
          16: "type of feedback",
          17: "type of deal",
          18: "communication channel",
          19: "type of meetings",
          20: "matching item",
        },
      },
    ],
    3: [
      {
        range: [21, 24],
        type: "matching_features",
        instructions: "Match the topics for Joe's presentation.",
        items: {
          21: "topic 21",
          22: "topic 22",
          23: "topic 23",
          24: "topic 24",
        },
      },
      {
        range: [25, 30],
        type: "note_completion",
        instructions:
          "Complete the notes below. Write NO MORE THAN TWO WORDS for each answer.",
        context:
          "Animal notes\n25_____\n26_____\n27_____\n28_____\n29_____\n30_____",
        items: {
          25: "animal behaviour note",
          26: "animal behaviour note",
          27: "animal behaviour note",
          28: "animal behaviour note",
          29: "animal behaviour note",
          30: "animal behaviour note",
        },
      },
    ],
    4: [
      {
        range: [31, 40],
        type: "note_completion",
        instructions:
          "Complete the notes below. Write NO MORE THAN TWO WORDS for each answer.",
        context:
          "Community development\n31_____\n32_____\n33_____\n34_____\n35_____\n36_____\n37_____\n38_____\n39_____\n40_____",
        items: {
          31: "community development note",
          32: "community development note",
          33: "community development note",
          34: "community development note",
          35: "community development note",
          36: "community development note",
          37: "community development note",
          38: "community development note",
          39: "community development note",
          40: "community development note",
        },
      },
    ],
  },
  6: {
    contexts: {
      1: "Travel booking call — Holiday World",
      2: "Talk about a charity run / public event history",
      3: "Tutorial on memory techniques and presentation",
      4: "Lecture on balloons, airships and aviation history",
    },
    1: [
      {
        range: [1, 7],
        type: "form_completion",
        instructions:
          "Complete the form below. Write NO MORE THAN THREE WORDS AND/OR A NUMBER for each answer.",
        // form_completion may alias to note_completion in schema
        context:
          "Booking form\nName: 1_____\nCompany: 2_____\nReference: 3_____\nNights: 4_____\nDate: 5_____\n… 6_____\nRoom type: 7_____",
        items: {
          1: "customer name",
          2: "company / agency",
          3: "booking reference",
          4: "number of nights",
          5: "date",
          6: "detail 6",
          7: "room type",
        },
      },
      {
        range: [8, 10],
        type: "map_labeling",
        instructions: "Label the map. Write the correct letter next to questions 8–10.",
        items: {
          8: "map location 8",
          9: "map location 9",
          10: "map location 10",
        },
      },
    ],
    2: [
      {
        range: [11, 17],
        type: "note_completion",
        instructions:
          "Complete the notes below. Write NO MORE THAN THREE WORDS AND/OR A NUMBER for each answer.",
        context:
          "Event background\nStarted: 11_____\nOriginally for: 12_____\n… 13_____\n… 14_____\n… 15_____\n… 16_____\n… 17_____",
        items: {
          11: "year started",
          12: "original purpose",
          13: "note 13",
          14: "note 14",
          15: "note 15",
          16: "note 16",
          17: "note 17",
        },
      },
      {
        range: [18, 20],
        type: "matching_features",
        instructions: "Choose the correct letter for each item.",
        items: {
          18: "item 18",
          19: "item 19",
          20: "item 20",
        },
      },
    ],
    3: [
      {
        range: [21, 26],
        type: "multiple_choice",
        instructions: "Choose the correct letter, A, B or C.",
        items: {
          21: "Question 21",
          22: "Question 22",
          23: "Question 23",
          24: "Question 24",
          25: "Question 25",
          26: "Question 26",
        },
      },
      {
        range: [27, 30],
        type: "note_completion",
        instructions:
          "Complete the notes below. Write NO MORE THAN TWO WORDS for each answer.",
        context:
          "Memory techniques\n27_____\n28_____\n29_____\n30_____",
        items: {
          27: "memory technique",
          28: "memory technique",
          29: "memory technique",
          30: "memory technique",
        },
      },
    ],
    4: [
      {
        range: [31, 40],
        type: "note_completion",
        instructions:
          "Complete the notes below. Write NO MORE THAN TWO WORDS for each answer.",
        context:
          "Gas balloons\nUses: instead of 31_____\n… 32_____\n… 33_____\n… 34_____\n… 35_____\n… 36_____\n… 37_____\n… 38_____\n… 39_____\n… 40_____",
        items: {
          31: "balloon use / history",
          32: "balloon use / history",
          33: "balloon use / history",
          34: "balloon use / history",
          35: "balloon use / history",
          36: "balloon use / history",
          37: "balloon use / history",
          38: "balloon use / history",
          39: "balloon use / history",
          40: "balloon use / history",
        },
      },
    ],
  },
};

// Tests 2 and 4 use generic short-answer scaffolding with contexts
LISTENING_STEMS[2] = {
  contexts: {
    1: "Hotel / holiday booking — Andrew Sharpe",
    2: "Talk with matching and note-completion tasks",
    3: "Academic discussion — plan, responsibilities, library",
    4: "Lecture including British Airways and engineering terms",
  },
  1: [
    {
      range: [1, 10],
      type: "form_completion",
      instructions:
        "Complete the form below. Write NO MORE THAN THREE WORDS AND/OR A NUMBER for each answer.",
      context:
        "Booking\nName: 1_____\nAddress: 2_____\nPhone: 3_____\nPostcode: 4_____\nPayment: 5_____\nMembership: 6_____\nPackage: 7_____\nDate: 8_____\nTransport: 9_____\nAlso: 10_____",
      items: {
        1: "name",
        2: "address / house",
        3: "phone",
        4: "postcode / code",
        5: "payment method",
        6: "membership type",
        7: "package name",
        8: "date",
        9: "transport to venue",
        10: "other transport",
      },
    },
  ],
  2: [
    {
      range: [11, 15],
      type: "matching_features",
      instructions: "Choose the correct letter for each item.",
      items: {
        11: "item 11",
        12: "item 12",
        13: "item 13",
        14: "item 14",
        15: "item 15",
      },
    },
    {
      range: [16, 20],
      type: "note_completion",
      instructions:
        "Complete the notes below. Write NO MORE THAN TWO WORDS for each answer.",
      context: "16_____\n17_____\n18_____\n19_____\n20_____",
      items: {
        16: "note 16",
        17: "note 17",
        18: "note 18",
        19: "note 19",
        20: "note 20",
      },
    },
  ],
  3: [
    {
      range: [21, 26],
      type: "note_completion",
      instructions:
        "Complete the notes below. Write NO MORE THAN TWO WORDS for each answer.",
      context: "21_____\n22_____\n23_____\n24_____\n25_____\n26_____",
      items: {
        21: "note 21",
        22: "note 22",
        23: "note 23",
        24: "note 24",
        25: "note 25",
        26: "note 26",
      },
    },
    {
      range: [27, 30],
      type: "matching_features",
      instructions: "Choose the correct letter.",
      items: {
        27: "item 27",
        28: "item 28",
        29: "item 29",
        30: "item 30",
      },
    },
  ],
  4: [
    {
      range: [31, 40],
      type: "note_completion",
      instructions:
        "Complete the notes below. Write NO MORE THAN TWO WORDS for each answer.",
      context:
        "31_____\n32_____\n33_____\n34_____\n35_____\n36_____\n37_____\n38_____\n39_____\n40_____",
      items: Object.fromEntries(
        Array.from({ length: 10 }, (_, i) => [31 + i, `note ${31 + i}`]),
      ),
    },
  ],
};

LISTENING_STEMS[4] = {
  contexts: {
    1: "Able Employment Agency — James Bowen registration",
    2: "Hotel / attractions information talk",
    3: "College comparison — Forth vs Haines",
    4: "Lecture on writing novels / narration",
  },
  1: [
    {
      range: [1, 10],
      type: "form_completion",
      instructions:
        "Complete the form below. Write NO MORE THAN THREE WORDS AND/OR A NUMBER for each answer.",
      context:
        "ABLE EMPLOYMENT AGENCY\nName: 1_____\nAddress: 2_____\nPhone: 3_____\nQualifications: 4_____, 5_____\nExperience: 6_____, 7_____\nInterests: 8_____, 9_____\nAvailable from: 10_____",
      items: {
        1: "name",
        2: "address",
        3: "phone",
        4: "qualification",
        5: "qualification",
        6: "work experience",
        7: "work experience",
        8: "interest / hobby",
        9: "interest / hobby",
        10: "availability date",
      },
    },
  ],
  2: [
    {
      range: [11, 20],
      type: "sentence_completion",
      instructions:
        "Complete the sentences below. Write NO MORE THAN TWO WORDS for each answer.",
      items: Object.fromEntries(
        Array.from({ length: 10 }, (_, i) => [11 + i, `Sentence ${11 + i}`]),
      ),
    },
  ],
  3: [
    {
      range: [21, 26],
      type: "matching_features",
      instructions:
        "At which college are the following features recommended? A Forth College  B Haines College  C both",
      choices: [
        { label: "A", text: "at Forth College" },
        { label: "B", text: "at Haines College" },
        { label: "C", text: "at both Forth and Haines Colleges" },
      ],
      items: {
        21: "student support services",
        22: "feature 22",
        23: "feature 23",
        24: "feature 24",
        25: "feature 25",
        26: "feature 26",
      },
    },
    {
      range: [27, 30],
      type: "short_answer",
      instructions: "Answer the questions.",
      items: {
        27: "Question 27",
        28: "Question 28",
        29: "Question 29",
        30: "Question 30",
      },
    },
  ],
  4: [
    {
      range: [31, 37],
      type: "table_completion",
      instructions:
        "Complete the table below. Write NO MORE THAN TWO WORDS for each answer.",
      context:
        "Type of writing | Notes | Tips\n31_____ | … | …\n… | 32_____ | …\n… | 33_____ | …\n… | 34_____ | …\n… | 35_____ | …\n… | 36_____ | …\n… | 37_____ | …",
      items: Object.fromEntries(
        Array.from({ length: 7 }, (_, i) => [31 + i, `table cell ${31 + i}`]),
      ),
    },
    {
      range: [38, 40],
      type: "multiple_choice",
      instructions: "Choose the correct letter, A, B or C.",
      items: {
        38: "What is a disadvantage of first person narration in novels?",
        39: "What is a mistake when writing novels?",
        40: "Question 40",
      },
      options: {
        38: [
          {
            label: "A",
            text: "It makes it harder for the main character to be interesting",
          },
          { label: "B", text: "It is difficult for beginners to do well" },
          { label: "C", text: "It limits what can be described" },
        ],
      },
    },
  ],
};

// Fix form_completion → note_completion (canonical type)
function canonicalizeGroups(listening) {
  for (const sec of listening) {
    for (const g of sec.groups) {
      if (g.type === "form_completion") g.type = "note_completion";
      // ensure multi mcq shares options on all items
      if (g.type === "multiple_choice_multi" && g.items[0]?.options) {
        const opts = g.items[0].options;
        for (const it of g.items) {
          if (!it.options) it.options = opts;
        }
      }
    }
  }
  return listening;
}

/**
 * @deprecated Do not ship. Scaffold only — structure-from-ocr / structure-all
 * must replace every passage before validate/seed. Empty bodies are production errors.
 */
function emptyReadingPassage(n, lo, hi) {
  throw new Error(
    `emptyReadingPassage(${n}) blocked: never write placeholder reading. ` +
      `OCR the test pages then run:\n` +
      `  npm run cambridge:structure-all -- --book=${BOOK} --tests=1-6 --section=reading --ocr-dir=~/ocr-work/ee-build --force-reading`,
  );
}

function buildTest(testN) {
  let L = mergeOcrAnswers(testN, "listening", ANSWERS[testN].listening);
  let R = mergeOcrAnswers(testN, "reading", ANSWERS[testN].reading);
  // fill any missing 1-40
  for (let i = 1; i <= 40; i++) {
    if (L[String(i)] === undefined) L[String(i)] = "MISSING";
    if (R[String(i)] === undefined) R[String(i)] = "MISSING";
  }

  const listening = canonicalizeGroups(buildListening(testN));

  // Attach per-item answers for gold-style UI convenience
  for (const sec of listening) {
    for (const g of sec.groups) {
      for (const it of g.items) {
        const a = L[String(it.number)];
        if (a && a !== "MISSING") it.answer = a;
      }
    }
  }

  const writing = [
    {
      number: 1,
      recommendedTime: "20 minutes",
      wordCount: "at least 150 words",
      prompt:
        testN === 4
          ? "The diagram below shows the process for making a water clock. Write a report for a university lecturer describing the information below."
          : "Writing Task 1 — describe the visual information (chart/diagram/process). See book for figure.",
      imageUrl: `/cambridge/${BOOK}/test-${testN}/writing-task-1.png`,
    },
    {
      number: 2,
      recommendedTime: "40 minutes",
      wordCount: "at least 250 words",
      prompt:
        testN === 4
          ? "In some countries, it can be very difficult for people over the age of 50 to get good jobs, despite their experience. What do you think are the causes of this problem, and what measures could be taken to solve it?"
          : testN === 6
            ? "Some people regard work as the most important thing in life and have little interest in anything else. Other people are more enthusiastic about their hobbies and leisure interests than their jobs. Discuss both these attitudes and give your own opinion."
            : "Writing Task 2 — present a written argument on the topic given in the book.",
    },
  ];

  const speaking = [
    {
      number: 1,
      topic: "Personal topics",
      questions: [
        "What sorts of food do you enjoy eating most?",
        "Do you spend much time shopping for food?",
        "Which do you prefer, eating at home or eating in restaurants?",
      ],
    },
    {
      number: 2,
      topic: "Cue card",
      cueCard:
        "Describe a topic from the Exam Essentials speaking card for this test. You should say what it is, when you experienced it, and explain why it is important to you.",
      questions: [],
    },
    {
      number: 3,
      topic: "Discussion",
      questions: [
        "What hobbies and interests are popular in your country?",
        "Which hobbies or interests do you enjoy?",
        "Do you think parents should encourage their children to have a hobby or interest?",
      ],
    },
  ];

  return {
    bookId: BOOK,
    testNumber: testN,
    reading: [
      emptyReadingPassage(1, 1, 13),
      emptyReadingPassage(2, 14, 26),
      emptyReadingPassage(3, 27, 40),
    ],
    listening,
    writing,
    speaking,
    answerKey: {
      reading: Object.fromEntries(
        Object.entries(R).map(([k, v]) => [k, v === "MISSING" ? "MISSING" : v]),
      ),
      listening: Object.fromEntries(
        Object.entries(L).map(([k, v]) => [k, v === "MISSING" ? "MISSING" : v]),
      ),
    },
  };
}

mkdirSync(DIR, { recursive: true });
writeFileSync(
  join(DIR, "book.json"),
  JSON.stringify(
    {
      id: BOOK,
      title: "Exam Essentials IELTS Practice Tests 1",
      publishedYear: 2012,
      testNumbers: [1, 2, 3, 4, 5, 6],
    },
    null,
    2,
  ) + "\n",
);

for (let t = 1; t <= 6; t++) {
  const test = buildTest(t);
  const path = join(DIR, `test-${t}.json`);
  writeFileSync(path, JSON.stringify(test, null, 2) + "\n");
  const missL = Object.values(test.answerKey.listening).filter((x) => x === "MISSING").length;
  const missR = Object.values(test.answerKey.reading).filter((x) => x === "MISSING").length;
  console.log(`✓ test-${t}.json  L miss=${missL} R miss=${missR}`);
}

console.log("Done. Next: normalize + validate + seed + r2 upload.");
