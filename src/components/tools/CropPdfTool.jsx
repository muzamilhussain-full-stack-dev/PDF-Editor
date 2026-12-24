"use client";

import { useRef, useState } from "react";
import BrandedLoader from "@/components/ui/BrandedLoader";
import { Upload, Crop, Download, Loader2, ShieldCheck, Undo2, RotateCcw } from "lucide-react";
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

const DEFAULT_MARGINS = { top: 5, bottom: 5, left: 5, right: 5 };

// Keep at least 10% of the page visible on each axis.
function clampMargins(next, changedKey) {
  const m = { ...next };
  for (const k of ["top", "bottom", "left", "right"]) {
    m[k] = Math.max(0, Math.min(90, Math.round(m[k])));
  }
  if (m.left + m.right > 90) {
    if (changedKey === "right") m.right = 90 - m.left;
    else m.left = 90 - m.right;
  }
  if (m.top + m.bottom > 90) {
    if (changedKey === "bottom") m.bottom = 90 - m.top;
    else m.top = 90 - m.bottom;
  }
  return m;
}

const HANDLES = [
  { id: "tl", sides: ["top", "left"], cursor: "nwse-resize", label: "Drag to crop top-left corner" },
  { id: "t", sides: ["top"], cursor: "ns-resize", label: "Drag to crop top edge" },
  { id: "tr", sides: ["top", "right"], cursor: "nesw-resize", label: "Drag to crop top-right corner" },
  { id: "r", sides: ["right"], cursor: "ew-resize", label: "Drag to crop right edge" },
  { id: "br", sides: ["bottom", "right"], cursor: "nwse-resize", label: "Drag to crop bottom-right corner" },
  { id: "b", sides: ["bottom"], cursor: "ns-resize", label: "Drag to crop bottom edge" },
  { id: "bl", sides: ["bottom", "left"], cursor: "nesw-resize", label: "Drag to crop bottom-left corner" },
  { id: "l", sides: ["left"], cursor: "ew-resize", label: "Drag to crop left edge" },
];

function handlePosition(id, m) {
  const midX = (m.left + (100 - m.right)) / 2;
  const midY = (m.top + (100 - m.bottom)) / 2;
  const pos = {
    tl: [m.left, m.top], t: [midX, m.top], tr: [100 - m.right, m.top],
    r: [100 - m.right, midY], br: [100 - m.right, 100 - m.bottom],
    b: [midX, 100 - m.bottom], bl: [m.left, 100 - m.bottom], l: [m.left, midY],
  }[id];
  return { left: `${pos[0]}%`, top: `${pos[1]}%` };
}

