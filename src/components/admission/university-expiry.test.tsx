import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { UniversityList } from "./UniversityList";
import { toListRow, type UniRow } from "@/lib/admission/university-row";

// UniversityList reaches the sign-in state, whose module initialises Firebase
// with the public config — absent in tests, and fatal at import.
vi.mock("@/lib/firebase/client", () => ({ app: {}, auth: {} }));

/**
 * A deadline that has passed must never be presented as the next one.
 *
 * This is the defect these tests exist for, and it shipped: on 2026-09-16 four
 * records carried dates already behind us, the lowest-band of them was the
 * first row on the page, and the detail panel said in words that the date
 * "is the next application deadline". Nothing in the app compared a deadline
 * to the current date anywhere.
 *
 * The data half of the fix rots again on its own — a record correct today
 * expires in March with nobody touching it — so the guard that matters is this
 * one, in the renderer, which holds whether or not anybody noticed.
 *
 * `today` is a prop rather than a clock read inside the component: this is
 * server-rendered and then hydrated, and a browser an hour ahead of the build
 * would disagree with the markup and tear the tree down.
 */

const BASE: UniRow = {
  id: "example-ba",
  name: "Example University",
  city: "Example City",
  country: "de",
  type: "public",
  level: "bachelor",
  band: 6.5,
  altProof: [],
  tuition: { usd: 350, local: "€172 semester fee" },
  scholarship: null,
  livingUsd: 1150,
  deadline: "2027-01-15",
  intake: "October",
  language: "English",
  acceptance: null,
  programs: [{ name: "Computer Science" }],
  packageSlug: "germany",
  website: "https://example.edu",
  sources: [
    { fields: ["band"], title: "Entry", url: "https://example.edu/entry", checked: "2026-01-01" },
    { fields: ["tuition"], title: "Fees", url: "https://example.edu/fees", checked: "2026-01-01" },
    { fields: ["deadline"], title: "Dates", url: "https://example.edu/dates", checked: "2026-01-01" },
  ],
};

const TODAY = "2026-09-16";
const expired = (over: Partial<UniRow> = {}): UniRow => ({
  ...BASE,
  deadline: "2026-09-15",
  ...over,
});

const render = (rows: UniRow[]) =>
  renderToStaticMarkup(
    <UniversityList universities={rows.map(toListRow)} sample={false} today={TODAY} />,
  );

describe("an expired deadline in the list", () => {
  it("is labelled as passed", () => {
    expect(render([expired()])).toContain("passed");
  });

  it("is struck through rather than printed like any other date", () => {
    expect(render([expired()])).toContain("line-through");
  });

  it("leaves a future deadline alone", () => {
    const html = render([BASE]);
    expect(html).toContain("15 Jan 2027");
    expect(html).not.toContain("line-through");
    expect(html).not.toContain(">passed<");
  });

  /** The boundary: a deadline is good until the end of its own day. */
  it("treats today itself as still open", () => {
    expect(render([{ ...BASE, deadline: TODAY }])).not.toContain(">passed<");
  });
});
