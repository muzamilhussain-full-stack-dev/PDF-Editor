"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Upload,
  Download,
  Loader2,
  ShieldCheck,
  FileText,
  RotateCcw,
  ListOrdered,
} from "lucide-react";
import { downloadPdfBytes, formatFileSize } from "@/lib/pdf-helpers";
import ToolFullscreenPanel from "@/components/tools/ToolFullscreenPanel";
import PdfFirstPagePreview from "@/components/tools/PdfFirstPagePreview";

const POSITIONS = [
  { id: "top-left", label: "Top left" },
  { id: "top-center", label: "Top centre" },
  { id: "top-right", label: "Top right" },
  { id: "bottom-left", label: "Bottom left" },
  { id: "bottom-center", label: "Bottom centre" },
  { id: "bottom-right", label: "Bottom right" },
];

const FORMATS = [
  { id: "number", label: "1, 2, 3…" },
  { id: "page", label: "Page 1, Page 2…" },
  { id: "of", label: "1 / 10, 2 / 10…" },
];

function formatLabel(format, number, total) {
  if (format === "page") return `Page ${number}`;
  if (format === "of") return `${number} / ${total}`;
  return `${number}`;
}

export default function PageNumbersTool() {
  const inputRef = useRef(null);
  const [file, setFile] = useState(null);
  const [pageCount, setPageCount] = useState(0);
  const [previewUrl, setPreviewUrl] = useState(null);
  const [position, setPosition] = useState("bottom-center");
  const [format, setFormat] = useState("number");
  const [startAt, setStartAt] = useState(1);
  const [startFromPage, setStartFromPage] = useState(1);
  const [fontSize, setFontSize] = useState(11);
  const [skipFirstPage, setSkipFirstPage] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [isWorking, setIsWorking] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  useEffect(
    () => () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    },
    [previewUrl]
  );

  const loadFile = useCallback(async (pdfFile) => {
    setErrorMessage("");
    setSuccessMessage("");
    setIsWorking(true);
    try {
      const pdfjs = await import("pdfjs-dist");
      pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
      const data = new Uint8Array(await pdfFile.arrayBuffer());
      const pdf = await pdfjs.getDocument({ data }).promise;
      setPageCount(pdf.numPages);
      setStartFromPage(1);

      const page = await pdf.getPage(1);
      const viewport = page.getViewport({ scale: 1.2 });
      const canvas = document.createElement("canvas");
      canvas.width = Math.floor(viewport.width);
      canvas.height = Math.floor(viewport.height);
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvasContext: ctx, viewport }).promise;
      const blob = await new Promise((resolve) =>
        canvas.toBlob(resolve, "image/jpeg", 0.85)
      );
      setPreviewUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return blob ? URL.createObjectURL(blob) : null;
      });
      setFile(pdfFile);
    } catch (error) {
      console.error(error);
      setErrorMessage(
        "That file could not be opened. Please choose a valid, unprotected PDF."
      );
    } finally {
      setIsWorking(false);
    }
  }, []);

  const handleFiles = (fileList) => {
    const picked = Array.from(fileList || []).find(
      (item) =>
        item.type === "application/pdf" ||
        item.name.toLowerCase().endsWith(".pdf")
    );
    if (!picked) {
      setErrorMessage("Please choose a PDF file.");
      return;
    }
    loadFile(picked);
  };

  // First PDF page (0-based) that receives a number. "Start from page"
  // supersedes skip-first when it points further into the document.
  const firstNumberedIndex = Math.max(
    Math.min(startFromPage, Math.max(pageCount, 1)) - 1,
    skipFirstPage ? 1 : 0
  );
  const numberedCount = Math.max(pageCount - firstNumberedIndex, 0);
  // For "1 / 10" style, the total is the last number shown, so it stays
  // consistent when early pages are unnumbered or numbering starts above 1.
  const lastNumber = startAt + Math.max(numberedCount - 1, 0);

  const applyNumbers = async () => {
    if (!file) return;
    setErrorMessage("");
    setSuccessMessage("");
    setIsWorking(true);
    try {
      const { PDFDocument, StandardFonts, rgb } = await import("pdf-lib");
      const bytes = new Uint8Array(await file.arrayBuffer());
      const pdf = await PDFDocument.load(bytes);
      const font = await pdf.embedFont(StandardFonts.Helvetica);
      const pages = pdf.getPages();
      const margin = 36;

      const firstIdx = Math.max(
        Math.min(startFromPage, pages.length) - 1,
        skipFirstPage ? 1 : 0
      );
      const total = startAt + Math.max(pages.length - firstIdx - 1, 0);
      pages.forEach((page, index) => {
        if (index < firstIdx) return;
        const number = startAt + index - firstIdx;
        const label = formatLabel(format, number, total);
        const textWidth = font.widthOfTextAtSize(label, fontSize);
        const { width, height } = page.getSize();
        const [vertical, horizontal] = position.split("-");
        const x =
          horizontal === "left"
            ? margin
            : horizontal === "right"
              ? width - margin - textWidth
              : (width - textWidth) / 2;
        const y =
          vertical === "top" ? height - margin : margin - fontSize / 2;
        page.drawText(label, {
          x,
          y,
          size: fontSize,
          font,
          color: rgb(0.15, 0.17, 0.19),
        });
      });

      const output = await pdf.save();
      const baseName = file.name
        .replace(/\.pdf$/i, "")
        .replace(/[^\w-]+/g, "-");
      downloadPdfBytes(output, `${baseName}-numbered.pdf`);
      const numbered = pages.length - firstIdx;
      setSuccessMessage(
        `Page numbers added to ${numbered} of ${pages.length} ${pages.length === 1 ? "page" : "pages"} — your numbered PDF has downloaded.`
      );
    } catch (error) {
      console.error(error);
      setErrorMessage(
        "Page numbers could not be added to that file. Please try another PDF."
      );
    } finally {
      setIsWorking(false);
    }
  };

  const reset = () => {
    setFile(null);
    setPageCount(0);
    setPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
    setErrorMessage("");
    setSuccessMessage("");
  };

  const overlayPositionClass = {
    "top-left": "left-4 top-3",
    "top-center": "left-1/2 top-3 -translate-x-1/2",
    "top-right": "right-4 top-3",
    "bottom-left": "bottom-3 left-4",
    "bottom-center": "bottom-3 left-1/2 -translate-x-1/2",
    "bottom-right": "bottom-3 right-4",
  }[position];

  return (
    <div>
      <input
        ref={inputRef}
        type="file"
        accept="application/pdf,.pdf"
        className="sr-only"
        onChange={(e) => {
          handleFiles(e.target.files);
          e.target.value = "";
        }}
      />

      {!file ? (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            handleFiles(e.dataTransfer.files);
          }}
          className={`dp-dropzone ${
            isDragging
              ? "border-tangerine-dream-400 bg-tangerine-dream-500/10"
              : "dp-dropzone-idle"
          }`}
        >
          <div className="dp-dropzone-icon">
            <ListOrdered className="h-10 w-10" aria-hidden="true" />
          </div>
          <h2 className="text-xl font-bold text-ink sm:text-2xl">
            Drop your PDF here to add page numbers
          </h2>
          <p className="mx-auto mt-2 max-w-lg text-sm leading-relaxed text-ink-muted sm:mt-3 sm:text-base">
            Choose the position and style, preview it on your first page, then
            download the numbered PDF.
          </p>
          <div className="mt-7">
            <button
              type="button"
              disabled={isWorking}
              onClick={() => inputRef.current?.click()}
              className="dp-btn-primary disabled:opacity-60"
            >
              {isWorking ? (
                <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
              ) : (
                <Upload className="h-5 w-5" aria-hidden="true" />
              )}
              <span>Select PDF File</span>
            </button>
          </div>
          <p className="mt-5 inline-flex items-center gap-1.5 text-xs text-ink-muted">
            <ShieldCheck className="h-3.5 w-3.5 text-safe" aria-hidden="true" />
            <span>Zero uploads — numbering happens in your browser</span>
          </p>
        </div>
      ) : (
                <ToolFullscreenPanel title="Add Page Numbers" subtitle={file.name} onClose={reset} sidebar={(
            <>
              <div className="dp-fs-prop">
                <p className="dp-fs-prop-label">File</p>
                <h2 className="truncate text-base font-extrabold tracking-tight text-ink">{file.name}</h2>
                <p className="text-xs text-ink-muted">{formatFileSize(file.size)} &bull; {pageCount} {pageCount === 1 ? "page" : "pages"}</p>
              </div>

              <fieldset className="dp-fs-prop">
                <legend className="dp-fs-prop-label">Position</legend>
                <div className="grid grid-cols-2 gap-1.5">
                  {POSITIONS.map((item) => (
                    <button key={item.id} type="button" aria-pressed={position === item.id}
                      onClick={() => setPosition(item.id)}
                      className={`rounded-lg border px-2 py-2 text-xs font-semibold transition-colors ${position === item.id ? "border-pearl-aqua-600 bg-pearl-aqua-500/10 text-pearl-aqua-700 dark:text-pearl-aqua-300" : "border-line bg-app text-ink-muted hover:border-ink-muted hover:text-ink"}`}>
                      {item.label}
                    </button>
                  ))}
                </div>
              </fieldset>

              <fieldset className="dp-fs-prop">
                <legend className="dp-fs-prop-label">Number Format</legend>
                <div className="flex flex-col gap-1.5">
                  {FORMATS.map((item) => (
                    <button key={item.id} type="button" aria-pressed={format === item.id}
                      onClick={() => setFormat(item.id)}
                      className={`rounded-lg border px-2 py-2 text-xs font-semibold transition-colors ${format === item.id ? "border-pearl-aqua-600 bg-pearl-aqua-500/10 text-pearl-aqua-700 dark:text-pearl-aqua-300" : "border-line bg-app text-ink-muted hover:border-ink-muted hover:text-ink"}`}>
                      {item.label}
                    </button>
                  ))}
                </div>
              </fieldset>

              <div className="dp-fs-prop">
                <label htmlFor="pn-start" className="dp-fs-prop-label">Start Numbering At</label>
                <input id="pn-start" type="number" min="0" max="9999" value={startAt}
                  onChange={(e) => setStartAt(Math.max(0, Math.min(9999, Number(e.target.value) || 0)))}
                  className="w-full rounded-lg border border-line bg-app px-3 py-2.5 text-sm font-medium text-ink" />
              </div>

              <div className="dp-fs-prop">
                <label htmlFor="pn-from-page" className="dp-fs-prop-label">Start Numbering From Page</label>
                <input id="pn-from-page" type="number" min="1" max={Math.max(pageCount, 1)} value={startFromPage}
                  onChange={(e) => setStartFromPage(Math.max(1, Math.min(Math.max(pageCount, 1), Number(e.target.value) || 1)))}
                  className="w-full rounded-lg border border-line bg-app px-3 py-2.5 text-sm font-medium text-ink" />
                <p className="mt-1.5 text-xs leading-relaxed text-ink-muted">
                  Pages before this get no number. For example, choose 3 and
                  page 3 of your PDF gets the first number ({startAt}), while
                  pages 1–2 stay blank.
                </p>
              </div>

              <div className="dp-fs-prop">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="pn-font" className="dp-fs-prop-label">Font Size</label>
                  <span className="text-xs font-bold text-ink">{fontSize}pt</span>
                </div>
                <input id="pn-font" type="range" min="8" max="20" value={fontSize}
                  onChange={(e) => setFontSize(Number(e.target.value))}
                  className="w-full accent-pearl-aqua-600" />
              </div>

              <label className="flex cursor-pointer items-center gap-2.5 text-sm font-medium text-ink">
                <input type="checkbox" checked={skipFirstPage}
                  onChange={(e) => setSkipFirstPage(e.target.checked)}
                  className="h-4 w-4 shrink-0 rounded accent-pearl-aqua-600" />
                <span>Skip the first page (cover page)</span>
              </label>

              <button type="button" onClick={reset}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-line bg-app px-3.5 py-2.5 text-sm font-semibold text-ink transition-colors hover:bg-card-hover">
                <RotateCcw className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>New File</span>
              </button>
              <button type="button" disabled={isWorking} onClick={applyNumbers}
                className="dp-btn-action mt-auto w-full justify-center disabled:cursor-not-allowed disabled:opacity-50">
                {isWorking ? <Loader2 className="h-4 w-4 shrink-0 animate-spin" aria-hidden="true" /> : <Download className="h-4 w-4 shrink-0" aria-hidden="true" />}
                <span>Add Page Numbers &amp; Download</span>
              </button>
            </>
          )}>
          <div className="dp-workspace">
            {successMessage ? (
              <p className="mx-auto mb-5 max-w-2xl rounded-lg border border-tea-green-500/40 bg-tea-green-500/10 px-4 py-3 text-sm font-medium text-tea-green-700 dark:text-tea-green-300">
                {successMessage}
              </p>
            ) : null}
            <PdfFirstPagePreview file={file} label="Live preview">
              {(idx) => (
                idx < firstNumberedIndex ? (
                  <span className="absolute bottom-3 left-1/2 -translate-x-1/2 rounded bg-neutral-800/80 px-2 py-0.5 text-xs font-medium text-white">
                    No number on this page
                  </span>
                ) : (
                  <span
                    className={`absolute rounded bg-white/85 px-1.5 py-0.5 font-medium text-neutral-800 ${overlayPositionClass}`}
                    style={{ fontSize: `${(fontSize / 595) * 100}cqw` }}
                  >
                    {formatLabel(format, startAt + idx - firstNumberedIndex, lastNumber)}
                  </span>
                )
              )}
            </PdfFirstPagePreview>
          </div>

      {errorMessage ? (
        <p className="mt-4 rounded-lg border border-tangerine-dream-500/40 bg-tangerine-dream-500/10 px-4 py-3 text-sm font-medium text-tangerine-dream-600 dark:text-tangerine-dream-400">
          {errorMessage}
        </p>
      ) : null}
        </ToolFullscreenPanel>
      )}

      {errorMessage ? (
        <p className="mt-4 rounded-lg border border-tangerine-dream-500/40 bg-tangerine-dream-500/10 px-4 py-3 text-sm font-medium text-tangerine-dream-600 dark:text-tangerine-dream-400">
          {errorMessage}
        </p>
      ) : null}
    </div>
  );
}
