import { describe, expect, it } from "vitest";

import { parseCompletionReply } from "./completion-store";

describe("parseCompletionReply", () => {
  it("reads the three lists and the account from GET /api/completion", () => {
    expect(
      parseCompletionReply({
        ids: ["d1", 2, "d2"],
        keys: ["reading:c18/t1:full"],
        episodeIds: ["ep-1"],
        uid: "u1",
      }),
    ).toEqual({
      ids: ["d1", "d2"],
      keys: ["reading:c18/t1:full"],
      episodeIds: ["ep-1"],
      uid: "u1",
    });
  });

  it("treats a missing body as empty lists, not an error", () => {
    expect(parseCompletionReply({})).toEqual({
      ids: [],
      keys: [],
      episodeIds: [],
      uid: null,
    });
  });

  it("rejects a non-object", () => {
    expect(parseCompletionReply(null)).toBeNull();
    expect(parseCompletionReply("nope")).toBeNull();
  });
});
