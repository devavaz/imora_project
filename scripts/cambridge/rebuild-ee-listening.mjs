#!/usr/bin/env node
/**
 * Rebuild Exam Essentials 1 listening groups for all tests.
 * Fixes bare-blank contexts and stub prompts that render as empty UI.
 * Preserves reading/writing/speaking/answerKey; only replaces listening (+ attaches item answers).
 */
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "../..");
const BOOK = "gold-exam-essentials-1";
const DIR = path.join(ROOT, "src/data/cambridge/books", BOOK);

const audio = (t, s) => `/cambridge/${BOOK}/test-${t}/listening-section-${s}.mp3`;

function opt(labels) {
  return labels.map(([label, text]) => ({ label, text }));
}

function itemsFrom(map, optionsByNum = null, sharedOptions = null) {
  return Object.entries(map).map(([n, prompt]) => {
    const item = { number: Number(n), prompt };
    if (optionsByNum?.[n]) item.options = optionsByNum[n];
    else if (sharedOptions) item.options = sharedOptions;
    return item;
  });
}

function group({
  range,
  type,
  instructions,
  wordLimit,
  context,
  choices,
  imageUrl,
  itemPrompts,
  optionsByNum,
  sharedOptions,
}) {
  const items = [];
  for (let n = range[0]; n <= range[1]; n++) {
    const item = {
      number: n,
      prompt: itemPrompts[n] ?? itemPrompts[String(n)] ?? `Question ${n}`,
    };
    if (optionsByNum?.[n] || optionsByNum?.[String(n)]) {
      item.options = optionsByNum[n] || optionsByNum[String(n)];
    } else if (sharedOptions) {
      item.options = sharedOptions;
    }
    items.push(item);
  }
  const g = { range, type, instructions, items };
  if (wordLimit) g.wordLimit = wordLimit;
  if (context) g.context = context;
  if (choices) g.choices = choices;
  if (imageUrl) g.imageUrl = imageUrl;
  return g;
}

function section(number, context, t, groups) {
  const lo = (number - 1) * 10 + 1;
  return {
    number,
    context,
    audioUrl: audio(t, number),
    transcript: "",
    questionRange: [lo, number * 10],
    groups,
  };
}

/** @returns {Record<number, object[]>} */
function listeningFor(t) {
  const builders = { 1: buildT1, 2: buildT2, 3: buildT3, 4: buildT4, 5: buildT5, 6: buildT6 };
  return builders[t](t);
}

