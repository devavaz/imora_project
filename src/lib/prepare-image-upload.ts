/**
 * Client-side prep for admin chart/map uploads.
 *
 * Screenshots and phone photos often exceed the API's 8MB limit or arrive as
 * HEIC (which browsers can't display). We validate early, downscale huge
 * dimensions, and re-encode oversized files so Replace succeeds more often.
 */

const MAX_BYTES = 8 * 1024 * 1024;
const MAX_DIM = 2200;
const TARGET_BYTES = 2.5 * 1024 * 1024;

const ALLOWED_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/jpg",
  "image/webp",
  "image/gif",
  "image/svg+xml",
]);

function extFromType(type: string): string {
  if (type.includes("png")) return "png";
  if (type.includes("webp")) return "webp";
  if (type.includes("gif")) return "gif";
  if (type.includes("svg")) return "svg";
  return "jpg";
}

function loadImageFromFile(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new window.Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Could not read this image — try PNG or JPG instead"));
    };
    img.src = url;
  });
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  type: string,
  quality?: number,
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error("Could not encode image"));
      },
      type,
      quality,
    );
  });
}

async function downscaleIfNeeded(file: File): Promise<File> {
  // SVG stays as-is (vector).
  if (file.type === "image/svg+xml") return file;

  let img: HTMLImageElement;
  try {
    img = await loadImageFromFile(file);
  } catch {
    // If we can't decode (rare), pass through and let the server reject.
    return file;
  }

  const w = img.naturalWidth || img.width;
  const h = img.naturalHeight || img.height;
  if (!w || !h) return file;

  const needsResize = w > MAX_DIM || h > MAX_DIM;
  const needsReencode = file.size > TARGET_BYTES;

  if (!needsResize && !needsReencode) return file;

  const scale = needsResize ? Math.min(1, MAX_DIM / Math.max(w, h)) : 1;
  const tw = Math.max(1, Math.round(w * scale));
  const th = Math.max(1, Math.round(h * scale));

  const canvas = document.createElement("canvas");
  canvas.width = tw;
  canvas.height = th;
  const ctx = canvas.getContext("2d");
  if (!ctx) return file;
  ctx.drawImage(img, 0, 0, tw, th);

  // Prefer the original format when it stays small; otherwise JPEG for photos.
  const preferPng = file.type === "image/png" || file.type === "image/webp";
  let outType = preferPng && file.size <= TARGET_BYTES ? file.type : "image/jpeg";
  if (outType === "image/jpg") outType = "image/jpeg";

  let quality = 0.88;
  let blob = await canvasToBlob(canvas, outType, quality);

  // Progressive quality drop if still huge.
  while (blob.size > MAX_BYTES && quality > 0.5) {
    quality -= 0.1;
    outType = "image/jpeg";
    blob = await canvasToBlob(canvas, outType, quality);
  }

  if (blob.size > MAX_BYTES) {
    throw new Error(
      `Image is still too large after compression (${(blob.size / 1024 / 1024).toFixed(1)}MB). Use a smaller PNG/JPG under 8MB.`,
    );
  }

  const base = file.name.replace(/\.[^.]+$/, "") || "chart";
  return new File([blob], `${base}.${extFromType(outType)}`, {
    type: outType,
    lastModified: Date.now(),
  });
}

/**
 * Validate + optionally compress a user-picked image for admin upload.
 * Throws a user-facing Error on hard failures.
 */
export async function prepareImageForUpload(file: File): Promise<File> {
  const type = (file.type || "").toLowerCase();

  if (!type.startsWith("image/")) {
    throw new Error("Please choose an image file (PNG, JPG, or WebP)");
  }

  if (
    type.includes("heic") ||
    type.includes("heif") ||
    /\.heic$/i.test(file.name) ||
    /\.heif$/i.test(file.name)
  ) {
    throw new Error(
      "HEIC/HEIF photos aren't supported — export as JPG or PNG first (iPhone: Settings → Camera → Most Compatible)",
    );
  }

  if (type && !ALLOWED_TYPES.has(type) && type !== "image/jpg") {
    // Allow unknown image/* through resize path; reject odd formats early if empty name.
    if (!type.startsWith("image/")) {
      throw new Error("Unsupported image type — use PNG, JPG, or WebP");
    }
  }

  if (file.size > 40 * 1024 * 1024) {
    throw new Error("Image is far too large (over 40MB). Pick a smaller file.");
  }

  return downscaleIfNeeded(file);
}

export const IMAGE_UPLOAD_MAX_BYTES = MAX_BYTES;
