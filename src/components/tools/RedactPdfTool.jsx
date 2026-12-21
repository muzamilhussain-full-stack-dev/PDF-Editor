"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import BrandedLoader from "@/components/ui/BrandedLoader";
import StatusToast from "@/components/ui/StatusToast";
import {
  Upload,
  Download,
  Loader2,
  ShieldCheck,
  EyeOff,
  Undo2,
  Trash2,
  Eraser,
  RotateCcw,
} from "lucide-react";
import { downloadPdfBytes, formatFileSize } from "@/lib/pdf-helpers";
import { boxFromCorners, boxToPixels, clamp01, moveBox } from "@/lib/redact-geometry";
import ToolFullscreenPanel from "@/components/tools/ToolFullscreenPanel";

const COLOURS = [
  { key: "black", label: "Black", value: "#000000" },
  { key: "grey", label: "Grey", value: "#6b7280" },
  { key: "white", label: "White", value: "#ffffff" },
];

// ~200 DPI flattening for the export: sharp enough to read and print,
// small enough to stay fast in the browser.
const EXPORT_DPI_SCALE = 200 / 72;
const MAX_EXPORT_PIXELS = 3600;

async function loadPdfjs() {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
  return pdfjs;
}

function isPasswordError(err) {
  return (
    err?.name === "PasswordException" ||
    /password/i.test(err?.message || "")
  );
}

