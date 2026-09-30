/**
 * Admission intake — the short "before you enter the hub" questionnaire.
 *
 * The answers decide which hero the Admission page renders (sealed envelope +
 * walkthrough video for learners who already have a band, a "take a practice
 * test first" card for those who don't) and are reusable later for
 * personalising Country Roadmaps.
 *
 * `/admission` is a **public** route (see `AuthGate` PUBLIC_EXACT), so this has
 * to work signed-out. Guests answer into localStorage; on sign-in the stored
 * answers are merged into the Firestore profile and the local copy is kept as
 * the fast path. Pure module — safe to import from both client and server.
 */

type TestStatus = "taken" | "booked" | "not-yet";

type IntakeTiming = "asap" | "this-year" | "next-year" | "exploring";

interface AdmissionIntake {
  testStatus: TestStatus;
  /** Overall band. Only meaningful when `testStatus === "taken"`. */
  band: number | null;
  /** ISO country-ish tokens from COUNTRY_OPTIONS. */
  countries: string[];
  timing: IntakeTiming;
  /** ISO timestamp of completion. */
  completedAt: string;
}

const TEST_STATUS_OPTIONS: Array<{
  value: TestStatus;
  label: string;
  hint: string;
}> = [
  { value: "taken", label: "Yes, I have my score", hint: "Band in hand" },
  { value: "booked", label: "Booked, not sat yet", hint: "Date is set" },
  { value: "not-yet", label: "Not yet", hint: "Still preparing" },
];
const COUNTRY_OPTIONS: Array<{ value: string; label: string; flag: string }> = [
  { value: "uk", label: "United Kingdom", flag: "🇬🇧" },
  { value: "usa", label: "United States", flag: "🇺🇸" },
  { value: "canada", label: "Canada", flag: "🇨🇦" },
  { value: "germany", label: "Germany", flag: "🇩🇪" },
  { value: "korea", label: "South Korea", flag: "🇰🇷" },
  { value: "turkey", label: "Türkiye", flag: "🇹🇷" },
  { value: "japan", label: "Japan", flag: "🇯🇵" },
  { value: "australia", label: "Australia", flag: "🇦🇺" },
  { value: "italy", label: "Italy", flag: "🇮🇹" },
  { value: "hungary", label: "Hungary", flag: "🇭🇺" },
  { value: "uae", label: "UAE", flag: "🇦🇪" },
  { value: "other", label: "Somewhere else", flag: "🌍" },
];

const TIMING_OPTIONS: Array<{
  value: IntakeTiming;
  label: string;
  hint: string;
}> = [
  { value: "asap", label: "Next intake", hint: "within 6 months" },
  { value: "this-year", label: "This year", hint: "still deciding the term" },
  { value: "next-year", label: "Next year", hint: "planning ahead" },
  { value: "exploring", label: "Just exploring", hint: "no date yet" },
];
const VALID_STATUS = new Set<string>(TEST_STATUS_OPTIONS.map((o) => o.value));
const VALID_TIMING = new Set<string>(TIMING_OPTIONS.map((o) => o.value));
const VALID_COUNTRY = new Set<string>(COUNTRY_OPTIONS.map((o) => o.value));

/**
 * Coerce untrusted input (localStorage blob, request body) into a valid intake
 * or `null`. Shared by the client reader and the profile PATCH allowlist so a
 * malformed client can never write junk into Firestore.
 */
export function sanitizeIntake(raw: unknown): AdmissionIntake | null {
  if (!raw || typeof raw !== "object") return null;
  const v = raw as Record<string, unknown>;

  const testStatus = typeof v.testStatus === "string" && VALID_STATUS.has(v.testStatus)
    ? (v.testStatus as TestStatus)
    : null;
  if (!testStatus) return null;

  // A band only means something once the test is actually sat.
  let band: number | null = null;
  if (testStatus === "taken") {
    const n = Number(v.band);
    if (Number.isFinite(n) && n >= 0 && n <= 9) band = Math.round(n * 2) / 2;
  }

  const countries = Array.isArray(v.countries)
    ? [...new Set(v.countries)]
        .filter((c): c is string => typeof c === "string" && VALID_COUNTRY.has(c))
        .slice(0, COUNTRY_OPTIONS.length)
    : [];

  const timing = typeof v.timing === "string" && VALID_TIMING.has(v.timing)
    ? (v.timing as IntakeTiming)
    : "exploring";

  const completedAt =
    typeof v.completedAt === "string" && !Number.isNaN(Date.parse(v.completedAt))
      ? v.completedAt
      : new Date().toISOString();

  return { testStatus, band, countries, timing, completedAt };
}

// ── useSyncExternalStore adapter ────────────────────────────────────────────
// localStorage is the store; React just subscribes. That keeps the intake out
// of component state entirely, so nothing has to setState-in-effect to adopt a
// value, and two open tabs stay in agreement.
