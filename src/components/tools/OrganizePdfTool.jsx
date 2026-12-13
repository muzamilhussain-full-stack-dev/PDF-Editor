"use client";

import { useEffect, useRef, useState } from "react";
import {
  Upload,
  LayoutGrid,
  ArrowLeft,
  ArrowRight,
  Copy,
  Trash2,
  RotateCcw,
  Download,
  Loader2,
  ShieldCheck,
} from "lucide-react";
import {
  downloadPdfBytes,
  formatFileSize,
  renderPdfPageCanvases,
} from "@/lib/pdf-helpers";

function PageThumbnailCanvas({ sourceCanvas }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    const target = canvasRef.current;
    if (!target || !sourceCanvas) return;
    target.width = sourceCanvas.width;
    target.height = sourceCanvas.height;
    const ctx = target.getContext("2d");
    if (ctx) {
      ctx.clearRect(0, 0, target.width, target.height);
      ctx.drawImage(sourceCanvas, 0, 0);
    }
  }, [sourceCanvas]);

  return (
    <canvas
      ref={canvasRef}
      className="mx-auto max-h-52 w-auto rounded-lg border border-line bg-pearl-aqua-50 shadow-sm"
    />
  );
}

export default function OrganizePdfTool() {
  const inputRef = useRef(null);
  const nextUidRef = useRef(1);
  const [pdfMeta, setPdfMeta] = useState(null);
  const [sourceCanvases, setSourceCanvases] = useState([]);
  const [pages, setPages] = useState([]);
  const [isDragging, setIsDragging] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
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
      const buffer = await file.arrayBuffer();
      const bytes = new Uint8Array(buffer);
      const rendered = await renderPdfPageCanvases(buffer, 0.45);

      setPdfMeta({ name: file.name, size: file.size, bytes });
      setSourceCanvases(rendered.map((r) => r.canvas));
      setPages(
        rendered.map((r) => ({
          uid: `p-${nextUidRef.current++}`,
          originalIndex: r.originalIndex,
        }))
      );
    } catch (err) {
      console.error("Failed to render PDF pages:", err);
      setErrorMessage("Could not load this PDF file.");
    } finally {
      setIsLoading(false);
    }
  };

  const movePage = (index, direction) => {
    setPages((prev) => {
      const target = index + direction;
      if (target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      const [item] = next.splice(index, 1);
      next.splice(target, 0, item);
      return next;
    });
  };

  const duplicatePage = (index) => {
    setPages((prev) => {
      const next = [...prev];
      const clone = {
        uid: `p-${nextUidRef.current++}`,
        originalIndex: prev[index].originalIndex,
      };
      next.splice(index + 1, 0, clone);
      return next;
    });
  };

  const deletePage = (index) => {
    setPages((prev) => {
      if (prev.length <= 1) return prev;
      return prev.filter((_, idx) => idx !== index);
    });
  };

  const handleSave = async () => {
    if (!pdfMeta || pages.length === 0) return;
    setErrorMessage("");
    setIsSaving(true);

    try {
      const { PDFDocument } = await import("pdf-lib");
      const srcDoc = await PDFDocument.load(pdfMeta.bytes);
      const outDoc = await PDFDocument.create();
      const indices = pages.map((p) => p.originalIndex);
      const copied = await outDoc.copyPages(srcDoc, indices);
      copied.forEach((p) => outDoc.addPage(p));
      const outBytes = await outDoc.save();
      downloadPdfBytes(outBytes, "organized-document.pdf");
    } catch (err) {
      console.error("Save organized PDF failed:", err);
      setErrorMessage("Failed to save organized PDF. Please try again.");
    } finally {
      setIsSaving(false);
    }
  };

  if (!pdfMeta) {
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
          className={`flex min-h-[420px] flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-14 text-center transition-colors sm:min-h-[480px] sm:px-12 ${
            isDragging
              ? "border-tangerine-dream-400 bg-tangerine-dream-500/10"
              : "border-line bg-card hover:border-ink-muted"
          }`}
        >
          <div className="mx-auto mb-6 flex h-20 w-20 items-center justify-center rounded-xl bg-pearl-aqua-100 text-pearl-aqua-700 dark:bg-pearl-aqua-500/15 dark:text-pearl-aqua-300">
            {isLoading ? (
              <Loader2 className="h-8 w-8 animate-spin" aria-hidden="true" />
            ) : (
              <LayoutGrid className="h-8 w-8" aria-hidden="true" />
            )}
          </div>
          <h2 className="text-xl font-bold text-ink">
            {isLoading
              ? "Rendering Page Thumbnails..."
              : "Drop a PDF to reorder or delete pages"}
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-ink-muted">
            Rearrange pages, duplicate key sheets, or remove blank pages
            visually in your browser.
          </p>
          <div className="mt-6">
            <button
              type="button"
              disabled={isLoading}
              onClick={() => inputRef.current?.click()}
              className="inline-flex items-center gap-2 rounded-lg bg-cta px-8 py-4 text-base font-semibold text-white shadow-sm transition-colors hover:bg-cta-hover disabled:opacity-60"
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
    <div className="space-y-6 rounded-xl border border-line bg-card p-5 shadow-sm sm:p-8">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-4">
        <div>
          <h2 className="text-lg font-bold text-ink">{pdfMeta.name}</h2>
          <p className="text-xs text-ink-muted">
            {pages.length} {pages.length === 1 ? "page" : "pages"} in output
            &bull; {formatFileSize(pdfMeta.size)}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setPdfMeta(null);
              setSourceCanvases([]);
              setPages([]);
              setErrorMessage("");
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-app px-3.5 py-2 text-xs font-semibold text-ink-muted transition-colors hover:bg-card-hover hover:text-ink"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Reset File</span>
          </button>
          <button
            type="button"
            disabled={isSaving}
            onClick={handleSave}
            className="inline-flex items-center gap-2 rounded-lg bg-cta px-6 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-cta-hover disabled:opacity-60"
          >
            {isSaving ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>{isSaving ? "Saving..." : "Save Organized PDF"}</span>
          </button>
        </div>
      </div>

      {errorMessage && (
        <p className="rounded-xl border border-tangerine-dream-500/40 bg-tangerine-dream-500/10 px-4 py-2.5 text-xs font-medium text-tangerine-dream-500">
          {errorMessage}
        </p>
      )}

      <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
        {pages.map((page, idx) => (
          <div
            key={page.uid}
            className="flex flex-col justify-between rounded-xl border border-line bg-app p-4"
          >
            <div className="mb-3 flex items-center justify-between text-xs">
              <span className="font-bold text-ink">Page {idx + 1}</span>
              <span className="text-[11px] text-ink-muted">
                Orig #{page.originalIndex + 1}
              </span>
            </div>

            <PageThumbnailCanvas
              sourceCanvas={sourceCanvases[page.originalIndex]}
            />

            <div className="mt-4 flex items-center justify-between gap-1">
              <button
                type="button"
                disabled={idx === 0}
                onClick={() => movePage(idx, -1)}
                aria-label={`Move page ${idx + 1} left`}
                className="rounded-lg border border-line bg-card p-1.5 text-ink-muted transition-colors hover:bg-card-hover hover:text-ink disabled:opacity-40"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                disabled={idx === pages.length - 1}
                onClick={() => movePage(idx, 1)}
                aria-label={`Move page ${idx + 1} right`}
                className="rounded-lg border border-line bg-card p-1.5 text-ink-muted transition-colors hover:bg-card-hover hover:text-ink disabled:opacity-40"
              >
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => duplicatePage(idx)}
                aria-label={`Duplicate page ${idx + 1}`}
                title="Duplicate Page"
                className="rounded-lg border border-line bg-card p-1.5 text-pearl-aqua-600 transition-colors hover:bg-card-hover dark:text-pearl-aqua-400"
              >
                <Copy className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                disabled={pages.length <= 1}
                onClick={() => deletePage(idx)}
                aria-label={`Delete page ${idx + 1}`}
                title="Delete Page"
                className="rounded-lg border border-line bg-card p-1.5 text-tangerine-dream-500 transition-colors hover:bg-tangerine-dream-500/10 disabled:opacity-35"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

