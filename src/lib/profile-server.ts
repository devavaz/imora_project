// Profile resolution + auto-provisioning, shared by every route that needs
// the user's profile doc. Previously three routes each had their own copy
// with *different* default field sets, so which fields a new profile started
// with depended on which page the user happened to load first.

import { adminAuth, adminDb } from "@/lib/firebase/admin";
import { isProActive } from "@/lib/plans";

export interface SessionUserLike {
  uid: string;
  name?: string;
  email?: string;
}

/** Superset of the defaults the old per-route copies used. */
function defaultProfile(displayName: string, email: string) {
  const now = new Date().toISOString();
  // lastLoginDate is a local calendar day (YYYY-MM-DD), not an ISO timestamp —
  // leave unset so the first real login/claim advances the streak cleanly.
  return {
    displayName,
    email,
    xp: 0,
    coins: 0,
    streak: 0,
    longest_streak: 0,
    level: 1,
    joined_date: now,
    lastLoginDate: null as string | null,
    completedLessons: 0,
    claimedRewards: [] as string[],
    bookmarks: [] as unknown[],
    todos: [] as unknown[],
    notes: "",
    satTestDate: "",
  };
}

/**
 * Resolves profile data from an already-fetched snapshot, creating the doc on
 * first touch. Takes the snapshot (not the uid) so routes keep their existing
 * parallel `Promise.all` reads — this function never re-reads the doc.
 *
 * The Auth user record is only fetched (network call) when we actually have
 * to provision, or to repair a profile stuck with the "Student" placeholder
 * name — never on the routine path.
 */
export async function resolveProfile(
  user: SessionUserLike,
  profileDoc: FirebaseFirestore.DocumentSnapshot,
): Promise<FirebaseFirestore.DocumentData> {
  if (!profileDoc.exists) {
    // Session cookie may not carry displayName yet if the account was just
    // created — the Auth record is fresher.
    const freshUser = await adminAuth.getUser(user.uid);
    const profileData = defaultProfile(
      freshUser.displayName || user.name || "Student",
      user.email || "",
    );
    await adminDb.collection("profiles").doc(user.uid).set(profileData);
    return profileData;
  }

  const profileData = profileDoc.data()!;
  if (profileData.displayName === "Student") {
    // Repair profiles created before the displayName was available.
    const freshUser = await adminAuth.getUser(user.uid);
    if (freshUser.displayName) {
      profileData.displayName = freshUser.displayName;
      await adminDb
        .collection("profiles")
        .doc(user.uid)
        .update({ displayName: freshUser.displayName });
    }
  }

  // Authoritative Pro flag for every consumer of resolveProfile (home, profile).
  // Expired subs are treated as free even if isPro was left true in Firestore.
  const active = isProActive(profileData);
  if (profileData.isPro === true && !active) {
    profileData.isPro = false;
    // Best-effort clear so the next read is cheap; never block profile resolution.
    adminDb
      .collection("profiles")
      .doc(user.uid)
      .set({ isPro: false }, { merge: true })
      .catch((e) => console.error("pro expiry clear failed:", e));
  } else {
    profileData.isPro = active;
  }

  return profileData;
}
