// HEIC to JPG conversion helpers.
//
// iPhone photos are saved as HEIC/HEIF, which Windows, many websites and
// older apps cannot open. Conversion runs entirely in the browser: first
// the browser's own image decoder is tried (Safari and some Chromium
// builds decode HEIC natively), and if that fails the heic2any decoder
// (libheif compiled to WebAssembly, ~1.3 MB) is dynamically imported —
// only on this tool page, only when a photo actually needs it, so no
// other page downloads it and no COOP/COEP headers are required. The
// photo itself is never uploaded.
//
// Honest limits: decoding is single-threaded, so a large batch of
// full-resolution iPhone photos takes a while, especially on phones.
// Live Photo motion, depth data and some EXIF metadata do not carry
// into the JPG.

export function isHeicFile(file) {
  if (!file) return false;
  const type = (file.type || "").toLowerCase();
  if (type === "image/heic" || type === "image/heif") return true;
  return /\.(heic|heif)$/i.test(file.name || "");
}

async function blobDimensions(blob) {
  const url = URL.createObjectURL(blob);
  try {
    const img = await new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = reject;
      image.src = url;
    });
    return { width: img.naturalWidth, height: img.naturalHeight };
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function convertWithNativeDecoder(file, quality) {
  if (typeof createImageBitmap !== "function") {
    throw new Error("Native decoder unavailable");
  }
  const bitmap = await createImageBitmap(file);
  try {
    const canvas = document.createElement("canvas");
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas unavailable");
    ctx.drawImage(bitmap, 0, 0);
    const blob = await new Promise((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", quality)
    );
    if (!blob) throw new Error("JPEG encode failed");
    return { blob, width: bitmap.width, height: bitmap.height };
  } finally {
    bitmap.close?.();
  }
}

let heic2anyPromise = null;
function loadHeic2any() {
  if (!heic2anyPromise) {
    heic2anyPromise = import("heic2any")
      .then((mod) => mod.default || mod)
      .catch((error) => {
        heic2anyPromise = null;
        throw error;
      });
  }
  return heic2anyPromise;
}

/**
 * Convert one HEIC/HEIF file to a JPEG blob at the given quality (0–1).
 * Returns { blob, width, height }.
 */
export async function convertHeicToJpeg(file, quality = 0.92) {
  try {
    return await convertWithNativeDecoder(file, quality);
  } catch {
    // Browser cannot decode HEIC natively — fall through to libheif.
  }
  const heic2any = await loadHeic2any();
  const result = await heic2any({
    blob: file,
    toType: "image/jpeg",
    quality,
  });
  const blob = Array.isArray(result) ? result[0] : result;
  if (!blob) throw new Error("HEIC conversion produced no image");
  const { width, height } = await blobDimensions(blob);
  return { blob, width, height };
}

export function jpgNameFor(heicName) {
  const base = (heicName || "photo").replace(/\.(heic|heif)$/i, "");
  return `${base || "photo"}.jpg`;
}
