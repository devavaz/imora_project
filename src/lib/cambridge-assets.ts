import { randomUUID } from "node:crypto";
import { adminDb, adminStorage } from "@/lib/firebase/admin";
import { cached, invalidateContentCache } from "@/lib/content-cache";

// Server-only management of Cambridge image overrides. Overrides live in the
// Firestore `cambridge_assets` collection (doc id = slot id) and replaced files
// live in Firebase Storage under `cambridge/overrides/`. The query layer
// (getCambridgeTest) applies these so every exam page shows the new image with
// no redeploy.

export interface AssetOverride {
  url: string;
  path: string;       // storage object path
  updatedAt: string;
}

/** All overrides as a flat { slotId: url } map (cached in-process). */
export async function getAssetOverrideUrls(): Promise<Record<string, string>> {
  return cached(
    "cambridge:asset-overrides",
    async () => {
      const snap = await adminDb.collection("cambridge_assets").get();
      const out: Record<string, string> = {};
      snap.docs.forEach((d) => {
        const x = d.data() as AssetOverride;
        if (x?.url) out[d.id] = x.url;
      });
      return out;
    },
    60_000,
    ["cambridge-content"],
  );
}

/** Full override docs (for the admin manager — includes storage path + time). */
export async function getAssetOverrideDocs(): Promise<Record<string, AssetOverride>> {
  const snap = await adminDb.collection("cambridge_assets").get();
  const out: Record<string, AssetOverride> = {};
  snap.docs.forEach((d) => { out[d.id] = d.data() as AssetOverride; });
  return out;
}

/**
 * Upload an image for a slot to Storage and record the override.
 * Uses a Firebase download token so the URL is permanently public without ACLs.
 */
export async function uploadAssetOverride(
  slot: string,
  buffer: Buffer,
  contentType: string,
): Promise<AssetOverride> {
  const ext = contentType.includes("png") ? "png" : contentType.includes("webp") ? "webp" : contentType.includes("svg") ? "svg" : "jpg";
  const objectPath = `cambridge/overrides/${slot}-${Date.now()}.${ext}`;
  const token = randomUUID();
  const bucket = adminStorage.bucket();
  const file = bucket.file(objectPath);

  await file.save(buffer, {
    resumable: false,
    metadata: { contentType, metadata: { firebaseStorageDownloadTokens: token } },
  });

  const url = `https://firebasestorage.googleapis.com/v0/b/${bucket.name}/o/${encodeURIComponent(objectPath)}?alt=media&token=${token}`;
  const override: AssetOverride = { url, path: objectPath, updatedAt: new Date().toISOString() };

  await adminDb.collection("cambridge_assets").doc(slot).set(override);
  invalidateContentCache("cambridge:asset-overrides");
  // Bust the affected test so the new image shows immediately.
  const m = slot.match(/^(.+)__test-(\d+)__/);
  if (m) invalidateContentCache(`cambridge:test:${m[1]}:${m[2]}`);
  invalidateContentCache("cambridge:catalog");
  return override;
}

/** Remove an override (revert to the default image). */
export async function deleteAssetOverride(slot: string): Promise<void> {
  const ref = adminDb.collection("cambridge_assets").doc(slot);
  const doc = await ref.get();
  if (doc.exists) {
    const x = doc.data() as AssetOverride;
    if (x?.path) { try { await adminStorage.bucket().file(x.path).delete(); } catch {} }
    await ref.delete();
  }
  invalidateContentCache("cambridge:asset-overrides");
  const m = slot.match(/^(.+)__test-(\d+)__/);
  if (m) invalidateContentCache(`cambridge:test:${m[1]}:${m[2]}`);
  invalidateContentCache("cambridge:catalog");
}
