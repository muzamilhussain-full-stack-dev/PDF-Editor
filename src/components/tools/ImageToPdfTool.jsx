"use client";

import { useEffect, useRef, useState } from "react";
import {
  Upload,
  ImagePlus,
  ArrowUp,
  ArrowDown,
  Trash2,
  Plus,
  Download,
  Loader2,
  ShieldCheck,
  GripVertical,
} from "lucide-react";
import { downloadPdfBytes, formatFileSize } from "@/lib/pdf-helpers";
import ToolFullscreenPanel from "@/components/tools/ToolFullscreenPanel";

const PAGE_SIZES = [
  { id: "fit", label: "Fit to Image" },
  { id: "a4", label: "A4 (595 × 842 pt)" },
  { id: "letter", label: "US Letter (612 × 792 pt)" },
];

const MARGINS = [
  { id: "none", label: "None", pt: 0 },
  { id: "small", label: "Small", pt: 20 },
  { id: "medium", label: "Medium", pt: 40 },
];

function convertImageFileToPngDataUrl(file) {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        URL.revokeObjectURL(objectUrl);
        reject(new Error("Canvas context unavailable"));
        return;
      }
      ctx.drawImage(img, 0, 0);
      const pngDataUrl = canvas.toDataURL("image/png");
      URL.revokeObjectURL(objectUrl);
      resolve(pngDataUrl);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error(`Failed to decode image ${file.name}`));
    };
    img.src = objectUrl;
  });
}

