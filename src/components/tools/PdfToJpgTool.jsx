"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Upload,
  Download,
  Loader2,
  ShieldCheck,
  FileText,
  RotateCcw,
  ImageDown,
} from "lucide-react";
import { formatFileSize } from "@/lib/pdf-helpers";
import { createZipBlob, downloadBlob } from "@/lib/zip-store";

const QUALITY_OPTIONS = [
  { id: "standard", label: "Standard (150 DPI)", scale: 2 },
  { id: "high", label: "High (300 DPI)", scale: 4 },
];

export default function PdfToJpgTool() {
  const inputRef = useRef(null);
  const [file, setFile] = useState(null);
  const [pages, setPages] = useState([]); // { pageNumber, blob, url, width, height }
  const [quality, setQuality] = useState("standard");
  const [isDragging, setIsDragging] = useState(false);
  const [isConverting, setIsConverting] = useState(false);
  const [progress, setProgress] = useState(0);
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  const clearPages = useCallback(() => {
    setPages((prev) => {
      prev.forEach((page) => URL.revokeObjectURL(page.url));
      return [];
    });
  }, []);

  useEffect(() => clearPages, [clearPages]);

  const convertFile = useCallback(
    async (pdfFile, qualityId) => {
      const option =
        QUALITY_OPTIONS.find((item) => item.id === qualityId) ||
        QUALITY_OPTIONS[0];
      setErrorMessage("");
      setSuccessMessage("");
      setIsConverting(true);
      setProgress(0);
      clearPages();

      try {
        const pdfjs = await import("pdfjs-dist");
        pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
        const data = new Uint8Array(await pdfFile.arrayBuffer());
        const pdf = await pdfjs.getDocument({ data }).promise;
        const rendered = [];

        for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
          const page = await pdf.getPage(pageNumber);
          const viewport = page.getViewport({ scale: option.scale });
          const canvas = document.createElement("canvas");
          canvas.width = Math.floor(viewport.width);
          canvas.height = Math.floor(viewport.height);
          const ctx = canvas.getContext("2d");
          ctx.fillStyle = "#ffffff";
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          await page.render({ canvasContext: ctx, viewport }).promise;

          const blob = await new Promise((resolve) =>
            canvas.toBlob(resolve, "image/jpeg", 0.92)
          );
          if (!blob) throw new Error("A page could not be converted.");
          rendered.push({
            pageNumber,
            blob,
            url: URL.createObjectURL(blob),
            width: canvas.width,
            height: canvas.height,
          });
          setProgress(Math.round((pageNumber / pdf.numPages) * 100));
        }

        setPages(rendered);
        setSuccessMessage(
          `Converted ${rendered.length} ${rendered.length === 1 ? "page" : "pages"} to JPG. Download them individually or all together as a ZIP.`
        );
      } catch (error) {
        console.error(error);
        setErrorMessage(
          "That file could not be converted. Please choose a valid, unprotected PDF."
        );
      } finally {
        setIsConverting(false);
      }
    },
    [clearPages]
  );

  const handleFiles = (fileList) => {
    const picked = Array.from(fileList || []).find(
      (item) =>
        item.type === "application/pdf" ||
        item.name.toLowerCase().endsWith(".pdf")
    );
    if (!picked) {
      setErrorMessage("Please choose a PDF file to convert.");
      return;
    }
    setFile(picked);
    convertFile(picked, quality);
  };

  const handleQualityChange = (nextQuality) => {
    setQuality(nextQuality);
    if (file) convertFile(file, nextQuality);
  };

  const baseName = file
    ? file.name.replace(/\.pdf$/i, "").replace(/[^\w-]+/g, "-")
    : "document";

  const downloadPage = (page) => {
    downloadBlob(page.blob, `${baseName}-page-${page.pageNumber}.jpg`);
  };

  const downloadAll = async () => {
    const files = await Promise.all(
      pages.map(async (page) => ({
        name: `${baseName}-page-${page.pageNumber}.jpg`,
        data: new Uint8Array(await page.blob.arrayBuffer()),
      }))
    );
    downloadBlob(createZipBlob(files), `${baseName}-jpg-pages.zip`);
  };

  const reset = () => {
    setFile(null);
    clearPages();
    setErrorMessage("");
    setSuccessMessage("");
    setProgress(0);
  };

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
          <div className="mx-auto mb-6 flex h-20 w-20 items-center justify-center rounded-xl bg-violet-100 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300">
            <ImageDown className="h-10 w-10" aria-hidden="true" />
          </div>
          <h2 className="text-xl font-bold text-ink sm:text-2xl">
            Drop your PDF here to convert it to JPG
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-ink-muted">
            Every page becomes a high-quality JPG image you can download
            individually or together as a ZIP file.
          </p>
          <div className="mt-7">
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              className="inline-flex items-center gap-2 rounded-lg bg-cta px-8 py-4 text-base font-semibold text-white shadow-sm transition-colors hover:bg-cta-hover"
            >
              <Upload className="h-5 w-5" aria-hidden="true" />
              <span>Select PDF File</span>
            </button>
          </div>
          <p className="mt-5 inline-flex items-center gap-1.5 text-xs text-ink-muted">
            <ShieldCheck className="h-3.5 w-3.5 text-safe" aria-hidden="true" />
            <span>Zero uploads — conversion happens in your browser</span>
          </p>
        </div>
      ) : (
        <div className="space-y-6 rounded-xl border border-line bg-card p-5 shadow-sm sm:p-8">
          {/* Workspace toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-line pb-5">
            <div className="flex min-w-0 items-center gap-3">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-violet-100 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300">
                <FileText className="h-5 w-5" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <h2 className="truncate text-base font-bold text-ink">
                  {file.name}
                </h2>
                <p className="text-xs text-ink-muted">
                  {formatFileSize(file.size)}
                  {pages.length > 0
                    ? ` • ${pages.length} ${pages.length === 1 ? "page" : "pages"} converted`
                    : ""}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <label className="flex items-center gap-2 text-sm font-medium text-ink-muted">
                Quality
                <select
                  value={quality}
                  disabled={isConverting}
                  onChange={(e) => handleQualityChange(e.target.value)}
                  className="rounded-lg border border-line bg-app px-3 py-2.5 text-sm font-medium text-ink"
                >
                  {QUALITY_OPTIONS.map((option) => (
                    <option key={option.id} value={option.id}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </label>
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
                disabled={isConverting || pages.length === 0}
                onClick={downloadAll}
                className="inline-flex items-center gap-2 rounded-lg bg-cta px-6 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-cta-hover disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                <span>Download all (ZIP)</span>
              </button>
            </div>
          </div>

          {isConverting ? (
            <div className="py-10 text-center">
              <Loader2
                className="mx-auto h-10 w-10 animate-spin text-pearl-aqua-600"
                aria-hidden="true"
              />
              <p className="mt-4 text-sm font-medium text-ink">
                Converting pages… {progress}%
              </p>
              <div className="mx-auto mt-3 h-2 w-full max-w-md overflow-hidden rounded-full bg-app">
                <div
                  className="h-full rounded-full bg-pearl-aqua-500 transition-all"
                  style={{ width: `${progress}%` }}
                />
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
              {pages.map((page) => (
                <figure
                  key={page.pageNumber}
                  className="overflow-hidden rounded-xl border border-line bg-app"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={page.url}
                    alt={`Page ${page.pageNumber} of ${file.name} converted to JPG`}
                    className="aspect-[3/4] w-full bg-white object-contain"
                    loading="lazy"
                  />
                  <figcaption className="flex items-center justify-between gap-2 px-3.5 py-3">
                    <span className="text-xs font-medium text-ink-muted">
                      Page {page.pageNumber} • {page.width}×{page.height}
                    </span>
                    <button
                      type="button"
                      onClick={() => downloadPage(page)}
                      aria-label={`Download page ${page.pageNumber} as JPG`}
                      className="inline-flex items-center gap-1 rounded-md border border-line bg-card px-2.5 py-1.5 text-xs font-semibold text-ink transition-colors hover:bg-card-hover"
                    >
                      <Download className="h-3.5 w-3.5" aria-hidden="true" />
                      JPG
                    </button>
                  </figcaption>
                </figure>
              ))}
            </div>
          )}

          {successMessage && !isConverting ? (
            <p className="rounded-lg border border-tea-green-500/40 bg-tea-green-500/10 px-4 py-3 text-sm font-medium text-tea-green-700 dark:text-tea-green-300">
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
