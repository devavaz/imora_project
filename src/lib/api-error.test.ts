import { afterEach, describe, expect, it, vi } from "vitest";

import {
  apiBadGateway,
  apiBadRequest,
  apiError,
  apiForbidden,
  apiNotFound,
  apiUnauthorized,
  apiUnavailable,
} from "./api-error";

async function body(res: Response): Promise<{ error: string }> {
  return (await res.json()) as { error: string };
}

describe("api-error helpers", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("returns a safe 500 without leaking the thrown value", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const res = apiError(new Error("index hint xyz"), "Could not load");
    expect(res.status).toBe(500);
    expect(await body(res)).toEqual({ error: "Could not load" });
    expect(console.error).toHaveBeenCalledOnce();
  });

  it("covers the standard client-error statuses", async () => {
    expect(apiBadRequest("Missing id").status).toBe(400);
    expect(await body(apiBadRequest("Missing id"))).toEqual({ error: "Missing id" });

    expect(apiUnauthorized().status).toBe(401);
    expect(await body(apiUnauthorized())).toEqual({ error: "Unauthorized" });

    expect(apiForbidden("Pro required").status).toBe(403);
    expect(await body(apiForbidden("Pro required"))).toEqual({ error: "Pro required" });

    expect(apiNotFound().status).toBe(404);
    expect(await body(apiNotFound("Drill not found"))).toEqual({ error: "Drill not found" });

    expect(apiUnavailable("Grading is not configured").status).toBe(503);
    expect(await body(apiUnavailable("Grading is not configured"))).toEqual({
      error: "Grading is not configured",
    });

    expect(apiBadGateway("AI upstream error").status).toBe(502);
    expect(await body(apiBadGateway("AI upstream error"))).toEqual({
      error: "AI upstream error",
    });
  });
});
