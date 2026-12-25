// Photo background removal that runs entirely in the browser.
//
// The AI model (ISNet via @imgly/background-removal) is loaded from a CDN
// only when someone actually uses this tool, the same pattern as the
// Compress Video engine. The photo itself is never uploaded: the model
// files come down to the device and the cutout happens locally.
//
// Honest cost: the first run downloads the model, roughly 160 MB for the
// best quality model (the default), 80 MB balanced, 40 MB fast, plus the
// runtime. Best is the default because the smaller models leave white
// speckles and a pale halo around hair on busy backgrounds.
// The browser caches it, so later runs start without that download.

const ENGINE_URL =
  "https://cdn.jsdelivr.net/npm/@imgly/background-removal@1.7.0/+esm";

export const BG_MODELS = {
  best: {
    id: "isnet",
    label: "Best",
    download: "about 160 MB",
    hint: "Cleanest hair and edges, recommended. Biggest first download, best on Wi-Fi or a computer.",
  },
  balanced: {
    id: "isnet_fp16",
    label: "Balanced",
    download: "about 80 MB",
    hint: "Cleaner edges on hair and fur. Bigger first download, better on a computer or fast Wi-Fi.",
  },
  fast: {
    id: "isnet_quint8",
    label: "Fast",
    download: "about 40 MB",
    hint: "Smallest download, best for phones and slower connections. Edges can be a little rough on hair.",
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
    model: BG_MODELS[model]?.id || BG_MODELS.best.id,
    progress,
    output: { format: "image/png", quality: 1, type: "foreground" },
  });
  if (!blob || blob.size === 0) {
    throw new Error("Background removal produced an empty image.");
  }
  return cleanupCutout(blob);
}

/**
 * Alpha cleanup on raw RGBA pixels (mutates data in place).
 * The model can leave white speckles far from the subject and a pale
 * halo fringe on hair and shoulders. This:
 * 1. Drops faint alpha and steepens the alpha curve (matting tighten).
 * 2. Removes stray connected components that are small and far from
 *    the main subject (the speckles), keeping real separate parts.
 * 3. Shrinks the edge by blending each edge pixel toward its weakest
 *    neighbour, which eats the halo without moving the silhouette.
 */
