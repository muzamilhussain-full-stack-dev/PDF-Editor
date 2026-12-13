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

      pages.forEach((page, index) => {
        if (skipFirstPage && index === 0) return;
        const number = startAt + index - (skipFirstPage ? 1 : 0);
        const label = formatLabel(format, number, pages.length);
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
      setSuccessMessage(
        `Page numbers added to ${pages.length} ${pages.length === 1 ? "page" : "pages"} — your numbered PDF has downloaded.`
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

  const previewLabel = formatLabel(
    format,
    skipFirstPage ? startAt : startAt,
    Math.max(pageCount, 1)
  );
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
          className={`flex min-h-[420px] flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-14 text-center transition-colors sm:min-h-[480px] sm:px-12 ${
            isDragging
              ? "border-tangerine-dream-400 bg-tangerine-dream-500/10"
              : "border-line bg-card hover:border-ink-muted"
          }`}
        >
          <div className="mx-auto mb-6 flex h-20 w-20 items-center justify-center rounded-xl bg-cyan-100 text-cyan-700 dark:bg-cyan-500/15 dark:text-cyan-300">
            <ListOrdered className="h-10 w-10" aria-hidden="true" />
          </div>
          <h2 className="text-xl font-bold text-ink sm:text-2xl">
            Drop your PDF here to add page numbers
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-ink-muted">
            Choose the position and style, preview it on your first page, then
            download the numbered PDF.
          </p>
          <div className="mt-7">
            <button
              type="button"
              disabled={isWorking}
              onClick={() => inputRef.current?.click()}
              className="inline-flex items-center gap-2 rounded-lg bg-cta px-8 py-4 text-base font-semibold text-white shadow-sm transition-colors hover:bg-cta-hover disabled:opacity-60"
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
        <div className="rounded-xl border border-line bg-card p-5 shadow-sm sm:p-8">
          {/* Workspace toolbar */}
          <div className="mb-6 flex flex-wrap items-center justify-between gap-4 border-b border-line pb-5">
            <div className="flex min-w-0 items-center gap-3">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-cyan-100 text-cyan-700 dark:bg-cyan-500/15 dark:text-cyan-300">
                <FileText className="h-5 w-5" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <h2 className="truncate text-base font-bold text-ink">
                  {file.name}
                </h2>
                <p className="text-xs text-ink-muted">
                  {formatFileSize(file.size)} • {pageCount}{" "}
                  {pageCount === 1 ? "page" : "pages"}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={reset}
                className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-app px-4 py-2.5 text-sm font-semibold text-ink transition-colors hover:bg-card-hover"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                <span>New file</span>
              </button>
              <button
                type="button"
                disabled={isWorking}
                onClick={applyNumbers}
                className="inline-flex items-center gap-2 rounded-lg bg-cta px-6 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-cta-hover disabled:cursor-not-allowed disabled:opacity-50"
              >
                {isWorking ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Download className="h-4 w-4" aria-hidden="true" />
                )}
                <span>Add page numbers &amp; download</span>
              </button>
            </div>
          </div>

          <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_340px]">
            {/* Preview */}
            <div>
              <h3 className="mb-3 text-sm font-semibold text-ink">
                Preview — first page
              </h3>
              <div className="relative mx-auto max-w-md overflow-hidden rounded-lg border border-line bg-white shadow-sm">
                {previewUrl ? (
                  <>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={previewUrl}
                      alt={`First page of ${file.name} preview`}
                      className="w-full"
                    />
                    {!skipFirstPage ? (
                      <span
                        className={`absolute rounded bg-white/85 px-1.5 py-0.5 font-medium text-neutral-800 ${overlayPositionClass}`}
                        style={{ fontSize: `${Math.max(fontSize, 10)}px` }}
                      >
                        {previewLabel}
                      </span>
                    ) : (
                      <span className="absolute bottom-3 left-1/2 -translate-x-1/2 rounded bg-neutral-800/80 px-2 py-0.5 text-xs font-medium text-white">
                        First page skipped
                      </span>
                    )}
                  </>
                ) : (
                  <div className="flex aspect-[3/4] items-center justify-center text-sm text-ink-muted">
                    Preview unavailable
                  </div>
                )}
              </div>
            </div>

            {/* Settings panel */}
            <div className="space-y-6">
              <fieldset>
                <legend className="mb-2.5 text-sm font-semibold text-ink">
                  Position
                </legend>
                <div className="grid grid-cols-3 gap-2">
                  {POSITIONS.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      aria-pressed={position === item.id}
                      onClick={() => setPosition(item.id)}
                      className={`rounded-lg border px-2 py-2.5 text-xs font-semibold transition-colors ${
                        position === item.id
                          ? "border-pearl-aqua-600 bg-pearl-aqua-500/10 text-pearl-aqua-700 dark:text-pearl-aqua-300"
                          : "border-line bg-app text-ink-muted hover:border-ink-muted hover:text-ink"
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </fieldset>

              <fieldset>
                <legend className="mb-2.5 text-sm font-semibold text-ink">
                  Number format
                </legend>
                <div className="grid grid-cols-3 gap-2">
                  {FORMATS.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      aria-pressed={format === item.id}
                      onClick={() => setFormat(item.id)}
                      className={`rounded-lg border px-2 py-2.5 text-xs font-semibold transition-colors ${
                        format === item.id
                          ? "border-pearl-aqua-600 bg-pearl-aqua-500/10 text-pearl-aqua-700 dark:text-pearl-aqua-300"
                          : "border-line bg-app text-ink-muted hover:border-ink-muted hover:text-ink"
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </fieldset>

              <div className="grid grid-cols-2 gap-4">
                <label className="block">
                  <span className="mb-2 block text-sm font-semibold text-ink">
                    Start numbering at
                  </span>
                  <input
                    type="number"
                    min="0"
                    max="9999"
                    value={startAt}
                    onChange={(e) =>
                      setStartAt(
                        Math.max(0, Math.min(9999, Number(e.target.value) || 0))
                      )
                    }
                    className="w-full rounded-lg border border-line bg-app px-3 py-2.5 text-sm font-medium text-ink"
                  />
                </label>
                <label className="block">
                  <span className="mb-2 block text-sm font-semibold text-ink">
                    Font size ({fontSize}pt)
                  </span>
                  <input
                    type="range"
                    min="8"
                    max="20"
                    value={fontSize}
                    onChange={(e) => setFontSize(Number(e.target.value))}
                    className="w-full accent-pearl-aqua-600"
                  />
                </label>
              </div>

              <label className="flex cursor-pointer items-center gap-2.5 text-sm font-medium text-ink">
                <input
                  type="checkbox"
                  checked={skipFirstPage}
                  onChange={(e) => setSkipFirstPage(e.target.checked)}
                  className="h-4 w-4 rounded accent-pearl-aqua-600"
                />
                <span>Skip the first page (cover page)</span>
              </label>
            </div>
          </div>

          {successMessage ? (
            <p className="mt-6 rounded-lg border border-tea-green-500/40 bg-tea-green-500/10 px-4 py-3 text-sm font-medium text-tea-green-700 dark:text-tea-green-300">
              {successMessage}
            </p>
          ) : null}
        </div>
      )}

      {errorMessage ? (
        <p className="mt-4 rounded-lg border border-tangerine-dream-500/40 bg-tangerine-dream-500/10 px-4 py-3 text-sm font-medium text-tangerine-dream-600 dark:text-tangerine-dream-400">
          {errorMessage}
        </p>
      ) : null}
    </div>
  );
}
