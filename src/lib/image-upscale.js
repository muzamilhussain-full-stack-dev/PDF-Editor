// AI image upscaling that runs entirely in the browser.
//
// Real-ESRGAN models (BSD-3-Clause, Xintao Wang) in ONNX form, run
// with onnxruntime-web. The runtime and the model download from a CDN
// only when someone actually upscales, the same pattern as the
// Background Remover and Compress Video engines. The photo itself is
// never uploaded: the model comes down to the device, is cached, and
// the enlargement happens locally, tile by tile so memory stays sane
// on phones.
//
// Quality first: Best is the full RealESRGAN x4plus network (about
// 64 MB first download, best on a computer or a phone with WebGPU).
// Fast is the compact general-x4v3 network (about 5 MB) for phones
// and slow connections. Both enlarge 4x natively; 2x runs the same
// model and scales the result down, which keeps more detail than a
// native 2x model.

const ORT_URL =
  "https://cdn.jsdelivr.net/npm/onnxruntime-web@1.20.1/dist/ort.webgpu.min.mjs";
const ORT_DIST =
  "https://cdn.jsdelivr.net/npm/onnxruntime-web@1.20.1/dist/";
const MODEL_BASE =
  "https://huggingface.co/jonathanst29/tinier-upscale-models/resolve/main/";
const CACHE_NAME = "docupulce-ai-models-v1";

export const UPSCALE_MODELS = {
  best: {
    label: "Best",
    download: "about 64 MB",
    file: "realesrgan-x4plus.onnx",
    tile: 192,
    maxInputPixels: 1_600_000,
    hint: "Full Real-ESRGAN quality, sharpest detail. Biggest first download, best on Wi-Fi, a computer or a WebGPU phone.",
  },
  fast: {
    label: "Fast",
    download: "about 5 MB",
    file: "realesr-general-x4v3.onnx",
    tile: 320,
    maxInputPixels: 2_600_000,
    hint: "Compact AI model, small download and quicker on phones. Detail is a little softer than Best.",
  },
};

let ortPromise = null;
const sessionCache = new Map();

function loadOrt() {
  if (!ortPromise) {
    ortPromise = import(/* webpackIgnore: true */ ORT_URL)
      .then((ort) => {
        ort.env.wasm.wasmPaths = ORT_DIST;
        ort.env.wasm.numThreads = 1;
        return ort;
      })
      .catch((error) => {
        ortPromise = null;
        throw error;
      });
  }
  return ortPromise;
}

export function isSupportedUpscaleFile(file) {
  if (!file) return false;
  const type = (file.type || "").toLowerCase();
  if (["image/jpeg", "image/png", "image/webp"].includes(type)) return true;
  return /\.(jpe?g|png|webp)$/i.test(file.name || "");
}

export function upscaledNameFor(fileName, scale, format) {
  const base = (fileName || "photo").replace(/\.[^.]+$/, "");
  return `${base}-upscaled-${scale}x.${format === "jpg" ? "jpg" : "png"}`;
}

/**
 * Tile plan for one dimension pair. Tiles are `tile` px with
 * `overlap` px shared with neighbours, so the feather blend in the
 * stitcher has material to work with and no seams show.
 */
export function planTiles(width, height, tile, overlap) {
  const axis = (length) => {
    if (length <= tile) return [{ start: 0, size: length }];
    const step = tile - overlap;
    const parts = [];
    for (let start = 0; start < length; start += step) {
      const size = Math.min(tile, length - start);
      parts.push({ start, size });
      if (start + size >= length) break;
    }
    // Pull a tiny last tile back so it is not a sliver.
    const last = parts[parts.length - 1];
    if (parts.length > 1 && last.size < overlap * 2) {
      last.start = length - tile;
      last.size = tile;
    }
    return parts;
  };
  const xs = axis(width);
  const ys = axis(height);
  const tiles = [];
  for (const y of ys) {
    for (const x of xs) {
      tiles.push({ x: x.start, y: y.start, w: x.size, h: y.size });
    }
  }
  return tiles;
}

async function fetchModelBytes(url, onProgress) {
  // Cache Storage first: the model URL redirects to a signed CDN link,
  // so plain HTTP caching is unreliable. Keyed by the stable URL, the
  // model downloads once and every later visit starts straight away.
  let cache = null;
  try {
    cache = await caches.open(CACHE_NAME);
    const hit = await cache.match(url);
    if (hit) {
      onProgress?.({ stage: "download", percent: 100 });
      return new Uint8Array(await hit.arrayBuffer());
    }
  } catch {
    cache = null;
  }
  const response = await fetch(url);
  if (!response.ok) throw new Error("AI model download failed.");
  const total = Number(response.headers.get("content-length")) || 0;
  const reader = response.body?.getReader();
  let bytes;
  if (reader && total > 0) {
    const chunks = [];
    let received = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      received += value.length;
      onProgress?.({
        stage: "download",
        percent: Math.min(100, Math.round((received / total) * 100)),
      });
    }
    bytes = new Uint8Array(received);
    let offset = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.length;
    }
  } else {
    bytes = new Uint8Array(await response.arrayBuffer());
    onProgress?.({ stage: "download", percent: 100 });
  }
  if (cache) {
    try {
      await cache.put(
        url,
        new Response(bytes.slice(), {
          headers: { "content-type": "application/octet-stream" },
        })
      );
    } catch {
      // Cache full or blocked: the model still works this visit.
    }
  }
  return bytes;
}

