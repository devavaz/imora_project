import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { UniversityList } from "./UniversityList";
import type { UniRow } from "@/lib/admission/university-row";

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
  livingUsd: 1150,
  deadline: "2027-01-15",
  intake: "October",
  language: "English & German",
  acceptance: 8,
  programs: ["Informatics", "Physics"],
  website: "https://example.de/en/study",
  sources: [
    {
      fields: ["band", "altProof"],
      title: "Language requirements for international applicants",
      url: "https://www.example.de/en/studies/language-requirements",
      checked: "2026-09-08",
    },
    {
      fields: ["tuition", "deadline"],
      title: "Fees and application dates",
      url: "https://example.de/en/studies/fees",
      checked: "2026-09-08",
    },
  ],
  updated: "2026-09-08",
};

const SAMPLE: UniRow = { ...CITED, id: "sample-ba", sources: undefined };

/** The same university at the other level — two rows, two sets of figures. */
const MASTER: UniRow = {
  ...CITED,
  id: "example-ma",
  level: "master",
  band: 7,
  deadline: "2027-05-31",
  programs: ["Data Engineering", "Robotics"],
};

describe("the sample banner", () => {
  it("appears only when the list is running on the fixture", () => {
    const withSample = renderToStaticMarkup(
      <UniversityList universities={[SAMPLE]} sample />,
    );
    const withCorpus = renderToStaticMarkup(
      <UniversityList universities={[CITED]} sample={false} />,
    );
    expect(withSample).toContain("Sample data.");
    expect(withCorpus).not.toContain("Sample data.");
  });
});

describe("the degree filter", () => {
  it("shows bachelor's rows by default and hides the master's row", () => {
    const html = renderToStaticMarkup(
      <UniversityList universities={[CITED, MASTER]} sample={false} />,
    );
    /* Both rows are the same university, so what tells them apart is their
       figures: the bachelor's deadline is on screen and the master's is not. */
    expect(html).toContain("15 Jan 2027");
    expect(html).not.toContain("31 May 2027");
  });

  it("counts distinct universities in the header, not rows", () => {
    const html = renderToStaticMarkup(
      <UniversityList universities={[CITED, MASTER]} sample={false} />,
    );
    expect(html).toContain("for 1");
    expect(html).toContain("university");
  });
});

describe("a researched row", () => {
  /* The panel is mounted on open, so a closed list has no citations in its
     markup — which is itself worth pinning: the list ships the rows, not a
     screenful of expanded detail per university. */
  it("keeps the citations out of the closed list", () => {
    const html = renderToStaticMarkup(
      <UniversityList universities={[CITED]} sample={false} />,
    );
    expect(html).not.toContain("Fees and application dates");
  });

  it("carries a source for each figure the page will not publish uncited", () => {
    for (const field of ["band", "tuition", "deadline"] as const) {
      expect(
        CITED.sources?.some((s) => s.fields.includes(field)),
        `no source for ${field}`,
      ).toBe(true);
    }
  });
});
