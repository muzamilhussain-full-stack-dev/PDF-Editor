"use client";

import { useRef, useState } from "react";
import BrandedLoader from "@/components/ui/BrandedLoader";
import {
  Upload,
  Scissors,
  Download,
  RotateCcw,
  Loader2,
  ShieldCheck,
} from "lucide-react";
import {
  downloadPdfBytes,
  formatFileSize,
  parsePageRanges,
} from "@/lib/pdf-helpers";
import ToolFullscreenPanel from "@/components/tools/ToolFullscreenPanel";
import PdfFirstPagePreview from "@/components/tools/PdfFirstPagePreview";

export default function SplitPdfTool() {
  const inputRef = useRef(null);
  const [pdfData, setPdfData] = useState(null);
  const [rangeInput, setRangeInput] = useState("1");
  const [isDragging, setIsDragging] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isExtracting, setIsExtracting] = useState(false);
  const [downloadingPage, setDownloadingPage] = useState(null);
  const [errorMessage, setErrorMessage] = useState("");

  const handleFile = async (file) => {
    if (!file) return;
    if (
      file.type !== "application/pdf" &&
      !file.name.toLowerCase().endsWith(".pdf")
    ) {
      setErrorMessage("Please select a valid PDF file (.pdf).");
      return;
    }

    setErrorMessage("");
    setIsLoading(true);
    try {
      const { PDFDocument } = await import("pdf-lib");
      const bytes = new Uint8Array(await file.arrayBuffer());
      const doc = await PDFDocument.load(bytes);
      const count = doc.getPageCount();
      setPdfData({
        name: file.name,
        size: file.size,
        pageCount: count,
        bytes,
      });
      setRangeInput(count > 1 ? `1-${Math.min(2, count)}` : "1");
    } catch (err) {
      console.error("Failed to load PDF:", err);
      setErrorMessage("Could not load this PDF file.");
    } finally {
      setIsLoading(false);
    }
  };

  const handleExtractRange = async (e) => {
    e.preventDefault();
    if (!pdfData) return;
    setErrorMessage("");

    let indices;
    try {
      indices = parsePageRanges(rangeInput, pdfData.pageCount);
    } catch (err) {
      setErrorMessage(err.message);
      return;
    }

    setIsExtracting(true);
    try {
      const { PDFDocument } = await import("pdf-lib");
      const srcDoc = await PDFDocument.load(pdfData.bytes);
      const outDoc = await PDFDocument.create();
      const copied = await outDoc.copyPages(srcDoc, indices);
      copied.forEach((p) => outDoc.addPage(p));
      const outBytes = await outDoc.save();
      downloadPdfBytes(outBytes, "extracted-pages.pdf");
    } catch (err) {
      console.error("Extract failed:", err);
      setErrorMessage("Failed to extract pages. Please try again.");
    } finally {
      setIsExtracting(false);
    }
  };

  const handleDownloadSinglePage = async (pageIndex) => {
    if (!pdfData) return;
    setErrorMessage("");
    setDownloadingPage(pageIndex);

    try {
      const { PDFDocument } = await import("pdf-lib");
      const srcDoc = await PDFDocument.load(pdfData.bytes);
      const outDoc = await PDFDocument.create();
      const [copied] = await outDoc.copyPages(srcDoc, [pageIndex]);
      outDoc.addPage(copied);
      const outBytes = await outDoc.save();
      downloadPdfBytes(outBytes, `page-${pageIndex + 1}.pdf`);
    } catch (err) {
      console.error("Single page export failed:", err);
      setErrorMessage(`Could not export page ${pageIndex + 1}.`);
    } finally {
      setDownloadingPage(null);
    }
  };

  if (!pdfData) {
    return (
      <div className="space-y-4">
        <input
          ref={inputRef}
          type="file"
          accept="application/pdf"
          className="sr-only"
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (f) handleFile(f);
          }}
        />
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            const f = e.dataTransfer.files?.[0];
            if (f) handleFile(f);
          }}
          className={`dp-dropzone ${
            isDragging
              ? "border-tangerine-dream-400 bg-tangerine-dream-500/10"
              : "dp-dropzone-idle"
          }`}
        >
          <div className="dp-dropzone-icon">
            {isLoading ? (
              <BrandedLoader compact />
            ) : (
              <Scissors className="h-8 w-8" aria-hidden="true" />
            )}
          </div>
          <h2 className="text-2xl font-extrabold tracking-tight text-ink sm:text-4xl">
            Drop a PDF to split or extract pages
          </h2>
          <p className="mx-auto mt-2 max-w-lg text-sm leading-relaxed text-ink-muted sm:mt-3 sm:text-base">
            Extract custom page ranges or download individual pages locally in
            seconds.
          </p>
          <div className="mt-6">
            <button
              type="button"
              disabled={isLoading}
              onClick={() => inputRef.current?.click()}
              className="dp-btn-primary disabled:opacity-60"
            >
              <Upload className="h-4 w-4" aria-hidden="true" />
              <span>Select PDF File</span>
            </button>
          </div>
          <div className="mt-5 inline-flex items-center gap-1.5 rounded-full border border-tea-green-500/35 bg-tea-green-500/10 px-3.5 py-1 text-xs font-semibold text-tea-green-700 dark:border-tea-green-400/30 dark:bg-tea-green-400/10 dark:text-tea-green-300">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            <span>100% Local Browser Processing</span>
          </div>
        </div>
        {errorMessage && (
          <p className="text-center text-xs font-medium text-tangerine-dream-500">
            {errorMessage}
          </p>
        )}
      </div>
    );
  }

  return (
    <ToolFullscreenPanel title="Split PDF" subtitle={pdfData.name} onClose={() => { setPdfData(null); setErrorMessage(""); }} sidebar={(<div className="dp-workspace-head">
        <div>
          <h2 className="truncate text-lg font-extrabold tracking-tight text-ink sm:text-xl">{pdfData.name}</h2>
          <p className="text-xs text-ink-muted">
            {pdfData.pageCount}{" "}
            {pdfData.pageCount === 1 ? "page" : "pages"} &bull;{" "}
            {formatFileSize(pdfData.size)}
          </p>
        </div>
      {/* Mode 1: Custom Range Extraction */}
      <form
        onSubmit={handleExtractRange}
        className="dp-fs-prop"
      >
        <h3 className="text-sm font-bold text-ink">
          Extract Custom Page Range
        </h3>
        <p className="mt-1 text-xs text-ink-muted">
          Enter page numbers or ranges separated by commas (e.g.{" "}
          <code className="font-mono text-ink">1-3, 5, 8-10</code>). Valid
          range: 1–{pdfData.pageCount}.
        </p>
        <div className="mt-2 flex flex-col gap-2">
          <input
            type="text"
            value={rangeInput}
            onChange={(e) => setRangeInput(e.target.value)}
            placeholder="1-3, 5"
            aria-label="Page range to extract"
            className="flex-1 rounded-xl border border-line bg-card px-4 py-2.5 text-sm text-ink focus:border-brand focus:outline-none"
          />
          <button
            type="submit"
            disabled={isExtracting}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-cta px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-cta-hover disabled:opacity-60"
          >
            {isExtracting ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Scissors className="h-4 w-4" aria-hidden="true" />
            )}
            <span>
              {isExtracting ? "Extracting..." : "Extract Range as PDF"}
            </span>
          </button>
        </div>
      </form>
        <button
          type="button"
          onClick={() => {
            setPdfData(null);
            setErrorMessage("");
          }}
          className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-app px-3.5 py-2 text-xs font-semibold text-ink-muted transition-colors hover:bg-card-hover hover:text-ink"
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Choose Another PDF</span>
        </button>
      </div>)}>
    <div className="dp-workspace space-y-6">
          <PdfFirstPagePreview bytes={pdfData.bytes} />
      {/* File Header */}
      



      {errorMessage && (
        <p className="rounded-xl border border-tangerine-dream-500/40 bg-tangerine-dream-500/10 px-4 py-2.5 text-xs font-medium text-tangerine-dream-500">
          {errorMessage}
        </p>
      )}

      {/* Mode 2: Individual Page Downloads */}
      <div>
        <h3 className="mb-3 text-sm font-bold text-ink">
          Or Download Individual Pages
        </h3>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 md:grid-cols-6">
          {Array.from({ length: pdfData.pageCount }, (_, idx) => (
            <button
              key={idx}
              type="button"
              disabled={downloadingPage === idx}
              onClick={() => handleDownloadSinglePage(idx)}
              className="flex items-center justify-between rounded-xl border border-line bg-app px-3.5 py-2.5 text-xs font-semibold text-ink transition-colors hover:bg-card-hover disabled:opacity-50"
            >
              <span>Page {idx + 1}</span>
              {downloadingPage === idx ? (
                <Loader2
                  className="h-3.5 w-3.5 animate-spin text-pearl-aqua-500"
                  aria-hidden="true"
                />
              ) : (
                <Download
                  className="h-3.5 w-3.5 text-pearl-aqua-600 dark:text-pearl-aqua-400"
                  aria-hidden="true"
                />
              )}
            </button>
          ))}
        </div>
      </div>
    </div>
    </ToolFullscreenPanel>
  );
}
