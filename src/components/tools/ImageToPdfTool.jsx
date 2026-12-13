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
} from "lucide-react";
import { downloadPdfBytes, formatFileSize } from "@/lib/pdf-helpers";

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
          className={`flex min-h-[420px] flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-14 text-center transition-colors sm:min-h-[480px] sm:px-12 ${
            isDragging
              ? "border-tangerine-dream-400 bg-tangerine-dream-500/10"
              : "border-line bg-card hover:border-ink-muted"
          }`}
        >
          <div className="mx-auto mb-6 flex h-20 w-20 items-center justify-center rounded-xl bg-pearl-aqua-100 text-pearl-aqua-700 dark:bg-pearl-aqua-500/15 dark:text-pearl-aqua-300">
            <ImagePlus className="h-8 w-8" aria-hidden="true" />
          </div>
          <h2 className="text-xl font-bold text-ink">
            Drop JPG, PNG, or WebP images here
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-ink-muted">
            Combine photos, receipts, and scans into a single multi-page PDF
            locally in your browser.
          </p>
          <div className="mt-6">
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              className="inline-flex items-center gap-2 rounded-lg bg-cta px-8 py-4 text-base font-semibold text-white shadow-sm transition-colors hover:bg-cta-hover"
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
        <div className="space-y-6 rounded-xl border border-line bg-card p-5 shadow-sm sm:p-8">
          {/* Options & Actions Bar */}
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-line pb-4">
            <div className="flex flex-wrap items-center gap-3">
              <div>
                <label
                  htmlFor="img-page-size"
                  className="mr-2 text-xs font-semibold text-ink-muted"
                >
                  Page Size:
                </label>
                <select
                  id="img-page-size"
                  value={pageSize}
                  onChange={(e) => setPageSize(e.target.value)}
                  className="rounded-lg border border-line bg-app px-3 py-1.5 text-xs font-medium text-ink focus:border-brand focus:outline-none"
                >
                  {PAGE_SIZES.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="img-margin"
                  className="mr-2 text-xs font-semibold text-ink-muted"
                >
                  Margin:
                </label>
                <select
                  id="img-margin"
                  value={marginId}
                  onChange={(e) => setMarginId(e.target.value)}
                  className="rounded-lg border border-line bg-app px-3 py-1.5 text-xs font-medium text-ink focus:border-brand focus:outline-none"
                >
                  {MARGINS.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => inputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-app px-3.5 py-2 text-xs font-semibold text-ink transition-colors hover:bg-card-hover"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Add Images</span>
              </button>
              <button
                type="button"
                disabled={isConverting}
                onClick={handleConvert}
                className="inline-flex items-center gap-2 rounded-lg bg-cta px-6 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-cta-hover disabled:opacity-60"
              >
                {isConverting ? (
                  <Loader2
                    className="h-3.5 w-3.5 animate-spin"
                    aria-hidden="true"
                  />
                ) : (
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>
                  {isConverting ? "Converting..." : "Convert to PDF"}
                </span>
              </button>
            </div>
          </div>

          {/* Image List */}
          <ul className="space-y-3">
            {images.map((item, idx) => (
              <li
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-app px-4 py-3"
              >
                <div className="flex min-w-0 items-center gap-3">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={item.previewUrl}
                    alt={item.name}
                    className="h-12 w-12 shrink-0 rounded-lg border border-line object-cover"
                  />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-ink">
                      {idx + 1}. {item.name}
                    </p>
                    <p className="text-xs text-ink-muted">
                      {formatFileSize(item.size)}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => moveImage(idx, -1)}
                    aria-label={`Move ${item.name} up`}
                    className="rounded-lg border border-line bg-card p-2 text-ink-muted transition-colors hover:bg-card-hover hover:text-ink disabled:opacity-40"
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === images.length - 1}
                    onClick={() => moveImage(idx, 1)}
                    aria-label={`Move ${item.name} down`}
                    className="rounded-lg border border-line bg-card p-2 text-ink-muted transition-colors hover:bg-card-hover hover:text-ink disabled:opacity-40"
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => removeImage(item.id)}
                    aria-label={`Remove ${item.name}`}
                    className="rounded-lg border border-line bg-card p-2 text-tangerine-dream-500 transition-colors hover:bg-tangerine-dream-500/10"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}

      {errorMessage && (
        <p className="rounded-xl border border-tangerine-dream-500/40 bg-tangerine-dream-500/10 px-4 py-2.5 text-xs font-medium text-tangerine-dream-500">
          {errorMessage}
        </p>
      )}
    </div>
  );
}

