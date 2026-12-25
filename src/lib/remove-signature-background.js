// Remove the plain paper background from a signature or stamp photo,
// entirely in the browser. Works best on a signature/stamp written or
// stamped on plain white or light paper, photographed straight on.
// Method: sample the background colour from the image corners, then
// turn pixels close to that colour transparent with a soft edge
// (feather) so ink edges stay smooth. Optionally darken the ink and
// auto-crop to the ink bounding box. No model, no upload.

export function isSupportedSignatureFile(file) {
  if (!file) return false;
  const type = (file.type || "").toLowerCase();
  if (["image/jpeg", "image/png", "image/webp"].includes(type)) return true;
  return /\.(jpe?g|png|webp)$/i.test(file.name || "");
}

function loadBitmap(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(url);
      resolve(image);
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Could not read this image."));
    };
    image.src = url;
  });
}

function sampleBackground(data, width, height) {
  // Average small patches in the four corners; paper colour.
  const patch = Math.max(2, Math.min(24, Math.floor(Math.min(width, height) / 20)));
  const corners = [
    [0, 0],
    [width - patch, 0],
    [0, height - patch],
    [width - patch, height - patch],
  ];
  let r = 0, g = 0, b = 0, n = 0;
  for (const [cx, cy] of corners) {
    for (let y = cy; y < cy + patch; y += 1) {
      for (let x = cx; x < cx + patch; x += 1) {
        const i = (y * width + x) * 4;
        if (data[i + 3] < 10) continue;
        r += data[i]; g += data[i + 1]; b += data[i + 2]; n += 1;
      }
    }
  }
  if (!n) return { r: 255, g: 255, b: 255 };
  return { r: r / n, g: g / n, b: b / n };
}

/**
 * options: { threshold 0-100 (how much counts as background),
 *            feather 0-100 (edge softness),
 *            inkBoost 0-100 (darken/strengthen ink),
 *            autoCrop boolean, padding px }
 * returns { blob (PNG), width, height, inkPercent }
 */
export async function removeSignatureBackground(file, options = {}) {
  const threshold = options.threshold ?? 55;
  const feather = options.feather ?? 35;
  const inkBoost = options.inkBoost ?? 25;
  const autoCrop = options.autoCrop ?? true;
  const padding = options.padding ?? 16;

  const image = await loadBitmap(file);
  const width = image.naturalWidth;
  const height = image.naturalHeight;
  if (!width || !height) throw new Error("Could not read this image.");

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(image, 0, 0);
  const frame = ctx.getImageData(0, 0, width, height);
  const data = frame.data;
  const bg = sampleBackground(data, width, height);

  // Distance in RGB space: pixels nearer than `inner` vanish, pixels
  // beyond `outer` stay fully, in between fade for a clean edge.
  const inner = 18 + threshold * 1.5; // 18..168
  const outer = inner + 12 + feather * 1.1;
  const boost = 1 + inkBoost / 100;

  let minX = width, minY = height, maxX = -1, maxY = -1, inkPixels = 0;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const i = (y * width + x) * 4;
      const dr = data[i] - bg.r;
      const dg = data[i + 1] - bg.g;
      const db = data[i + 2] - bg.b;
      const dist = Math.sqrt(dr * dr + dg * dg + db * db);
      let alpha;
      if (dist <= inner) alpha = 0;
      else if (dist >= outer) alpha = 255;
      else alpha = Math.round(((dist - inner) / (outer - inner)) * 255);
      // Un-blend from background so edge pixels keep true ink colour.
      if (alpha > 0 && alpha < 255) {
        const a = alpha / 255;
        data[i] = Math.max(0, Math.min(255, (data[i] - bg.r * (1 - a)) / a));
        data[i + 1] = Math.max(0, Math.min(255, (data[i + 1] - bg.g * (1 - a)) / a));
        data[i + 2] = Math.max(0, Math.min(255, (data[i + 2] - bg.b * (1 - a)) / a));
      }
      if (alpha > 0 && inkBoost > 0) {
        // Push ink colours away from white to strengthen faint pen.
        data[i] = Math.max(0, 255 - (255 - data[i]) * boost);
        data[i + 1] = Math.max(0, 255 - (255 - data[i + 1]) * boost);
        data[i + 2] = Math.max(0, 255 - (255 - data[i + 2]) * boost);
      }
      data[i + 3] = Math.min(data[i + 3], alpha);
      if (alpha > 24) {
        inkPixels += 1;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  ctx.putImageData(frame, 0, 0);

  let outCanvas = canvas;
  let outWidth = width;
  let outHeight = height;
  if (autoCrop && maxX >= minX && maxY >= minY) {
    const x0 = Math.max(0, minX - padding);
    const y0 = Math.max(0, minY - padding);
    const x1 = Math.min(width, maxX + 1 + padding);
    const y1 = Math.min(height, maxY + 1 + padding);
    outWidth = x1 - x0;
    outHeight = y1 - y0;
    outCanvas = document.createElement("canvas");
    outCanvas.width = outWidth;
    outCanvas.height = outHeight;
    outCanvas.getContext("2d").drawImage(canvas, x0, y0, outWidth, outHeight, 0, 0, outWidth, outHeight);
  }

  const blob = await new Promise((resolve, reject) =>
    outCanvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error("Could not create the PNG."))),
      "image/png"
    )
  );
  return {
    blob,
    width: outWidth,
    height: outHeight,
    inkPercent: Math.round((inkPixels / (width * height)) * 1000) / 10,
    background: bg,
  };
}

export function transparentNameFor(name) {
  const base = (name || "signature").replace(/\.[^.]+$/, "");
  return `${base}-transparent.png`;
}