async function loadSession(modelKey, onProgress) {
  if (sessionCache.has(modelKey)) return sessionCache.get(modelKey);
  const ort = await loadOrt();
  const bytes = await fetchModelBytes(
    MODEL_BASE + UPSCALE_MODELS[modelKey].file,
    onProgress
  );
  onProgress?.({ stage: "load", percent: 0 });
  const providers =
    typeof navigator !== "undefined" && "gpu" in navigator
      ? ["webgpu", "wasm"]
      : ["wasm"];
  let session;
  try {
    session = await ort.InferenceSession.create(bytes, {
      executionProviders: providers,
      graphOptimizationLevel: "all",
    });
  } catch {
    session = await ort.InferenceSession.create(bytes, {
      executionProviders: ["wasm"],
      graphOptimizationLevel: "all",
    });
  }
  const entry = { ort, session };
  sessionCache.set(modelKey, entry);
  return entry;
}

function makeCanvas(width, height) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

/**
 * Upscale a photo file 2x or 4x with AI, entirely in the browser.
 * onProgress receives { stage, percent } with stage
 * "download" | "load" | "run". Pass a signal object with
 * `cancelled: true` set later to stop between tiles.
 * Returns { blob, width, height, inputWidth, inputHeight,
 * wasReduced } where inputWidth/Height are what the AI actually saw
 * (very large photos are reduced first so phones do not run out of
 * memory, and wasReduced says so honestly).
 */
