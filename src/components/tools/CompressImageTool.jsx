"use client";

import { useEffect, useRef, useState } from "react";
import {
  Upload,
  ImageMinus,
  Plus,
  Download,
  Loader2,
  ShieldCheck,
  Trash2,
  CheckCircle2,
  AlertCircle,
  FileArchive,
} from "lucide-react";
import { formatFileSize } from "@/lib/pdf-helpers";
import { createZipBlob, downloadBlob } from "@/lib/zip-store";
import {
  IMAGE_FORMATS,
  isSupportedImageFile,
  compressImageFile,
  compressedNameFor,
} from "@/lib/compress-image";
import ToolFullscreenPanel from "@/components/tools/ToolFullscreenPanel";
import StatusToast from "@/components/ui/StatusToast";

const TARGET_PRESETS = [
  { label: "No target", kb: null },
  { label: "20 KB", kb: 20 },
  { label: "50 KB", kb: 50 },
  { label: "100 KB", kb: 100 },
  { label: "200 KB", kb: 200 },
  { label: "Custom", kb: "custom" },
];

const MAX_WIDTH_PRESETS = [
  { label: "Original size", value: "" },
  { label: "Max width 1920 px", value: "1920" },
  { label: "Max width 1600 px", value: "1600" },
  { label: "Max width 1280 px", value: "1280" },
  { label: "Max width 1024 px", value: "1024" },
  { label: "Max width 800 px", value: "800" },
  { label: "Custom width…", value: "custom" },
];

function loadDimensions(url) {
  return new Promise((resolve) => {
    const image = new Image();
    image.onload = () =>
      resolve({ width: image.naturalWidth, height: image.naturalHeight });
    image.onerror = () => resolve(null);
    image.src = url;
  });
}

