"use client";

import { useEffect, useRef, useState } from "react";
import BrandedLoader from "@/components/ui/BrandedLoader";
import { Upload, Crop, Download, Loader2, ShieldCheck } from "lucide-react";
import {
  downloadPdfBytes,
  formatFileSize,
  renderPdfPageCanvases,
} from "@/lib/pdf-helpers";
import ToolFullscreenPanel from "@/components/tools/ToolFullscreenPanel";

const SIDES = [
  { key: "top", label: "Top margin" },
  { key: "bottom", label: "Bottom margin" },
  { key: "left", label: "Left margin" },
  { key: "right", label: "Right margin" },
];

export default function CropPdfTool() {
  const inputRef = useRef(null);
  const previewRef = useRef(null);
  const [pdfMeta, setPdfMeta] = useState(null);
  const [firstCanvas, setFirstCanvas] = useState(null);
  const [pageCount, setPageCount] = useState(0);
  const [margins, setMargins] = useState({ top: 5, bottom: 5, left: 5, right: 5 });
  const [isDragging, setIsDragging] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  useEffect(() => {
    const target = previewRef.current;
    if (!target || !firstCanvas) return;
    target.width = firstCanvas.width;
    target.height = firstCanvas.height;
    const ctx = target.getContext("2d");
    if (ctx) {
      ctx.clearRect(0, 0, target.width, target.height);
      ctx.drawImage(firstCanvas, 0, 0);
    }
  }, [firstCanvas, pdfMeta]);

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
      const rendered = await renderPdfPageCanvases(buffer, 0.7);
      setPdfMeta({ name: file.name, size: file.size, bytes });
      setFirstCanvas(rendered[0]?.canvas || null);
      setPageCount(rendered.length);
      setMargins({ top: 5, bottom: 5, left: 5, right: 5 });
    } catch (err) {
      console.error("Failed to load PDF for cropping:", err);
      setErrorMessage("Could not load this PDF file.");
    } finally {
      setIsLoading(false);
    }
  };

  const setMargin = (key, value) => {
    setMargins((prev) => {
      const next = { ...prev, [key]: value };
      // Keep at least 10% of the page visible on each axis.
      if (next.left + next.right > 90) {
        if (key === "left") next.left = 90 - next.right;
        else next.right = 90 - next.left;
      }
      if (next.top + next.bottom > 90) {
        if (key === "top") next.top = 90 - next.bottom;
        else next.bottom = 90 - next.top;
      }
      return next;
    });
  };

  const handleApplyAndDownload = async () => {
    if (!pdfMeta) return;
    setErrorMessage("");
    setIsSaving(true);
    try {
      const { PDFDocument } = await import("pdf-lib");
      const pdfDoc = await PDFDocument.load(pdfMeta.bytes);
      pdfDoc.getPages().forEach((page) => {
        const box = page.getCropBox();
        const rotation = ((page.getRotation().angle || 0) % 360 + 360) % 360;
        const sideways = rotation === 90 || rotation === 270;
        // On sideways pages the visual top/bottom map to the box's sides.
        const leftPct = sideways ? margins.top : margins.left;
        const rightPct = sideways ? margins.bottom : margins.right;
        const bottomPct = sideways ? margins.left : margins.bottom;
        const topPct = sideways ? margins.right : margins.top;
        const x = box.x + (box.width * leftPct) / 100;
        const y = box.y + (box.height * bottomPct) / 100;
        const width = (box.width * (100 - leftPct - rightPct)) / 100;
        const height = (box.height * (100 - topPct - bottomPct)) / 100;
        page.setCropBox(x, y, width, height);
        page.setMediaBox(x, y, width, height);
      });
      const outBytes = await pdfDoc.save();
      downloadPdfBytes(outBytes, "cropped-document.pdf");
    } catch (err) {
      console.error("Crop export failed:", err);
      setErrorMessage("Failed to crop PDF. Please try again.");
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
              <Crop className="h-8 w-8" aria-hidden="true" />
            )}
          </div>
          <h2 className="text-2xl font-extrabold tracking-tight text-ink sm:text-4xl">
            {isLoading ? "Rendering Page Preview..." : "Drop a PDF to crop margins"}
          </h2>
          <p className="mx-auto mt-2 max-w-lg text-sm leading-relaxed text-ink-muted sm:mt-3 sm:text-base">
            Trim white margins and scanner borders from every page, right in
            your browser.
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

  const shade =
    "pointer-events-none absolute bg-ink/55 backdrop-grayscale";
  return (
    <ToolFullscreenPanel title="Crop PDF" subtitle={pdfMeta.name} onClose={() => { setPdfMeta(null); setFirstCanvas(null); setPageCount(0); }} sidebar={(<div className="dp-workspace-head">
        <div>
          <h2 className="truncate text-lg font-extrabold tracking-tight text-ink sm:text-xl">
            {pdfMeta.name}
          </h2>
          <p className="text-xs text-ink-muted">
            {pageCount} {pageCount === 1 ? "page" : "pages"} &bull;{" "}
            {formatFileSize(pdfMeta.size)} &bull; crop applies to all pages
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setMargins({ top: 0, bottom: 0, left: 0, right: 0 })}
            className="rounded-xl border border-line bg-app px-3 py-2 text-xs font-semibold text-ink-muted transition-colors hover:bg-card-hover hover:text-ink"
          >
            Reset Margins
          </button>
          <button
            type="button"
            onClick={() => {
              setPdfMeta(null);
              setFirstCanvas(null);
              setPageCount(0);
            }}
            className="rounded-xl border border-line bg-app px-3 py-2 text-xs font-semibold text-ink-muted transition-colors hover:bg-card-hover hover:text-ink"
          >
            New File
          </button>
          <button
            type="button"
            disabled={isSaving}
            onClick={handleApplyAndDownload}
            className="inline-flex items-center gap-2 rounded-lg bg-cta px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-cta-hover disabled:opacity-60"
          >
            {isSaving ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>{isSaving ? "Applying..." : "Crop & Download"}</span>
          </button>
        </div>
      </div>)}>
    <div className="dp-workspace space-y-6">
      

      {errorMessage && (
        <p className="rounded-xl border border-tangerine-dream-500/40 bg-tangerine-dream-500/10 px-4 py-2.5 text-xs font-medium text-tangerine-dream-500">
          {errorMessage}
        </p>
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="flex items-start justify-center rounded-xl border border-line bg-app/60 p-4">
          <div className="relative inline-block max-w-full overflow-hidden rounded bg-white shadow-sm">
            <canvas ref={previewRef} className="block max-h-[560px] w-auto max-w-full" />
            <div className={shade} style={{ top: 0, left: 0, right: 0, height: `${margins.top}%` }} />
            <div className={shade} style={{ bottom: 0, left: 0, right: 0, height: `${margins.bottom}%` }} />
            <div className={shade} style={{ top: `${margins.top}%`, bottom: `${margins.bottom}%`, left: 0, width: `${margins.left}%` }} />
            <div className={shade} style={{ top: `${margins.top}%`, bottom: `${margins.bottom}%`, right: 0, width: `${margins.right}%` }} />
          </div>
        </div>

        <div className="space-y-5 rounded-xl border border-line bg-app p-5">
          <h3 className="text-sm font-extrabold tracking-tight text-ink">
            Margins to trim
          </h3>
          {SIDES.map(({ key, label }) => (
            <label key={key} className="block">
              <span className="mb-1.5 flex items-center justify-between text-xs font-semibold text-ink">
                {label}
                <span className="rounded-full bg-pearl-aqua-500/15 px-2 py-0.5 text-[11px] font-semibold text-pearl-aqua-700 dark:text-pearl-aqua-300">
                  {margins[key]}%
                </span>
              </span>
              <input
                type="range"
                min="0"
                max="45"
                step="1"
                value={margins[key]}
                onChange={(e) => setMargin(key, Number(e.target.value))}
                className="w-full accent-cta"
                aria-label={label}
              />
            </label>
          ))}
          <p className="text-xs leading-relaxed text-ink-muted">
            The shaded area is trimmed from every page. Cropping hides the
            margins rather than deleting content, so it is not a way to
            redact sensitive information.
          </p>
        </div>
      </div>
    </div>
    </ToolFullscreenPanel>
  );
}
