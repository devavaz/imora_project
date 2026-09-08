import { beforeEach, describe, expect, it, vi } from "vitest";

const store = vi.hoisted(() => ({
  get: vi.fn(), txGet: vi.fn(), update: vi.fn(), collection: vi.fn(), doc: vi.fn(), transaction: vi.fn(),
}));
vi.mock("@/lib/db", () => ({
  db: { collection: store.collection, runTransaction: store.transaction },
  FieldValue: { arrayUnion: (...items: unknown[]) => ({ _fv: "arrayUnion", items }) },
}));

import { addBookmark, listBookmarks, removeBookmark } from "./bookmarks.server";
import { parseBookmarkInput } from "./bookmarks";

const first = parseBookmarkInput({ question_id: 42 }, "now");
const second = parseBookmarkInput({ question_id: "next" }, "now");
const ref = { get: store.get };

beforeEach(() => {
  vi.resetAllMocks();
  store.collection.mockReturnValue({ doc: store.doc });
  store.doc.mockReturnValue(ref);
  store.transaction.mockImplementation(async (fn) => fn({ get: store.txGet, update: store.update }));
});

describe("bookmarks repository", () => {
  it("reads and filters DELETE's numeric ID inside the transaction, using the latest locked state", async () => {
    // The unlocked read is deliberately stale: using it would erase 'next'.
    store.get.mockResolvedValue({ exists: true, data: () => ({ bookmarks: [first] }) });
    store.txGet.mockResolvedValue({ exists: true, data: () => ({ bookmarks: [first, second], xp: 50 }) });
    await removeBookmark("owner", "42");
    expect(store.collection).toHaveBeenCalledWith("profiles");
    expect(store.doc).toHaveBeenCalledWith("owner");
    expect(store.get).not.toHaveBeenCalled();
    expect(store.txGet).toHaveBeenCalledWith(ref);
    expect(store.update).toHaveBeenCalledWith(ref, { bookmarks: [second] });
  });

  it("adds only the bookmark field after locking the existing profile", async () => {
    store.txGet.mockResolvedValue({ exists: true, data: () => ({ bookmarks: [first], xp: 50 }) });
    await addBookmark("owner", second);
    expect(store.get).not.toHaveBeenCalled();
    expect(store.update).toHaveBeenCalledWith(ref, { bookmarks: { _fv: "arrayUnion", items: [second] } });
  });

  it("fails before writing when stored bookmarks are corrupt", async () => {
    store.txGet.mockResolvedValue({ exists: true, data: () => ({ bookmarks: [first, {}] }) });
    await expect(removeBookmark("owner", "42")).rejects.toThrow("Invalid stored bookmark");
    expect(store.update).not.toHaveBeenCalled();
  });

  it("keeps missing-profile reads empty and refuses to create profiles during mutations", async () => {
    const missing = { exists: false, data: () => ({}) };
    store.get.mockResolvedValue(missing);
    store.txGet.mockResolvedValue(missing);
    await expect(listBookmarks("missing")).resolves.toEqual([]);
    await expect(addBookmark("missing", first)).rejects.toThrow("Profile does not exist");
    await expect(removeBookmark("missing", "42")).rejects.toThrow("Profile does not exist");
    expect(store.update).not.toHaveBeenCalled();
  });
});
