import "server-only";

import { db, FieldValue } from "@/lib/db";
import { readBookmarks, type Bookmark } from "./bookmarks";

export async function listBookmarks(uid: string): Promise<Bookmark[]> {
  const doc = await db.collection("profiles").doc(uid).get();
  return readBookmarks(doc.data().bookmarks as unknown);
}

export async function addBookmark(uid: string, bookmark: Bookmark): Promise<void> {
  const ref = db.collection("profiles").doc(uid);
  await db.runTransaction(async (tx) => {
    const doc = await tx.get(ref);
    if (!doc.exists) throw new Error("Profile does not exist");
    readBookmarks(doc.data().bookmarks as unknown);
    tx.update(ref, { bookmarks: FieldValue.arrayUnion(bookmark) });
  });
}

export async function removeBookmark(uid: string, id: string): Promise<void> {
  const ref = db.collection("profiles").doc(uid);
  await db.runTransaction(async (tx) => {
    // Read under the row lock, so a simultaneous add cannot be lost when this
    // filtered list replaces the field. An atomic UPDATE alone is insufficient.
    const doc = await tx.get(ref);
    if (!doc.exists) throw new Error("Profile does not exist");
    const bookmarks = readBookmarks(doc.data().bookmarks as unknown);
    tx.update(ref, { bookmarks: bookmarks.filter((bookmark) => String(bookmark.id) !== id) });
  });
}
