// AI object removal that runs entirely in the browser.
//
// LaMa (big-lama, Apache-2.0) in a weight-only quantized ONNX form
// (about 37 MB), run with onnxruntime-web 1.30. The runtime and the
// model download from a CDN only when someone actually removes an
// object, the same pattern as the Background Remover and AI Image
// Upscaler engines. The photo itself is never uploaded: the model
// comes down to the device, is cached, and the fill happens locally.
//
// The model takes a fixed 512x512 image plus mask. We crop a square
// around the painted mask with generous context, resize that crop to
// 512, run the model, resize back, and composite only the masked
// pixels over the untouched original, so the rest of the photo keeps
// its full original quality.

const ORT_URL =
  "https://cdn.jsdelivr.net/npm/onnxruntime-web@1.30.0/dist/ort.webgpu.min.mjs";
const ORT_DIST =
  "https://cdn.jsdelivr.net/npm/onnxruntime-web@1.30.0/dist/";
const MODEL_URL =
  "https://huggingface.co/othytenk/lama-int4-int8/resolve/main/lama_int4_int8_r4.onnx";
const CACHE_NAME = "docupulce-ai-models-v1";
export const OBJECT_REMOVER_DOWNLOAD = "about 37 MB";

let ortPromise = null;
let sessionPromise = null;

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

export function isSupportedObjectRemoverFile(file) {
  if (!file) return false;
  const type = (file.type || "").toLowerCase();
  if (["image/jpeg", "image/png", "image/webp"].includes(type)) return true;
  return /\.(jpe?g|png|webp)$/i.test(file.name || "");
}

export function objectRemovedNameFor(fileName, format) {
  const base = (fileName || "photo").replace(/\.[^.]+$/, "");
  return `${base}-object-removed.${format === "jpg" ? "jpg" : "png"}`;
}

/**
 * Square crop around a mask bounding box, expanded for context and
 * clamped to the image. Exported for unit testing.
 */
export function planCrop(bbox, width, height) {
  const bw = bbox.maxX - bbox.minX + 1;
  const bh = bbox.maxY - bbox.minY + 1;
  // Context matters: LaMa fills from surroundings, so give it a
  // generous margin, at least 35% of the mask size on each side.
  let side = Math.max(bw, bh) * 1.7;
  side = Math.min(side, Math.max(width, height));
  side = Math.max(side, 64);
  const cx = (bbox.minX + bbox.maxX) / 2;
  const cy = (bbox.minY + bbox.maxY) / 2;
  let x = Math.round(cx - side / 2);
  let y = Math.round(cy - side / 2);
  x = Math.max(0, Math.min(x, Math.max(0, width - side)));
  y = Math.max(0, Math.min(y, Math.max(0, height - side)));
  return {
    x,
    y,
    side: Math.round(Math.min(side, width - x, height - y) || side),
  };
}

/**
 * One or more square crops covering the whole mask. A mask wider
 * than the photo is tall (a horizon wire, a banner) cannot fit one
 * square, so it gets overlapping crops along its long axis and each
 * is filled in turn. Exported for unit testing.
 */
export function planCrops(bbox, width, height) {
  const bw = bbox.maxX - bbox.minX + 1;
  const bh = bbox.maxY - bbox.minY + 1;
  const side = Math.round(
    Math.min(Math.min(width, height), Math.max(160, Math.max(bw, bh) * 1.6))
  );
  if (bw <= side && bh <= side) return [planCrop(bbox, width, height)];
  const crops = [];
  const step = Math.max(64, Math.floor(side * 0.65));
  if (bw >= bh) {
    const y = Math.max(0, Math.min(Math.round((bbox.minY + bbox.maxY) / 2 - side / 2), height - side));
    for (let x = Math.max(0, bbox.minX - side * 0.2); ; x += step) {
      const cx = Math.round(Math.min(x, width - side));
      crops.push({ x: cx, y, side });
      if (cx + side >= bbox.maxX || cx >= width - side) break;
    }
  } else {
    const x = Math.max(0, Math.min(Math.round((bbox.minX + bbox.maxX) / 2 - side / 2), width - side));
    for (let y = Math.max(0, bbox.minY - side * 0.2); ; y += step) {
      const cy = Math.round(Math.min(y, height - side));
      crops.push({ x, y: cy, side });
      if (cy + side >= bbox.maxY || cy >= height - side) break;
    }
  }
  return crops;
}

