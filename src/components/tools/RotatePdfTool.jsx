"use client";

import { useEffect, useRef, useState } from "react";
import BrandedLoader from "@/components/ui/BrandedLoader";
import {
  Upload,
  RotateCw,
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
import ToolFullscreenPanel from "@/components/tools/ToolFullscreenPanel";

function RotatableThumbnail({ sourceCanvas, angle }) {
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
    <div className="flex h-52 items-center justify-center overflow-hidden rounded-lg border border-line bg-app/60 p-2">
      <canvas
        ref={canvasRef}
        style={{ transform: `rotate(${angle}deg)` }}
        className="max-h-44 max-w-full rounded bg-pearl-aqua-50 shadow-sm transition-transform duration-200"
      />
    </div>
  );
}

export default function RotatePdfTool() {
  const inputRef = useRef(null);
  const [pdfMeta, setPdfMeta] = useState(null);
  const [sourceCanvases, setSourceCanvases] = useState([]);
  const [angles, setAngles] = useState([]);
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
      setAngles(rendered.map(() => 0));
    } catch (err) {
      console.error("Failed to load PDF for rotation:", err);
      setErrorMessage(
        "Could not load this PDF. If it is password protected, remove the password first with Unlock PDF."
      );
    } finally {
      setIsLoading(false);
    }
  };

  const rotateAll = (delta) => {
    setAngles((prev) => prev.map((a) => (a + delta + 360) % 360));
  };

  const rotateSingle = (index, delta) => {
    setAngles((prev) =>
      prev.map((a, idx) => (idx === index ? (a + delta + 360) % 360 : a))
    );
  };

  const handleApplyAndDownload = async () => {
    if (!pdfMeta) return;
    setErrorMessage("");
    setIsSaving(true);

    try {
      const { PDFDocument, degrees } = await import("pdf-lib");
      const pdfDoc = await PDFDocument.load(pdfMeta.bytes);
      const pages = pdfDoc.getPages();

      pages.forEach((page, idx) => {
        const added = angles[idx] || 0;
        if (added !== 0) {
          const existing = page.getRotation().angle || 0;
          page.setRotation(degrees((existing + added) % 360));
        }
      });

      const outBytes = await pdfDoc.save();
      downloadPdfBytes(outBytes, "rotated-document.pdf");
    } catch (err) {
      console.error("Rotation export failed:", err);
      setErrorMessage("Failed to rotate PDF. Please try again.");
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
              <RotateCw className="h-8 w-8" aria-hidden="true" />
            )}
          </div>
          <h2 className="text-2xl font-extrabold tracking-tight text-ink sm:text-4xl">
            {isLoading
              ? "Rendering Page Thumbnails..."
              : "Drop a PDF to rotate pages"}
          </h2>
          <p className="mx-auto mt-2 max-w-lg text-sm leading-relaxed text-ink-muted sm:mt-3 sm:text-base">
            Fix sideways or upside-down scans permanently in your browser.
          </p>
          <div className="mt-6">
            <button
              type="button"
              disabled={isLoading}
              onClick={() => inputRef.current?.click()}
              className="dp-btn-primary disabled:cursor-not-allowed disabled:bg-tangerine-dream-100 disabled:text-tangerine-dream-800 disabled:shadow-none"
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
    <ToolFullscreenPanel title="Rotate PDF" subtitle={pdfMeta.name} onClose={() => { setPdfMeta(null); setSourceCanvases([]); setAngles([]); }} sidebar={(<div className="dp-workspace-head">
        <div>
          <h2 className="truncate text-lg font-extrabold tracking-tight text-ink sm:text-xl">{pdfMeta.name}</h2>
          <p className="text-xs text-ink-muted">
            {angles.length} {angles.length === 1 ? "page" : "pages"} &bull;{" "}
            {formatFileSize(pdfMeta.size)}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => rotateAll(-90)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-app px-3 py-2 text-xs font-semibold text-ink transition-colors hover:bg-card-hover"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Rotate All 90° Left</span>
          </button>
          <button
            type="button"
            onClick={() => rotateAll(90)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-app px-3 py-2 text-xs font-semibold text-ink transition-colors hover:bg-card-hover"
          >
            <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Rotate All 90° Right</span>
          </button>
          <button
            type="button"
            onClick={() => setAngles((prev) => prev.map(() => 0))}
            className="rounded-xl border border-line bg-app px-3 py-2 text-xs font-semibold text-ink-muted transition-colors hover:bg-card-hover hover:text-ink"
          >
            Reset All
          </button>
          <button
            type="button"
            onClick={() => {
              setPdfMeta(null);
              setSourceCanvases([]);
              setAngles([]);
            }}
            className="rounded-xl border border-line bg-app px-3 py-2 text-xs font-semibold text-ink-muted transition-colors hover:bg-card-hover hover:text-ink"
          >
            New File
          </button>
          <button
            type="button"
            disabled={isSaving}
            onClick={handleApplyAndDownload}
            className="inline-flex items-center gap-2 rounded-lg bg-cta px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-cta-hover disabled:cursor-not-allowed disabled:bg-tangerine-dream-100 disabled:text-tangerine-dream-800 disabled:shadow-none"
          >
            {isSaving ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>
              {isSaving ? "Applying..." : "Apply Rotation & Download"}
            </span>
          </button>
        </div>
      </div>)}>
    <div className="dp-workspace space-y-6">
      {/* Bulk Toolbar */}
      

      {errorMessage && (
        <p className="rounded-xl border border-tangerine-dream-500/40 bg-tangerine-dream-500/10 px-4 py-2.5 text-xs font-medium text-tangerine-dream-500">
          {errorMessage}
        </p>
      )}

      <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
        {sourceCanvases.map((canvas, idx) => (
          <div
            key={idx}
            className="flex flex-col justify-between rounded-xl border border-line bg-app p-4"
          >
            <div className="mb-3 flex items-center justify-between text-xs">
              <span className="font-bold text-ink">Page {idx + 1}</span>
              <span className="rounded-full bg-pearl-aqua-500/15 px-2 py-0.5 text-[11px] font-semibold text-pearl-aqua-700 dark:text-pearl-aqua-300">
                {angles[idx] || 0}°
              </span>
            </div>

            <RotatableThumbnail
              sourceCanvas={canvas}
              angle={angles[idx] || 0}
            />

            <button
              type="button"
              onClick={() => rotateSingle(idx, 90)}
              className="mt-4 inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-line bg-card py-2 text-xs font-semibold text-ink transition-colors hover:bg-card-hover"
            >
              <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Rotate 90°</span>
            </button>
          </div>
        ))}
      </div>
    </div>
    </ToolFullscreenPanel>
  );
}
