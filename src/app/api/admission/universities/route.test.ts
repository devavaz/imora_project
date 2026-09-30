import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * The gate in front of the full universities list.
 *
 * The page is static and carries six preview rows; everything else reaches the
 * browser only through this route. So the property worth pinning is not "Pro
 * gets rows" but "a free reader gets a 403 with nothing in it" — and that the
 * corpus is not even read for them.
 */

let pro = false;
const listRows = vi.fn(async () => ({
  rows: [{ id: "x-ba", name: "X University", sourceCount: 2 }],
  source: "corpus" as const,
}));
const sources = vi.fn(async (id: string) =>
  id === "x-ba" ? [{ fields: ["band"], title: "Entry", url: "https://x.example", checked: "2026-01-01" }] : null,
);

vi.mock("@/lib/pro/session", () => ({ canUseProFeature: async () => pro }));
vi.mock("@/lib/content/universities", () => ({
  getUniversityListRows: () => listRows(),
  getUniversitySources: (id: string) => sources(id),
}));

import { GET } from "./route";

const get = (qs = "") => GET(new Request(`https://imora.uz/api/admission/universities${qs}`));

beforeEach(() => {
  pro = false;
  listRows.mockClear();
  sources.mockClear();
});

describe("GET /api/admission/universities", () => {
  it("answers a free reader 403 with no rows, without reading the corpus", async () => {
    const res = await get("?u=someone");
    expect(res.status).toBe(403);
    const body = await res.json();
    expect(body).not.toHaveProperty("rows");
    expect(JSON.stringify(body)).not.toContain("X University");
    expect(listRows).not.toHaveBeenCalled();
  });

  it("refuses a free reader a row's sources too", async () => {
    const res = await get("?id=x-ba");
    expect(res.status).toBe(403);
    expect(sources).not.toHaveBeenCalled();
  });

  it("gives a Pro reader the list, privately cacheable", async () => {
    pro = true;
    const res = await get();
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.rows).toHaveLength(1);
    expect(body.sample).toBe(false);
    expect(body.today).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(res.headers.get("Cache-Control")).toMatch(/^private,/);
  });

  it("gives a Pro reader one row's sources, and 404 for an unknown id", async () => {
    pro = true;
    const ok = await get("?id=x-ba");
    expect(ok.status).toBe(200);
    expect((await ok.json()).sources).toHaveLength(1);
    expect((await get("?id=nope")).status).toBe(404);
  });
});