export default function CropPdfTool() {
  const inputRef = useRef(null);
  const dragRef = useRef(null);
  const sliderStartRef = useRef(null);
  const [pdfMeta, setPdfMeta] = useState(null);
  const [pages, setPages] = useState([]); // [{src, width, height}]
  const [margins, setMargins] = useState(DEFAULT_MARGINS);
  const [history, setHistory] = useState([]);
  const [isDragging, setIsDragging] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const pageCount = pages.length;

  const pushHistory = (snapshot) => {
    setHistory((prev) => [...prev.slice(-49), snapshot]);
  };

  const undo = () => {
    if (!history.length) return;
    setMargins(history[history.length - 1]);
    setHistory(history.slice(0, -1));
  };

  const resetMargins = () => {
    if (margins.top || margins.bottom || margins.left || margins.right) {
      pushHistory(margins);
    }
    setMargins({ top: 0, bottom: 0, left: 0, right: 0 });
  };

  const closeFile = () => {
    setPdfMeta(null);
    setPages([]);
    setHistory([]);
    setMargins(DEFAULT_MARGINS);
  };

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
      const rendered = await renderPdfPageCanvases(buffer, 0.8);
      setPdfMeta({ name: file.name, size: file.size, bytes });
      setPages(
        rendered.map((r) => ({
          src: r.canvas.toDataURL("image/jpeg", 0.85),
          width: r.width,
          height: r.height,
        }))
      );
      setMargins(DEFAULT_MARGINS);
      setHistory([]);
    } catch (err) {
      console.error("Failed to load PDF for cropping:", err);
      setErrorMessage(
        "Could not load this PDF. If it is password protected, remove the password first with Unlock PDF."
      );
    } finally {
      setIsLoading(false);
    }
  };

  const setMargin = (key, value) => {
    setMargins((prev) => clampMargins({ ...prev, [key]: value }, key));
  };

  // Slider history: remember where the gesture started, commit on release.
  const sliderStart = () => {
    if (!sliderStartRef.current) sliderStartRef.current = margins;
  };
  const sliderEnd = () => {
    const start = sliderStartRef.current;
    sliderStartRef.current = null;
    if (start && JSON.stringify(start) !== JSON.stringify(margins)) {
      pushHistory(start);
    }
  };

  // Direct manipulation: drag crop edges/corners on any page.
  const onHandlePointerDown = (e, handle) => {
    e.preventDefault();
    const pageEl = e.currentTarget.closest("[data-crop-page]");
    if (!pageEl) return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    dragRef.current = {
      handle,
      rect: pageEl.getBoundingClientRect(),
      startMargins: margins,
      moved: false,
    };
  };

  const onHandlePointerMove = (e) => {
    const drag = dragRef.current;
    if (!drag) return;
    const { rect, handle } = drag;
    const xPct = ((e.clientX - rect.left) / rect.width) * 100;
    const yPct = ((e.clientY - rect.top) / rect.height) * 100;
    drag.moved = true;
    setMargins((prev) => {
      const next = { ...prev };
      let changed = null;
      for (const side of handle.sides) {
        if (side === "left") { next.left = xPct; changed = "left"; }
        if (side === "right") { next.right = 100 - xPct; changed = "right"; }
        if (side === "top") { next.top = yPct; changed = "top"; }
        if (side === "bottom") { next.bottom = 100 - yPct; changed = "bottom"; }
      }
      return clampMargins(next, changed);
    });
  };

  const onHandlePointerUp = () => {
    const drag = dragRef.current;
    dragRef.current = null;
    if (drag?.moved && JSON.stringify(drag.startMargins) !== JSON.stringify(margins)) {
      pushHistory(drag.startMargins);
    }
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

  const shade = "pointer-events-none absolute bg-ink/55 backdrop-grayscale";
  const m = margins;
  return (
    <ToolFullscreenPanel title="Crop PDF" subtitle={pdfMeta.name} onClose={closeFile} sidebar={(<div className="dp-workspace-head">
        <div>
          <h2 className="truncate text-lg font-extrabold tracking-tight text-ink sm:text-xl">
            {pdfMeta.name}
          </h2>
          <p className="text-xs text-ink-muted">
            {pageCount} {pageCount === 1 ? "page" : "pages"} &bull;{" "}
            {formatFileSize(pdfMeta.size)} &bull; crop applies to all pages
          </p>
        </div>
        <div className="dp-fs-prop">
          <h3 className="text-sm font-extrabold tracking-tight text-ink">
            Margins to trim
          </h3>
          <p className="text-xs leading-relaxed text-ink-muted">
            Drag the crop edges on any page, or use these sliders. Same crop on every page.
          </p>
          {SIDES.map(({ key, label }) => (
            <label key={key} className="block">
              <span className="mb-1.5 flex items-center justify-between text-xs font-semibold text-ink">
                {label}
                <span className="rounded-full bg-pearl-aqua-500/15 px-2 py-0.5 text-[11px] font-semibold text-pearl-aqua-700 dark:text-pearl-aqua-300" data-margin-value={key}>
                  {margins[key]}%
                </span>
              </span>
              <input
                type="range"
                min="0"
                max="90"
                step="1"
                value={margins[key]}
                onChange={(e) => setMargin(key, Number(e.target.value))}
                onPointerDown={sliderStart}
                onPointerUp={sliderEnd}
                onFocus={sliderStart}
                onBlur={sliderEnd}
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
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={undo}
            disabled={!history.length}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-line bg-app px-3 py-2 text-xs font-semibold text-ink-muted transition-colors hover:bg-card-hover hover:text-ink disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Undo2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Undo</span>
          </button>
          <button
            type="button"
            onClick={resetMargins}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-line bg-app px-3 py-2 text-xs font-semibold text-ink-muted transition-colors hover:bg-card-hover hover:text-ink"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Reset Margins</span>
          </button>
          <button
            type="button"
            onClick={closeFile}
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

      <div className="sticky top-0 z-10 mx-auto flex w-fit max-w-full flex-wrap items-center justify-center gap-2 rounded-full border border-line bg-card/95 px-3 py-1.5 shadow-sm backdrop-blur">
        <span className="text-xs font-semibold text-ink-muted">
          Drag the edges on any page to crop &mdash; applies to all {pageCount} {pageCount === 1 ? "page" : "pages"}
        </span>
        <button
          type="button"
          onClick={undo}
          disabled={!history.length}
          className="inline-flex items-center gap-1 rounded-full border border-line bg-app px-2.5 py-1 text-xs font-semibold text-ink transition-colors hover:bg-card-hover disabled:cursor-not-allowed disabled:opacity-40"
        >
          <Undo2 className="h-3.5 w-3.5" aria-hidden="true" />
          Undo
        </button>
        <button
          type="button"
          onClick={resetMargins}
          className="inline-flex items-center gap-1 rounded-full border border-line bg-app px-2.5 py-1 text-xs font-semibold text-ink transition-colors hover:bg-card-hover"
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          Reset
        </button>
      </div>

      <div className="flex flex-col items-center gap-8">
        {pages.map((page, i) => (
          <figure key={i} className="w-full max-w-[640px]">
            <div
              data-crop-page={i + 1}
              className="relative w-full overflow-hidden rounded bg-white shadow-md ring-1 ring-line"
              style={{ aspectRatio: `${page.width} / ${page.height}` }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={page.src}
                alt={`Page ${i + 1}`}
                draggable={false}
                className="absolute inset-0 h-full w-full select-none"
              />
              <div className={shade} style={{ top: 0, left: 0, right: 0, height: `${m.top}%` }} />
              <div className={shade} style={{ bottom: 0, left: 0, right: 0, height: `${m.bottom}%` }} />
              <div className={shade} style={{ top: `${m.top}%`, bottom: `${m.bottom}%`, left: 0, width: `${m.left}%` }} />
              <div className={shade} style={{ top: `${m.top}%`, bottom: `${m.bottom}%`, right: 0, width: `${m.right}%` }} />
              <div
                className="pointer-events-none absolute border-2 border-cta"
                style={{
                  left: `${m.left}%`,
                  right: `${m.right}%`,
                  top: `${m.top}%`,
                  bottom: `${m.bottom}%`,
                }}
              />
              {HANDLES.map((handle) => (
                <button
                  key={handle.id}
                  type="button"
                  aria-label={`${handle.label} (page ${i + 1})`}
                  data-crop-handle={handle.id}
                  onPointerDown={(e) => onHandlePointerDown(e, handle)}
                  onPointerMove={onHandlePointerMove}
                  onPointerUp={onHandlePointerUp}
                  onPointerCancel={onHandlePointerUp}
                  className="absolute z-10 flex h-9 w-9 -translate-x-1/2 -translate-y-1/2 touch-none items-center justify-center"
                  style={{ ...handlePosition(handle.id, m), cursor: handle.cursor }}
                >
                  <span className="block h-4 w-4 rounded-full border-2 border-cta bg-white shadow" />
                </button>
              ))}
              <span className="absolute left-2 top-2 z-10 flex h-6 min-w-6 items-center justify-center rounded-full bg-ink/60 px-1.5 text-[11px] font-bold text-white">
                {i + 1}
              </span>
            </div>
            <figcaption className="mt-2 text-center text-xs font-semibold text-ink-muted">
              Page {i + 1} of {pageCount}
            </figcaption>
          </figure>
        ))}
      </div>
    </div>
    </ToolFullscreenPanel>
  );
}
