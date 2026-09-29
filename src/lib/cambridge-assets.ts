import { DeleteObjectCommand, PutObjectCommand } from "@aws-sdk/client-s3";
import { adminStorage } from "@/lib/firebase/admin";
import { db } from "@/lib/db";
import { revalidatePath } from "next/cache";
import { cached, invalidateContentCache } from "@/lib/content-cache";
import { getR2Client, R2_BUCKET } from "@/lib/r2";

// Server-only management of image overrides (maps, diagrams, writing charts).
// Metadata lives in Neon `cambridge_assets` (doc id = slot id).
// Files live on Cloudflare R2 under `cambridge/overrides/…` and are served via
// NEXT_PUBLIC_R2_PUBLIC_URL (same public domain as other Cambridge images).

export interface AssetOverride {
  url: string;
  path: string; // R2 object key (or legacy Firebase path)
  updatedAt: string;
  /** Storage backend — defaults to r2 for new uploads. */
  storage?: "r2" | "firebase";
}

const R2_PUBLIC = (process.env.NEXT_PUBLIC_R2_PUBLIC_URL ?? "").replace(/\/+$/, "");

function publicUrlForKey(key: string): string {
  if (!R2_PUBLIC) {
    throw new Error(
      "NEXT_PUBLIC_R2_PUBLIC_URL is not set — cannot build a public image URL for R2 uploads.",
    );
  }
  return `${R2_PUBLIC}/${key.replace(/^\/+/, "")}`;
}

function invalidateForSlot(slot: string) {
  invalidateContentCache("cambridge:asset-overrides");
  const m = slot.match(/^(.+)__test-(\d+)__/);
  if (m) {
    invalidateContentCache(`cambridge:test:${m[1]}:${m[2]}`);
    // The exam pages are ISR (see src/app/tests/(exam)/static-exam.ts) and
    // bake the image URLs in; drop the four cached pages for this test so the
    // new image shows on the next visit instead of after the hourly window.
    for (const skill of ["reading", "listening", "writing", "mock"]) {
      try {
        revalidatePath(`/tests/${skill}/${m[1]}/${m[2]}`);
      } catch {
        // Outside a Next request context (scripts, tests).
      }
    }
  }
  if (slot.startsWith("drill__")) {
    invalidateContentCache("drills-content");
  }
  invalidateContentCache("cambridge:catalog");
}

/** All overrides as a flat { slotId: url } map (cached in-process). */
export async function getAssetOverrideUrls(): Promise<Record<string, string>> {
  return cached(
    "cambridge:asset-overrides",
    async () => {
      const snap = await db.collection("cambridge_assets").get();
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
  const snap = await db.collection("cambridge_assets").get();
  const out: Record<string, AssetOverride> = {};
  snap.docs.forEach((d) => {
    out[d.id] = d.data() as AssetOverride;
  });
  return out;
}

/**
 * Upload an image for a slot to Cloudflare R2 and record the override in Firestore.
 */
export async function uploadAssetOverride(
  slot: string,
  buffer: Buffer,
  contentType: string,
): Promise<AssetOverride> {
  if (!R2_BUCKET) {
    throw new Error("R2_BUCKET is not set");
  }
  if (!R2_PUBLIC) {
    throw new Error(
      "NEXT_PUBLIC_R2_PUBLIC_URL is not set — admin image uploads need a public R2 domain",
    );
  }

  const ext = contentType.includes("png")
    ? "png"
    : contentType.includes("webp")
      ? "webp"
      : contentType.includes("svg")
        ? "svg"
        : contentType.includes("jpeg") || contentType.includes("jpg")
          ? "jpg"
          : "png";

  // Stable key per slot (overwrite) so we don't accumulate orphans; timestamp query for cache bust on URL if needed
  const objectKey = `cambridge/overrides/${slot}.${ext}`;
  const client = getR2Client();

  await client.send(
    new PutObjectCommand({
      Bucket: R2_BUCKET,
      Key: objectKey,
      Body: buffer,
      ContentType: contentType || `image/${ext}`,
      // Public bucket / custom domain serves these; Cache-Control helps CDN
      CacheControl: "public, max-age=3600",
    }),
  );

  // Cache-bust so browsers pick up a replacement for the same key
  const url = `${publicUrlForKey(objectKey)}?v=${Date.now()}`;
  const override: AssetOverride = {
    url,
    path: objectKey,
    updatedAt: new Date().toISOString(),
    storage: "r2",
  };

  // Best-effort: remove previous object if extension changed (different key)
  try {
    const prev = await db.collection("cambridge_assets").doc(slot).get();
    if (prev.exists) {
      const old = prev.data() as AssetOverride;
      if (old?.path && old.path !== objectKey) {
        await deleteStoredObject(old);
      }
    }
  } catch {
    /* ignore */
  }

  await db.collection("cambridge_assets").doc(slot).set(override);
  invalidateForSlot(slot);
  return override;
}

async function deleteStoredObject(x: AssetOverride): Promise<void> {
  if (!x.path) return;
  const isFirebase =
    x.storage === "firebase" ||
    x.url?.includes("firebasestorage.googleapis.com") ||
    (!x.storage && x.url?.includes("firebasestorage.googleapis.com"));

  if (isFirebase) {
    try {
      await adminStorage.bucket().file(x.path).delete();
    } catch {
      /* already gone */
    }
    return;
  }

  // R2 (default for new uploads; also treat non-firebase paths as R2)
  if (!R2_BUCKET) return;
  try {
    await getR2Client().send(
      new DeleteObjectCommand({
        Bucket: R2_BUCKET,
        Key: x.path,
      }),
    );
  } catch {
    /* ignore */
  }
}

/** Remove an override (revert to the default image). */
export async function deleteAssetOverride(slot: string): Promise<void> {
  const ref = db.collection("cambridge_assets").doc(slot);
  const doc = await ref.get();
  if (doc.exists) {
    const x = doc.data() as AssetOverride;
    await deleteStoredObject(x);
    await ref.delete();
  }
  invalidateForSlot(slot);
}