export default function RedactPdfTool() {
  const inputRef = useRef(null);
  const dragRef = useRef(null);
  const nextIdRef = useRef(1);
  const [pdfMeta, setPdfMeta] = useState(null); // { name, size, bytes }
  const [pages, setPages] = useState([]); // { src, widthPt, heightPt }
  const [boxes, setBoxes] = useState([]); // { id, page, x, y, w, h, colour }
  const [draft, setDraft] = useState(null);
  const [selectedId, setSelectedId] = useState(null);
  const [colour, setColour] = useState(COLOURS[0].value);
  const [isDragging, setIsDragging] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [needsUnlock, setNeedsUnlock] = useState(false);

  const reset = () => {
    setPdfMeta(null);
    setPages([]);
    setBoxes([]);
    setDraft(null);
    setSelectedId(null);
    setErrorMessage("");
    setSuccessMessage("");
    setNeedsUnlock(false);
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
    setSuccessMessage("");
    setNeedsUnlock(false);
    setIsLoading(true);
    try {
      const buffer = await file.arrayBuffer();
      const bytes = new Uint8Array(buffer);
      const pdfjs = await loadPdfjs();
      const pdf = await pdfjs.getDocument({ data: buffer.slice(0) }).promise;
      const rendered = [];
      for (let i = 1; i <= pdf.numPages; i += 1) {
        const page = await pdf.getPage(i);
        const base = page.getViewport({ scale: 1 });
        const scale = Math.min(1.6, 1100 / base.width);
        const viewport = page.getViewport({ scale });
        const canvas = document.createElement("canvas");
        canvas.width = Math.floor(viewport.width);
        canvas.height = Math.floor(viewport.height);
        const ctx = canvas.getContext("2d");
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        await page.render({ canvasContext: ctx, viewport }).promise;
        rendered.push({
          src: canvas.toDataURL("image/jpeg", 0.88),
          widthPt: base.width,
          heightPt: base.height,
        });
      }
      pdf.destroy?.();
      setPdfMeta({ name: file.name, size: file.size, bytes });
      setPages(rendered);
      setBoxes([]);
      setSelectedId(null);
    } catch (err) {
      console.error("Failed to load PDF for redaction:", err);
      if (isPasswordError(err)) {
        setNeedsUnlock(true);
        setErrorMessage(
          "This PDF is password protected, so it cannot be opened here. Remove its password first with the Unlock PDF tool, then redact the unlocked copy."
        );
      } else {
        setErrorMessage("Could not load this PDF file. It may be damaged.");
      }
    } finally {
      setIsLoading(false);
    }
  };

  const positionInPage = (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: clamp01((e.clientX - rect.left) / rect.width),
      y: clamp01((e.clientY - rect.top) / rect.height),
    };
  };

  const onPagePointerDown = (pageIndex) => (e) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    const pos = positionInPage(e);
    const boxEl = e.target.closest?.("[data-box-id]");
    if (boxEl) {
      const id = Number(boxEl.dataset.boxId);
      const box = boxes.find((b) => b.id === id);
      if (box) {
        setSelectedId(id);
        dragRef.current = { mode: "move", id, start: pos, original: box };
        return;
      }
    }
    setSelectedId(null);
    dragRef.current = { mode: "draw", page: pageIndex, start: pos };
    setDraft({ page: pageIndex, ...boxFromCorners(pos, pos) });
  };

  const onPagePointerMove = (pageIndex) => (e) => {
    const drag = dragRef.current;
    if (!drag) return;
    const pos = positionInPage(e);
    if (drag.mode === "draw" && drag.page === pageIndex) {
      setDraft({ page: pageIndex, ...boxFromCorners(drag.start, pos) });
    } else if (drag.mode === "move") {
      const moved = moveBox(
        drag.original,
        pos.x - drag.start.x,
        pos.y - drag.start.y
      );
      setBoxes((prev) =>
        prev.map((b) => (b.id === drag.id ? { ...b, x: moved.x, y: moved.y } : b))
      );
    }
  };

  const onPagePointerUp = () => {
    const drag = dragRef.current;
    dragRef.current = null;
    if (drag?.mode === "draw") {
      setDraft((current) => {
        if (current && current.w > 0.004 && current.h > 0.004) {
          const id = nextIdRef.current;
          nextIdRef.current += 1;
          setBoxes((prev) => [...prev, { id, colour, ...current }]);
          setSelectedId(id);
        }
        return null;
      });
    }
  };

  const deleteSelected = () => {
    if (selectedId == null) return;
    setBoxes((prev) => prev.filter((b) => b.id !== selectedId));
    setSelectedId(null);
  };

  useEffect(() => {
    const onKeyDown = (e) => {
      if (selectedId == null) return;
      if (e.key !== "Delete" && e.key !== "Backspace") return;
      if (/input|textarea|select/i.test(e.target?.tagName || "")) return;
      e.preventDefault();
      setBoxes((prev) => prev.filter((b) => b.id !== selectedId));
      setSelectedId(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selectedId]);

  const pickColour = (value) => {
    setColour(value);
    if (selectedId != null) {
      setBoxes((prev) =>
        prev.map((b) => (b.id === selectedId ? { ...b, colour: value } : b))
      );
    }
  };

  const handleDownload = async () => {
    if (!pdfMeta) return;
    if (boxes.length === 0) {
      setErrorMessage(
        "Draw at least one redaction box over the content you want to remove, then download."
      );
      return;
    }
    setErrorMessage("");
    setSuccessMessage("");
    setIsSaving(true);
    try {
      // Flatten every page to a high-resolution image with the boxes
      // painted in, then rebuild the PDF from those images. The covered
      // text, hidden layers and original metadata do not exist in the
      // output at all — this is real redaction, not a black rectangle
      // drawn over selectable text.
      const pdfjs = await loadPdfjs();
      const pdf = await pdfjs.getDocument({
        data: pdfMeta.bytes.slice().buffer,
      }).promise;
      const { PDFDocument } = await import("pdf-lib");
      const outDoc = await PDFDocument.create();
      for (let i = 1; i <= pdf.numPages; i += 1) {
        const page = await pdf.getPage(i);
        const base = page.getViewport({ scale: 1 });
        const scale = Math.min(
          EXPORT_DPI_SCALE,
          MAX_EXPORT_PIXELS / Math.max(base.width, base.height)
        );
        const viewport = page.getViewport({ scale });
        const canvas = document.createElement("canvas");
        canvas.width = Math.floor(viewport.width);
        canvas.height = Math.floor(viewport.height);
        const ctx = canvas.getContext("2d");
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        await page.render({ canvasContext: ctx, viewport }).promise;
        for (const box of boxes.filter((b) => b.page === i - 1)) {
          const px = boxToPixels(box, canvas.width, canvas.height);
          ctx.fillStyle = box.colour;
          ctx.fillRect(px.x, px.y, px.width, px.height);
        }
        const blob = await new Promise((resolve) =>
          canvas.toBlob(resolve, "image/jpeg", 0.92)
        );
        const image = await outDoc.embedJpg(await blob.arrayBuffer());
        const outPage = outDoc.addPage([base.width, base.height]);
        outPage.drawImage(image, {
          x: 0,
          y: 0,
          width: base.width,
          height: base.height,
        });
      }
      pdf.destroy?.();
      const outBytes = await outDoc.save();
      const baseName =
        pdfMeta.name.replace(/\.pdf$/i, "").replace(/[^\w-]+/g, "-") ||
        "document";
      downloadPdfBytes(outBytes, `${baseName}-redacted.pdf`);
      setSuccessMessage(
        `Redacted PDF downloaded with ${boxes.length} ${
          boxes.length === 1 ? "box" : "boxes"
        } applied. Pages are flattened to images, so covered content is truly removed. Open the file and check every page before sharing it.`
      );
    } catch (err) {
      console.error("Redaction export failed:", err);
      setErrorMessage(
        isPasswordError(err)
          ? "This PDF is password protected. Unlock it first with the Unlock PDF tool, then redact the unlocked copy."
          : "Failed to create the redacted PDF. Please try again."
      );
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
          accept="application/pdf,.pdf"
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
              <EyeOff className="h-8 w-8" aria-hidden="true" />
            )}
          </div>
          <h2 className="text-2xl font-extrabold tracking-tight text-ink sm:text-4xl">
            {isLoading
              ? "Rendering Pages..."
              : "Drop a PDF to black out sensitive text"}
          </h2>
          <p className="mx-auto mt-2 max-w-lg text-sm leading-relaxed text-ink-muted sm:mt-3 sm:text-base">
            Draw boxes over names, account numbers or anything private. The
            covered content is permanently removed — not just hidden under a
            rectangle — and your file never leaves your browser.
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
            {errorMessage}{" "}
            {needsUnlock && (
              <Link
                href="/tools/unlock-pdf"
                className="font-bold underline underline-offset-2"
              >
                Open Unlock PDF
              </Link>
            )}
          </p>
        )}
      </div>
    );
  }

  const sidebarButton =
    "inline-flex items-center gap-1.5 rounded-lg border border-line bg-app px-3 py-2 text-xs font-semibold text-ink-muted transition-colors hover:bg-card-hover hover:text-ink disabled:cursor-not-allowed disabled:opacity-50";

  return (
    <ToolFullscreenPanel
      title="Redact PDF"
      subtitle={pdfMeta.name}
      onClose={reset}
      sidebar={
        <div className="dp-workspace-head">
          <div>
            <h2 className="truncate text-lg font-extrabold tracking-tight text-ink sm:text-xl">
              {pdfMeta.name}
            </h2>
            <p className="text-xs text-ink-muted">
              {pages.length} {pages.length === 1 ? "page" : "pages"} &bull;{" "}
              {formatFileSize(pdfMeta.size)} &bull; {boxes.length}{" "}
              {boxes.length === 1 ? "redaction box" : "redaction boxes"}
            </p>
          </div>

          <div className="dp-fs-prop">
            <h3 className="text-sm font-extrabold tracking-tight text-ink">
              How to redact
            </h3>
            <p className="text-xs leading-relaxed text-ink-muted">
              Drag on any page to draw a box over sensitive content. Drag a
              box to move it, tap it to select it, then delete it here or
              with the Delete key.
            </p>
          </div>

          <div className="dp-fs-prop">
            <h3 className="text-sm font-extrabold tracking-tight text-ink">
              Box colour
            </h3>
            <div className="flex gap-2">
              {COLOURS.map((c) => (
                <button
                  key={c.key}
                  type="button"
                  onClick={() => pickColour(c.value)}
                  aria-pressed={colour === c.value}
                  className={`flex-1 rounded-lg border px-2 py-2 text-xs font-semibold transition-colors ${
                    colour === c.value
                      ? "border-cta bg-cta/10 text-ink"
                      : "border-line bg-app text-ink-muted hover:text-ink"
                  }`}
                >
                  <span
                    className="mx-auto mb-1 block h-4 w-8 rounded border border-line"
                    style={{ backgroundColor: c.value }}
                    aria-hidden="true"
                  />
                  {c.label}
                </button>
              ))}
            </div>
          </div>

          <div className="dp-fs-prop">
            <h3 className="text-sm font-extrabold tracking-tight text-ink">
              Boxes
            </h3>
            <div className="flex flex-col gap-2">
              <button
                type="button"
                disabled={boxes.length === 0}
                onClick={() => {
                  setBoxes((prev) => prev.slice(0, -1));
                  setSelectedId(null);
                }}
                className={sidebarButton}
              >
                <Undo2 className="h-3.5 w-3.5" aria-hidden="true" />
                Undo last box
              </button>
              <button
                type="button"
                disabled={selectedId == null}
                onClick={deleteSelected}
                className={sidebarButton}
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                Delete selected box
              </button>
              <button
                type="button"
                disabled={boxes.length === 0}
                onClick={() => {
                  setBoxes([]);
                  setSelectedId(null);
                }}
                className={sidebarButton}
              >
                <Eraser className="h-3.5 w-3.5" aria-hidden="true" />
                Clear all boxes
              </button>
            </div>
          </div>

          <div className="dp-fs-prop">
            <h3 className="text-sm font-extrabold tracking-tight text-ink">
              Truly removed, not covered
            </h3>
            <p className="text-xs leading-relaxed text-ink-muted">
              On download, every page is flattened to a high-resolution
              image with your boxes painted in, so the covered text and
              metadata are gone from the file — nobody can copy, search or
              uncover them. That also means text in the redacted PDF is no
              longer selectable or searchable. Always open the result and
              check every page before sharing it.
            </p>
          </div>

          <div className="flex flex-col gap-2">
            <button
              type="button"
              onClick={reset}
              className={sidebarButton}
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              New file
            </button>
            <button
              type="button"
              disabled={isSaving}
              onClick={handleDownload}
              className="dp-btn-action w-full justify-center disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isSaving ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Download className="h-4 w-4" aria-hidden="true" />
              )}
              <span>{isSaving ? "Redacting..." : "Download Redacted PDF"}</span>
            </button>
          </div>
        </div>
      }
    >
      <div className="dp-workspace space-y-8">
        {pages.map((page, pageIndex) => (
          <figure key={pageIndex} className="mx-auto w-full max-w-3xl">
            <div
              role="application"
              aria-label={`Page ${pageIndex + 1}: drag to draw a redaction box`}
              onPointerDown={onPagePointerDown(pageIndex)}
              onPointerMove={onPagePointerMove(pageIndex)}
              onPointerUp={onPagePointerUp}
              onPointerCancel={onPagePointerUp}
              className="relative touch-none select-none overflow-hidden rounded bg-white shadow-sm"
              style={{ cursor: "crosshair" }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={page.src}
                alt={`Page ${pageIndex + 1} preview`}
                draggable={false}
                className="block w-full"
              />
              {boxes
                .filter((b) => b.page === pageIndex)
                .map((box) => (
                  <div
                    key={box.id}
                    data-box-id={box.id}
                    className={`absolute ${
                      selectedId === box.id
                        ? "outline outline-2 outline-offset-1 outline-cta"
                        : ""
                    }`}
                    style={{
                      left: `${box.x * 100}%`,
                      top: `${box.y * 100}%`,
                      width: `${box.w * 100}%`,
                      height: `${box.h * 100}%`,
                      backgroundColor: box.colour,
                      cursor: "move",
                    }}
                  />
                ))}
              {draft && draft.page === pageIndex && (
                <div
                  className="pointer-events-none absolute opacity-80"
                  style={{
                    left: `${draft.x * 100}%`,
                    top: `${draft.y * 100}%`,
                    width: `${draft.w * 100}%`,
                    height: `${draft.h * 100}%`,
                    backgroundColor: colour,
                  }}
                />
              )}
            </div>
            <figcaption className="mt-2 text-center text-xs font-medium text-ink-muted">
              Page {pageIndex + 1} of {pages.length}
            </figcaption>
          </figure>
        ))}
      </div>
      {isSaving && (
        <div className="dp-loader-overlay">
          <BrandedLoader label="Flattening pages and removing covered content..." />
        </div>
      )}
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
