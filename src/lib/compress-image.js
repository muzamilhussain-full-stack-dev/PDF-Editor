// Image compression helpers (JPG / PNG / WebP).
//
// Everything runs in the browser with the canvas encoder, images are
// never uploaded and no library is downloaded. Re-encoding also strips
// EXIF metadata (including GPS location), which is a privacy plus.
//
// Honest limits:
// - JPG has no transparency: transparent areas are flattened onto white.
// - PNG is lossless, so the quality slider does not apply to it and a
//   re-encoded PNG can be LARGER than the original (especially a photo
//   saved as PNG). Shrinking dimensions is what makes a PNG smaller.
// - Some browsers (older Safari) cannot encode WebP; the canvas then
//   silently returns PNG. We detect that and report the real format.
// - A very small target size (e.g. 20 KB for a detailed photo) may be
//   unreachable without making the image tiny/blurry; the target search
//   downscales as a last resort and reports honestly if it still misses.

export const IMAGE_FORMATS = {
  jpeg: { mime: "image/jpeg", extension: "jpg", label: "JPG" },
  webp: { mime: "image/webp", extension: "webp", label: "WebP" },
  png: { mime: "image/png", extension: "png", label: "PNG" },
};

export function isSupportedImageFile(file) {
  if (!file) return false;
  const type = (file.type || "").toLowerCase();
  if (type === "image/jpeg" || type === "image/png" || type === "image/webp") {
    return true;
  }
  return /\.(jpe?g|png|webp)$/i.test(file.name || "");
}

/** Dimensions after applying an optional max-width cap (never upscales). */
export function scaledDimensions(width, height, maxWidth) {
  if (!maxWidth || maxWidth <= 0 || width <= maxWidth) {
    return { width, height };
  }
  const scale = maxWidth / width;
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

export function compressedNameFor(originalName, format) {
  const extension = (IMAGE_FORMATS[format] || IMAGE_FORMATS.jpeg).extension;
  const base = (originalName || "image")
    .replace(/\.[a-z0-9]+$/i, "")
    .replace(/-compressed$/i, "");
  return `${base || "image"}-compressed.${extension}`;
}

/**
 * Search for an encoding at or under `targetBytes`.
 *
 * `encode(scale, quality)` must return a Promise of an object with a
 * numeric `size` (a Blob works). Quality is binary-searched at the
 * current scale first (largest dimensions win, quality floored at 30%
 * so photos do not turn to mush before resizing is tried); only if even
 * that is over target does the scale shrink, by an amount estimated
 * from how far over target we are. For PNG (`qualityMatters: false`)
 * each scale is encoded once, since PNG ignores quality.
 *
 * Returns { result, reachedTarget, scale, quality, attempts } where
 * `result` is the best encoding found: the largest one at/under target
 * if any, otherwise the smallest one overall.
 */
export async function findTargetEncoding({
  targetBytes,
  encode,
  qualityMatters = true,
  minQuality = 0.3,
  maxQuality = 0.95,
  minScale = 0.08,
  maxRounds = 8,
}) {
  let scale = 1;
  let attempts = 0;
  let bestUnder = null; // { result, scale, quality }
  let smallest = null;

  const tryEncode = async (tryScale, quality) => {
    attempts += 1;
    const result = await encode(tryScale, quality);
    const entry = { result, scale: tryScale, quality };
    if (!smallest || result.size < smallest.result.size) smallest = entry;
    if (
      result.size <= targetBytes &&
      (!bestUnder || result.size > bestUnder.result.size)
    ) {
      bestUnder = entry;
    }
    return entry;
  };

  for (let round = 0; round < maxRounds; round += 1) {
    let smallestAtScale = null;
    if (!qualityMatters) {
      const entry = await tryEncode(scale, maxQuality);
      smallestAtScale = entry;
      if (entry.result.size <= targetBytes) break;
    } else {
      // Binary-search quality: size grows (roughly) with quality.
      let lo = minQuality;
      let hi = maxQuality;
      for (let step = 0; step < 7; step += 1) {
        const quality = (lo + hi) / 2;
        const entry = await tryEncode(scale, quality);
        if (!smallestAtScale || entry.result.size < smallestAtScale.result.size) {
          smallestAtScale = entry;
        }
        if (entry.result.size <= targetBytes) lo = quality;
        else hi = quality;
      }
      if (bestUnder) break; // Fits at this (largest remaining) scale.
    }

    if (scale <= minScale) break;
    // Estimate the shrink needed: bytes scale roughly with pixel count.
    const overBy = smallestAtScale.result.size / targetBytes;
    const factor = Math.min(0.85, Math.max(0.4, Math.sqrt(1 / overBy) * 0.92));
    scale = Math.max(minScale, scale * factor);
  }

  if (!bestUnder && qualityMatters) {
    // Last resort before giving up: lowest quality at the smallest scale,
    // so a reachable target is not reported as missed just because the
    // quality floor above was protecting image quality.
    await tryEncode(minScale, 0.05);
  }

  const chosen = bestUnder || smallest;
  return {
    result: chosen.result,
    reachedTarget: Boolean(bestUnder),
    scale: chosen.scale,
    quality: chosen.quality,
    attempts,
  };
}

async function decodeImage(file) {
  if (typeof createImageBitmap === "function") {
    try {
      // Honour EXIF orientation so phone photos are not sideways.
      return await createImageBitmap(file, { imageOrientation: "from-image" });
    } catch {
      try {
        return await createImageBitmap(file);
      } catch {
        // Fall through to the <img> decoder below.
      }
    }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = reject;
      image.src = url;
    });
    return img;
  } finally {
    URL.revokeObjectURL(url);
  }
}

