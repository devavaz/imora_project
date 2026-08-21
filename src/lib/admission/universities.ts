/**
 * Curated university catalog for the Admission → Universities tab.
 * Focused on IELTS requirements for international applicants (not SAT/ACT).
 * Band figures are typical published undergraduate English minima — always
 * verify on the university site before applying.
 */

export type CitySize = "small" | "medium" | "large";
export type UniType = "public" | "private";

export type IeltsRequirement = {
  /** Overall band minimum (e.g. 6.5). */
  overall: number;
  listening?: number;
  reading?: number;
  writing?: number;
  speaking?: number;
  /** e.g. "No band below 6.0" */
  note?: string;
};

export type University = {
  id: string;
  name: string;
  /** Short label for cards / logos. */
  shortName: string;
  city: string;
  country: string;
  countryCode: string;
  flag: string;
  type: UniType;
  citySize: CitySize;
  website: string;
  /** Tailwind-safe brand hex for logo tile. */
  brandColor: string;
  /** One-line pitch. */
  blurb: string;
  ranking?: string;
  ielts: IeltsRequirement;
  admissions: {
    acceptanceRate: number | null;
    intakes: string[];
    applicationNotes: string;
    englishPolicy: string;
  };
  academics: {
    popularPrograms: string[];
    teachingLanguage: string;
    durationNote: string;
  };
  costs: {
    tuitionIntl: string;
    living: string;
    currencyNote: string;
  };
  students: {
    total: string;
    internationalPct: number | null;
    internationalNote: string;
  };
  faqs: Array<{ q: string; a: string }>;
};

export const CITY_SIZE_LABEL: Record<CitySize, string> = {
  small: "City: Small",
  medium: "City: Medium",
  large: "City: Large",
};

export const UNI_TYPE_LABEL: Record<UniType, string> = {
  public: "Public",
  private: "Private",
};

/** Format a band like 6.5 → "6.5", 7 → "7.0". */
export function formatBand(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n)) return "N/A";
  return n.toFixed(1);
}

