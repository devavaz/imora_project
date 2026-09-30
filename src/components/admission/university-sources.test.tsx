import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { UniversityList } from "./UniversityList";
import { toListRow, type UniRow } from "@/lib/admission/university-row";

// UniversityList reaches the sign-in state, whose module initialises Firebase
// with the public config — absent in tests, and fatal at import.
vi.mock("@/lib/firebase/client", () => ({ app: {}, auth: {} }));

/**
 * The citation seam, asserted on markup.
 *
 * The whole promise of the researched corpus is that a reader can check a
 * figure, and the whole promise of the sample fixture is that it never
 * pretends to be checkable. Those are two behaviours of the same component
 * separated by one field, which is exactly the kind of thing that survives a
 * refactor in one branch and quietly dies in the other.
 *
 * Static markup only — no interaction — so this covers what is rendered, and
 * the panel's open/closed behaviour stays a browser concern.
 */

const CITED: UniRow = {
  id: "example-ba",
  name: "Example University",
  city: "Example City",
  country: "de",
  type: "public",
  level: "bachelor",
  band: 6.5,
  altProof: ["TOEFL iBT 88"],
  tuition: { usd: 350, local: "€172 semester fee" },
  scholarship: {
    name: "Global Scholarship",
    usd: 2000,
    local: "€1,850 / year",
    coveragePercent: 70,
  },
  livingUsd: 1150,
  deadline: "2027-01-15",
  intake: "October",
  language: "English & German",
  acceptance: 8,
  programs: [{ name: "Informatics", isced: "0613" }, { name: "Physics", isced: "0533" }],
  website: "https://example.de/en/study",
  sources: [
    {
      fields: ["band", "altProof"],
      title: "Language requirements for international applicants",
      url: "https://www.example.de/en/studies/language-requirements",
      checked: "2026-09-08",
    },
    {
      fields: ["tuition", "scholarship", "deadline"],
      title: "Fees and application dates",
      url: "https://example.de/en/studies/fees",
      checked: "2026-09-08",
    },
  ],
  updated: "2026-09-08",
};

/**
 * A fixed "today" for every render below. These tests are about citations, and
 * a real clock would quietly change what they assert the day a fixture's
 * deadline passes.
 */
const TODAY = "2026-01-01";

const SAMPLE: UniRow = { ...CITED, id: "sample-ba", sources: undefined };

/** The same university at the other level — two rows, two sets of figures. */
const MASTER: UniRow = {
  ...CITED,
  id: "example-ma",
  level: "master",
  band: 7,
  deadline: "2027-05-31",
  programs: [{ name: "Data Engineering" }, { name: "Robotics" }],
};

describe("the sample banner", () => {
  it("appears only when the list is running on the fixture", () => {
    const withSample = renderToStaticMarkup(
      <UniversityList universities={[SAMPLE].map(toListRow)} sample today={TODAY} />,
    );
    const withCorpus = renderToStaticMarkup(
      <UniversityList universities={[CITED].map(toListRow)} sample={false} today={TODAY} />,
    );
    expect(withSample).toContain("Sample data.");
    expect(withCorpus).not.toContain("Sample data.");
  });
});

describe("the degree filter", () => {
  it("shows bachelor's rows by default and hides the master's row", () => {
    const html = renderToStaticMarkup(
      <UniversityList universities={[CITED, MASTER].map(toListRow)} sample={false} today={TODAY} />,
    );
    /* Both rows are the same university, so what tells them apart is their
       figures: the bachelor's deadline is on screen and the master's is not. */
    expect(html).toContain("15 Jan 2027");
    expect(html).not.toContain("31 May 2027");
  });
});

describe("a researched row", () => {
  /* The panel is mounted on open, so a closed list has no citations in its
     markup — which is itself worth pinning: the list ships the rows, not a
     screenful of expanded detail per university. */
  it("keeps the citations out of the closed list", () => {
    const html = renderToStaticMarkup(
      <UniversityList universities={[CITED].map(toListRow)} sample={false} today={TODAY} />,
    );
    expect(html).not.toContain("Fees and application dates");
  });

  it("shows scholarship coverage and name in the comparison table", () => {
    const html = renderToStaticMarkup(
      <UniversityList universities={[CITED].map(toListRow)} sample={false} today={TODAY} />,
    );
    expect(html).toContain("Scholarship");
    expect(html).toContain("70%");
    expect(html).toContain("Global Scholarship");
  });

  it("carries a source for each figure the page will not publish uncited", () => {
    for (const field of ["band", "tuition", "deadline"] as const) {
      expect(
        CITED.sources?.some((s) => s.fields.includes(field)),
        `no source for ${field}`,
      ).toBe(true);
    }
    expect(CITED.sources?.some((s) => s.fields.includes("scholarship"))).toBe(true);
  });
});