export default function ImageToPdfTool() {
  const inputRef = useRef(null);
  const [images, setImages] = useState([]);
  const [pageSize, setPageSize] = useState("a4");
  const [marginId, setMarginId] = useState("small");
  const [isDragging, setIsDragging] = useState(false);
  const [isConverting, setIsConverting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  // Clean up object URLs on unmount
  const imagesRef = useRef(images);
  useEffect(() => {
    imagesRef.current = images;
  }, [images]);

  useEffect(() => {
    return () => {
      imagesRef.current.forEach((img) => URL.revokeObjectURL(img.previewUrl));
    };
  }, []);

  const addImages = (fileList) => {
    if (!fileList || fileList.length === 0) return;
    setErrorMessage("");
    const accepted = [];

    for (const file of Array.from(fileList)) {
      if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
        setErrorMessage(
          `Skipped "${file.name}". Only JPG, PNG, and WebP images are supported.`
        );
        continue;
      }
      accepted.push({
        id: `${file.name}-${file.size}-${Math.random().toString(36).slice(2, 8)}`,
        file,
        name: file.name,
        size: file.size,
        previewUrl: URL.createObjectURL(file),
      });
    }

    if (accepted.length > 0) {
      setImages((prev) => [...prev, ...accepted]);
    }
  };

  const moveImage = (index, direction) => {
    setImages((prev) => {
      const target = index + direction;
      if (target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      const [item] = next.splice(index, 1);
      next.splice(target, 0, item);
      return next;
    });
  };

  const [dragIndex, setDragIndex] = useState(null);
  const [overIndex, setOverIndex] = useState(null);
  const reorderTo = (from, to) => {
    if (from === null || to === null || from === to) return;
    setImages((prev) => {
      const next = [...prev];
      const [item] = next.splice(from, 1);
      next.splice(to, 0, item);
      return next;
    });
  };
  // Touch-friendly reorder: drag by the grip handle, target from element under pointer
  const handleGripPointerDown = (e, idx) => {
    e.preventDefault();
    setDragIndex(idx); setOverIndex(idx);
    const move = (ev) => {
      const el = document.elementFromPoint(ev.clientX, ev.clientY)?.closest?.("[data-img-index]");
      if (el) setOverIndex(Number(el.dataset.imgIndex));
    };
    const up = (ev) => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      const el = document.elementFromPoint(ev.clientX, ev.clientY)?.closest?.("[data-img-index]");
      reorderTo(idx, el ? Number(el.dataset.imgIndex) : idx);
      setDragIndex(null); setOverIndex(null);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };

  const removeImage = (id) => {
    setImages((prev) => {
      const target = prev.find((item) => item.id === id);
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((item) => item.id !== id);
    });
  };

  const handleConvert = async () => {
    if (images.length === 0) return;
    setErrorMessage("");
    setIsConverting(true);

    try {
      const { PDFDocument } = await import("pdf-lib");
      const pdfDoc = await PDFDocument.create();
      const marginPt =
        MARGINS.find((m) => m.id === marginId)?.pt ?? 0;

      for (const item of images) {
        let embeddedImg;
        if (item.file.type === "image/jpeg") {
          const jpgBytes = await item.file.arrayBuffer();
          embeddedImg = await pdfDoc.embedJpg(jpgBytes);
        } else {
          // Draw PNG or WebP onto offscreen canvas and embed as PNG
          const pngDataUrl = await convertImageFileToPngDataUrl(item.file);
          const pngBytes = await fetch(pngDataUrl).then((r) => r.arrayBuffer());
          embeddedImg = await pdfDoc.embedPng(pngBytes);
        }

        const imgW = embeddedImg.width;
        const imgH = embeddedImg.height;

        let pageW;
        let pageH;
        if (pageSize === "a4") {
          pageW = 595.28;
          pageH = 841.89;
        } else if (pageSize === "letter") {
          pageW = 612;
          pageH = 792;
        } else {
          pageW = imgW + marginPt * 2;
          pageH = imgH + marginPt * 2;
        }

        const page = pdfDoc.addPage([pageW, pageH]);
        const availW = Math.max(10, pageW - marginPt * 2);
        const availH = Math.max(10, pageH - marginPt * 2);
        const scale = Math.min(availW / imgW, availH / imgH);
        const drawW = imgW * scale;
        const drawH = imgH * scale;
        const x = (pageW - drawW) / 2;
        const y = (pageH - drawH) / 2;

        page.drawImage(embeddedImg, { x, y, width: drawW, height: drawH });
      }

      const outBytes = await pdfDoc.save();
      downloadPdfBytes(outBytes, "images-converted.pdf");
    } catch (err) {
      console.error("Image to PDF conversion failed:", err);
      setErrorMessage("Failed to convert images to PDF. Please try again.");
    } finally {
      setIsConverting(false);
    }
  };

  return (
    <div className="space-y-6">
      <input
        ref={inputRef}
        type="file"
        multiple
        accept="image/jpeg,image/png,image/webp"
        className="sr-only"
        onChange={(e) => {
          const picked = Array.from(e.target.files || []);
          e.target.value = "";
          addImages(picked);
        }}
      />

      {images.length === 0 ? (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            addImages(e.dataTransfer.files);
          }}
          className={`dp-dropzone ${
            isDragging
              ? "border-tangerine-dream-400 bg-tangerine-dream-500/10"
              : "dp-dropzone-idle"
          }`}
        >
          <div className="dp-dropzone-icon">
            <ImagePlus className="h-8 w-8" aria-hidden="true" />
          </div>
          <h2 className="text-2xl font-extrabold tracking-tight text-ink sm:text-4xl">
            Drop JPG, PNG, or WebP images here
          </h2>
          <p className="mx-auto mt-2 max-w-lg text-sm leading-relaxed text-ink-muted sm:mt-3 sm:text-base">
            Combine photos, receipts, and scans into a single multi-page PDF
            locally in your browser.
          </p>
          <div className="mt-6">
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              className="dp-btn-primary"
            >
              <Upload className="h-4 w-4" aria-hidden="true" />
              <span>Select Images</span>
            </button>
          </div>
          <div className="mt-5 inline-flex items-center gap-1.5 rounded-full border border-tea-green-500/35 bg-tea-green-500/10 px-3.5 py-1 text-xs font-semibold text-tea-green-700 dark:border-tea-green-400/30 dark:bg-tea-green-400/10 dark:text-tea-green-300">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            <span>100% Local Browser Processing</span>
          </div>
        </div>
      ) : (
                <ToolFullscreenPanel title="Image to PDF" subtitle={`${images.length} image${images.length === 1 ? "" : "s"} · drag cards to reorder`}
          onClose={() => { setImages([]); setErrorMessage(""); }}
          sidebar={(
            <>
              <div className="dp-fs-prop">
                <label htmlFor="img-page-size" className="dp-fs-prop-label">Page Size</label>
                <select id="img-page-size" value={pageSize} onChange={(e) => setPageSize(e.target.value)} className="dp-fs-select">
                  {PAGE_SIZES.map((s2) => <option key={s2.id} value={s2.id}>{s2.label}</option>)}
                </select>
              </div>
              <div className="dp-fs-prop">
                <label htmlFor="img-margin" className="dp-fs-prop-label">Margin</label>
                <select id="img-margin" value={marginId} onChange={(e) => setMarginId(e.target.value)} className="dp-fs-select">
                  {MARGINS.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
                </select>
              </div>
              <button type="button" onClick={() => inputRef.current?.click()}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-line bg-app px-3.5 py-2.5 text-sm font-semibold text-ink transition-colors hover:bg-card-hover">
                <Plus className="h-4 w-4" aria-hidden="true" /><span>Add Images</span>
              </button>
              <p className="text-xs leading-relaxed text-ink-muted">Drag image cards by the grip handle to change page order. Images stay on your device.</p>
              <button type="button" disabled={isConverting} onClick={handleConvert}
                className="dp-btn-action mt-auto w-full justify-center disabled:opacity-60">
                {isConverting ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Download className="h-4 w-4" aria-hidden="true" />}
                <span>{isConverting ? "Converting..." : "Convert to PDF"}</span>
              </button>
            </>
          )}>
          <div className="dp-workspace">
            <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
              {images.map((item, idx) => (
                <li key={item.id} data-img-index={idx}
                  draggable
                  onDragStart={() => { setDragIndex(idx); setOverIndex(idx); }}
                  onDragOver={(e) => { e.preventDefault(); setOverIndex(idx); }}
                  onDrop={(e) => { e.preventDefault(); reorderTo(dragIndex, idx); setDragIndex(null); setOverIndex(null); }}
                  onDragEnd={() => { setDragIndex(null); setOverIndex(null); }}
                  className={`group relative overflow-hidden rounded-2xl border bg-app shadow-sm transition-all ${overIndex === idx && dragIndex !== null && dragIndex !== idx ? "border-pearl-aqua-400 ring-2 ring-pearl-aqua-400/40" : "border-line"} ${dragIndex === idx ? "opacity-50" : ""}`}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={item.previewUrl} alt={item.name} draggable={false}
                    className="aspect-[3/4] w-full bg-pearl-aqua-50 object-contain" />
                  <span className="absolute left-2 top-2 rounded-full bg-midnight-violet-950/75 px-2 py-0.5 text-[11px] font-bold text-white">{idx + 1}</span>
                  <button type="button" aria-label={`Drag ${item.name} to reorder`}
                    onPointerDown={(e) => handleGripPointerDown(e, idx)}
                    className="absolute right-2 top-2 touch-none cursor-grab rounded-lg bg-midnight-violet-950/60 p-1.5 text-white active:cursor-grabbing">
                    <GripVertical className="h-4 w-4" />
                  </button>
                  <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5">
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-ink">{item.name}</p>
                      <p className="text-[11px] text-ink-muted">{formatFileSize(item.size)}</p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <button type="button" disabled={idx === 0} onClick={() => moveImage(idx, -1)} aria-label={`Move ${item.name} earlier`}
                        className="rounded-lg border border-line bg-card p-1.5 text-ink-muted hover:bg-card-hover disabled:opacity-40"><ArrowUp className="h-3.5 w-3.5" /></button>
                      <button type="button" disabled={idx === images.length - 1} onClick={() => moveImage(idx, 1)} aria-label={`Move ${item.name} later`}
                        className="rounded-lg border border-line bg-card p-1.5 text-ink-muted hover:bg-card-hover disabled:opacity-40"><ArrowDown className="h-3.5 w-3.5" /></button>
                      <button type="button" onClick={() => removeImage(item.id)} aria-label={`Remove ${item.name}`}
                        className="rounded-lg border border-line bg-card p-1.5 text-tangerine-dream-500 hover:bg-tangerine-dream-500/10"><Trash2 className="h-3.5 w-3.5" /></button>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
            {errorMessage && (
              <p className="mt-4 rounded-xl border border-tangerine-dream-500/40 bg-tangerine-dream-500/10 px-4 py-2.5 text-xs font-medium text-tangerine-dream-500">{errorMessage}</p>
            )}
          </div>
        </ToolFullscreenPanel>
      )}

      {errorMessage && (
        <p className="rounded-xl border border-tangerine-dream-500/40 bg-tangerine-dream-500/10 px-4 py-2.5 text-xs font-medium text-tangerine-dream-500">
          {errorMessage}
        </p>
      )}
    </div>
  );
}

