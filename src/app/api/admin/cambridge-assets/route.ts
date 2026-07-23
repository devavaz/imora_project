import { NextResponse } from "next/server";
import { getUser } from "@/lib/auth-server";
import { isAdminUser, isOwner } from "@/lib/admin";
import { getCambridgeCatalog } from "@/data/cambridge/queries";
import {
  enumerateSlots,
  isValidAssetSlotId,
  type AssetSlot,
} from "@/data/cambridge/asset-slots";
import {
  getAssetOverrideDocs,
  uploadAssetOverride,
  deleteAssetOverride,
} from "@/lib/cambridge-assets";

export const dynamic = "force-dynamic";

/**
 * Auth for admin asset mutations.
 *
 * - 401 when there is no valid session cookie → client can re-mint + retry
 * - 403 when signed in but not admin/owner
 *
 * Intentionally does NOT use `checkRevoked: true`. That option hits Firebase's
 * Auth backend on every call and was a common source of intermittent 403s
 * (network blip → verify throws → treated as "not logged in"). Cryptographic
 * session-cookie verify is enough for image override uploads.
 */
async function requireAdmin(): Promise<
  | { ok: true; user: NonNullable<Awaited<ReturnType<typeof getUser>>> }
  | { ok: false; response: NextResponse }
> {
  const user = await getUser();
  if (!user) {
    return {
      ok: false,
      response: NextResponse.json(
        {
          error:
            "Not signed in — session cookie missing. Sign in again, then retry upload.",
        },
        { status: 401 },
      ),
    };
  }
  if (!isAdminUser(user)) {
    return {
      ok: false,
      response: NextResponse.json(
        {
          error: isOwner(user.email)
            ? "Owner email matched but session has no admin claim — run: node scripts/set-admin.mjs avazbeksj@gmail.com then sign out/in"
            : `Forbidden — signed in as ${user.email ?? user.uid}, not admin. Grant with: node scripts/set-admin.mjs <email-or-uid>`,
        },
        { status: 403 },
      ),
    };
  }
  return { ok: true, user };
}

// GET — every image slot across all books, with its current (override or default) URL.
export async function GET() {
  const gate = await requireAdmin();
  if (!gate.ok) return gate.response;
  try {
    const [{ tests }, overrides] = await Promise.all([getCambridgeCatalog(), getAssetOverrideDocs()]);
    const slots: (AssetSlot & { overridden: boolean; currentUrl: string; updatedAt: string | null })[] = [];
    for (const row of tests) {
      for (const slot of enumerateSlots(row.data)) {
        const ov = overrides[slot.id];
        slots.push({
          ...slot,
          overridden: !!ov,
          currentUrl: ov?.url ?? slot.defaultUrl,
          updatedAt: ov?.updatedAt ?? null,
        });
      }
    }
    // Group-friendly order: by book, test, kind.
    slots.sort((a, b) => a.bookId.localeCompare(b.bookId) || a.testNumber - b.testNumber || a.kind.localeCompare(b.kind) || a.index - b.index);
    return NextResponse.json({ slots });
  } catch (error) {
    console.error("[admin.cambridge-assets] GET failed:", error);
    return NextResponse.json({ error: "Could not load assets" }, { status: 500 });
  }
}

// POST (multipart) — upload a replacement image for a slot. fields: slot, file.
export async function POST(req: Request) {
  const gate = await requireAdmin();
  if (!gate.ok) return gate.response;
  try {
    const form = await req.formData();
    const slot = String(form.get("slot") ?? "").trim();
    const file = form.get("file");
    if (!isValidAssetSlotId(slot)) {
      return NextResponse.json(
        {
          error:
            "Invalid slot id — open the map/diagram from a full exam or drill that has a slot (e.g. cambridge-19__test-1__map-2 or drill__script-id__map)",
        },
        { status: 400 },
      );
    }
    if (!(file instanceof File)) return NextResponse.json({ error: "No file" }, { status: 400 });
    const mime = (file.type || "").toLowerCase();
    if (!mime.startsWith("image/")) {
      return NextResponse.json(
        { error: "File must be an image (PNG, JPG, or WebP)" },
        { status: 400 },
      );
    }
    if (mime.includes("heic") || mime.includes("heif")) {
      return NextResponse.json(
        {
          error:
            "HEIC/HEIF is not supported — export as JPG or PNG first",
        },
        { status: 400 },
      );
    }
    if (file.size > 8 * 1024 * 1024) {
      return NextResponse.json(
        { error: "Image too large (max 8MB) — try a smaller PNG/JPG" },
        { status: 400 },
      );
    }
    if (file.size === 0) {
      return NextResponse.json({ error: "Empty file" }, { status: 400 });
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const override = await uploadAssetOverride(slot, buffer, file.type || "image/png");
    return NextResponse.json({ ok: true, ...override });
  } catch (error) {
    console.error("[admin.cambridge-assets] POST failed:", error);
    const message =
      error instanceof Error && error.message
        ? error.message
        : "Could not upload asset";
    // Surface config errors (missing R2, etc.) so the admin can act on them.
    const isConfig =
      /R2_|NEXT_PUBLIC_R2|not set|credentials/i.test(message);
    return NextResponse.json(
      { error: isConfig ? message : "Could not upload asset" },
      { status: 500 },
    );
  }
}

// DELETE ?slot=… — revert a slot to its default image.
export async function DELETE(req: Request) {
  const gate = await requireAdmin();
  if (!gate.ok) return gate.response;
  try {
    const slot = (new URL(req.url).searchParams.get("slot") ?? "").trim();
    if (!isValidAssetSlotId(slot)) {
      return NextResponse.json({ error: "Invalid or missing slot id" }, { status: 400 });
    }
    await deleteAssetOverride(slot);
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("[admin.cambridge-assets] DELETE failed:", error);
    return NextResponse.json({ error: "Could not delete asset" }, { status: 500 });
  }
}