async function fetchModelBytes(url, onProgress) {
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

async function loadSession(onProgress) {
  if (!sessionPromise) {
    sessionPromise = (async () => {
      const ort = await loadOrt();
      const bytes = await fetchModelBytes(MODEL_URL, onProgress);
      onProgress?.({ stage: "load", percent: 0 });
      const extra = { session: { disable_quant_qdq: "1" } };
      const providers =
        typeof navigator !== "undefined" && "gpu" in navigator
          ? ["webgpu", "wasm"]
          : ["wasm"];
      let session;
      try {
        session = await ort.InferenceSession.create(bytes, {
          executionProviders: providers,
          graphOptimizationLevel: "all",
          extra,
        });
      } catch {
        session = await ort.InferenceSession.create(bytes, {
          executionProviders: ["wasm"],
          graphOptimizationLevel: "all",
          extra,
        });
      }
      return { ort, session };
    })().catch((error) => {
      sessionPromise = null;
      throw error;
    });
  }
  return sessionPromise;
}

function makeCanvas(width, height) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

/**
 * Remove the painted area from a photo with AI, entirely in the
 * browser. `imageUrl` is an object URL for the current photo and
 * `maskCanvas` holds the painted mask at the photo's pixel size
 * (any non-transparent pixel counts as remove). Returns
 * { blob, width, height } at the original photo size.
 */
export async function removeObject(
  imageUrl,
  maskCanvas,
  { format = "png", onProgress, signal } = {}
) {
  const response = await fetch(imageUrl);
  const blob = await response.blob();
  const bitmap = await createImageBitmap(blob);
  const width = bitmap.width;
  const height = bitmap.height;

  const source = makeCanvas(width, height);
  const sourceCtx = source.getContext("2d", { willReadFrequently: true });
  sourceCtx.fillStyle = "#ffffff";
  sourceCtx.fillRect(0, 0, width, height);
  sourceCtx.drawImage(bitmap, 0, 0);
  bitmap.close?.();

  // Mask at photo size (the brush canvas may be capped smaller).
  const maskFull = makeCanvas(width, height);
  const maskCtx = maskFull.getContext("2d", { willReadFrequently: true });
  maskCtx.imageSmoothingEnabled = true;
  maskCtx.drawImage(maskCanvas, 0, 0, width, height);
  const maskData = maskCtx.getImageData(0, 0, width, height);

  // Bounding box of painted pixels; bail out clearly if empty.
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (maskData.data[(y * width + x) * 4 + 3] > 8) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < 0) throw new Error("Paint over the object first.");

  const crops = planCrops({ minX, minY, maxX, maxY }, width, height);
  const { ort, session } = await loadSession(onProgress);
  if (signal?.cancelled) throw new Error("cancelled");

  // Composite only the masked pixels (slightly feathered) over the
  // untouched original at full size, crop by crop.
  const result = makeCanvas(width, height);
  const resultCtx = result.getContext("2d", { willReadFrequently: true });
  resultCtx.drawImage(source, 0, 0);
  const size = 512;
  const plane = size * size;

  for (let c = 0; c < crops.length; c += 1) {
    if (signal?.cancelled) throw new Error("cancelled");
    const crop = crops[c];
    onProgress?.({
      stage: "run",
      percent: Math.round(10 + (c / crops.length) * 80),
    });
    // Dilate the mask a touch inside the crop so object edge colours
    // do not ghost into the fill, then resize crop + mask to 512.
    const cropCanvas = makeCanvas(size, size);
    const cropCtx = cropCanvas.getContext("2d", { willReadFrequently: true });
    cropCtx.imageSmoothingEnabled = true;
    cropCtx.imageSmoothingQuality = "high";
    cropCtx.drawImage(result, crop.x, crop.y, crop.side, crop.side, 0, 0, size, size);
    const cropMask = makeCanvas(size, size);
    const cropMaskCtx = cropMask.getContext("2d", { willReadFrequently: true });
    cropMaskCtx.imageSmoothingEnabled = true;
    const dilate = Math.max(2, Math.round((size / crop.side) * 3));
    for (const [dx, dy] of [[0,0],[dilate,0],[-dilate,0],[0,dilate],[0,-dilate],[dilate,dilate],[-dilate,-dilate],[dilate,-dilate],[-dilate,dilate]]) {
      cropMaskCtx.drawImage(maskFull, crop.x, crop.y, crop.side, crop.side, dx, dy, size, size);
    }
    const cropPixels = cropCtx.getImageData(0, 0, size, size).data;
    const maskPixels = cropMaskCtx.getImageData(0, 0, size, size).data;
    const imageInput = new Float32Array(3 * plane);
    const maskInput = new Float32Array(plane);
    for (let i = 0; i < plane; i += 1) {
      imageInput[i] = cropPixels[i * 4] / 255;
      imageInput[plane + i] = cropPixels[i * 4 + 1] / 255;
      imageInput[plane * 2 + i] = cropPixels[i * 4 + 2] / 255;
      // Every non-zero mask pixel is a hole, soft brush edges included.
      maskInput[i] = maskPixels[i * 4 + 3] > 8 ? 1 : 0;
    }
    const results = await session.run({
      image: new ort.Tensor("float32", imageInput, [1, 3, size, size]),
      mask: new ort.Tensor("float32", maskInput, [1, 1, size, size]),
    });
    if (signal?.cancelled) throw new Error("cancelled");
    const out = results[session.outputNames[0]].data;
    const filled512 = makeCanvas(size, size);
    const filledCtx = filled512.getContext("2d");
    const filledImage = filledCtx.createImageData(size, size);
    for (let i = 0; i < plane; i += 1) {
      filledImage.data[i * 4] = Math.max(0, Math.min(255, Math.round(out[i])));
      filledImage.data[i * 4 + 1] = Math.max(0, Math.min(255, Math.round(out[plane + i])));
      filledImage.data[i * 4 + 2] = Math.max(0, Math.min(255, Math.round(out[plane * 2 + i])));
      filledImage.data[i * 4 + 3] = 255;
    }
    filledCtx.putImageData(filledImage, 0, 0);
    const filledFull = makeCanvas(width, height);
    const filledFullCtx = filledFull.getContext("2d", { willReadFrequently: true });
    filledFullCtx.imageSmoothingEnabled = true;
    filledFullCtx.imageSmoothingQuality = "high";
    filledFullCtx.drawImage(filled512, 0, 0, size, size, crop.x, crop.y, crop.side, crop.side);
    const featherCanvas = makeCanvas(width, height);
    const featherCtx = featherCanvas.getContext("2d", { willReadFrequently: true });
    featherCtx.imageSmoothingEnabled = true;
    featherCtx.drawImage(cropMask, 0, 0, size, size, crop.x, crop.y, crop.side, crop.side);
    const basePixels = resultCtx.getImageData(0, 0, width, height);
    const fillPixels = filledFullCtx.getImageData(0, 0, width, height).data;
    const feather = featherCtx.getImageData(0, 0, width, height).data;
    for (let i = 0; i < width * height; i += 1) {
      const alpha = feather[i * 4 + 3] / 255;
      if (alpha <= 0) continue;
      basePixels.data[i * 4] = Math.round(basePixels.data[i * 4] * (1 - alpha) + fillPixels[i * 4] * alpha);
      basePixels.data[i * 4 + 1] = Math.round(basePixels.data[i * 4 + 1] * (1 - alpha) + fillPixels[i * 4 + 1] * alpha);
      basePixels.data[i * 4 + 2] = Math.round(basePixels.data[i * 4 + 2] * (1 - alpha) + fillPixels[i * 4 + 2] * alpha);
      basePixels.data[i * 4 + 3] = 255;
    }
    resultCtx.putImageData(basePixels, 0, 0);
  }
  onProgress?.({ stage: "run", percent: 100 });

  const outBlob = await new Promise((resolve, reject) =>
    result.toBlob(
      (b) => (b ? resolve(b) : reject(new Error("Could not create image."))),
      format === "jpg" ? "image/jpeg" : "image/png",
      0.92
    )
  );
  return { blob: outBlob, width, height };
}