function buildT1(t) {
  const freeOpts = opt([
    ["A", "heating bills"],
    ["B", "kitchen equipment"],
    ["C", "plates and glasses"],
    ["D", "sheets and towels"],
    ["E", "telephone"],
    ["F", "television"],
    ["G", "water bill"],
  ]);
  return [
    section(1, "Phone call to Easylet Accommodation Agency about renting a flat", t, [
      group({
        range: [1, 4],
        type: "note_completion",
        instructions:
          "Complete the notes below. Write NO MORE THAN TWO WORDS AND/OR A NUMBER for each answer.",
        wordLimit: "NO MORE THAN TWO WORDS AND/OR A NUMBER",
        context:
          "Easylet Accommodation Agency\n\nCheapest properties: £ 1_____ per week\nMinimum period of contract: 2_____\nOffice open Saturdays until 3_____\nList of properties available on 4_____",
        itemPrompts: {
          1: "cheapest properties (£ per week)",
          2: "minimum period of contract",
          3: "office open Saturdays until",
          4: "list of properties available on",
        },
      }),
      group({
        range: [5, 7],
        type: "multiple_choice_multi",
        instructions:
          "Choose THREE letters A–G. Which THREE things are included for free with every property for rent from Easylet?",
        sharedOptions: freeOpts,
        itemPrompts: {
          5: "Which THREE things are included for free with every property for rent from Easylet?",
          6: "Which THREE things are included for free with every property for rent from Easylet?",
          7: "Which THREE things are included for free with every property for rent from Easylet?",
        },
      }),
      group({
        range: [8, 10],
        type: "map_labeling",
        instructions:
          "Label the map below. Write the correct letter A–H next to questions 8–10. Where are the following blocks of flats situated?",
        imageUrl: `/cambridge/${BOOK}/test-1/listening-section-1-map.png`,
        choices: opt([
          ["A", "location A"],
          ["B", "location B"],
          ["C", "location C"],
          ["D", "location D"],
          ["E", "location E"],
          ["F", "location F"],
          ["G", "location G"],
          ["H", "location H"],
        ]),
        itemPrompts: {
          8: "Eastern Towers",
          9: "Granby Mansions",
          10: "Busby Garden",
        },
      }),
    ]),
    section(2, "Talk about Hollylands Museum & Education Centre", t, [
      group({
        range: [11, 12],
        type: "multiple_choice_multi",
        instructions: "For each question, choose TWO letters A–E.",
        optionsByNum: {
          11: opt([
            ["A", "drama workshops"],
            ["B", "garden sculpture experience"],
            ["C", "painting demonstrations"],
            ["D", "tours for the blind"],
            ["E", "video making"],
          ]),
          12: opt([
            ["A", "adventure playground"],
            ["B", "artists' studio"],
            ["C", "café"],
            ["D", "mini zoo"],
            ["E", "shop"],
          ]),
        },
        itemPrompts: {
          11: "Which TWO activities for school groups need to be booked one week in advance?",
          12: "Which TWO facilities are closed in winter?",
        },
      }),
      group({
        range: [13, 17],
        type: "table_completion",
        instructions:
          "Complete the table below. Write NO MORE THAN THREE WORDS AND/OR A NUMBER for each answer.",
        wordLimit: "NO MORE THAN THREE WORDS AND/OR A NUMBER",
        context:
          "HOLLYLANDS MUSEUM & EDUCATION CENTRE\n\nStarting date | Exhibition | Points to remember\n13_____ | History in Pictures | opportunity to go on an old bus\n19 September | 14_____ | visitors can use 15_____ service\n1 November | 16_____ | competition — prize: 17_____ for 2 people",
        itemPrompts: {
          13: "starting date for History in Pictures",
          14: "exhibition starting 19 September",
          15: "service visitors can use",
          16: "exhibition starting 1 November",
          17: "competition prize",
        },
      }),
      group({
        range: [18, 20],
        type: "map_labeling",
        instructions:
          "Label the plan below. Choose three answers from the box and write the letters A–G next to questions 18–20.",
        imageUrl: `/cambridge/${BOOK}/test-1/listening-section-2-map.png`,
        choices: opt([
          ["A", "bicycle parking"],
          ["B", "drinks machine"],
          ["C", "first aid room"],
          ["D", "manager's office"],
          ["E", "telephones"],
          ["F", "ticket office"],
          ["G", "toilets"],
        ]),
        itemPrompts: {
          18: "facility marked 18 on the museum plan",
          19: "facility marked 19 on the museum plan",
          20: "facility marked 20 on the museum plan",
        },
      }),
    ]),
    section(3, "Two students, Kate and Martin, discussing presentations and coursework", t, [
      group({
        range: [21, 25],
        type: "multiple_choice",
        instructions: "Choose the correct letter, A, B or C.",
        optionsByNum: {
          21: opt([
            ["A", "being asked difficult questions"],
            ["B", "using the projection equipment"],
            ["C", "explaining statistical results"],
          ]),
          22: opt([
            ["A", "the discussion of research methods is not detailed enough"],
            ["B", "lecturers do not show enough interest in their students' work"],
            ["C", "the student does not make enough eye contact with the audience"],
          ]),
          23: opt([
            ["A", "They involve too much preparation."],
            ["B", "They should be held more frequently."],
            ["C", "They do not have a clear focus."],
          ]),
          24: opt([
            ["A", "make better use of the internet"],
            ["B", "improve his note-taking skills"],
            ["C", "prioritise reading lists effectively"],
          ]),
          25: opt([
            ["A", "The opening hours are too short."],
            ["B", "There are too few desks to work at."],
            ["C", "The catalogue is difficult to use."],
          ]),
        },
        itemPrompts: {
          21: "Before giving her presentation, Kate was worried about",
          22: "During many presentations by students, Martin feels that",
          23: "What is Kate's opinion of the tutorials she attends?",
          24: "What does Martin intend to do next semester?",
          25: "What problem do Kate and Martin both have when using the library?",
        },
      }),
      group({
        range: [26, 30],
        type: "matching_features",
        instructions:
          "Who will do the following tasks?\nA Martin\nB Kate\nC both Martin and Kate\nWrite the correct letter, A, B or C next to questions 26–30.",
        choices: opt([
          ["A", "Martin"],
          ["B", "Kate"],
          ["C", "both Martin and Kate"],
        ]),
        itemPrompts: {
          26: "compose questionnaire",
          27: "select people to interview",
          28: "conduct interviews",
          29: "analyse statistics",
          30: "prepare visuals for presentation",
        },
      }),
    ]),
    section(4, "Lecture on the history of waste and the environment", t, [
      group({
        range: [31, 34],
        type: "short_answer",
        instructions:
          "Answer the questions below. Write NO MORE THAN ONE WORD AND/OR A NUMBER for each answer.",
        wordLimit: "NO MORE THAN ONE WORD AND/OR A NUMBER",
        itemPrompts: {
          31: "Where was a Stone Age rubbish dump found?",
          32: "In Medieval times, what type of waste was most common?",
          33: "What did science link with waste?",
          34: "Which invention is the biggest problem for the environment?",
        },
      }),
      group({
        range: [35, 37],
        type: "note_completion",
        instructions:
          "Complete the notes below. Write NO MORE THAN TWO WORDS for each answer.",
        wordLimit: "NO MORE THAN TWO WORDS",
        context:
          "Problems with modern waste\n• 35_____ of goods\n• 36_____\n• 37_____",
        itemPrompts: {
          35: "problem related to goods",
          36: "second modern waste problem",
          37: "third modern waste problem",
        },
      }),
      group({
        range: [38, 40],
        type: "matching_features",
        instructions:
          "Which process is described in each case? Choose your answers from the box and write the correct letter next to questions 38–40.",
        choices: opt([
          ["A", "process A"],
          ["B", "process B"],
          ["C", "process C"],
          ["D", "process D"],
          ["E", "process E — dominant process used in the UK"],
          ["F", "process F"],
        ]),
        itemPrompts: {
          38: "process described for question 38",
          39: "dominant process used in the UK",
          40: "process described for question 40",
        },
      }),
    ]),
  ];
}

