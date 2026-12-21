"use client";

import { useRef, useState } from "react";
import BrandedLoader from "@/components/ui/BrandedLoader";
import StatusToast from "@/components/ui/StatusToast";
import {
  Upload,
  Download,
  Loader2,
  ShieldCheck,
  RotateCcw,
  Trash2,
  Check,
} from "lucide-react";
import { downloadPdfBytes, formatFileSize } from "@/lib/pdf-helpers";
import ToolFullscreenPanel from "@/components/tools/ToolFullscreenPanel";
import PdfFirstPagePreview from "@/components/tools/PdfFirstPagePreview";

export default function DeletePdfPagesTool() {
  const inputRef = useRef(null);
  const [pdfData, setPdfData] = useState(null);
  const [marked, setMarked] = useState(new Set());
  const [isDragging, setIsDragging] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isWorking, setIsWorking] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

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
    setSuccessMessage("");
    setIsLoading(true);
    try {
      const { PDFDocument } = await import("pdf-lib");
      const bytes = new Uint8Array(await file.arrayBuffer());
      const doc = await PDFDocument.load(bytes);
      setPdfData({
        name: file.name,
        size: file.size,
        pageCount: doc.getPageCount(),
        bytes,
      });
      setMarked(new Set());
    } catch (err) {
      console.error("Failed to load PDF:", err);
      setErrorMessage(
        "Could not load this PDF. If it is password protected, remove the password first with Unlock PDF."
      );
    } finally {
      setIsLoading(false);
    }
  };

  const togglePage = (idx) => {
    setSuccessMessage("");
    setMarked((current) => {
      const next = new Set(current);
      if (next.has(idx)) next.delete(idx);
      else next.add(idx);
      return next;
    });
  };

  const remaining = pdfData ? pdfData.pageCount - marked.size : 0;

  const handleDelete = async () => {
    if (!pdfData || marked.size === 0) return;
    if (remaining < 1) {
      setErrorMessage("You cannot delete every page — keep at least one page.");
      return;
    }
    setErrorMessage("");
    setIsWorking(true);
    try {
      const { PDFDocument } = await import("pdf-lib");
      const srcDoc = await PDFDocument.load(pdfData.bytes);
      const keepIndices = Array.from(
        { length: pdfData.pageCount },
        (_, i) => i
      ).filter((i) => !marked.has(i));
      const outDoc = await PDFDocument.create();
      const copied = await outDoc.copyPages(srcDoc, keepIndices);
      copied.forEach((p) => outDoc.addPage(p));
      const outBytes = await outDoc.save();
      const baseName = pdfData.name
        .replace(/\.pdf$/i, "")
        .replace(/[^\w-]+/g, "-");
      downloadPdfBytes(outBytes, `${baseName}-pages-removed.pdf`);
      setSuccessMessage(
        `Removed ${marked.size} ${marked.size === 1 ? "page" : "pages"} — your PDF now has ${remaining} ${remaining === 1 ? "page" : "pages"}.`
      );
    } catch (err) {
      console.error("Delete pages failed:", err);
      setErrorMessage("Could not delete those pages. Please try again.");
    } finally {
      setIsWorking(false);
    }
  };

  const reset = () => {
    setPdfData(null);
    setMarked(new Set());
    setErrorMessage("");
    setSuccessMessage("");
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
            handleFile(e.dataTransfer.files?.[0]);
          }}
          className={`dp-dropzone ${isDragging ? "border-tangerine-dream-400 bg-tangerine-dream-500/10" : "dp-dropzone-idle"}`}
        >
          <div className="dp-dropzone-icon">
            {isLoading ? (
              <BrandedLoader compact />
            ) : (
              <Trash2 className="h-10 w-10" aria-hidden="true" />
            )}
          </div>
          <h2 className="text-xl font-bold text-ink sm:text-2xl">
            Drop your PDF here to delete pages
          </h2>
          <p className="mx-auto mt-2 max-w-lg text-sm leading-relaxed text-ink-muted sm:mt-3 sm:text-base">
            Tap the pages you want to remove and download the rest — free, in
            your browser, with no uploads and no watermark.
          </p>
          <div className="mt-7">
            <button
              type="button"
              disabled={isLoading}
              onClick={() => inputRef.current?.click()}
              className="dp-btn-primary disabled:opacity-60"
            >
              <Upload className="h-5 w-5" aria-hidden="true" />
              <span>Select PDF File</span>
            </button>
          </div>
          <p className="mt-5 inline-flex items-center gap-1.5 text-xs text-ink-muted">
            <ShieldCheck className="h-3.5 w-3.5 text-safe" aria-hidden="true" />
            <span>Zero uploads — your file never leaves your browser</span>
          </p>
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
    <ToolFullscreenPanel
      title="Delete PDF Pages"
      subtitle={pdfData.name}
      onClose={reset}
      sidebar={
        <div className="dp-workspace-head">
          <div>
            <h2 className="truncate text-lg font-extrabold tracking-tight text-ink sm:text-xl">
              {pdfData.name}
            </h2>
            <p className="text-xs text-ink-muted">
              {pdfData.pageCount} {pdfData.pageCount === 1 ? "page" : "pages"}{" "}
              &bull; {formatFileSize(pdfData.size)}
            </p>
          </div>
          <div className="dp-fs-prop">
            <h3 className="text-sm font-bold text-ink">Pages to delete</h3>
            <p className="mt-1 text-xs leading-relaxed text-ink-muted">
              Tap a page card to mark it for deletion, tap again to keep it.
              Marked pages turn red.
            </p>
            <p className="mt-3 rounded-lg bg-app px-3 py-2 text-sm font-semibold text-ink">
              {marked.size === 0
                ? "No pages marked yet"
                : `${marked.size} marked • ${remaining} will remain`}
            </p>
            {marked.size > 0 && (
              <button
                type="button"
                onClick={() => setMarked(new Set())}
                className="mt-2 text-xs font-semibold text-brand hover:underline"
              >
                Clear selection
              </button>
            )}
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
              disabled={isWorking || marked.size === 0 || remaining < 1}
              onClick={handleDelete}
              className="dp-btn-action disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isWorking ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Download className="h-4 w-4" aria-hidden="true" />
              )}
              <span>
                {isWorking
                  ? "Deleting…"
                  : marked.size === 0
                    ? "Delete Pages & Download"
                    : `Delete ${marked.size} ${marked.size === 1 ? "Page" : "Pages"} & Download`}
              </span>
            </button>
          </div>
          {remaining < 1 && marked.size > 0 && (
            <p className="text-xs font-medium text-tangerine-dream-500">
              Keep at least one page — unmark a page to continue.
            </p>
          )}
        </div>
      }
    >
      <div className="dp-workspace space-y-6">
        <PdfFirstPagePreview
          bytes={pdfData.bytes}
          layout="cards"
          label="Tap pages to mark for deletion"
        >
          {(idx) => {
            const isMarked = marked.has(idx);
            return (
              <button
                type="button"
                onClick={() => togglePage(idx)}
                aria-pressed={isMarked}
                aria-label={
                  isMarked
                    ? `Page ${idx + 1} marked for deletion, tap to keep`
                    : `Mark page ${idx + 1} for deletion`
                }
                className={`absolute inset-0 flex items-start justify-end p-2 transition-colors ${
                  isMarked ? "bg-red-500/25" : "bg-transparent hover:bg-red-500/10"
                }`}
              >
                <span
                  className={`flex h-7 w-7 items-center justify-center rounded-full border-2 shadow-sm ${
                    isMarked
                      ? "border-red-600 bg-red-600 text-white"
                      : "border-neutral-300 bg-white/90 text-transparent"
                  }`}
                >
                  {isMarked ? (
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : (
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                </span>
                {isMarked && (
                  <span className="absolute bottom-2 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-red-600 px-2.5 py-0.5 text-[11px] font-bold text-white">
                    Will be deleted
                  </span>
                )}
              </button>
            );
          }}
        </PdfFirstPagePreview>
        {errorMessage && (
          <p className="rounded-xl border border-tangerine-dream-500/40 bg-tangerine-dream-500/10 px-4 py-2.5 text-xs font-medium text-tangerine-dream-500">
            {errorMessage}
          </p>
        )}
      </div>
      <StatusToast
        message={successMessage}
        type="success"
        onClose={() => setSuccessMessage("")}
      />
      <StatusToast
        message={errorMessage}
        type="error"
        onClose={() => setErrorMessage("")}
      />
    </ToolFullscreenPanel>
  );
}
