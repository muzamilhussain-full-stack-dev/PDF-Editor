// OCR for scanned PDFs, 100% in the browser.
// Tesseract.js (WASM) is dynamically imported only when the user runs OCR,
// and its worker/core/language data load from CDN on first use, the PDF
// itself is never uploaded anywhere.

export const OCR_LANGUAGES = [
  { value: "eng", label: "English" },
  { value: "eng+urd", label: "English + Urdu" },
  { value: "urd", label: "Urdu" },
  { value: "hin", label: "Hindi" },
  { value: "ara", label: "Arabic" },
];

/**
 * Run OCR over rendered page canvases.
 * pages: [{ canvas }], onProgress({ page, total, status, progress })
 * Returns { text, searchablePdfBytes|null, confidence }
 */
export async function ocrPages(pages, language, onProgress) {
  const { createWorker } = await import("tesseract.js");
  const worker = await Promise.race([
    createWorker(language, 1, {
    logger: (m) => {
      if (onProgress && m.status === "recognizing text") {
        onProgress({ status: "recognizing", progress: m.progress });
      }
    },
    }),
    new Promise((_, reject) =>
      setTimeout(
        () => reject(new Error("OCR engine download timed out")),
        180000
      )
    ),
  ]);
  try {
    const texts = [];
    const pdfParts = [];
    let confidenceSum = 0;
    for (let i = 0; i < pages.length; i += 1) {
      onProgress?.({ page: i + 1, total: pages.length, status: "page" });
      const { data } = await worker.recognize(
        pages[i].canvas,
        { pdfTitle: "DocuPulce OCR" },
        { text: true, pdf: true }
      );
      texts.push((data.text || "").trim());
      confidenceSum += data.confidence || 0;
      if (data.pdf) pdfParts.push(new Uint8Array(data.pdf));
    }

    let searchablePdfBytes = null;
    if (pdfParts.length === pages.length && pdfParts.length > 0) {
      try {
        const { PDFDocument } = await import("pdf-lib");
        const out = await PDFDocument.create();
        for (const part of pdfParts) {
          const src = await PDFDocument.load(part);
          const copied = await out.copyPages(src, src.getPageIndices());
          copied.forEach((page) => out.addPage(page));
        }
        searchablePdfBytes = await out.save();
      } catch {
        searchablePdfBytes = null;
      }
    }

    return {
      text: texts
        .map((t, i) => (pages.length > 1 ? `--- Page ${i + 1} ---\n${t}` : t))
        .join("\n\n"),
      searchablePdfBytes,
      confidence: pages.length ? Math.round(confidenceSum / pages.length) : 0,
    };
  } finally {
    await worker.terminate().catch(() => {});
  }
}