function buildT2(t) {
  const jobChoices = opt([
    ["A", "driving licence"],
    ["B", "flexible working week"],
    ["C", "free meals"],
    ["D", "heavy lifting"],
    ["E", "late shifts"],
    ["F", "training certificate"],
    ["G", "travel allowance"],
    ["H", "website maintenance"],
  ]);
  const fieldChoices = opt([
    ["A", "Compare photographs at newspaper offices"],
    ["B", "Interview a local historian"],
    ["C", "Listen to tapes in the City Library"],
    ["D", "Study records of shop ownership"],
    ["E", "Take photographs of the castle area"],
    ["F", "Talk to the archivist at the City Library"],
    ["G", "Tour city centre using copies of old maps"],
    ["H", "Visit an exhibition at the University Library"],
  ]);
  return [
    section(1, "Complaint / holiday booking form — Andrew Sharpe", t, [
      group({
        range: [1, 10],
        type: "note_completion",
        instructions:
          "Complete the form below. Write NO MORE THAN TWO WORDS AND/OR A NUMBER for each answer.",
        wordLimit: "NO MORE THAN TWO WORDS AND/OR A NUMBER",
        context:
          "COMPLAINT RECORD\n\nHoliday booked in name of: 1_____\nAddress: Flat 4, 2_____\nDaytime telephone number: 3_____\nBooking reference: 4_____\nSpecial offer? Yes, from 5_____\nInsurance? Yes, had 6_____\nType of holiday booked: 7_____\nDate holiday commenced: 8_____\nDetails of complaint:\n• 9_____\n• 10_____",
        itemPrompts: {
          1: "name of person who booked the holiday",
          2: "address (after Flat 4)",
          3: "daytime telephone number",
          4: "booking reference",
          5: "special offer from",
          6: "type of insurance",
          7: "type of holiday booked",
          8: "date holiday commenced",
          9: "first detail of complaint",
          10: "second detail of complaint",
        },
      }),
    ]),
    section(2, "Hotel jobs talk — reception, catering and recruitment", t, [
      group({
        range: [11, 15],
        type: "matching_features",
        instructions:
          "Complete the table below. Choose your answers from the box and write the appropriate letters A–H next to questions 11–15.",
        choices: jobChoices,
        context:
          "JOB | EMPLOYER | NOTES\nReception Assistant | Park Hotel | 11_____\n• foreign languages\nGeneral Assistant | Avenue Hotel | 12_____\n• low pay\n• 13_____\nCatering Assistant | Hotel 56 | free uniform\n• 14_____\n• 15_____\n• outside city",
        itemPrompts: {
          11: "Reception Assistant — Park Hotel (note)",
          12: "General Assistant — Avenue Hotel (note)",
          13: "General Assistant — further note",
          14: "Catering Assistant — note",
          15: "Catering Assistant — further note",
        },
      }),
      group({
        range: [16, 20],
        type: "flow_chart_completion",
        instructions:
          "Complete the flow chart below. Write NO MORE THAN TWO WORDS for each answer.",
        wordLimit: "NO MORE THAN TWO WORDS",
        context:
          "RECRUITMENT PROCESS\n\nStep 1\nComplete a 16_____ form\n\nStep 2\nDo a 17_____ questionnaire\n\nStep 3\nIf accepted, go on a 18_____ course\n— includes 19_____ activities\n\nStep 4\nWill be sent a 20_____ about the hotel",
        itemPrompts: {
          16: "Step 1 — complete a _____ form",
          17: "Step 2 — do a _____ questionnaire",
          18: "Step 3 — go on a _____ course",
          19: "course includes _____ activities",
          20: "Step 4 — sent a _____ about the hotel",
        },
      }),
    ]),
    section(3, "Students discussing a project with Dr Wilson", t, [
      group({
        range: [21, 26],
        type: "sentence_completion",
        instructions:
          "Complete the sentences below. Write NO MORE THAN THREE WORDS for each answer.",
        wordLimit: "NO MORE THAN THREE WORDS",
        context:
          "21 David feels that progress on the project has been slow because other members of the group are not 21_____\n22 Jane thinks that 22_____ were not clearly established\n23 Dr Wilson suggests that the group use the 23_____ available from the Resource Centre\n24 David doubts that the research will include an adequate 24_____\n25 According to Dr Wilson, the 25_____ is now the most important thing to focus on\n26 Jane believes the group could make more use of some 26_____",
        itemPrompts: {
          21: "other members of the group are not _____",
          22: "Jane thinks that _____ were not clearly established",
          23: "use the _____ available from the Resource Centre",
          24: "research will not include an adequate _____",
          25: "the _____ is now the most important thing to focus on",
          26: "make more use of some _____",
        },
      }),
      group({
        range: [27, 30],
        type: "matching_features",
        instructions:
          "Complete the timetable below. Choose your answers from the box and write the letters A–H next to questions 27–30.",
        choices: fieldChoices,
        context:
          "FIELD TRIP TO CAMBRIDGE\n\nMon | am | arrive at hotel\n    | pm | 27_____\nTues | am | 28_____\n     | pm | free time\nWed | am | 29_____\n    | pm | 30_____",
        itemPrompts: {
          27: "Monday pm activity",
          28: "Tuesday am activity",
          29: "Wednesday am activity",
          30: "Wednesday pm activity",
        },
      }),
    ]),
    section(4, "Lecture on the London Eye", t, [
      group({
        range: [31, 35],
        type: "summary_completion",
        instructions:
          "Complete the summary below. Write NO MORE THAN TWO WORDS for each answer.",
        wordLimit: "NO MORE THAN TWO WORDS",
        context:
          "The architects who designed the London Eye originally drew it for a 31_____ in 1993. Subsequently, they formed a partnership with 32_____ to develop the project. As the biggest observation wheel ever built, its construction involved 1,700 people in five countries. Most of its components had to be 33_____, and delivering them had to be coordinated with the 34_____ in the River Thames. On average, 350 hours a week are spent on maintenance of the Eye, and only 35_____ is used to clean the glass.",
        itemPrompts: {
          31: "originally drew it for a _____ in 1993",
          32: "partnership with _____",
          33: "most components had to be _____",
          34: "coordinated with the _____ in the River Thames",
          35: "_____ is used to clean the glass",
        },
      }),
      group({
        range: [36, 40],
        type: "diagram_labeling",
        instructions:
          "Label the diagram below. Write NO MORE THAN TWO WORDS for each answer.",
        wordLimit: "NO MORE THAN TWO WORDS",
        context:
          "London Eye structure\n36_____ piles\n37_____ (base)\n38_____ (A-frame related)\n39_____ mounting\n40_____ (boarding area)",
        itemPrompts: {
          36: "label: piles",
          37: "label at base",
          38: "structural label",
          39: "mounting label",
          40: "boarding area label",
        },
      }),
    ]),
  ];
}

