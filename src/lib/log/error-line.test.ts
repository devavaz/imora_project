import { describe, expect, it } from "vitest";

import { errorLine, fingerprint, type ErrorLineEvent } from "./error-line";

const EVENTS: ErrorLineEvent[] = ["server_error", "api_error", "unhandled_rejection"];

const parse = (line: string) => JSON.parse(line) as Record<string, unknown>;

describe("fingerprint", () => {
  it("masks ids and digits so one fault groups into one countable thing", () => {
    const a = fingerprint("no profile for uid 7f3a91c40b22 at row 4821");
    const b = fingerprint("no profile for uid 0ab99c73de51 at row 12");
    expect(a).toBe(b);
    expect(a).toBe("no profile for uid <hex> at row <n>");
  });

  it("keeps distinct faults distinct", () => {
    expect(fingerprint("connection terminated")).not.toBe(fingerprint("statement timeout"));
  });

  it("is bounded, so one enormous message cannot become the group key", () => {
    expect(fingerprint("x".repeat(5000)).length).toBe(200);
  });
});

describe("errorLine", () => {
  /**
   * The point of the shared builder. `apiError` shipped without a
   * `fingerprint` while `onRequestError` had one, so the majority of this
   * app's errors were ungroupable and nothing failed. This is what fails now.
   */
  it.each(EVENTS)("gives %s the fields a drain groups by", (event) => {
    const row = parse(errorLine(event, new Error("boom on row 12")));
    expect(row.level).toBe("error");
    expect(row.event).toBe(event);
    expect(row.name).toBe("Error");
    expect(row.message).toBe("boom on row 12");
    expect(row.fingerprint).toBe("boom on row <n>");
    expect(row.stack).toEqual(expect.stringContaining("Error: boom on row 12"));
  });

  it("carries the cause withTransaction parks on a refused retry", () => {
    const err = new Error("transaction failed", { cause: new Error("57014 canceled") });
    expect(parse(errorLine("api_error", err)).cause).toBe("57014 canceled");
  });

  it("omits an absent cause rather than emitting null", () => {
    expect("cause" in parse(errorLine("api_error", new Error("plain")))).toBe(false);
  });

  it("takes the per-emitter extras and drops the ones a caller lacks", () => {
    const row = parse(
      errorLine("api_error", new Error("nope"), { status: 500, code: undefined }),
    );
    expect(row.status).toBe(500);
    expect("code" in row).toBe(false);
  });

  it("survives a non-Error throw, which is what unhandledRejection often is", () => {
    const row = parse(errorLine("unhandled_rejection", "just a string"));
    expect(row.message).toBe("just a string");
    expect(row.fingerprint).toBe("just a string");
  });

  it("caps message, cause and stack so one error cannot flood the stream", () => {
    const err = new Error("m".repeat(5000), { cause: new Error("c".repeat(5000)) });
    err.stack = "s".repeat(9000);
    const row = parse(errorLine("api_error", err));
    expect((row.message as string).length).toBe(500);
    expect((row.cause as string).length).toBe(300);
    expect((row.stack as string).length).toBe(2000);
  });

  it("emits one line — a drain reads these newline-delimited", () => {
    expect(errorLine("api_error", new Error("a\nb")).includes("\n")).toBe(false);
  });
});