function formatFromMime(mime) {
  const entry = Object.entries(IMAGE_FORMATS).find(
    ([, value]) => value.mime === mime
  );
  return entry ? entry[0] : "png";
}

/**
 * Compress one image file in the browser.
 *
 * options: { format: "jpeg"|"webp"|"png", quality: 0-1,
 *            maxWidth: number|null, targetBytes: number|null }
 * Returns { blob, width, height, format, qualityUsed, reachedTarget }
 * where `format` is the format actually encoded (WebP can fall back to
 * PNG on browsers without a WebP encoder) and `reachedTarget` is null
 * when no target was requested.
 */
export async function compressImageFile(file, options = {}) {
  const {
    format = "jpeg",
    quality = 0.8,
    maxWidth = null,
    targetBytes = null,
  } = options;
  const spec = IMAGE_FORMATS[format] || IMAGE_FORMATS.jpeg;
  const source = await decodeImage(file);
  const sourceWidth = source.naturalWidth || source.width;
  const sourceHeight = source.naturalHeight || source.height;
  if (!sourceWidth || !sourceHeight) {
    throw new Error("Could not read this image");
  }
  const base = scaledDimensions(sourceWidth, sourceHeight, maxWidth);

  const encodeAt = async (scale, encodeQuality) => {
    const width = Math.max(1, Math.round(base.width * scale));
    const height = Math.max(1, Math.round(base.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas unavailable");
    if (format === "jpeg") {
      // JPG has no transparency, flatten onto white, not black.
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, width, height);
    }
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(source, 0, 0, width, height);
    const blob = await new Promise((resolve) =>
      canvas.toBlob(resolve, spec.mime, encodeQuality)
    );
    if (!blob) throw new Error("Image encode failed");
    return { blob, size: blob.size, width, height, format: formatFromMime(blob.type) };
  };

  try {
    if (targetBytes && targetBytes > 0) {
      const found = await findTargetEncoding({
        targetBytes,
        encode: encodeAt,
        qualityMatters: format !== "png",
      });
      return {
        blob: found.result.blob,
        width: found.result.width,
        height: found.result.height,
        format: found.result.format,
        qualityUsed: found.quality,
        reachedTarget: found.reachedTarget,
      };
    }
    const encoded = await encodeAt(1, quality);
    return {
      blob: encoded.blob,
      width: encoded.width,
      height: encoded.height,
      format: encoded.format,
      qualityUsed: quality,
      reachedTarget: null,
    };
  } finally {
    source.close?.();
  }
}