export const UNIVERSITIES: University[] = [
  {
    id: "oxford",
    name: "University of Oxford",
    shortName: "Oxford",
    city: "Oxford",
    country: "United Kingdom",
    countryCode: "uk",
    flag: "🇬🇧",
    type: "public",
    citySize: "medium",
    website: "https://www.ox.ac.uk",
    brandColor: "#002147",
    blurb: "Collegiate research university; IELTS is the standard English proof for most courses.",
    ranking: "World top 5",
    ielts: {
      overall: 7.0,
      listening: 6.5,
      reading: 6.5,
      writing: 6.5,
      speaking: 6.5,
      note: "Many courses ask 7.0 overall with 6.5+ in each component; some ask 7.5.",
    },
    admissions: {
      acceptanceRate: 17,
      intakes: ["October"],
      applicationNotes: "UCAS + college choice; early deadlines for medicine and some courses.",
      englishPolicy: "IELTS Academic required (or approved equivalent).",
    },
    academics: {
      popularPrograms: ["PPE", "Law", "Medicine", "Computer Science", "Economics"],
      teachingLanguage: "English",
      durationNote: "3–4 years undergraduate (course-dependent).",
    },
    costs: {
      tuitionIntl: "£28,000–£44,000 / year",
      living: "£12,000–£16,000 / year",
      currencyNote: "UK fees set annually; college living costs vary.",
    },
    students: {
      total: "~26,000",
      internationalPct: 45,
      internationalNote: "Large international cohort across colleges.",
    },
    faqs: [
      {
        q: "What IELTS score does Oxford usually require?",
        a: "Most undergraduate courses ask for IELTS Academic 7.0 overall with at least 6.5 in each skill. Some competitive courses set a higher bar (7.5 overall).",
      },
      {
        q: "Is IELTS the only English test accepted?",
        a: "Oxford accepts several approved tests (IELTS Academic, TOEFL iBT, Cambridge C1/C2, etc.). IELTS Academic is the most common path for Imora learners.",
      },
      {
        q: "When should I sit IELTS for an Oxford application?",
        a: "Aim to have a valid score before your UCAS deadline. Scores are typically valid for 2 years — plan so the result is still current when you enrol.",
      },
    ],
  },
  {
    id: "cambridge",
    name: "University of Cambridge",
    shortName: "Cambridge",
    city: "Cambridge",
    country: "United Kingdom",
    countryCode: "uk",
    flag: "🇬🇧",
    type: "public",
    citySize: "medium",
    website: "https://www.cam.ac.uk",
    brandColor: "#A3C1AD",
    blurb: "Collegiate university with strict English minima and interview-based selection.",
    ranking: "World top 5",
    ielts: {
      overall: 7.5,
      listening: 7.0,
      reading: 7.0,
      writing: 7.0,
      speaking: 7.0,
      note: "Standard offer often 7.5 overall with 7.0 in each component.",
    },
    admissions: {
      acceptanceRate: 21,
      intakes: ["October"],
      applicationNotes: "UCAS by mid-October for most courses; college interviews.",
      englishPolicy: "IELTS Academic or approved equivalent; high component floors.",
    },
    academics: {
      popularPrograms: ["Natural Sciences", "Engineering", "Law", "Economics", "Medicine"],
      teachingLanguage: "English",
      durationNote: "3–4 years (Tripos structure).",
    },
    costs: {
      tuitionIntl: "£27,000–£67,000 / year",
      living: "£12,000–£15,000 / year",
      currencyNote: "Medicine and some lab courses sit at the top of the range.",
    },
    students: {
      total: "~24,000",
      internationalPct: 40,
      internationalNote: "Strong international presence, especially at postgraduate level.",
    },
    faqs: [
      {
        q: "What IELTS band does Cambridge want?",
        a: "Typical standard is IELTS Academic 7.5 overall with no less than 7.0 in Listening, Reading, Writing, and Speaking. Always check your specific course page.",
      },
      {
        q: "Can I apply with a lower IELTS and retake later?",
        a: "Offers usually require the English condition to be met before you start. Don't bank on a last-minute retake — leave buffer for a second attempt.",
      },
    ],
  },
  {
    id: "ucl",
    name: "University College London",
    shortName: "UCL",
    city: "London",
    country: "United Kingdom",
    countryCode: "uk",
    flag: "🇬🇧",
    type: "public",
    citySize: "large",
    website: "https://www.ucl.ac.uk",
    brandColor: "#9C1B4A",
    blurb: "Central London research university; clear Level 1–5 English requirements by programme.",
    ranking: "World top 20",
    ielts: {
      overall: 6.5,
      listening: 6.0,
      reading: 6.0,
      writing: 6.0,
      speaking: 6.0,
      note: "Many programmes sit at 6.5/6.0; some (law, education) ask 7.0+.",
    },
    admissions: {
      acceptanceRate: 30,
      intakes: ["September"],
      applicationNotes: "UCAS; competitive programmes fill early.",
      englishPolicy: "IELTS Academic mapped to UCL English levels.",
    },
    academics: {
      popularPrograms: ["Architecture", "Computer Science", "Economics", "Psychology", "Law"],
      teachingLanguage: "English",
      durationNote: "3–4 years undergraduate.",
    },
    costs: {
      tuitionIntl: "£26,000–£38,000 / year",
      living: "£15,000–£18,000 / year (London)",
      currencyNote: "London living costs are significantly higher than other UK cities.",
    },
    students: {
      total: "~50,000",
      internationalPct: 53,
      internationalNote: "One of the most international student bodies in the UK.",
    },
    faqs: [
      {
        q: "What is the typical UCL IELTS requirement?",
        a: "A common Level 2 standard is 6.5 overall with 6.0 in each skill. Higher-demand courses may require Level 3 or 4 (7.0 overall with 6.5+ components).",
      },
      {
        q: "Does UCL accept IELTS Online / Indicator?",
        a: "Policies change — check UCL's current accepted English tests list. Standard IELTS Academic (test centre) is the safest choice.",
      },
    ],
  },
  {
    id: "imperial",
    name: "Imperial College London",
    shortName: "Imperial",
    city: "London",
    country: "United Kingdom",
    countryCode: "uk",
    flag: "🇬🇧",
    type: "public",
    citySize: "large",
    website: "https://www.imperial.ac.uk",
    brandColor: "#003E74",
    blurb: "STEM-focused London college; English requirements scale with programme intensity.",
    ranking: "World top 10",
    ielts: {
      overall: 7.0,
      listening: 6.5,
      reading: 6.5,
      writing: 6.5,
      speaking: 6.5,
      note: "Standard is often 7.0 overall; some courses allow 6.5 with higher components.",
    },
    admissions: {
      acceptanceRate: 14,
      intakes: ["October"],
      applicationNotes: "UCAS; strong maths/science profile expected for most degrees.",
      englishPolicy: "IELTS Academic or approved equivalent.",
    },
    academics: {
      popularPrograms: ["Engineering", "Computing", "Medicine", "Physics", "Business"],
      teachingLanguage: "English",
      durationNote: "3–4 years (MEng routes common).",
    },
    costs: {
      tuitionIntl: "£35,000–£50,000 / year",
      living: "£15,000–£18,000 / year (London)",
      currencyNote: "STEM lab courses sit toward the upper end.",
    },
    students: {
      total: "~22,000",
      internationalPct: 60,
      internationalNote: "Very high share of international students.",
    },
    faqs: [
      {
        q: "What IELTS does Imperial usually ask for?",
        a: "Many undergraduate courses ask for IELTS Academic 7.0 overall with 6.5 in each component. Always confirm on the course page — medicine and some engineering routes can differ.",
      },
    ],
  },
  {
    id: "manchester",
    name: "University of Manchester",
    shortName: "Manchester",
    city: "Manchester",
    country: "United Kingdom",
    countryCode: "uk",
    flag: "🇬🇧",
    type: "public",
    citySize: "large",
    website: "https://www.manchester.ac.uk",
    brandColor: "#660099",
    blurb: "Large Russell Group university with clear band floors popular with international applicants.",
    ranking: "World top 50",
    ielts: {
      overall: 6.5,
      listening: 6.0,
      reading: 6.0,
      writing: 6.0,
      speaking: 6.0,
      note: "6.5 overall with 6.0 components is common; some courses ask 7.0.",
    },
    admissions: {
      acceptanceRate: 56,
      intakes: ["September"],
      applicationNotes: "UCAS; foundation pathways available for some applicants.",
      englishPolicy: "IELTS Academic accepted across most programmes.",
    },
    academics: {
      popularPrograms: ["Business", "Engineering", "Computer Science", "Biology", "Law"],
      teachingLanguage: "English",
      durationNote: "3–4 years undergraduate.",
    },
    costs: {
      tuitionIntl: "£24,000–£32,000 / year",
      living: "£10,000–£13,000 / year",
      currencyNote: "Lower living costs than London.",
    },
    students: {
      total: "~46,000",
      internationalPct: 35,
      internationalNote: "Large, diverse international community.",
    },
    faqs: [
      {
        q: "Is 6.5 overall enough for Manchester?",
        a: "For many courses, yes — with no skill below 6.0. Competitive programmes (e.g. law, some health courses) often require 7.0 overall.",
      },
    ],
  },
  {
    id: "toronto",
    name: "University of Toronto",
    shortName: "U of T",
    city: "Toronto",
    country: "Canada",
    countryCode: "canada",
    flag: "🇨🇦",
    type: "public",
    citySize: "large",
    website: "https://www.utoronto.ca",
    brandColor: "#002A5C",
    blurb: "Canada's flagship research university; IELTS is a standard English proof for undergrad.",
    ranking: "World top 25",
    ielts: {
      overall: 6.5,
      listening: 6.0,
      reading: 6.0,
      writing: 6.0,
      speaking: 6.0,
      note: "Minimum 6.5 overall with 6.0 in each band for most programmes.",
    },
    admissions: {
      acceptanceRate: 43,
      intakes: ["September", "January (limited)"],
      applicationNotes: "OUAC / direct; competitive for CS, commerce, life sciences.",
      englishPolicy: "IELTS Academic accepted; some faculties set higher floors.",
    },
    academics: {
      popularPrograms: ["Computer Science", "Commerce", "Engineering", "Life Sciences", "Arts"],
      teachingLanguage: "English",
      durationNote: "4 years typical for bachelor's.",
    },
    costs: {
      tuitionIntl: "CAD $45,000–$65,000 / year",
      living: "CAD $15,000–$20,000 / year",
      currencyNote: "Varies heavily by faculty (engineering/commerce higher).",
    },
    students: {
      total: "~97,000",
      internationalPct: 26,
      internationalNote: "Three campuses; St. George is the densest international hub.",
    },
    faqs: [
      {
        q: "What IELTS score does U of T require?",
        a: "The general undergraduate minimum is IELTS Academic 6.5 overall with at least 6.0 in each skill. Some programmes may ask for higher.",
      },
      {
        q: "How long is my IELTS score valid for Canadian applications?",
        a: "Universities usually require a score taken within the last 24 months. Align your test date with the application cycle.",
      },
    ],
  },
  {
    id: "ubc",
    name: "University of British Columbia",
    shortName: "UBC",
    city: "Vancouver",
    country: "Canada",
    countryCode: "canada",
    flag: "🇨🇦",
    type: "public",
    citySize: "large",
    website: "https://www.ubc.ca",
    brandColor: "#002145",
    blurb: "West-coast Canadian research university with transparent English requirements.",
    ranking: "World top 40",
    ielts: {
      overall: 6.5,
      reading: 6.0,
      listening: 6.0,
      writing: 6.0,
      speaking: 6.0,
      note: "6.5 overall, minimum 6.0 each component for direct entry.",
    },
    admissions: {
      acceptanceRate: 52,
      intakes: ["September", "January"],
      applicationNotes: "Direct application; early consideration deadlines apply.",
      englishPolicy: "IELTS Academic accepted for direct entry.",
    },
    academics: {
      popularPrograms: ["Commerce", "Engineering", "Computer Science", "Forestry", "Arts"],
      teachingLanguage: "English",
      durationNote: "4 years bachelor's.",
    },
    costs: {
      tuitionIntl: "CAD $40,000–$58,000 / year",
      living: "CAD $15,000–$20,000 / year (Vancouver)",
      currencyNote: "Vancouver housing is among Canada's most expensive.",
    },
    students: {
      total: "~70,000",
      internationalPct: 30,
      internationalNote: "Vancouver + Okanagan campuses.",
    },
    faqs: [
      {
        q: "Does UBC accept 6.0 overall IELTS?",
        a: "Direct-entry undergraduate study generally needs 6.5 overall. Lower scores may route you through English pathway / Vantage programmes if available for your profile.",
      },
    ],
  },
  {
    id: "melbourne",
    name: "University of Melbourne",
    shortName: "Melbourne",
    city: "Melbourne",
    country: "Australia",
    countryCode: "australia",
    flag: "🇦🇺",
    type: "public",
    citySize: "large",
    website: "https://www.unimelb.edu.au",
    brandColor: "#000F46",
    blurb: "Group of Eight university; IELTS Academic is the default English test for entry.",
    ranking: "World top 40",
    ielts: {
      overall: 6.5,
      listening: 6.0,
      reading: 6.0,
      writing: 6.0,
      speaking: 6.0,
      note: "Standard 6.5/6.0; some professional degrees ask 7.0.",
    },
    admissions: {
      acceptanceRate: 70,
      intakes: ["February", "July"],
      applicationNotes: "Two main intakes; Guaranteed Entry pathways for high ATAR/equivalent.",
      englishPolicy: "IELTS Academic widely accepted.",
    },
    academics: {
      popularPrograms: ["Arts", "Science", "Commerce", "Biomedicine", "Design"],
      teachingLanguage: "English",
      durationNote: "3-year bachelor + optional Melbourne Model masters path.",
    },
    costs: {
      tuitionIntl: "AUD $35,000–$50,000 / year",
      living: "AUD $21,000–$27,000 / year",
      currencyNote: "Estimate only — check course fees for exact figures.",
    },
    students: {
      total: "~52,000",
      internationalPct: 42,
      internationalNote: "Very international campus culture.",
    },
    faqs: [
      {
        q: "What IELTS band does Melbourne need?",
        a: "Most undergraduate courses require IELTS Academic 6.5 overall with no band less than 6.0. Education, law, and health programmes often need 7.0.",
      },
    ],
  },
  {
    id: "sydney",
    name: "University of Sydney",
    shortName: "Sydney",
    city: "Sydney",
    country: "Australia",
    countryCode: "australia",
    flag: "🇦🇺",
    type: "public",
    citySize: "large",
    website: "https://www.sydney.edu.au",
    brandColor: "#E64626",
    blurb: "Australia's oldest university; clear IELTS tables per faculty.",
    ranking: "World top 50",
    ielts: {
      overall: 6.5,
      listening: 6.0,
      reading: 6.0,
      writing: 6.0,
      speaking: 6.0,
      note: "Base 6.5 overall; professional degrees frequently 7.0+.",
    },
    admissions: {
      acceptanceRate: 30,
      intakes: ["February", "July"],
      applicationNotes: "Direct / agent applications; some courses have early closing dates.",
      englishPolicy: "IELTS Academic accepted campus-wide.",
    },
    academics: {
      popularPrograms: ["Business", "Engineering", "Law", "Medicine", "Arts"],
      teachingLanguage: "English",
      durationNote: "3–5 years depending on degree.",
    },
    costs: {
      tuitionIntl: "AUD $40,000–$55,000 / year",
      living: "AUD $22,000–$28,000 / year (Sydney)",
      currencyNote: "Sydney living costs are among Australia's highest.",
    },
    students: {
      total: "~70,000",
      internationalPct: 40,
      internationalNote: "Large international undergraduate and postgraduate body.",
    },
    faqs: [
      {
        q: "Is IELTS 6.5 enough for Sydney Uni?",
        a: "For many bachelor degrees, yes — with 6.0 minimum in each skill. Check professional degrees (nursing, education, law) which often need 7.0 overall.",
      },
    ],
  },
  {
    id: "nus",
    name: "National University of Singapore",
    shortName: "NUS",
    city: "Singapore",
    country: "Singapore",
    countryCode: "other",
    flag: "🇸🇬",
    type: "public",
    citySize: "large",
    website: "https://www.nus.edu.sg",
    brandColor: "#003D7C",
    blurb: "Asia's leading comprehensive university; English-medium with firm IELTS floors.",
    ranking: "World top 10",
    ielts: {
      overall: 6.5,
      listening: 6.0,
      reading: 6.0,
      writing: 6.0,
      speaking: 6.0,
      note: "Typical minimum 6.5; competitive faculties may expect higher.",
    },
    admissions: {
      acceptanceRate: 25,
      intakes: ["August"],
      applicationNotes: "International application portal; strong academics required.",
      englishPolicy: "IELTS Academic accepted for international applicants.",
    },
    academics: {
      popularPrograms: ["Computing", "Business", "Engineering", "Science", "Law"],
      teachingLanguage: "English",
      durationNote: "4 years typical for bachelor's.",
    },
    costs: {
      tuitionIntl: "SGD $17,000–$40,000 / year",
      living: "SGD $10,000–$15,000 / year",
      currencyNote: "Subsidised rates differ for citizens; internationals pay full fees.",
    },
    students: {
      total: "~40,000",
      internationalPct: 25,
      internationalNote: "Selective international intake.",
    },
    faqs: [
      {
        q: "What IELTS does NUS require?",
        a: "A common minimum is IELTS Academic 6.5 overall. Faculty-level requirements can be stricter — check the specific programme.",
      },
    ],
  },
  {
    id: "tum",
    name: "Technical University of Munich",
    shortName: "TUM",
    city: "Munich",
    country: "Germany",
    countryCode: "germany",
    flag: "🇩🇪",
    type: "public",
    citySize: "large",
    website: "https://www.tum.de",
    brandColor: "#3070B3",
    blurb: "Top German technical university; English-taught programmes list explicit IELTS minima.",
    ranking: "World top 50",
    ielts: {
      overall: 6.5,
      listening: 6.0,
      reading: 6.0,
      writing: 6.0,
      speaking: 6.0,
      note: "English-taught degrees typically 6.5; German-taught need TestDaF/DSH instead.",
    },
    admissions: {
      acceptanceRate: null,
      intakes: ["October", "April"],
      applicationNotes: "uni-assist / TUM application; numerus clausus for some subjects.",
      englishPolicy: "IELTS for English-taught programmes; German proof for German-taught.",
    },
    academics: {
      popularPrograms: ["Mechanical Engineering", "Informatics", "Physics", "Management", "Architecture"],
      teachingLanguage: "English or German (by programme)",
      durationNote: "3-year BSc + 2-year MSc common path.",
    },
    costs: {
      tuitionIntl: "Mostly no tuition (semester fee ~€150–€300)",
      living: "€12,000–€15,000 / year",
      currencyNote: "Bavaria may introduce tuition for non-EU students — verify current rules.",
    },
    students: {
      total: "~50,000",
      internationalPct: 40,
      internationalNote: "Strong international master's intake.",
    },
    faqs: [
      {
        q: "Do I need IELTS for every TUM degree?",
        a: "Only for English-taught programmes. German-taught degrees require German language certificates (TestDaF, DSH, etc.) instead of IELTS.",
      },
      {
        q: "Is public university in Germany free with IELTS 6.5?",
        a: "Many public unis charge only a semester contribution, but you still need the right language proof and a blocked account / financial proof for the visa.",
      },
    ],
  },
  {
    id: "amsterdam",
    name: "University of Amsterdam",
    shortName: "UvA",
    city: "Amsterdam",
    country: "Netherlands",
    countryCode: "other",
    flag: "🇳🇱",
    type: "public",
    citySize: "large",
    website: "https://www.uva.nl",
    brandColor: "#BD1515",
    blurb: "English-taught bachelor's and master's with published IELTS cut-offs.",
    ranking: "World top 60",
    ielts: {
      overall: 6.5,
      listening: 6.0,
      reading: 6.0,
      writing: 6.0,
      speaking: 6.0,
      note: "Often 6.5 overall; selective programmes may ask 7.0.",
    },
    admissions: {
      acceptanceRate: null,
      intakes: ["September"],
      applicationNotes: "Studielink + faculty selection; early deadlines for selective majors.",
      englishPolicy: "IELTS Academic accepted for English-taught degrees.",
    },
    academics: {
      popularPrograms: ["Psychology", "Business", "Communication", "Computer Science", "PPLE"],
      teachingLanguage: "English (selected) / Dutch",
      durationNote: "3-year bachelor's.",
    },
    costs: {
      tuitionIntl: "€9,000–€15,000 / year (non-EU)",
      living: "€12,000–€16,000 / year",
      currencyNote: "EU rates are lower; housing in Amsterdam is competitive.",
    },
    students: {
      total: "~40,000",
      internationalPct: 30,
      internationalNote: "High share of English-track internationals.",
    },
    faqs: [
      {
        q: "What IELTS does UvA require?",
        a: "Most English-taught bachelor's ask for IELTS Academic 6.5 overall with at least 6.0 in each skill. Selective programmes can set 7.0.",
      },
    ],
  },
  {
    id: "korea-yonsei",
    name: "Yonsei University",
    shortName: "Yonsei",
    city: "Seoul",
    country: "South Korea",
    countryCode: "korea",
    flag: "🇰🇷",
    type: "private",
    citySize: "large",
    website: "https://www.yonsei.ac.kr",
    brandColor: "#003876",
    blurb: "SKY university with English-track Underwood International College (UIC).",
    ranking: "Asia top 50",
    ielts: {
      overall: 6.5,
      note: "English-track (UIC) typically 6.5+; Korean-track needs TOPIK instead.",
    },
    admissions: {
      acceptanceRate: null,
      intakes: ["March", "September"],
      applicationNotes: "International admissions rounds; UIC is fully English-taught.",
      englishPolicy: "IELTS / TOEFL for English-track; TOPIK for Korean-track.",
    },
    academics: {
      popularPrograms: ["UIC Liberal Arts", "Business", "Engineering", "Life Systems", "Social Sciences"],
      teachingLanguage: "English (UIC) / Korean",
      durationNote: "4 years undergraduate.",
    },
    costs: {
      tuitionIntl: "KRW 6–12 million / semester",
      living: "KRW 10–15 million / year",
      currencyNote: "Scholarships available for high-achieving internationals.",
    },
    students: {
      total: "~38,000",
      internationalPct: 15,
      internationalNote: "Growing English-track international community.",
    },
    faqs: [
      {
        q: "Do I need IELTS or TOPIK for Yonsei?",
        a: "For Underwood International College and other English-taught tracks, IELTS (often 6.5+) is the path. Regular Korean-medium programmes require TOPIK.",
      },
    ],
  },
  {
    id: "sabanci",
    name: "Sabancı University",
    shortName: "Sabancı",
    city: "Istanbul",
    country: "Türkiye",
    countryCode: "turkey",
    flag: "🇹🇷",
    type: "private",
    citySize: "large",
    website: "https://www.sabanciuniv.edu",
    brandColor: "#003366",
    blurb: "English-medium private university popular with international applicants from the region.",
    ranking: "Türkiye top 5",
    ielts: {
      overall: 6.5,
      note: "Foundation English available if you fall short of direct-entry band.",
    },
    admissions: {
      acceptanceRate: null,
      intakes: ["September", "February"],
      applicationNotes: "Direct international application; SAT optional for some tracks.",
      englishPolicy: "IELTS / TOEFL for direct entry; prep year otherwise.",
    },
    academics: {
      popularPrograms: ["Engineering", "Management", "Economics", "Computer Science", "Arts & Social Sciences"],
      teachingLanguage: "English",
      durationNote: "4 years + optional foundation.",
    },
    costs: {
      tuitionIntl: "USD $15,000–$20,000 / year",
      living: "USD $6,000–$10,000 / year",
      currencyNote: "Substantial scholarship range for strong profiles.",
    },
    students: {
      total: "~5,000",
      internationalPct: 20,
      internationalNote: "Compact campus with active international office.",
    },
    faqs: [
      {
        q: "What if my IELTS is below 6.5 for Sabancı?",
        a: "Many Turkish English-medium unis offer a foundation / prep year. You can enter the degree after meeting the English exit requirement.",
      },
    ],
  },
  {
    id: "nyu-abu-dhabi",
    name: "NYU Abu Dhabi",
    shortName: "NYUAD",
    city: "Abu Dhabi",
    country: "UAE",
    countryCode: "uae",
    flag: "🇦🇪",
    type: "private",
    citySize: "large",
    website: "https://nyuad.nyu.edu",
    brandColor: "#57068C",
    blurb: "Selective liberal-arts campus; English proficiency required for all applicants.",
    ranking: "Highly selective",
    ielts: {
      overall: 7.0,
      note: "Competitive admits typically present strong English; confirm current minima.",
    },
    admissions: {
      acceptanceRate: 4,
      intakes: ["August"],
      applicationNotes: "Common App style; need-blind for many internationals with full-aid model.",
      englishPolicy: "IELTS / TOEFL / Duolingo accepted depending on cycle.",
    },
    academics: {
      popularPrograms: ["Engineering", "Economics", "Social Science", "Arts & Humanities", "Science"],
      teachingLanguage: "English",
      durationNote: "4-year bachelor's.",
    },
    costs: {
      tuitionIntl: "Generous aid common; sticker ~USD $60,000+",
      living: "Often covered in aid packages on campus",
      currencyNote: "Financial aid is a major part of the NYUAD model — apply early.",
    },
    students: {
      total: "~2,000",
      internationalPct: 85,
      internationalNote: "Extremely international student body.",
    },
    faqs: [
      {
        q: "Is IELTS enough for NYU Abu Dhabi?",
        a: "Yes, IELTS Academic is accepted as English proof. Admissions are holistic — band score is necessary but not sufficient; essays and academics matter heavily.",
      },
    ],
  },
  {
    id: "tokyo",
    name: "University of Tokyo",
    shortName: "UTokyo",
    city: "Tokyo",
    country: "Japan",
    countryCode: "japan",
    flag: "🇯🇵",
    type: "public",
    citySize: "large",
    website: "https://www.u-tokyo.ac.jp",
    brandColor: "#1B3A6B",
    blurb: "Japan's top university; English-taught PEAK / graduate programmes list IELTS minima.",
    ranking: "Asia top 30",
    ielts: {
      overall: 6.5,
      note: "English programmes (e.g. PEAK) typically 6.5–7.0; Japanese-track needs EJU / JLPT.",
    },
    admissions: {
      acceptanceRate: null,
      intakes: ["April", "September (English tracks)"],
      applicationNotes: "PEAK and other English programmes have separate portals.",
      englishPolicy: "IELTS for English-taught tracks; Japanese proficiency for regular entry.",
    },
    academics: {
      popularPrograms: ["PEAK Liberal Arts", "Engineering", "Science", "Economics", "Medicine"],
      teachingLanguage: "English (selected) / Japanese",
      durationNote: "4 years undergraduate.",
    },
    costs: {
      tuitionIntl: "¥535,800 / year (national rate)",
      living: "¥1.2–1.8 million / year (Tokyo)",
      currencyNote: "National university fees are comparatively low; living costs dominate.",
    },
    students: {
      total: "~28,000",
      internationalPct: 15,
      internationalNote: "Growing English-programme cohort.",
    },
    faqs: [
      {
        q: "Can I study at UTokyo with only IELTS (no Japanese)?",
        a: "Yes — via English-taught programmes such as PEAK. Regular Japanese-medium faculties require Japanese language exams instead.",
      },
    ],
  },
];

export function getUniversity(id: string): University | undefined {
  return UNIVERSITIES.find((u) => u.id === id);
}

export function universitiesByCountry(countryCode: string | "all"): University[] {
  if (countryCode === "all") return UNIVERSITIES;
  return UNIVERSITIES.filter((u) => u.countryCode === countryCode);
}

/** Distinct countries present in the catalog, for filter chips. */
export function universityCountries(): Array<{ code: string; label: string; flag: string; count: number }> {
  const map = new Map<string, { code: string; label: string; flag: string; count: number }>();
  for (const u of UNIVERSITIES) {
    const cur = map.get(u.countryCode);
    if (cur) cur.count += 1;
    else map.set(u.countryCode, { code: u.countryCode, label: u.country, flag: u.flag, count: 1 });
  }
  return [...map.values()].sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
}
