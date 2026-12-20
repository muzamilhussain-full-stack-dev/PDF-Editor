"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Upload,
  Download,
  Loader2,
  ShieldCheck,
  FileText,
  RotateCcw,
  Images,
} from "lucide-react";
import { formatFileSize } from "@/lib/pdf-helpers";
import { createZipBlob, downloadBlob } from "@/lib/zip-store";
import ToolFullscreenPanel from "@/components/tools/ToolFullscreenPanel";

// pdfjs ImageKind values: 1 = grayscale 1bpp, 2 = RGB 24bpp, 3 = RGBA 32bpp.
function imageDataToCanvas(img) {
  const { width, height, kind, data, bitmap } = img;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");

  if (bitmap) {
    ctx.drawImage(bitmap, 0, 0);
    return canvas;
  }
  if (!data) return null;

  const imageData = ctx.createImageData(width, height);
  const dest = imageData.data;

  if (kind === 3) {
    dest.set(data.subarray(0, width * height * 4));
  } else if (kind === 2) {
    for (let i = 0, j = 0; i < width * height; i += 1, j += 3) {
      const o = i * 4;
      dest[o] = data[j];
      dest[o + 1] = data[j + 1];
      dest[o + 2] = data[j + 2];
      dest[o + 3] = 255;
    }
  } else if (kind === 1) {
    const rowBytes = Math.ceil(width / 8);
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const byte = data[y * rowBytes + Math.floor(x / 8)];
        const bit = (byte >> (7 - (x % 8))) & 1;
        const value = bit ? 255 : 0;
        const o = (y * width + x) * 4;
        dest[o] = value;
        dest[o + 1] = value;
        dest[o + 2] = value;
        dest[o + 3] = 255;
      }
    }
  } else {
    return null;
  }

  ctx.putImageData(imageData, 0, 0);
  return canvas;
}

// The same embedded image reused on several pages gets a different object
// id per page, so dedupe on a cheap content fingerprint instead.
function imageFingerprint(img) {
  if (!img.data) return null;
  const data = img.data;
  let hash = data.length;
  const step = Math.max(1, Math.floor(data.length / 256));
  for (let i = 0; i < data.length; i += step) {
    hash = (hash * 31 + data[i]) >>> 0;
  }
  return `${img.width}x${img.height}x${img.kind}x${data.length}x${hash}`;
}

function resolveObject(page, objId) {
  const store = objId.startsWith("g_") ? page.commonObjs : page.objs;
  return new Promise((resolve) => {
    try {
      store.get(objId, resolve, () => resolve(null));
    } catch {
      resolve(null);
    }
  });
}