export default function CompressImageTool() {
  const inputRef = useRef(null);
  const [items, setItems] = useState([]);
  const [format, setFormat] = useState("jpeg");
  const [quality, setQuality] = useState(80);
  const [targetKb, setTargetKb] = useState(null); // null | number | "custom"
  const [customTargetKb, setCustomTargetKb] = useState("100");
  const [maxWidthPreset, setMaxWidthPreset] = useState("");
  const [customMaxWidth, setCustomMaxWidth] = useState("1200");
  const [isDragging, setIsDragging] = useState(false);
  const [isCompressing, setIsCompressing] = useState(false);
  const [progress, setProgress] = useState(null);
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  const itemsRef = useRef(items);
  useEffect(() => {
    itemsRef.current = items;
  }, [items]);
  useEffect(
    () => () => {
      itemsRef.current.forEach((item) => {
        if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
        if (item.resultUrl) URL.revokeObjectURL(item.resultUrl);
      });
    },
    []
  );

  const effectiveTargetKb =
    targetKb === "custom"
      ? Number(customTargetKb) > 0
        ? Number(customTargetKb)
        : null
      : targetKb;
  const effectiveMaxWidth =
    maxWidthPreset === "custom"
      ? Number(customMaxWidth) > 0
        ? Number(customMaxWidth)
        : null
      : maxWidthPreset
        ? Number(maxWidthPreset)
        : null;

  // Changing any setting makes earlier results stale, send finished
  // cards back to "waiting" so nobody downloads the old settings.
  const invalidateResults = () => {
    setItems((prev) =>
      prev.map((item) => {
        if (item.status !== "done") return item;
        if (item.resultUrl) URL.revokeObjectURL(item.resultUrl);
        return { ...item, status: "waiting", result: null, resultUrl: null };
      })
    );
    setSuccessMessage("");
  };

  const addFiles = async (fileList) => {
    if (!fileList || fileList.length === 0) return;
    setErrorMessage("");
    const accepted = [];
    const skipped = [];
    for (const file of Array.from(fileList)) {
      if (!isSupportedImageFile(file)) {
        skipped.push(file.name);
        continue;
      }
      const previewUrl = URL.createObjectURL(file);
      const dimensions = await loadDimensions(previewUrl);
      accepted.push({
        id: `${file.name}-${file.size}-${Math.random().toString(36).slice(2, 8)}`,
        file,
        name: file.name,
        size: file.size,
        width: dimensions?.width || null,
        height: dimensions?.height || null,
        status: dimensions ? "waiting" : "error",
        result: null,
        previewUrl,
        resultUrl: null,
        error: dimensions ? "" : "Could not read this image.",
      });
    }
    if (skipped.length > 0) {
      setErrorMessage(
        `Skipped ${skipped.length} file${skipped.length === 1 ? "" : "s"} that ${
          skipped.length === 1 ? "is" : "are"
        } not JPG, PNG or WebP (${skipped.slice(0, 3).join(", ")}${
          skipped.length > 3 ? "…" : ""
        }). For iPhone HEIC photos, use the HEIC to JPG tool first.`
      );
    }
    if (accepted.length > 0) setItems((prev) => [...prev, ...accepted]);
  };

  const removeItem = (id) => {
    setItems((prev) => {
      const target = prev.find((item) => item.id === id);
      if (target?.previewUrl) URL.revokeObjectURL(target.previewUrl);
      if (target?.resultUrl) URL.revokeObjectURL(target.resultUrl);
      return prev.filter((item) => item.id !== id);
    });
  };

  const reset = () => {
    itemsRef.current.forEach((item) => {
      if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
      if (item.resultUrl) URL.revokeObjectURL(item.resultUrl);
    });
    setItems([]);
    setProgress(null);
    setErrorMessage("");
    setSuccessMessage("");
  };

  const compressAll = async () => {
    const pending = items.filter((item) => item.status === "waiting");
    if (pending.length === 0 || isCompressing) return;
    if (targetKb === "custom" && !effectiveTargetKb) {
      setErrorMessage("Enter a target size in KB first (for example 100).");
      return;
    }
    setIsCompressing(true);
    setErrorMessage("");
    setSuccessMessage("");
    let done = 0;
    let failed = 0;
    let missedTarget = 0;
    for (const item of pending) {
      setProgress({ current: done + failed + 1, total: pending.length });
      setItems((prev) =>
        prev.map((entry) =>
          entry.id === item.id ? { ...entry, status: "compressing" } : entry
        )
      );
      try {
        const result = await compressImageFile(item.file, {
          format,
          quality: quality / 100,
          maxWidth: effectiveMaxWidth,
          targetBytes: effectiveTargetKb ? effectiveTargetKb * 1024 : null,
        });
        const resultUrl = URL.createObjectURL(result.blob);
        done += 1;
        if (result.reachedTarget === false) missedTarget += 1;
        setItems((prev) =>
          prev.map((entry) =>
            entry.id === item.id
              ? { ...entry, status: "done", result, resultUrl, error: "" }
              : entry
          )
        );
      } catch (error) {
        console.error(error);
        failed += 1;
        setItems((prev) =>
          prev.map((entry) =>
            entry.id === item.id
              ? {
                  ...entry,
                  status: "error",
                  error: "Could not compress this image.",
                }
              : entry
          )
        );
      }
    }
    setProgress(null);
    setIsCompressing(false);
    if (done > 0) {
      setSuccessMessage(
        `Compressed ${done} image${done === 1 ? "" : "s"}${
          missedTarget
            ? `, ${missedTarget} could not reach ${effectiveTargetKb} KB and ${
                missedTarget === 1 ? "is" : "are"
              } as small as possible`
            : ""
        }${failed ? `, ${failed} could not be compressed` : ""}. Download them one by one or all together as a ZIP.`
      );
    } else if (failed > 0) {
      setErrorMessage(
        "None of the images could be compressed. They may be damaged or in a format this tool does not support."
      );
    }
  };

  const downloadZip = async () => {
    const done = items.filter((item) => item.status === "done" && item.result);
    if (done.length === 0) return;
    const usedNames = new Map();
    const files = [];
    for (const item of done) {
      let name = compressedNameFor(item.name, item.result.format);
      const seen = usedNames.get(name) || 0;
      usedNames.set(name, seen + 1);
      if (seen > 0) {
        name = name.replace(/(\.[a-z0-9]+)$/i, `-${seen + 1}$1`);
      }
      files.push({
        name,
        data: new Uint8Array(await item.result.blob.arrayBuffer()),
      });
    }
    downloadBlob(createZipBlob(files), "compressed-images.zip");
  };

  const doneCount = items.filter((item) => item.status === "done").length;
  const waitingCount = items.filter((item) => item.status === "waiting").length;
  const totalSize = items.reduce((sum, item) => sum + item.size, 0);

  return (
    <div className="space-y-6">
      <input
        ref={inputRef}
        type="file"
        multiple
        accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
        className="sr-only"
        onChange={(e) => {
          const picked = Array.from(e.target.files || []);
          e.target.value = "";
          addFiles(picked);
        }}
      />

      {items.length === 0 ? (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            addFiles(e.dataTransfer.files);
          }}
          className={`dp-dropzone ${
            isDragging
              ? "border-tangerine-dream-400 bg-tangerine-dream-500/10"
              : "dp-dropzone-idle"
          }`}
        >
          <div className="dp-dropzone-icon">
            <ImageMinus className="h-8 w-8" aria-hidden="true" />
          </div>
          <h2 className="text-2xl font-extrabold tracking-tight text-ink sm:text-4xl">
            Drop JPG, PNG or WebP images here
          </h2>
          <p className="mx-auto mt-2 max-w-lg text-sm leading-relaxed text-ink-muted sm:mt-3 sm:text-base">
            Compress images to an exact target, 20 KB, 50 KB, 100 KB or
            your own size, for exam forms, job portals, email and
            websites. Add as many images as you like; compression happens
            in your browser, nothing is uploaded.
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
        <ToolFullscreenPanel
          title="Compress Image"
          subtitle={`${items.length} image${items.length === 1 ? "" : "s"} · ${formatFileSize(totalSize)}`}
          onClose={reset}
          sidebar={
            <>
              <div className="dp-fs-prop">
                <span className="dp-fs-prop-label">Target Size</span>
                <div className="grid grid-cols-3 gap-1.5">
                  {TARGET_PRESETS.map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => {
                        setTargetKb(preset.kb);
                        invalidateResults();
                      }}
                      className={`rounded-lg border px-2 py-1.5 text-xs font-bold transition-colors ${
                        targetKb === preset.kb
                          ? "border-tangerine-dream-500 bg-tangerine-dream-500/10 text-tangerine-dream-600 dark:text-tangerine-dream-400"
                          : "border-line bg-app text-ink hover:bg-card-hover"
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
                {targetKb === "custom" ? (
                  <label className="flex items-center gap-2 text-xs font-semibold text-ink">
                    <input
                      type="number"
                      min={5}
                      max={10240}
                      value={customTargetKb}
                      onChange={(e) => {
                        setCustomTargetKb(e.target.value);
                        invalidateResults();
                      }}
                      className="w-24 rounded-lg border border-line bg-app px-2.5 py-1.5 text-sm font-semibold text-ink"
                    />
                    <span>KB maximum</span>
                  </label>
                ) : null}
                <p className="text-xs leading-relaxed text-ink-muted">
                  {effectiveTargetKb
                    ? `Each image is compressed to ${effectiveTargetKb} KB or under, quality first, then smaller dimensions if needed. If a target truly cannot be reached, the card says so.`
                    : "Pick a target for form and portal limits (photo 20-50 KB, documents 100-200 KB), or use the quality slider below."}
                </p>
              </div>

              <div className="dp-fs-prop">
                <label htmlFor="compress-image-format" className="dp-fs-prop-label">
                  Output Format
                </label>
                <select
                  id="compress-image-format"
                  value={format}
                  onChange={(e) => {
                    setFormat(e.target.value);
                    invalidateResults();
                  }}
                  className="dp-fs-select"
                >
                  <option value="jpeg">JPG, smallest, opens everywhere</option>
                  <option value="webp">WebP, even smaller, keeps transparency</option>
                  <option value="png">PNG, lossless, keeps transparency</option>
                </select>
                <p className="text-xs leading-relaxed text-ink-muted">
                  {format === "jpeg"
                    ? "Best for photos and form uploads. Transparent areas become white."
                    : format === "webp"
                      ? "Smaller than JPG at the same quality. Some older portals still ask for JPG."
                      : "PNG ignores the quality slider and can end up larger than the original, use a max width or target size to shrink it."}
                </p>
              </div>

              <div className="dp-fs-prop">
                <label htmlFor="compress-image-quality" className="dp-fs-prop-label">
                  Quality · {quality}%
                </label>
                <input
                  id="compress-image-quality"
                  type="range"
                  min={10}
                  max={100}
                  step={1}
                  value={quality}
                  disabled={Boolean(effectiveTargetKb) || format === "png"}
                  onChange={(e) => {
                    setQuality(Number(e.target.value));
                    invalidateResults();
                  }}
                  className="w-full accent-tangerine-dream-500 disabled:opacity-40"
                />
                <p className="text-xs leading-relaxed text-ink-muted">
                  {effectiveTargetKb
                    ? "Quality is chosen automatically to hit your target size."
                    : format === "png"
                      ? "PNG is lossless, so quality does not apply."
                      : "80% looks the same as the original for most photos at a much smaller size."}
                </p>
              </div>

              <div className="dp-fs-prop">
                <label htmlFor="compress-image-max-width" className="dp-fs-prop-label">
                  Resize
                </label>
                <select
                  id="compress-image-max-width"
                  value={maxWidthPreset}
                  onChange={(e) => {
                    setMaxWidthPreset(e.target.value);
                    invalidateResults();
                  }}
                  className="dp-fs-select"
                >
                  {MAX_WIDTH_PRESETS.map((preset) => (
                    <option key={preset.label} value={preset.value}>
                      {preset.label}
                    </option>
                  ))}
                </select>
                {maxWidthPreset === "custom" ? (
                  <label className="flex items-center gap-2 text-xs font-semibold text-ink">
                    <input
                      type="number"
                      min={50}
                      max={10000}
                      value={customMaxWidth}
                      onChange={(e) => {
                        setCustomMaxWidth(e.target.value);
                        invalidateResults();
                      }}
                      className="w-24 rounded-lg border border-line bg-app px-2.5 py-1.5 text-sm font-semibold text-ink"
                    />
                    <span>px max width</span>
                  </label>
                ) : null}
                <p className="text-xs leading-relaxed text-ink-muted">
                  Smaller dimensions mean a much smaller file. Images are
                  never enlarged.
                </p>
              </div>

              <button
                type="button"
                onClick={() => inputRef.current?.click()}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-line bg-app px-3.5 py-2.5 text-sm font-semibold text-ink transition-colors hover:bg-card-hover"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>Add Images</span>
              </button>
              <p className="text-xs leading-relaxed text-ink-muted">
                {doneCount > 0
                  ? `${doneCount} of ${items.length} compressed. Download each image from its card, or grab them all as one ZIP.`
                  : "Images stay on your device, compression runs in your browser and also strips photo location (EXIF) data."}
              </p>
              {progress ? (
                <p className="text-xs font-semibold text-ink">
                  Compressing image {progress.current} of {progress.total}…
                </p>
              ) : null}
              <div className="mt-auto flex flex-col gap-2">
                {doneCount > 1 ? (
                  <button
                    type="button"
                    onClick={downloadZip}
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-line bg-app px-3.5 py-2.5 text-sm font-semibold text-ink transition-colors hover:bg-card-hover"
                  >
                    <FileArchive className="h-4 w-4" aria-hidden="true" />
                    <span>Download All as ZIP</span>
                  </button>
                ) : null}
                <button
                  type="button"
                  disabled={isCompressing || waitingCount === 0}
                  onClick={compressAll}
                  className="dp-btn-action w-full justify-center disabled:opacity-60"
                >
                  {isCompressing ? (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <ImageMinus className="h-4 w-4" aria-hidden="true" />
                  )}
                  <span>
                    {isCompressing
                      ? "Compressing…"
                      : waitingCount === 0
                        ? "All Compressed"
                        : `Compress ${waitingCount} Image${waitingCount === 1 ? "" : "s"}`}
                  </span>
                </button>
              </div>
            </>
          }
        >
          <div className="dp-workspace">
            <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
              {items.map((item) => {
                const savedPercent =
                  item.result && item.size > 0
                    ? Math.round((1 - item.result.blob.size / item.size) * 100)
                    : null;
                return (
                  <li
                    key={item.id}
                    className="group relative overflow-hidden rounded-2xl border border-line bg-app shadow-sm"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={item.resultUrl || item.previewUrl}
                      alt={`${item.status === "done" ? "Compressed" : "Original"} image ${item.name}`}
                      className="aspect-[4/3] w-full bg-pearl-aqua-50 object-cover dark:bg-midnight-violet-900/40"
                    />
                    {item.status === "compressing" ? (
                      <span className="absolute inset-x-0 top-0 flex items-center justify-center gap-1.5 bg-midnight-violet-950/60 px-2 py-1.5 text-[11px] font-bold text-white">
                        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                        Compressing…
                      </span>
                    ) : null}
                    {item.status === "done" && item.result ? (
                      <span
                        className={`absolute left-2 top-2 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold text-white ${
                          item.result.reachedTarget === false
                            ? "bg-tangerine-dream-500/95"
                            : "bg-tea-green-600/90"
                        }`}
                      >
                        <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                        {IMAGE_FORMATS[item.result.format]?.label || "Image"}
                        {savedPercent !== null && savedPercent > 0
                          ? ` · −${savedPercent}%`
                          : ""}
                      </span>
                    ) : null}
                    <button
                      type="button"
                      aria-label={`Remove ${item.name}`}
                      onClick={() => removeItem(item.id)}
                      className="absolute right-2 top-2 rounded-lg bg-midnight-violet-950/60 p-1.5 text-white transition-colors hover:bg-tangerine-dream-500"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                    <div className="px-3 py-2.5">
                      <p className="truncate text-xs font-semibold text-ink">
                        {item.name}
                      </p>
                      <p className="text-[11px] text-ink-muted">
                        {formatFileSize(item.size)}
                        {item.width && item.height
                          ? ` · ${item.width} × ${item.height}`
                          : ""}
                        {item.result
                          ? ` → ${formatFileSize(item.result.blob.size)} · ${item.result.width} × ${item.result.height}`
                          : ""}
                      </p>
                      {item.result?.reachedTarget === false ? (
                        <p className="mt-1 flex items-start gap-1 text-[11px] font-medium text-tangerine-dream-500">
                          <AlertCircle className="mt-px h-3 w-3 shrink-0" aria-hidden="true" />
                          <span>
                            Could not reach {effectiveTargetKb} KB, this is
                            as small as it gets without destroying the image.
                          </span>
                        </p>
                      ) : null}
                      {item.result && savedPercent !== null && savedPercent < 0 ? (
                        <p className="mt-1 text-[11px] font-medium text-tangerine-dream-500">
                          Larger than the original, keep your original, or
                          try JPG/WebP or a smaller width.
                        </p>
                      ) : null}
                      {item.error ? (
                        <p className="mt-1 text-[11px] font-medium text-tangerine-dream-500">
                          {item.error}
                        </p>
                      ) : null}
                      {item.status === "done" && item.result ? (
                        <button
                          type="button"
                          onClick={() =>
                            downloadBlob(
                              item.result.blob,
                              compressedNameFor(item.name, item.result.format)
                            )
                          }
                          className="mt-2 inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-tangerine-dream-500 px-3 py-1.5 text-xs font-bold text-white transition-colors hover:bg-tangerine-dream-600"
                        >
                          <Download className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>
                            Download {IMAGE_FORMATS[item.result.format]?.label || ""}
                          </span>
                        </button>
                      ) : null}
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        </ToolFullscreenPanel>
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
    </div>
  );
}
