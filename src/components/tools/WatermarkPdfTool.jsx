"use client";

import { useRef, useState } from "react";
import {
  Upload,
  Stamp,
  RotateCcw,
  Download,
  Loader2,
  ShieldCheck,
} from "lucide-react";
import { downloadPdfBytes, formatFileSize } from "@/lib/pdf-helpers";

const BRAND_COLORS = [
  { label: "Midnight Violet", hex: "#170d12", rgb: [23 / 255, 13 / 255, 18 / 255] },
  { label: "Tangerine Dream", hex: "#f15a0e", rgb: [241 / 255, 90 / 255, 14 / 255] },
  { label: "Pearl Aqua", hex: "#2f9d98", rgb: [47 / 255, 157 / 255, 152 / 255] },
  { label: "Vintage Berry", hex: "#b94672", rgb: [185 / 255, 70 / 255, 114 / 255] },
];

const ANGLES = [-45, 0, 45];

export default function WatermarkPdfTool() {
  const inputRef = useRef(null);
  const [pdfData, setPdfData] = useState(null);
  const [watermarkText, setWatermarkText] = useState("CONFIDENTIAL");
  const [fontSize, setFontSize] = useState(52);
  const [opacityPct, setOpacityPct] = useState(30);
  const [angle, setAngle] = useState(45);
  const [colorHex, setColorHex] = useState("#170d12");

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
      const { PDFDocument } = await import("pdf-lib");
      const bytes = new Uint8Array(await file.arrayBuffer());
      const doc = await PDFDocument.load(bytes);
      setPdfData({
        name: file.name,
        size: file.size,
        pageCount: doc.getPageCount(),
        bytes,
      });
    } catch (err) {
      console.error("Failed to load PDF:", err);
      setErrorMessage("Could not load this PDF file.");
    } finally {
      setIsLoading(false);
    }
  };

  const handleApplyWatermark = async () => {
    if (!pdfData) return;
    const text = watermarkText.trim();
    if (!text) {
      setErrorMessage("Please enter watermark text.");
      return;
    }

    setErrorMessage("");
    setIsSaving(true);

    try {
      const { PDFDocument, StandardFonts, rgb, degrees } = await import(
        "pdf-lib"
      );
      const pdfDoc = await PDFDocument.load(pdfData.bytes);
      const font = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
      const colorEntry =
        BRAND_COLORS.find((c) => c.hex === colorHex) || BRAND_COLORS[0];
      const pdfColor = rgb(...colorEntry.rgb);
      const opacity = opacityPct / 100;
      const rad = (angle * Math.PI) / 180;

      const pages = pdfDoc.getPages();
      pages.forEach((page) => {
        const { width, height } = page.getSize();
        const textWidth = font.widthOfTextAtSize(text, fontSize);
        const textHeight = font.heightAtSize(fontSize);

        const x =
          width / 2 -
          (textWidth / 2) * Math.cos(rad) +
          (textHeight / 4) * Math.sin(rad);
        const y =
          height / 2 -
          (textWidth / 2) * Math.sin(rad) -
          (textHeight / 4) * Math.cos(rad);

        page.drawText(text, {
          x,
          y,
          size: fontSize,
          font,
          color: pdfColor,
          opacity,
          rotate: degrees(angle),
        });
      });

      const outBytes = await pdfDoc.save();
      downloadPdfBytes(outBytes, "watermarked-document.pdf");
    } catch (err) {
      console.error("Watermark failed:", err);
      setErrorMessage("Failed to add watermark. Please try again.");
    } finally {
      setIsSaving(false);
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
              <Stamp className="h-8 w-8" aria-hidden="true" />
            )}
          </div>
          <h2 className="text-xl font-bold text-ink">
            Drop a PDF to stamp a watermark
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-ink-muted">
            Add custom text overlays across every page locally in your browser.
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
          <h2 className="text-lg font-bold text-ink">{pdfData.name}</h2>
          <p className="text-xs text-ink-muted">
            {pdfData.pageCount}{" "}
            {pdfData.pageCount === 1 ? "page" : "pages"} &bull;{" "}
            {formatFileSize(pdfData.size)}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setPdfData(null);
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
            onClick={handleApplyWatermark}
            className="inline-flex items-center gap-2 rounded-lg bg-cta px-6 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-cta-hover disabled:opacity-60"
          >
            {isSaving ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>
              {isSaving ? "Stamping..." : "Add Watermark & Download"}
            </span>
          </button>
        </div>
      </div>

      {errorMessage && (
        <p className="rounded-xl border border-tangerine-dream-500/40 bg-tangerine-dream-500/10 px-4 py-2.5 text-xs font-medium text-tangerine-dream-500">
          {errorMessage}
        </p>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Controls */}
        <div className="space-y-5 rounded-xl border border-line bg-app p-5">
          <div>
            <label
              htmlFor="watermark-text"
              className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-ink-muted"
            >
              Watermark Text
            </label>
            <input
              id="watermark-text"
              type="text"
              value={watermarkText}
              onChange={(e) => setWatermarkText(e.target.value)}
              placeholder="CONFIDENTIAL"
              className="w-full rounded-xl border border-line bg-card px-4 py-2.5 text-sm font-medium text-ink focus:border-brand focus:outline-none"
            />
          </div>

          <div>
            <div className="mb-1.5 flex justify-between text-xs">
              <span className="font-semibold uppercase tracking-wider text-ink-muted">
                Font Size
              </span>
              <span className="font-bold text-ink">{fontSize}px</span>
            </div>
            <input
              type="range"
              min={24}
              max={96}
              value={fontSize}
              onChange={(e) => setFontSize(Number(e.target.value))}
              aria-label="Watermark font size"
              className="w-full accent-pearl-aqua-500"
            />
          </div>

          <div>
            <div className="mb-1.5 flex justify-between text-xs">
              <span className="font-semibold uppercase tracking-wider text-ink-muted">
                Opacity
              </span>
              <span className="font-bold text-ink">{opacityPct}%</span>
            </div>
            <input
              type="range"
              min={10}
              max={80}
              value={opacityPct}
              onChange={(e) => setOpacityPct(Number(e.target.value))}
              aria-label="Watermark opacity"
              className="w-full accent-pearl-aqua-500"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <span className="mb-2 block text-xs font-semibold uppercase tracking-wider text-ink-muted">
                Rotation Angle
              </span>
              <div className="flex gap-2">
                {ANGLES.map((deg) => (
                  <button
                    key={deg}
                    type="button"
                    onClick={() => setAngle(deg)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                      angle === deg
                        ? "bg-brand text-midnight-violet-950"
                        : "border border-line bg-card text-ink-muted hover:bg-card-hover hover:text-ink"
                    }`}
                  >
                    {deg}°
                  </button>
                ))}
              </div>
            </div>

            <div>
              <span className="mb-2 block text-xs font-semibold uppercase tracking-wider text-ink-muted">
                Color
              </span>
              <div className="flex items-center gap-2">
                {BRAND_COLORS.map((c) => (
                  <button
                    key={c.hex}
                    type="button"
                    aria-label={c.label}
                    onClick={() => setColorHex(c.hex)}
                    style={{ backgroundColor: c.hex }}
                    className={`h-7 w-7 rounded-full border-2 transition-transform ${
                      colorHex === c.hex
                        ? "scale-110 border-pearl-aqua-400 ring-2 ring-pearl-aqua-400/40"
                        : "border-line"
                    }`}
                  />
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Live Visual Preview */}
        <div className="flex flex-col items-center justify-center rounded-xl border border-line bg-app p-5">
          <span className="mb-3 text-xs font-semibold uppercase tracking-wider text-ink-muted">
            Live Page Preview
          </span>
          <div className="relative flex h-72 w-52 items-center justify-center overflow-hidden rounded-lg border border-line bg-pearl-aqua-50 p-4 shadow-md">
            <div className="space-y-2.5 w-full opacity-25">
              <div className="h-2.5 w-3/4 rounded bg-midnight-violet-400" />
              <div className="h-2 w-full rounded bg-midnight-violet-300" />
              <div className="h-2 w-5/6 rounded bg-midnight-violet-300" />
              <div className="h-2 w-full rounded bg-midnight-violet-300" />
              <div className="h-2 w-2/3 rounded bg-midnight-violet-300" />
            </div>
            <span
              style={{
                color: colorHex,
                opacity: opacityPct / 100,
                fontSize: `${Math.max(12, Math.round(fontSize * 0.4))}px`,
                transform: `rotate(${-angle}deg)`,
              }}
              className="pointer-events-none absolute select-none whitespace-nowrap font-extrabold tracking-wide"
            >
              {watermarkText || "PREVIEW"}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