export async function upscaleImage(
  file,
  { model = "best", scale = 4, format = "png", onProgress, signal } = {}
) {
  const config = UPSCALE_MODELS[model] || UPSCALE_MODELS.best;
  const bitmap = await createImageBitmap(file);
  const originalWidth = bitmap.width;
  const originalHeight = bitmap.height;

  // Cap the AI input so the 4x output and tile buffers fit in phone
  // memory. The reduction is reported, never silent.
  let inputWidth = originalWidth;
  let inputHeight = originalHeight;
  const pixels = originalWidth * originalHeight;
  if (pixels > config.maxInputPixels) {
    const ratio = Math.sqrt(config.maxInputPixels / pixels);
    inputWidth = Math.max(8, Math.floor(originalWidth * ratio));
    inputHeight = Math.max(8, Math.floor(originalHeight * ratio));
  }
  const wasReduced =
    inputWidth !== originalWidth || inputHeight !== originalHeight;

  const source = makeCanvas(inputWidth, inputHeight);
  const sourceCtx = source.getContext("2d", { willReadFrequently: true });
  sourceCtx.imageSmoothingEnabled = true;
  sourceCtx.imageSmoothingQuality = "high";
  // Composite on white for the model; real alpha is merged back after.
  sourceCtx.fillStyle = "#ffffff";
  sourceCtx.fillRect(0, 0, inputWidth, inputHeight);
  sourceCtx.drawImage(bitmap, 0, 0, inputWidth, inputHeight);
  const sourceData = sourceCtx.getImageData(0, 0, inputWidth, inputHeight);

  // Alpha from the un-composited image, only if the photo has any.
  const alphaCanvas = makeCanvas(inputWidth, inputHeight);
  const alphaCtx = alphaCanvas.getContext("2d", { willReadFrequently: true });
  alphaCtx.drawImage(bitmap, 0, 0, inputWidth, inputHeight);
  bitmap.close?.();
  const alphaData = alphaCtx.getImageData(0, 0, inputWidth, inputHeight).data;
  let hasAlpha = false;
  for (let i = 3; i < alphaData.length; i += 16) {
    if (alphaData[i] < 255) {
      hasAlpha = true;
      break;
    }
  }

  const { ort, session } = await loadSession(model, onProgress);
  if (signal?.cancelled) throw new Error("cancelled");

  const overlap = 16;
  const tiles = planTiles(inputWidth, inputHeight, config.tile, overlap);
  const outWidth = inputWidth * 4;
  const outHeight = inputHeight * 4;
  const accum = new Float32Array(outWidth * outHeight * 3);
  const weights = new Float32Array(outWidth * outHeight);
  const inputName = session.inputNames[0];
  const outputName = session.outputNames[0];

  for (let t = 0; t < tiles.length; t += 1) {
    if (signal?.cancelled) throw new Error("cancelled");
    const tile = tiles[t];
    const input = new Float32Array(3 * tile.w * tile.h);
    const plane = tile.w * tile.h;
    for (let y = 0; y < tile.h; y += 1) {
      for (let x = 0; x < tile.w; x += 1) {
        const src = ((tile.y + y) * inputWidth + (tile.x + x)) * 4;
        const dst = y * tile.w + x;
        input[dst] = sourceData.data[src] / 255;
        input[plane + dst] = sourceData.data[src + 1] / 255;
        input[plane * 2 + dst] = sourceData.data[src + 2] / 255;
      }
    }
    const tensor = new ort.Tensor("float32", input, [1, 3, tile.h, tile.w]);
    const results = await session.run({ [inputName]: tensor });
    const out = results[outputName].data;
    const ow = tile.w * 4;
    const oh = tile.h * 4;
    const oPlane = ow * oh;
    const feather = overlap * 4;
    for (let y = 0; y < oh; y += 1) {
      const gy = tile.y * 4 + y;
      const wy =
        Math.min(1, (y + 1) / feather, (oh - y) / feather) || 0;
      for (let x = 0; x < ow; x += 1) {
        const gx = tile.x * 4 + x;
        const wx = Math.min(1, (x + 1) / feather, (ow - x) / feather) || 0;
        // Interior pixels weigh 1; only the overlap band feathers.
        const weight =
          (tile.x === 0 || x >= feather ? 1 : wx) *
          (tile.y === 0 || y >= feather ? 1 : wy) *
          (tile.x + tile.w >= inputWidth || x < ow - feather ? 1 : wx) *
          (tile.y + tile.h >= inputHeight || y < oh - feather ? 1 : wy);
        const srcIdx = y * ow + x;
        const dstIdx = gy * outWidth + gx;
        accum[dstIdx * 3] += out[srcIdx] * weight;
        accum[dstIdx * 3 + 1] += out[oPlane + srcIdx] * weight;
        accum[dstIdx * 3 + 2] += out[oPlane * 2 + srcIdx] * weight;
        weights[dstIdx] += weight;
      }
    }
    onProgress?.({
      stage: "run",
      percent: Math.round(((t + 1) / tiles.length) * 100),
    });
  }

  const outCanvas = makeCanvas(outWidth, outHeight);
  const outCtx = outCanvas.getContext("2d");
  const outImage = outCtx.createImageData(outWidth, outHeight);
  for (let i = 0; i < outWidth * outHeight; i += 1) {
    const w = weights[i] || 1;
    outImage.data[i * 4] = Math.max(
      0,
      Math.min(255, Math.round((accum[i * 3] / w) * 255))
    );
    outImage.data[i * 4 + 1] = Math.max(
      0,
      Math.min(255, Math.round((accum[i * 3 + 1] / w) * 255))
    );
    outImage.data[i * 4 + 2] = Math.max(
      0,
      Math.min(255, Math.round((accum[i * 3 + 2] / w) * 255))
    );
    outImage.data[i * 4 + 3] = 255;
  }
  outCtx.putImageData(outImage, 0, 0);

  if (hasAlpha) {
    // Merge the smoothly enlarged alpha back over the AI result.
    const scaledAlpha = makeCanvas(outWidth, outHeight);
    const scaledCtx = scaledAlpha.getContext("2d", {
      willReadFrequently: true,
    });
    scaledCtx.imageSmoothingEnabled = true;
    scaledCtx.imageSmoothingQuality = "high";
    scaledCtx.drawImage(alphaCanvas, 0, 0, outWidth, outHeight);
    const alphaPixels = scaledCtx.getImageData(0, 0, outWidth, outHeight).data;
    const merged = outCtx.getImageData(0, 0, outWidth, outHeight);
    for (let i = 0; i < outWidth * outHeight; i += 1) {
      merged.data[i * 4 + 3] = alphaPixels[i * 4 + 3];
    }
    outCtx.putImageData(merged, 0, 0);
  }

  let finalCanvas = outCanvas;
  if (scale === 2) {
    finalCanvas = makeCanvas(inputWidth * 2, inputHeight * 2);
    const ctx = finalCanvas.getContext("2d");
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(outCanvas, 0, 0, finalCanvas.width, finalCanvas.height);
  }

  const blob = await new Promise((resolve, reject) =>
    finalCanvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error("Could not create image."))),
      format === "jpg" ? "image/jpeg" : "image/png",
      0.92
    )
  );
  return {
    blob,
    width: finalCanvas.width,
    height: finalCanvas.height,
    inputWidth,
    inputHeight,
    originalWidth,
    originalHeight,
    wasReduced,
  };
}