export function refineAlpha(data, width, height) {
  const total = width * height;
  const alpha = new Uint8ClampedArray(total);
  for (let i = 0; i < total; i += 1) {
    const a = data[i * 4 + 3];
    // Below 28 is background haze; above that, gamma steepen so
    // semi-transparent fringe pixels fade faster than solid subject.
    alpha[i] = a < 28 ? 0 : Math.round(255 * Math.pow((a - 28) / 227, 1.25));
  }

  // Connected components over alpha > 40, two-pass union-find.
  const labels = new Int32Array(total).fill(-1);
  const parent = [];
  const find = (x) => {
    let root = x;
    while (parent[root] !== root) root = parent[root];
    while (parent[x] !== root) {
      const next = parent[x];
      parent[x] = root;
      x = next;
    }
    return root;
  };
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const i = y * width + x;
      if (alpha[i] <= 40) continue;
      const left = x > 0 ? labels[i - 1] : -1;
      const up = y > 0 ? labels[i - width] : -1;
      if (left < 0 && up < 0) {
        labels[i] = parent.length;
        parent.push(parent.length);
      } else if (left >= 0 && up >= 0 && find(left) !== find(up)) {
        labels[i] = find(left);
        parent[find(up)] = find(left);
      } else {
        labels[i] = find(left >= 0 ? left : up);
      }
    }
  }
  const stats = new Map();
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const i = y * width + x;
      if (labels[i] < 0) continue;
      const root = find(labels[i]);
      labels[i] = root;
      let st = stats.get(root);
      if (!st) {
        st = { area: 0, minX: x, maxX: x, minY: y, maxY: y };
        stats.set(root, st);
      }
      st.area += 1;
      if (x < st.minX) st.minX = x;
      if (x > st.maxX) st.maxX = x;
      if (y < st.minY) st.minY = y;
      if (y > st.maxY) st.maxY = y;
    }
  }
  let main = null;
  for (const st of stats.values()) {
    if (!main || st.area > main.area) main = st;
  }
  if (main) {
    // Keep a component when it is a real part of the scene (big), or
    // sits right against the subject (hair strands, held objects).
    // Small and far away is speckle noise from the old background.
    const minArea = Math.max(80, total * 0.0004);
    // Distance from the main subject, chamfer transform capped at the
    // keep radius, so "near" means touching distance, not same bbox.
    const radius = Math.max(6, Math.round(Math.min(width, height) * 0.015));
    const mainRoot = [...stats.entries()].find(([, st]) => st === main)[0];
    const dist = new Float32Array(total).fill(Infinity);
    for (let i = 0; i < total; i += 1) if (labels[i] === mainRoot) dist[i] = 0;
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const i = y * width + x;
        if (x > 0) dist[i] = Math.min(dist[i], dist[i - 1] + 1);
        if (y > 0) dist[i] = Math.min(dist[i], dist[i - width] + 1);
      }
    }
    for (let y = height - 1; y >= 0; y -= 1) {
      for (let x = width - 1; x >= 0; x -= 1) {
        const i = y * width + x;
        if (x < width - 1) dist[i] = Math.min(dist[i], dist[i + 1] + 1);
        if (y < height - 1) dist[i] = Math.min(dist[i], dist[i + width] + 1);
      }
    }
    const nearRoots = new Set();
    for (let i = 0; i < total; i += 1) {
      if (labels[i] >= 0 && labels[i] !== mainRoot && dist[i] <= radius) {
        nearRoots.add(labels[i]);
      }
    }
    const keep = new Set();
    for (const [root, st] of stats) {
      if (
        st === main ||
        st.area >= minArea ||
        (nearRoots.has(root) && st.area >= 12)
      ) {
        keep.add(root);
      }
    }
    for (let i = 0; i < total; i += 1) {
      if (labels[i] >= 0 && !keep.has(labels[i])) alpha[i] = 0;
      else if (labels[i] < 0 && alpha[i] <= 40) alpha[i] = 0;
    }
  }

  // Edge shrink: pull edge alpha toward the weakest neighbour.
  const refined = new Uint8ClampedArray(alpha);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const i = y * width + x;
      const a = alpha[i];
      if (a === 0 || a === 255) {
        // Still trim solid pixels touching transparency, one step.
        if (a === 255) {
          const touchesClear =
            (x > 0 && alpha[i - 1] < 90) ||
            (x < width - 1 && alpha[i + 1] < 90) ||
            (y > 0 && alpha[i - width] < 90) ||
            (y < height - 1 && alpha[i + width] < 90);
          if (touchesClear) refined[i] = 235;
        }
        continue;
      }
      let weakest = a;
      if (x > 0) weakest = Math.min(weakest, alpha[i - 1]);
      if (x < width - 1) weakest = Math.min(weakest, alpha[i + 1]);
      if (y > 0) weakest = Math.min(weakest, alpha[i - width]);
      if (y < height - 1) weakest = Math.min(weakest, alpha[i + width]);
      refined[i] = Math.round(a * 0.45 + weakest * 0.55);
    }
  }

  for (let i = 0; i < total; i += 1) data[i * 4 + 3] = refined[i];
  return data;
}

/** Run refineAlpha over a cutout PNG blob, returns a cleaned PNG. */
export async function cleanupCutout(blob) {
  try {
    const bitmap = await createImageBitmap(blob);
    const canvas = document.createElement("canvas");
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    ctx.drawImage(bitmap, 0, 0);
    bitmap.close?.();
    const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
    refineAlpha(image.data, canvas.width, canvas.height);
    ctx.putImageData(image, 0, 0);
    const cleaned = await new Promise((resolve) =>
      canvas.toBlob(resolve, "image/png")
    );
    return cleaned && cleaned.size > 0 ? cleaned : blob;
  } catch {
    return blob; // cleanup is a bonus, never lose the cutout over it
  }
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
