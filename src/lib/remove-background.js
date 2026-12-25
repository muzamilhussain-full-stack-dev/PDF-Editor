// Photo background removal that runs entirely in the browser.
//
// The AI model (ISNet via @imgly/background-removal) is loaded from a CDN
// only when someone actually uses this tool, the same pattern as the
// Compress Video engine. The photo itself is never uploaded: the model
// files come down to the device and the cutout happens locally.
//
// Honest cost: the first run downloads the model, roughly 40 MB for the
// fast model and roughly 80 MB for the balanced one, plus the runtime.
// The browser caches it, so later runs start without that download.

const ENGINE_URL =
  "https://cdn.jsdelivr.net/npm/@imgly/background-removal@1.7.0/+esm";

export const BG_MODELS = {
  fast: {
    id: "isnet_quint8",
    label: "Fast",
    download: "about 40 MB",
    hint: "Smallest download, best for phones and slower connections. Edges can be a little rough on hair.",
  },
  balanced: {
    id: "isnet_fp16",
    label: "Balanced",
    download: "about 80 MB",
    hint: "Cleaner edges on hair and fur. Bigger first download, better on a computer or fast Wi-Fi.",
  },
};

let enginePromise = null;

function loadEngine() {
  if (!enginePromise) {
    enginePromise = import(/* webpackIgnore: true */ ENGINE_URL).catch(
      (error) => {
        enginePromise = null;
        throw error;
      }
    );
  }
  return enginePromise;
}

export function isSupportedPhotoFile(file) {
  if (!file) return false;
  const type = (file.type || "").toLowerCase();
  if (["image/jpeg", "image/png", "image/webp"].includes(type)) return true;
  return /\.(jpe?g|png|webp)$/i.test(file.name || "");
}

export function transparentNameFor(fileName) {
  const base = (fileName || "photo").replace(/\.[^.]+$/, "");
  return `${base}-no-background.png`;
}

/**
 * Remove the background from a photo file.
 * onProgress receives { stage, percent } where stage is
 * "download" | "load" | "run" and percent is 0 to 100 for that stage.
 * Returns a transparent PNG Blob at the original size.
 */
export async function removePhotoBackground(file, { model, onProgress } = {}) {
  const engine = await loadEngine();
  const removeBackground =
    engine.removeBackground || engine.default?.removeBackground || engine.default;
  if (typeof removeBackground !== "function") {
    throw new Error("Background removal engine did not load.");
  }

  const totals = new Map();
  const progress = (key, current, total) => {
    if (!onProgress) return;
    if (total > 0) totals.set(key, { current, total });
    let done = 0;
    let all = 0;
    for (const entry of totals.values()) {
      done += entry.current;
      all += entry.total;
    }
    const stage = String(key).startsWith("fetch")
      ? "download"
      : String(key).startsWith("compute")
        ? "run"
        : "load";
    onProgress({
      stage,
      percent: all > 0 ? Math.min(100, Math.round((done / all) * 100)) : 0,
    });
  };

  const blob = await removeBackground(file, {
    model: BG_MODELS[model]?.id || BG_MODELS.fast.id,
    progress,
    output: { format: "image/png", quality: 1, type: "foreground" },
  });
  if (!blob || blob.size === 0) {
    throw new Error("Background removal produced an empty image.");
  }
  return blob;
}

/** Composite a transparent PNG onto a solid colour, returns a PNG Blob. */
export async function flattenOnColour(blob, colour) {
  const bitmap = await createImageBitmap(blob);
  const canvas = document.createElement("canvas");
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = colour;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0);
  bitmap.close?.();
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (out) => (out ? resolve(out) : reject(new Error("Could not create image."))),
      "image/png"
    );
  });
}
