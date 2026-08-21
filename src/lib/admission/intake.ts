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

export type TestStatus = "taken" | "booked" | "not-yet";

export type IntakeTiming = "asap" | "this-year" | "next-year" | "exploring";

export interface AdmissionIntake {
  testStatus: TestStatus;
  /** Overall band. Only meaningful when `testStatus === "taken"`. */
  band: number | null;
  /** ISO country-ish tokens from COUNTRY_OPTIONS. */
  countries: string[];
  timing: IntakeTiming;
  /** ISO timestamp of completion. */
  completedAt: string;
}

export const TEST_STATUS_OPTIONS: Array<{
  value: TestStatus;
  label: string;
  hint: string;
}> = [
  { value: "taken", label: "Yes, I have my score", hint: "Band in hand" },
  { value: "booked", label: "Booked, not sat yet", hint: "Date is set" },
  { value: "not-yet", label: "Not yet", hint: "Still preparing" },
];

export const BAND_OPTIONS = [5.0, 5.5, 6.0, 6.5, 7.0, 7.5, 8.0, 8.5, 9.0];

export const COUNTRY_OPTIONS: Array<{ value: string; label: string; flag: string }> = [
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

export const TIMING_OPTIONS: Array<{
  value: IntakeTiming;
  label: string;
  hint: string;
}> = [
  { value: "asap", label: "Next intake", hint: "within 6 months" },
  { value: "this-year", label: "This year", hint: "still deciding the term" },
  { value: "next-year", label: "Next year", hint: "planning ahead" },
  { value: "exploring", label: "Just exploring", hint: "no date yet" },
];

const STORAGE_KEY = "imora.admission.intake.v1";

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

/** Notifies same-tab subscribers; the native `storage` event only fires cross-tab. */
const INTAKE_EVENT = "imora:admission-intake";

function parseRaw(raw: string | null): AdmissionIntake | null {
  if (!raw) return null;
  try {
    return sanitizeIntake(JSON.parse(raw));
  } catch {
    return null; // corrupt JSON
  }
}

function rawFromStorage(): string | null {
  try {
    return localStorage.getItem(STORAGE_KEY);
  } catch {
    return null; // private mode
  }
}

/** Read the guest/local copy. Returns null when absent or corrupt. */
export function readLocalIntake(): AdmissionIntake | null {
  if (typeof window === "undefined") return null;
  return parseRaw(rawFromStorage());
}

export function writeLocalIntake(intake: AdmissionIntake): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(intake));
  } catch {
    /* private mode — this session still renders from the snapshot below */
  }
  window.dispatchEvent(new Event(INTAKE_EVENT));
}

export function clearLocalIntake(): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* ignore */
  }
  window.dispatchEvent(new Event(INTAKE_EVENT));
}

// ── useSyncExternalStore adapter ────────────────────────────────────────────
// localStorage is the store; React just subscribes. That keeps the intake out
// of component state entirely, so nothing has to setState-in-effect to adopt a
// value, and two open tabs stay in agreement.

let snapshotRaw: string | null = null;
let snapshotValue: AdmissionIntake | null = null;
let snapshotPrimed = false;

/** Referentially stable between writes — required by useSyncExternalStore. */
export function getLocalIntakeSnapshot(): AdmissionIntake | null {
  const raw = rawFromStorage();
  if (!snapshotPrimed || raw !== snapshotRaw) {
    snapshotPrimed = true;
    snapshotRaw = raw;
    snapshotValue = parseRaw(raw);
  }
  return snapshotValue;
}

/** Server/first-paint snapshot — there is no localStorage to read yet. */
export function getServerIntakeSnapshot(): AdmissionIntake | null {
  return null;
}

export function subscribeLocalIntake(onChange: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  window.addEventListener("storage", onChange);
  window.addEventListener(INTAKE_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(INTAKE_EVENT, onChange);
  };
}

/**
 * Which hero the hub should render.
 * "ready"  → sealed envelope + walkthrough video (they have a score to apply with)
 * "prep"   → practice-test CTA instead (booked or not started)
 */
export function heroVariant(intake: AdmissionIntake | null): "ready" | "prep" {
  return intake?.testStatus === "taken" ? "ready" : "prep";
}

/** Human label for a country token. */
export function countryLabel(value: string): string {
  return COUNTRY_OPTIONS.find((c) => c.value === value)?.label ?? value;
}