function buildT3(t) {
  return [
    section(1, "Cycling club membership enquiry", t, [
      group({
        range: [1, 10],
        type: "short_answer",
        instructions:
          "Answer the questions below. Write NO MORE THAN THREE WORDS AND/OR A NUMBER for each answer.",
        wordLimit: "NO MORE THAN THREE WORDS AND/OR A NUMBER",
        itemPrompts: {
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
      }),
    ]),
    section(2, "Park Arts Centre events timetable", t, [
      group({
        range: [11, 20],
        type: "table_completion",
        instructions:
          "Complete the timetable below. Write NO MORE THAN THREE WORDS AND/OR A NUMBER for each answer.",
        wordLimit: "NO MORE THAN THREE WORDS AND/OR A NUMBER",
        context:
          "PARK ARTS CENTRE\n\nDates | Times | Event | Notes\n18–24 Feb | 11_____ | Folk music concert | Can get a 12_____ in shop\n1–8 March | — | Annual dance groups | Groups from 15_____ / 4 continents\n2 April | To be confirmed | Film: 13_____ | Talk by the 18_____\n14–20 March | — | 14_____ | Love and Hope; 19_____; will be 20_____\n— | — | 16_____ | 17_____",
        itemPrompts: {
          11: "times for folk music concert",
          12: "what you can get in the shop",
          13: "notes / detail for film event",
          14: "event name (dance-related)",
          15: "groups from how many continents / region detail",
          16: "dates for Love and Hope",
          17: "Love and Hope title detail",
          18: "talk by the _____",
          19: "related competition / event",
          20: "will be _____",
        },
      }),
    ]),
    section(3, "Students discussing dissertations and Ben's project", t, [
      group({
        range: [21, 25],
        type: "matching_features",
        instructions:
          "What opinion is expressed about each dissertation? Choose your answers from the box and write the letters A–I next to questions 21–25.",
        choices: opt([
          ["A", "It has an inadequate index."],
          ["B", "It contains unusual illustrations."],
          ["C", "It is too detailed in places."],
          ["D", "It presents clear arguments."],
          ["E", "It contains diagrams which are not clear."],
          ["F", "It omits important historical facts."],
          ["G", "It is poorly translated."],
          ["H", "It contains useful background information."],
          ["I", "It is not suitable for new students."],
        ]),
        itemPrompts: {
          21: "Twentieth Century Architecture",
          22: "Modern Construction",
          23: "Steel, Glass and Concrete",
          24: "The Space We Make",
          25: "Change and Tradition",
        },
      }),
      group({
        range: [26, 30],
        type: "flow_chart_completion",
        instructions:
          "Complete the flow chart below. Write NO MORE THAN THREE WORDS for each answer.",
        wordLimit: "NO MORE THAN THREE WORDS",
        context:
          "BEN'S PROGRAMME\n\nStep 1\nLook at drawings of 26_____\n\nStep 2\nGet images of 27_____\n\nStep 3\nFind books about 28_____\n\nStep 4\nShow 29_____\n\nStep 5\nAsk Dr Gray for more 30_____",
        itemPrompts: {
          26: "look at drawings of",
          27: "get images of",
          28: "find books about",
          29: "show",
          30: "ask Dr Gray for more",
        },
      }),
    ]),
    section(4, "Lecture on early cinema and the Cinématographe", t, [
      group({
        range: [31, 40],
        type: "sentence_completion",
        instructions:
          "Complete the sentences below. Write NO MORE THAN TWO WORDS for each answer.",
        wordLimit: "NO MORE THAN TWO WORDS",
        context:
          "31 Rival cameras were claimed to 31_____ less than the Cinématographe.\n32 In Russia, on one occasion, the Cinématographe was suspected of being a 32_____.\n33 Early filming in Russia led to the creation of a new approach to 33_____.\n34 One problem for historians is not knowing whether early equipment 34_____ as it was claimed.\n35 Marey encountered difficulties achieving the 35_____ of strips of photographic paper.\n36 The 36_____ of the comic strip influenced the way films were planned.\n37 37_____ shots before fiction films did.\n38 The use of a 38_____ led to increased numbers of shots.\n39 When filming 39_____, the screen might be divided.\n40 As films became more complex, 40_____ became an important part of film-making.",
        itemPrompts: {
          31: "Rival cameras were claimed to _____ less than the Cinématographe.",
          32: "suspected of being a _____",
          33: "new approach to _____",
          34: "whether early equipment _____ as claimed",
          35: "difficulties achieving the _____ of strips",
          36: "the _____ of the comic strip",
          37: "_____ shots before fiction films",
          38: "use of a _____ / increased shots",
          39: "when filming _____",
          40: "_____ became important in film-making",
        },
      }),
    ]),
  ];
}

function buildT4(t) {
  return [
    section(1, "Able Employment Agency — James Bowen registration", t, [
      group({
        range: [1, 10],
        type: "note_completion",
        instructions:
          "Complete the form below. Write NO MORE THAN THREE WORDS AND/OR A NUMBER for each answer.",
        wordLimit: "NO MORE THAN THREE WORDS AND/OR A NUMBER",
        context:
          "ABLE EMPLOYMENT AGENCY\nAPPLICATION FORM\n\nFull name: 1_____\nAddress: 2_____\nContact number: 3_____\nQualifications:\n(a) A levels\n(b) 4_____\n(c) 5_____\nPrevious experience:\n(a) general work in a 6_____\n(b) part-time job as a 7_____\nInterests:\n(a) member of a 8_____\n(b) enjoys 9_____\nDate available: 10_____",
        itemPrompts: {
          1: "full name",
          2: "address",
          3: "contact number",
          4: "qualification (b)",
          5: "qualification (c)",
          6: "general work in a _____",
          7: "part-time job as a _____",
          8: "member of a _____",
          9: "enjoys _____",
          10: "date available",
        },
      }),
    ]),
    section(2, "Hotel and local attractions information talk", t, [
      group({
        range: [11, 16],
        type: "sentence_completion",
        instructions:
          "Complete the sentences below. Write NO MORE THAN TWO WORDS for each answer.",
        wordLimit: "NO MORE THAN TWO WORDS",
        context:
          "The hotel\n11 You must book 11_____ in advance.\n12 There are some interesting 12_____ in the lounge.\n13 The visit to the 13_____ has been cancelled.\n\nActivities\n14 There will be a talk about 14_____ from the area on Saturday.\n15 The 15_____ will take place on Sunday.\n16 There is a collection of 16_____ in the art gallery.",
        itemPrompts: {
          11: "You must book _____ in advance.",
          12: "interesting _____ in the lounge",
          13: "visit to the _____ has been cancelled",
          14: "talk about _____ from the area",
          15: "the _____ will take place on Sunday",
          16: "collection of _____ in the art gallery",
        },
      }),
      group({
        range: [17, 20],
        type: "map_labeling",
        instructions:
          "Label the map below. Write the correct letter A–I next to questions 17–20. Where are the following places situated?",
        choices: opt([
          ["A", "location A"],
          ["B", "location B"],
          ["C", "location C"],
          ["D", "location D"],
          ["E", "location E"],
          ["F", "location F"],
          ["G", "location G"],
          ["H", "location H"],
          ["I", "location I"],
        ]),
        itemPrompts: {
          17: "Park Hotel",
          18: "Internet Café",
          19: "Tourist Information Office",
          20: "Royal House Restaurant",
        },
      }),
    ]),
    section(3, "College comparison — Forth vs Haines", t, [
      group({
        range: [21, 26],
        type: "matching_features",
        instructions:
          "At which college are the following features recommended?\nA at Forth College\nB at Haines College\nC at both Forth and Haines Colleges\nWrite the correct letter, A, B or C next to questions 21–26.",
        choices: opt([
          ["A", "at Forth College"],
          ["B", "at Haines College"],
          ["C", "at both Forth and Haines Colleges"],
        ]),
        itemPrompts: {
          21: "student support services",
          22: "residential accommodation",
          23: "on-line resources",
          24: "libraries",
          25: "teaching staff",
          26: "research record",
        },
      }),
      group({
        range: [27, 30],
        type: "multiple_choice",
        instructions: "Choose the correct letter, A, B or C.",
        optionsByNum: {
          27: opt([
            ["A", "unmotivated"],
            ["B", "isolated"],
            ["C", "competitive"],
          ]),
          28: opt([
            ["A", "do further research"],
            ["B", "publish articles"],
            ["C", "get teaching work"],
          ]),
          29: opt([
            ["A", "the development of the internet"],
            ["B", "the growth of flexible courses"],
            ["C", "the introduction of changes in assessment"],
          ]),
          30: opt([
            ["A", "takes notes in lectures"],
            ["B", "writes up assignments"],
            ["C", "manages his time"],
          ]),
        },
        itemPrompts: {
          27: "David is concerned that he may feel",
          28: "In the future, Dr Smith thinks David should aim to",
          29: "What does Dr Smith think has improved masters' study in recent years?",
          30: "David would like to improve the way he",
        },
      }),
    ]),
    section(4, "Lecture on writing — poetry, plays, children's literature and novels", t, [
      group({
        range: [31, 37],
        type: "table_completion",
        instructions:
          "Complete the table below. Write NO MORE THAN TWO WORDS for each answer.",
        wordLimit: "NO MORE THAN TWO WORDS",
        context:
          "Type of writing | Notes | Tips\nPoetry | meaning shouldn't be too 31_____ | read your poems aloud\nPlays | movements usually decided by the 32_____ | learn about acting\nChildren's literature | illustrations important | decide on an 33_____\nNovels | 34_____ is important | 35_____\nAll forms | 36_____ of writing | 37_____",
        itemPrompts: {
          31: "poetry — meaning shouldn't be too _____",
          32: "plays — movements decided by the _____",
          33: "children's literature — decide on an _____",
          34: "novels — _____ is important",
          35: "novels — tip",
          36: "all forms — _____ of writing",
          37: "all forms — tip / letter code",
        },
      }),
      group({
        range: [38, 40],
        type: "multiple_choice",
        instructions: "Choose the correct letter, A, B or C.",
        optionsByNum: {
          38: opt([
            ["A", "It makes it harder for the main character to be interesting"],
            ["B", "It is difficult for beginners to do well"],
            ["C", "It limits what can be described"],
          ]),
          39: opt([
            ["A", "failing to include enough detail"],
            ["B", "trying to explain ironic effects"],
            ["C", "including too many characters"],
          ]),
          40: opt([
            ["A", "make recordings of real conversations"],
            ["B", "include unfinished sentences"],
            ["C", "break up long speeches"],
          ]),
        },
        itemPrompts: {
          38: "What is a disadvantage of first person narration in novels?",
          39: "What is a mistake when writing novels?",
          40: "In order to make dialogue seem natural, writers should",
        },
      }),
    ]),
  ];
}

function buildT5(t) {
  const penguinChoices = opt([
    ["A", "always hesitate before jumping"],
    ["B", "avoid climbing if possible"],
    ["C", "lean backwards when calling"],
    ["D", "move around at night"],
    ["E", "use its bill when climbing"],
    ["F", "usually look twice at things"],
    ["G", "walk with its flippers pointing downwards"],
  ]);
  return [
    section(1, "Tourist information — youth hostel and city attractions", t, [
      group({
        range: [1, 6],
        type: "note_completion",
        instructions:
          "Complete the notes below. Write NO MORE THAN TWO WORDS AND/OR A NUMBER for each answer.",
        wordLimit: "NO MORE THAN TWO WORDS AND/OR A NUMBER",
        context:
          "GROUP TRIP TO TIDBOROUGH\n\n1 How far is it from the youth hostel to the city centre? 1_____\n2 What is the website address of the youth hostel? 2_____\n3 What event is taking place on March 22nd? 3_____\n4 Who does the concert feature? 4_____\n5 What exhibition starts on March 24th? 5_____\n6 What will be closed in March? 6_____",
        itemPrompts: {
          1: "distance from youth hostel to city centre",
          2: "website address of the youth hostel",
          3: "event on March 22nd",
          4: "who the concert features",
          5: "exhibition starting March 24th",
          6: "what will be closed in March",
        },
      }),
      group({
        range: [7, 10],
        type: "multiple_choice",
        instructions: "Choose the correct letter, A, B or C.",
        optionsByNum: {
          7: opt([
            ["A", "9.00"],
            ["B", "9.15"],
            ["C", "9.30"],
          ]),
          8: opt([
            ["A", "at the tourist office"],
            ["B", "at the station"],
            ["C", "at the youth hostel"],
          ]),
          9: opt([
            ["A", "10%"],
            ["B", "15%"],
            ["C", "20%"],
          ]),
          10: opt([
            ["A", "3 hours"],
            ["B", "3½ hours"],
            ["C", "4 hours"],
          ]),
        },
        itemPrompts: {
          7: "When does the train ride depart?",
          8: "Where is it recommended to buy tickets?",
          9: "How much is the group discount?",
          10: "How long does the excursion last?",
        },
      }),
    ]),
    section(2, "Company induction talk — sales and customer service", t, [
      group({
        range: [11, 13],
        type: "multiple_choice",
        instructions: "Choose the correct letter, A, B or C.",
        optionsByNum: {
          11: opt([
            ["A", "chart A (sales trend)"],
            ["B", "chart B (sales trend)"],
            ["C", "chart C (sales trend)"],
          ]),
          12: opt([
            ["A", "chart A (departments)"],
            ["B", "chart B (departments)"],
            ["C", "chart C (departments)"],
          ]),
          13: opt([
            ["A", "chart A (temporary staff)"],
            ["B", "chart B (temporary staff)"],
            ["C", "chart C (temporary staff)"],
          ]),
        },
        itemPrompts: {
          11: "Which chart shows the company's sales figures for the last five years?",
          12: "Which chart shows the relationship of three departments this year?",
          13: "Which chart shows numbers of temporary staff in the company?",
        },
      }),
      group({
        range: [14, 19],
        type: "note_completion",
        instructions:
          "Complete the notes below. Write NO MORE THAN TWO WORDS for each answer.",
        wordLimit: "NO MORE THAN TWO WORDS",
        context:
          "Company notes\n• Company's mission statement: '14_____ for customers'\n• In case of problems, always ask 15_____ for help\n• Important for customers to have a 16_____ experience\n• Tell customers about 17_____\n• Send / use the 18_____\n• Must attend 19_____",
        itemPrompts: {
          14: "mission statement: '_____ for customers'",
          15: "always ask _____ for help",
          16: "customers to have a _____ experience",
          17: "tell customers about _____",
          18: "send / use the _____",
          19: "must attend _____",
        },
      }),
      group({
        range: [20, 20],
        type: "multiple_choice_multi",
        instructions: "Choose TWO letters A–E. Which TWO things must be done today?",
        sharedOptions: opt([
          ["A", "complete form"],
          ["B", "get security pass"],
          ["C", "register for discount"],
          ["D", "show certificates"],
          ["E", "watch information video"],
        ]),
        itemPrompts: {
          20: "Which TWO things must be done today?",
        },
      }),
    ]),
    section(3, "Students discussing penguins for a presentation", t, [
      group({
        range: [21, 24],
        type: "matching_features",
        instructions:
          "Which action does each type of penguin do? Choose your answers A–G from the box and write them next to questions 21–24.",
        choices: penguinChoices,
        itemPrompts: {
          21: "Gentoo",
          22: "Rockhopper",
          23: "Magellanic",
          24: "King",
        },
      }),
      group({
        range: [25, 27],
        type: "short_answer",
        instructions:
          "Answer the questions below. Write NO MORE THAN TWO WORDS for each answer.",
        wordLimit: "NO MORE THAN TWO WORDS",
        itemPrompts: {
          25: "How do penguins usually sleep?",
          26: "What do a Rockhopper's yellow feathers do when it is angry?",
          27: "What do penguins recognise in the Skua's wings?",
        },
      }),
      group({
        range: [28, 30],
        type: "summary_completion",
        instructions:
          "Complete the summary below. Write NO MORE THAN TWO WORDS for each answer.",
        wordLimit: "NO MORE THAN TWO WORDS",
        context:
          "Penguins prefer to swim in groups because it helps them 28_____. When they are on land, they appear to be 29_____. The majority of species are characterised by their 30_____, which makes them particularly interesting for humans to study.",
        itemPrompts: {
          28: "swim in groups because it helps them _____",
          29: "on land they appear to be _____",
          30: "characterised by their _____",
        },
      }),
    ]),
    section(4, "Lecture on housing, migration and urbanisation", t, [
      group({
        range: [31, 40],
        type: "sentence_completion",
        instructions:
          "Complete the sentences below. Write NO MORE THAN TWO WORDS for each answer.",
        wordLimit: "NO MORE THAN TWO WORDS",
        context:
          "31 Governments have been mistaken to 31_____ concerning housing projects.\n32 There is often a lack of 32_____.\n33 Housing policies which are based on principles of 33_____ are particularly effective.\n34 Some 34_____ should always be provided by governments.\n35 Migrants will only 35_____ in housing if they feel secure.\n36 Governments often underestimate the importance of 36_____ in housing projects.\n37 The 37_____ is the starting point for successful housing development.\n38 Urbanisation can have a positive effect on the 38_____ of people.\n39 The population size of cities enables a range of 39_____.\n40 City living tends to raise the level of 40_____.",
        itemPrompts: {
          31: "Governments have been mistaken to _____",
          32: "lack of _____",
          33: "principles of _____",
          34: "some _____ should be provided",
          35: "migrants will only _____ in housing",
          36: "importance of _____",
          37: "the _____ is the starting point",
          38: "positive effect on the _____",
          39: "range of _____",
          40: "raise the level of _____",
        },
      }),
    ]),
  ];
}

function buildT6(t) {
  const bookOpts = opt([
    ["A", "arts demonstration"],
    ["B", "dance show"],
    ["C", "museums trip"],
    ["D", "bus tour at night"],
    ["E", "picnic lunches"],
    ["F", "river trip"],
    ["G", "room with balcony"],
    ["H", "trip to mountains"],
  ]);
  const raiseOpts = opt([
    ["A", "badges"],
    ["B", "bread and cake stall"],
    ["C", "swimming event"],
    ["D", "concert"],
    ["E", "door-to-door collecting"],
    ["F", "picnic"],
    ["G", "postcards"],
    ["H", "quiz"],
    ["I", "second-hand sale"],
  ]);
  return [
    section(1, "Travel booking call — Holiday World / Auto-Travel", t, [
      group({
        range: [1, 7],
        type: "note_completion",
        instructions:
          "Complete the form below. Write NO MORE THAN TWO WORDS AND/OR A NUMBER for each answer.",
        wordLimit: "NO MORE THAN TWO WORDS AND/OR A NUMBER",
        context:
          "AUTO-TRAVEL BOOKING FORM\n\nName: 1_____\nSource of enquiry: saw ad in 2_____\nHoliday reference: 3_____\nNumber of people: 4_____\nPreferred departure date: 5_____\nNumber of nights: 6_____\nType of insurance: 7_____",
        itemPrompts: {
          1: "name",
          2: "saw ad in _____",
          3: "holiday reference",
          4: "number of people",
          5: "preferred departure date",
          6: "number of nights",
          7: "type of insurance",
        },
      }),
      group({
        range: [8, 10],
        type: "multiple_choice_multi",
        instructions:
          "Choose THREE letters A–H. Which THREE options does the woman want to book?",
        sharedOptions: bookOpts,
        itemPrompts: {
          8: "Which THREE options does the woman want to book?",
          9: "Which THREE options does the woman want to book?",
          10: "Which THREE options does the woman want to book?",
        },
      }),
    ]),
    section(2, "Talk about Run-Well charity race", t, [
      group({
        range: [11, 17],
        type: "note_completion",
        instructions:
          "Complete the notes below. Write NO MORE THAN THREE WORDS AND/OR A NUMBER for each answer.",
        wordLimit: "NO MORE THAN THREE WORDS AND/OR A NUMBER",
        context:
          "Background to Run-Well charity\n• Set up in 11_____\n• Aim: raise money for the 12_____\n\nRace details\n• Teams to supply own 13_____\n• Teams should 14_____\n• Important to bring enough 15_____\n• Race will finish in the 16_____\n• Prizes given by the 17_____",
        itemPrompts: {
          11: "set up in (year)",
          12: "raise money for the _____",
          13: "teams supply own _____",
          14: "teams should _____",
          15: "bring enough _____",
          16: "race will finish in the _____",
          17: "prizes given by the _____",
        },
      }),
      group({
        range: [18, 20],
        type: "multiple_choice_multi",
        instructions:
          "Choose THREE letters A–I. Which THREE ways of raising money for the charity are recommended?",
        sharedOptions: raiseOpts,
        itemPrompts: {
          18: "Which THREE ways of raising money are recommended?",
          19: "Which THREE ways of raising money are recommended?",
          20: "Which THREE ways of raising money are recommended?",
        },
      }),
    ]),
    section(3, "Tutorial on names for Joe's presentation", t, [
      group({
        range: [21, 26],
        type: "matching_features",
        instructions:
          "What do the students decide about each topic for Joe's presentation?\nA Joe will definitely include this topic.\nB Joe might include this topic.\nC Joe will not include this topic.\nWrite the correct letter, A, B or C next to questions 21–26.",
        choices: opt([
          ["A", "Joe will definitely include this topic."],
          ["B", "Joe might include this topic."],
          ["C", "Joe will not include this topic."],
        ]),
        itemPrompts: {
          21: "cultural aspects of naming people",
          22: "similarities across languages in naming practices",
          23: "meanings of first names",
          24: "place names describing geographic features",
          25: "influence of immigration on place names",
          26: "origins of names of countries",
        },
      }),
      group({
        range: [27, 30],
        type: "summary_completion",
        instructions:
          "Complete the summary below. Write NO MORE THAN TWO WORDS for each answer.",
        wordLimit: "NO MORE THAN TWO WORDS",
        context:
          "Researchers showed a group of students many common nouns, brand names and 27_____ when they were shown 28_____. Students found it easier to identify brand names. Researchers think that 29_____ plays a role in making brand names special within the brain. Brand names create a number of 30_____ within the brain.",
        itemPrompts: {
          27: "common nouns, brand names and _____",
          28: "when they were shown _____",
          29: "researchers think that _____",
          30: "create a number of _____ within the brain",
        },
      }),
    ]),
    section(4, "Lecture on gas balloons, hot air balloons and airships", t, [
      group({
        range: [31, 40],
        type: "note_completion",
        instructions:
          "Complete the notes below. Write NO MORE THAN TWO WORDS for each answer.",
        wordLimit: "NO MORE THAN TWO WORDS",
        context:
          "Gas balloons\nUses:\n• in the US civil war — for 31_____\n• for research — making 32_____\n• as part of studies of 33_____\n• used to 34_____\n\nHot air balloons\n• Create less 35_____ than gas balloons\n\nAirships\n• Early examples had no 36_____\n• To be efficient, needed a 37_____\n• Development of large airships stopped because of:\n  – competition from 38_____\n  – series of 39_____\n• Recent interest in use for carrying 40_____",
        itemPrompts: {
          31: "US civil war use",
          32: "for research — making _____",
          33: "studies of _____",
          34: "used to _____",
          35: "hot air balloons create less _____",
          36: "early airships had no _____",
          37: "needed a _____",
          38: "competition from _____",
          39: "series of _____",
          40: "carrying _____",
        },
      }),
    ]),
  ];
}

function bareContext(ctx) {
  if (!ctx || !String(ctx).trim()) return false;
  return /^\s*(\d+_{3,}\s*)+$/m.test(String(ctx).trim()) && !/[A-Za-z]{3,}/.test(ctx.replace(/\d+_{3,}/g, ""));
}

function attachAnswers(listening, answerKey) {
  for (const sec of listening) {
    for (const g of sec.groups) {
      for (const it of g.items) {
        const a = answerKey[String(it.number)] ?? answerKey[it.number];
        if (a != null && a !== "MISSING") it.answer = a;
      }
    }
  }
  return listening;
}

function validateListening(listening, testN) {
  const issues = [];
  let count = 0;
  for (const sec of listening) {
    if (!sec.audioUrl) issues.push(`T${testN} S${sec.number}: missing audioUrl`);
    for (const g of sec.groups) {
      if (!g.items?.length) issues.push(`T${testN} S${sec.number} ${g.type}: no items`);
      for (const it of g.items) {
        count++;
        if (!it.prompt || /^(note|item|question|sentence|table cell|topic)\s*\d+$/i.test(it.prompt.trim())) {
          issues.push(`T${testN} Q${it.number}: stub prompt "${it.prompt}"`);
        }
        if (
          (g.type === "multiple_choice" || g.type === "multiple_choice_multi") &&
          !it.options?.length
        ) {
          issues.push(`T${testN} Q${it.number}: MC missing options`);
        }
      }
      if (
        ["note_completion", "table_completion", "flow_chart_completion", "summary_completion"].includes(
          g.type,
        )
      ) {
        if (!g.context || bareContext(g.context)) {
          issues.push(`T${testN} S${sec.number} ${g.type} ${g.range}: bare/empty context`);
        }
      }
    }
  }
  if (count !== 40) issues.push(`T${testN}: expected 40 items, got ${count}`);
  return issues;
}

function main() {
  const only = process.argv.find((a) => a.startsWith("--tests="));
  const tests = only
    ? only
        .split("=")[1]
        .split(",")
        .flatMap((p) => {
          if (p.includes("-")) {
            const [a, b] = p.split("-").map(Number);
            return Array.from({ length: b - a + 1 }, (_, i) => a + i);
          }
          return [Number(p)];
        })
    : [1, 2, 3, 4, 5, 6];

  const allIssues = [];
  for (const t of tests) {
    const fp = path.join(DIR, `test-${t}.json`);
    const data = JSON.parse(fs.readFileSync(fp, "utf8"));
    const listening = attachAnswers(listeningFor(t), data.answerKey?.listening || {});
    const issues = validateListening(listening, t);
    allIssues.push(...issues);
    data.listening = listening;
    fs.writeFileSync(fp, JSON.stringify(data, null, 2) + "\n");
    console.log(`✓ wrote listening for test-${t}.json (${listening.length} sections)`);
  }

  if (allIssues.length) {
    console.log("\nValidation issues:");
    for (const i of allIssues) console.log(" -", i);
    process.exitCode = 1;
  } else {
    console.log("\nAll listening groups look non-empty.");
  }
}

main();
