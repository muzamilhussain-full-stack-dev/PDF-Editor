"use client";

import { useEffect, useRef, useState } from "react";
import {
  Upload,
  Sparkles,
  Download,
  Loader2,
  ShieldCheck,
  CheckCircle2,
  X,
} from "lucide-react";
import { formatFileSize } from "@/lib/pdf-helpers";
import { downloadBlob } from "@/lib/zip-store";
import {
  UPSCALE_MODELS,
  isSupportedUpscaleFile,
  upscaleImage,
  upscaledNameFor,
} from "@/lib/image-upscale";
import ToolFullscreenPanel from "@/components/tools/ToolFullscreenPanel";
import StatusToast from "@/components/ui/StatusToast";

const STAGE_LABELS = {
  download: "Downloading the AI model (first time only)",
  load: "Loading the AI model",
  run: "AI is rebuilding your photo bigger",
};

export default function AiImageUpscalerTool() {
  const inputRef = useRef(null);
  const [file, setFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState("");
  const [dims, setDims] = useState(null);
  const [result, setResult] = useState(null);
  const [resultUrl, setResultUrl] = useState("");
  const [scale, setScale] = useState(4);
  // Best quality by default where the device can run it well
  // (WebGPU); Fast elsewhere so phones do not crawl.
  const [model, setModel] = useState("fast");
  const [format, setFormat] = useState("png");
  const [compare, setCompare] = useState(50);
  const [isDragging, setIsDragging] = useState(false);
  const [isWorking, setIsWorking] = useState(false);
  const [progress, setProgress] = useState(null);
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const runSignal = useRef({ cancelled: false });

  useEffect(() => {
    if (typeof navigator !== "undefined" && "gpu" in navigator) {
      setModel("best");
    }
  }, []);

  const clearResult = () => {
    setResult(null);
    setResultUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return "";
    });
  };

  const reset = () => {
    runSignal.current.cancelled = true;
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    clearResult();
    setFile(null);
    setPreviewUrl("");
    setDims(null);
    setProgress(null);
    setIsWorking(false);
    setErrorMessage("");
    setSuccessMessage("");
  };

  const pickFile = async (fileList) => {
    const picked = Array.from(fileList || [])[0];
    if (!picked) return;
    if (!isSupportedUpscaleFile(picked)) {
      setErrorMessage(
        "That file is not a JPG, PNG or WebP photo. For an iPhone HEIC photo, use the HEIC to JPG tool first."
      );
      return;
    }
    setErrorMessage("");
    setSuccessMessage("");
    clearResult();
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setFile(picked);
    setPreviewUrl(URL.createObjectURL(picked));
    try {
      const bitmap = await createImageBitmap(picked);
      setDims({ width: bitmap.width, height: bitmap.height });
      bitmap.close?.();
    } catch {
      setDims(null);
    }
  };

  const runUpscale = async () => {
    if (!file || isWorking) return;
    runSignal.current = { cancelled: false };
    const signal = runSignal.current;
    setIsWorking(true);
    setProgress({ stage: "download", percent: 0 });
    setErrorMessage("");
    try {
      const out = await upscaleImage(file, {
        model,
        scale,
        format,
        signal,
        onProgress: (next) => {
          if (!signal.cancelled) setProgress(next);
        },
      });
      if (signal.cancelled) return;
      setResult(out);
      setResultUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return URL.createObjectURL(out.blob);
      });
      setCompare(50);
      setSuccessMessage(
        `Done: ${out.width} × ${out.height} px, ${scale}x bigger with AI detail. Drag the compare slider to see before and after.`
      );
    } catch (error) {
      console.error(error);
      if (!signal.cancelled) {
        setErrorMessage(
          "Could not upscale this photo. Check your connection for the first model download, then try again. On a phone, the Fast quality is easier on memory."
        );
      }
    } finally {
      if (!signal.cancelled) {
        setIsWorking(false);
        setProgress(null);
      }
    }
  };

  const cancelRun = () => {
    runSignal.current.cancelled = true;
    setIsWorking(false);
    setProgress(null);
  };

  const handleDownload = () => {
    if (!result) return;
    downloadBlob(result.blob, upscaledNameFor(file.name, scale, format));
    setSuccessMessage(
      `${result.width} × ${result.height} px ${format.toUpperCase()} downloaded, free with no watermark.`
    );
  };

  const choiceButton = (active, onClick, label) => (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-lg border px-1 py-1.5 text-[11px] font-bold leading-tight transition-colors ${
        active
          ? "border-tangerine-dream-500 bg-tangerine-dream-500/10 text-tangerine-dream-600 dark:text-tangerine-dream-400"
          : "border-line bg-app text-ink hover:bg-card-hover"
      }`}
    >
      {label}
    </button>
  );

  const outputDims = dims
    ? `${dims.width * scale} × ${dims.height * scale} px`
    : "";

  return (
    <div className="space-y-6">
      <input
        ref={inputRef}
        type="file"
        accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
        className="sr-only"
        onChange={(e) => {
          const picked = Array.from(e.target.files || []);
          e.target.value = "";
          pickFile(picked);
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
            pickFile(e.dataTransfer.files);
          }}
          className={`dp-dropzone ${
            isDragging
              ? "border-tangerine-dream-400 bg-tangerine-dream-500/10"
              : "dp-dropzone-idle"
          }`}
        >
          <div className="dp-dropzone-icon">
            <Sparkles className="h-8 w-8" aria-hidden="true" />
          </div>
          <h2 className="text-2xl font-extrabold tracking-tight text-ink sm:text-4xl">
            Drop a photo here to upscale it with AI
          </h2>
          <p className="mx-auto mt-2 max-w-lg text-sm leading-relaxed text-ink-muted sm:mt-3 sm:text-base">
            Make a small or blurry photo 2x or 4x bigger with AI rebuilt
            detail, free with no watermark. The AI runs in your browser,
            your photo is never uploaded. First use downloads the AI
            model, then it is cached on your device.
          </p>
          <div className="mt-6">
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              className="dp-btn-primary"
            >
              <Upload className="h-4 w-4" aria-hidden="true" />
              <span>Select Photo</span>
            </button>
          </div>
          <div className="mt-5 inline-flex items-center gap-1.5 rounded-full border border-tea-green-500/35 bg-tea-green-500/10 px-3.5 py-1 text-xs font-semibold text-tea-green-700 dark:border-tea-green-400/30 dark:bg-tea-green-400/10 dark:text-tea-green-300">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            <span>100% Local Browser Processing</span>
          </div>
        </div>
      ) : (
        <ToolFullscreenPanel
          title="AI Image Upscaler"
          subtitle={`${file.name} · ${formatFileSize(file.size)}${dims ? ` · ${dims.width} × ${dims.height} px` : ""}`}
          onClose={reset}
          tourSteps={[
            {
              selector: ".dp-fs-main",
              title: "Quick overview",
              text: "Your photo is never uploaded. The AI model downloads to your browser the first time, then it is cached and starts straight away next time.",
            },
            {
              selector: "[data-tour='upscale-options'], [aria-label='Toggle options panel']",
              title: "Pick size and quality",
              text: "4x for the biggest result, 2x for a lighter file. Best quality is the sharpest, Fast downloads less and suits phones. On a phone, open these options with the sliders button at the top.",
            },
            {
              selector: "[data-tour='upscale-run'], [aria-label='Toggle options panel']",
              title: "Run the AI",
              text: "Press Upscale and watch the progress. Big photos are rebuilt tile by tile, so a large photo can take a minute on a phone.",
            },
            {
              selector: "[data-tour='upscale-download'], [aria-label='Toggle options panel']",
              title: "Compare and download",
              text: "Drag the compare slider over the photo to see before and after, then download the bigger image free with no watermark.",
            },
          ]}
          sidebar={
            <>
              <div className="dp-fs-prop" data-tour="upscale-options">
                <span className="dp-fs-prop-label">Upscale Size</span>
                <div className="grid grid-cols-2 gap-1.5">
                  {choiceButton(scale === 2, () => setScale(2), "2x Bigger")}
                  {choiceButton(scale === 4, () => setScale(4), "4x Bigger")}
                </div>
                {dims ? (
                  <p className="text-xs leading-relaxed text-ink-muted">
                    {dims.width} × {dims.height} px becomes about {outputDims}.
                    Very large photos are reduced a little first so phones
                    do not run out of memory, and the tool tells you if so.
                  </p>
                ) : null}
              </div>
              <div className="dp-fs-prop">
                <span className="dp-fs-prop-label">AI Quality</span>
                <div className="grid grid-cols-2 gap-1.5">
                  {Object.entries(UPSCALE_MODELS).map(([value, info]) =>
                    choiceButton(
                      model === value,
                      () => setModel(value),
                      `${info.label} (${info.download})`
                    )
                  )}
                </div>
                <p className="text-xs leading-relaxed text-ink-muted">
                  {UPSCALE_MODELS[model].hint} The model downloads once and
                  is cached, your photo itself is never uploaded.
                </p>
              </div>
              <div className="dp-fs-prop">
                <span className="dp-fs-prop-label">Download Format</span>
                <div className="grid grid-cols-2 gap-1.5">
                  {choiceButton(format === "png", () => setFormat("png"), "PNG (best)")}
                  {choiceButton(format === "jpg", () => setFormat("jpg"), "JPG (smaller)")}
                </div>
                <p className="text-xs leading-relaxed text-ink-muted">
                  PNG keeps every detail and transparency. JPG is a much
                  smaller file for sharing and uploads.
                </p>
              </div>
              <button
                type="button"
                onClick={() => inputRef.current?.click()}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-line bg-app px-3.5 py-2.5 text-sm font-semibold text-ink transition-colors hover:bg-card-hover"
              >
                <Upload className="h-4 w-4" aria-hidden="true" />
                <span className="whitespace-nowrap">Different Photo</span>
              </button>
              <p className="text-xs leading-relaxed text-ink-muted">
                {result
                  ? `Upscaled: ${result.width} × ${result.height} px, ${formatFileSize(result.blob.size)}.${result.wasReduced ? ` Your photo was reduced to ${result.inputWidth} × ${result.inputHeight} px before the AI so the device could handle it.` : ""}`
                  : "Your photo stays on your device, the AI enlarges it in your browser."}
              </p>
              <div className="mt-auto flex flex-col gap-2">
                {isWorking ? (
                  <button
                    type="button"
                    onClick={cancelRun}
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-line bg-app px-3.5 py-2.5 text-sm font-semibold text-ink transition-colors hover:bg-card-hover"
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                    <span>Cancel</span>
                  </button>
                ) : null}
                <button
                  type="button"
                  data-tour="upscale-run"
                  disabled={isWorking}
                  onClick={runUpscale}
                  className="dp-btn-action w-full justify-center disabled:opacity-60"
                >
                  {isWorking ? (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <Sparkles className="h-4 w-4" aria-hidden="true" />
                  )}
                  <span>{isWorking ? "Upscaling…" : `Upscale ${scale}x with AI`}</span>
                </button>
                <button
                  type="button"
                  data-tour="upscale-download"
                  disabled={!result || isWorking}
                  onClick={handleDownload}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-line bg-app px-3.5 py-2.5 text-sm font-semibold text-ink transition-colors hover:bg-card-hover disabled:opacity-60"
                >
                  <Download className="h-4 w-4" aria-hidden="true" />
                  <span>Download {format.toUpperCase()}</span>
                </button>
              </div>
            </>
          }
        >
          <div className="dp-workspace">
            {resultUrl && !isWorking ? (
              <figure className="relative mx-auto max-w-3xl overflow-hidden rounded-2xl border border-line bg-app shadow-sm">
                <div className="relative select-none">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={resultUrl}
                    alt="Photo upscaled with AI"
                    className="max-h-[62vh] w-full object-contain"
                    draggable={false}
                  />
                  <div
                    className="absolute inset-0 overflow-hidden"
                    style={{ clipPath: `inset(0 ${100 - compare}% 0 0)` }}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={previewUrl}
                      alt="Original photo before AI upscaling"
                      className="h-full max-h-[62vh] w-full object-contain"
                      draggable={false}
                    />
                  </div>
                  <div
                    className="pointer-events-none absolute inset-y-0 w-0.5 bg-white shadow-[0_0_0_1px_rgba(0,0,0,0.25)]"
                    style={{ left: `${compare}%` }}
                  />
                  <span className="absolute left-2 top-2 rounded-full bg-black/55 px-2 py-0.5 text-[11px] font-bold text-white">
                    Before
                  </span>
                  <span className="absolute right-2 top-2 inline-flex items-center gap-1 rounded-full bg-tea-green-600/90 px-2 py-0.5 text-[11px] font-bold text-white">
                    <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                    After {scale}x AI
                  </span>
                </div>
                <figcaption className="px-3 py-2.5">
                  <label className="flex items-center gap-3 text-xs font-semibold text-ink">
                    <span className="whitespace-nowrap">Compare</span>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={compare}
                      onChange={(e) => setCompare(Number(e.target.value))}
                      className="w-full accent-tangerine-dream-500"
                      aria-label="Before and after compare slider"
                    />
                    <span className="whitespace-nowrap">
                      {result.width} × {result.height} px
                    </span>
                  </label>
                </figcaption>
              </figure>
            ) : (
              <figure className="relative mx-auto max-w-3xl overflow-hidden rounded-2xl border border-line bg-app shadow-sm">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={previewUrl}
                  alt="Original photo to upscale with AI"
                  className="max-h-[62vh] w-full object-contain"
                />
                {isWorking ? (
                  <div className="absolute inset-0 flex items-center justify-center bg-black/35 px-4">
                    <div className="flex w-full max-w-xs flex-col items-center gap-3 rounded-2xl bg-card px-5 py-5 text-center shadow-lg">
                      <Loader2 className="h-6 w-6 animate-spin text-ink-muted" aria-hidden="true" />
                      <p className="text-xs font-semibold text-ink">
                        {progress
                          ? `${STAGE_LABELS[progress.stage] || "Working"}${progress.percent ? `, ${progress.percent}%` : ""}`
                          : "Working"}
                      </p>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-line">
                        <div
                          className="h-full rounded-full bg-tangerine-dream-500 transition-all"
                          style={{ width: `${progress?.percent || 5}%` }}
                        />
                      </div>
                      <p className="text-xs leading-relaxed text-ink-muted">
                        First time takes longer while the AI model downloads
                        to your device. After that it is cached and runs
                        straight away. Your photo is not uploaded.
                      </p>
                    </div>
                  </div>
                ) : null}
                <figcaption className="px-3 py-2.5 text-xs font-semibold text-ink">
                  Original photo{dims ? ` · ${dims.width} × ${dims.height} px` : ""}
                  {dims ? `, becomes about ${outputDims}` : ""}
                </figcaption>
              </figure>
            )}
            <p className="mx-auto mt-4 max-w-3xl text-xs leading-relaxed text-ink-muted">
              Best results: a small but reasonably clear photo. AI rebuilds
              detail, it cannot invent a face that was only a few pixels
              wide, and heavy blur or noise can come out waxy. For a
              passport or form photo that must hit an exact KB size after
              upscaling, run it through Compress Image next.
            </p>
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
