/**
 * Trigger a browser download for a Uint8Array PDF buffer.
 */
export function downloadPdfBytes(bytes, filename) {
  const blob = new Blob([bytes], { type: "application/pdf" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Format byte count into a human-readable KB/MB string.
 */
export function formatFileSize(bytes) {
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

/**
 * Parse a comma-separated page range string (e.g. "1-3, 5, 8-10")
 * into sorted/ordered 0-based page indices, or throw an error if invalid.
 */
export function parsePageRanges(input, totalPages) {
  const trimmed = input.trim();
  if (!trimmed) {
    throw new Error("Enter at least one page number or range (e.g. 1-3, 5).");
  }

  const parts = trimmed.split(",").map((p) => p.trim()).filter(Boolean);
  const indices = [];
  const seen = new Set();

  for (const part of parts) {
    if (/^\d+$/.test(part)) {
      const pageNum = Number(part);
      if (pageNum < 1 || pageNum > totalPages) {
        throw new Error(
          `Page ${pageNum} is out of range (1–${totalPages}).`
        );
      }
      if (!seen.has(pageNum - 1)) {
        seen.add(pageNum - 1);
        indices.push(pageNum - 1);
      }
    } else if (/^\d+\s*-\s*\d+$/.test(part)) {
      const [startStr, endStr] = part.split("-").map((s) => s.trim());
      const start = Number(startStr);
      const end = Number(endStr);
      if (start < 1 || end > totalPages || start > end) {
        throw new Error(
          `Range "${part}" is invalid for a ${totalPages}-page PDF.`
        );
      }
      for (let p = start; p <= end; p += 1) {
        if (!seen.has(p - 1)) {
          seen.add(p - 1);
          indices.push(p - 1);
        }
      }
    } else {
      throw new Error(
        `Invalid syntax "${part}". Use numbers and ranges like 1-3, 5.`
      );
    }
  }

  if (indices.length === 0) {
    throw new Error("No valid pages selected.");
  }

  return indices;
}

/**
 * Render each page of a PDF ArrayBuffer onto an offscreen <canvas>
 * using a dynamically imported pdfjs-dist instance (SSR-safe).
 */
export async function renderPdfPageCanvases(arrayBuffer, scale = 0.5) {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";

  const loadingTask = pdfjs.getDocument({ data: arrayBuffer.slice(0) });
  const pdf = await loadingTask.promise;
  const results = [];

  for (let i = 1; i <= pdf.numPages; i += 1) {
    const page = await pdf.getPage(i);
    const viewport = page.getViewport({ scale });
    const canvas = document.createElement("canvas");
    canvas.width = Math.floor(viewport.width);
    canvas.height = Math.floor(viewport.height);
    const ctx = canvas.getContext("2d");
    if (ctx) {
      await page.render({ canvasContext: ctx, viewport }).promise;
    }
    results.push({
      originalIndex: i - 1,
      canvas,
      width: canvas.width,
      height: canvas.height,
    });
  }

  pdf.destroy?.();
  return results;
}

/**
 * Render just the first page of a PDF as a thumbnail data URL
 * (for file cards, e.g. Merge PDF). Returns null on failure.
 */
export async function renderPdfFirstPageThumbnail(bytes, targetWidth = 360) {
  try {
    const pdfjs = await import("pdfjs-dist");
    pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
    const loadingTask = pdfjs.getDocument({ data: bytes.slice(0) });
    const pdf = await loadingTask.promise;
    const page = await pdf.getPage(1);
    const base = page.getViewport({ scale: 1 });
    const viewport = page.getViewport({ scale: targetWidth / base.width });
    const canvas = document.createElement("canvas");
    canvas.width = Math.floor(viewport.width);
    canvas.height = Math.floor(viewport.height);
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, viewport }).promise;
    const url = canvas.toDataURL("image/jpeg", 0.82);
    pdf.destroy?.();
    return url;
  } catch {
    return null;
  }
}