export default function ExtractImagesTool() {
  const inputRef = useRef(null);
  const [file, setFile] = useState(null);
  const [images, setImages] = useState([]); // { id, pageNumber, blob, url, width, height }
  const [isDragging, setIsDragging] = useState(false);
  const [isExtracting, setIsExtracting] = useState(false);
  const [progress, setProgress] = useState(0);
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  const clearImages = useCallback(() => {
    setImages((prev) => {
      prev.forEach((image) => URL.revokeObjectURL(image.url));
      return [];
    });
  }, []);

  useEffect(() => clearImages, [clearImages]);

  const extractFile = useCallback(
    async (pdfFile) => {
      setErrorMessage("");
      setSuccessMessage("");
      setIsExtracting(true);
      setProgress(0);
      clearImages();

      try {
        const pdfjs = await import("pdfjs-dist");
        pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
        const data = new Uint8Array(await pdfFile.arrayBuffer());
        const pdf = await pdfjs.getDocument({ data }).promise;
        const { OPS } = pdfjs;
        const found = [];
        const seenObjects = new Set();
        const seenFingerprints = new Set();

        const addImage = async (img, pageNumber) => {
          if (!img || !img.width || !img.height) return;
          // Skip tiny masks/icons; real photos, logos and scans are larger.
          if (img.width < 16 || img.height < 16) return;
          const fingerprint = imageFingerprint(img);
          if (fingerprint) {
            if (seenFingerprints.has(fingerprint)) return;
            seenFingerprints.add(fingerprint);
          }
          const canvas = imageDataToCanvas(img);
          if (!canvas) return;
          const blob = await new Promise((resolve) =>
            canvas.toBlob(resolve, "image/png")
          );
          if (!blob) return;
          found.push({
            id: found.length + 1,
            pageNumber,
            blob,
            url: URL.createObjectURL(blob),
            width: img.width,
            height: img.height,
          });
        };

        for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
          const page = await pdf.getPage(pageNumber);
          const operatorList = await page.getOperatorList();

          for (let i = 0; i < operatorList.fnArray.length; i += 1) {
            const fn = operatorList.fnArray[i];
            const args = operatorList.argsArray[i];
            if (
              fn === OPS.paintImageXObject ||
              fn === OPS.paintImageXObjectRepeat
            ) {
              const objId = args[0];
              if (typeof objId !== "string" || seenObjects.has(objId)) continue;
              seenObjects.add(objId);
              const img = await resolveObject(page, objId);
              await addImage(img, pageNumber);
            } else if (
              fn === OPS.paintInlineImageXObject ||
              fn === OPS.paintInlineImageXObjectGroup
            ) {
              const img = args[0];
              if (!img || !img.width || !img.height) continue;
              await addImage(img, pageNumber);
            }
          }
          setProgress(Math.round((pageNumber / pdf.numPages) * 100));
        }

        setImages(found);
        if (found.length === 0) {
          setSuccessMessage(
            "No embedded images were found in this PDF. If the pages are text or vector drawings, use PDF to PNG or PDF to JPG to save whole pages as images instead."
          );
        } else {
          setSuccessMessage(
            `Found ${found.length} ${found.length === 1 ? "image" : "images"} stored inside the PDF. Download them individually or all together as a ZIP.`
          );
        }
      } catch (error) {
        console.error(error);
        setErrorMessage(
          "That file could not be read. Please choose a valid, unprotected PDF."
        );
      } finally {
        setIsExtracting(false);
      }
    },
    [clearImages]
  );

  const handleFiles = (fileList) => {
    const picked = Array.from(fileList || []).find(
      (item) =>
        item.type === "application/pdf" ||
        item.name.toLowerCase().endsWith(".pdf")
    );
    if (!picked) {
      setErrorMessage("Please choose a PDF file to extract images from.");
      return;
    }
    setFile(picked);
    extractFile(picked);
  };

  const baseName = file
    ? file.name.replace(/\.pdf$/i, "").replace(/[^\w-]+/g, "-")
    : "document";

  const imageName = (image) =>
    `${baseName}-page-${image.pageNumber}-image-${image.id}.png`;

  const downloadAll = async () => {
    const files = await Promise.all(
      images.map(async (image) => ({
        name: imageName(image),
        data: new Uint8Array(await image.blob.arrayBuffer()),
      }))
    );
    downloadBlob(createZipBlob(files), `${baseName}-extracted-images.zip`);
  };

  const reset = () => {
    setFile(null);
    clearImages();
    setErrorMessage("");
    setSuccessMessage("");
    setProgress(0);
  };

  return (
    <div>
      <input
        ref={inputRef}
        type="file"
        accept="application/pdf,.pdf"
        className="sr-only"
        onChange={(e) => {
          handleFiles(e.target.files);
          e.target.value = "";
        }}
      />

      {!file ? (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            handleFiles(e.dataTransfer.files);
          }}
          className={`dp-dropzone ${
            isDragging
              ? "border-tangerine-dream-400 bg-tangerine-dream-500/10"
              : "dp-dropzone-idle"
          }`}
        >
          <div className="dp-dropzone-icon">
            <Images className="h-10 w-10" aria-hidden="true" />
          </div>
          <h2 className="text-xl font-bold text-ink sm:text-2xl">
            Drop your PDF here to extract its images
          </h2>
          <p className="mx-auto mt-2 max-w-lg text-sm leading-relaxed text-ink-muted sm:mt-3 sm:text-base">
            Every photo, logo and scan stored inside the PDF is pulled out at
            its stored size — download individually or together as a ZIP.
          </p>
          <div className="mt-7">
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              className="dp-btn-primary"
            >
              <Upload className="h-5 w-5" aria-hidden="true" />
              <span>Select PDF File</span>
            </button>
          </div>
          <p className="mt-5 inline-flex items-center gap-1.5 text-xs text-ink-muted">
            <ShieldCheck className="h-3.5 w-3.5 text-safe" aria-hidden="true" />
            <span>Zero uploads — extraction happens in your browser</span>
          </p>
        </div>
      ) : (
                <ToolFullscreenPanel title="Extract Images from PDF" subtitle={file.name} onClose={reset}>
<div className="dp-workspace space-y-6">
          <div className="dp-workspace-head">
            <div className="flex min-w-0 items-center gap-3">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-lime-100 text-lime-700 dark:bg-lime-500/15 dark:text-lime-300">
                <FileText className="h-5 w-5" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <h2 className="truncate text-base font-bold text-ink">
                  {file.name}
                </h2>
                <p className="text-xs text-ink-muted">
                  {formatFileSize(file.size)}
                  {images.length > 0
                    ? ` • ${images.length} ${images.length === 1 ? "image" : "images"} found`
                    : ""}
                </p>
              </div>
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
                disabled={isExtracting || images.length === 0}
                onClick={downloadAll}
                className="dp-btn-action disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                <span>Download all (ZIP)</span>
              </button>
            </div>
          </div>

          {isExtracting ? (
            <div className="py-10 text-center">
              <Loader2
                className="mx-auto h-10 w-10 animate-spin text-pearl-aqua-600"
                aria-hidden="true"
              />
              <p className="mt-4 text-sm font-medium text-ink">
                Scanning pages for images… {progress}%
              </p>
              <div className="mx-auto mt-3 h-2 w-full max-w-md overflow-hidden rounded-full bg-app">
                <div
                  className="h-full rounded-full bg-pearl-aqua-500 transition-all"
                  style={{ width: `${progress}%` }}
                />
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
              {images.map((image) => (
                <figure
                  key={image.id}
                  className="overflow-hidden rounded-xl border border-line bg-app"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={image.url}
                    alt={`Image ${image.id} extracted from page ${image.pageNumber} of ${file.name}`}
                    className="aspect-[3/4] w-full bg-white object-contain"
                    loading="lazy"
                  />
                  <figcaption className="flex items-center justify-between gap-2 px-3.5 py-3">
                    <span className="text-xs font-medium text-ink-muted">
                      Page {image.pageNumber} • {image.width}×{image.height}
                    </span>
                    <button
                      type="button"
                      onClick={() => downloadBlob(image.blob, imageName(image))}
                      aria-label={`Download image ${image.id} from page ${image.pageNumber} as PNG`}
                      className="inline-flex items-center gap-1 rounded-md border border-line bg-card px-2.5 py-1.5 text-xs font-semibold text-ink transition-colors hover:bg-card-hover"
                    >
                      <Download className="h-3.5 w-3.5" aria-hidden="true" />
                      PNG
                    </button>
                  </figcaption>
                </figure>
              ))}
            </div>
          )}

          {successMessage && !isExtracting ? (
            <p className="rounded-lg border border-tea-green-500/40 bg-tea-green-500/10 px-4 py-3 text-sm font-medium text-tea-green-700 dark:text-tea-green-300">
              {successMessage}
            </p>
          ) : null}
        </div>

      {errorMessage ? (
        <p className="mt-4 rounded-lg border border-tangerine-dream-500/40 bg-tangerine-dream-500/10 px-4 py-3 text-sm font-medium text-tangerine-dream-600 dark:text-tangerine-dream-400">
          {errorMessage}
        </p>
      ) : null}
        </ToolFullscreenPanel>
      )}

      {errorMessage ? (
        <p className="mt-4 rounded-lg border border-tangerine-dream-500/40 bg-tangerine-dream-500/10 px-4 py-3 text-sm font-medium text-tangerine-dream-600 dark:text-tangerine-dream-400">
          {errorMessage}
        </p>
      ) : null}
    </div>
  );
}
