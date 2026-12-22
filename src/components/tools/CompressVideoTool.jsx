"use client";

import { useEffect, useRef, useState } from "react";
import StatusToast from "@/components/ui/StatusToast";
import {
  Upload,
  Download,
  Loader2,
  ShieldCheck,
  RotateCcw,
  Clapperboard,
  TriangleAlert,
  Shrink,
} from "lucide-react";
import { formatFileSize } from "@/lib/pdf-helpers";
import { downloadBlob } from "@/lib/zip-store";
import {
  COMPRESSION_PRESETS,
  LARGE_VIDEO_WARNING_BYTES,
  compressVideo,
  estimateOutputBytes,
} from "@/lib/video-compress";
import ToolFullscreenPanel from "@/components/tools/ToolFullscreenPanel";

const VIDEO_ACCEPT =
  "video/*,.mp4,.mov,.webm,.mkv,.avi,.m4v,.3gp,.wmv,.flv,.mpg,.mpeg";

export default function CompressVideoTool() {
  const inputRef = useRef(null);
  const [file, setFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState("");
  const [videoMeta, setVideoMeta] = useState(null); // { duration, width, height }
  const [presetId, setPresetId] = useState("balanced");
  const [result, setResult] = useState(null); // { blob, size, name, previewUrl }
  const [alreadyOptimized, setAlreadyOptimized] = useState(false);
  const [progress, setProgress] = useState(null); // 0..1 while working
  const [stage, setStage] = useState("");
  const [isDragging, setIsDragging] = useState(false);
  const [isWorking, setIsWorking] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  useEffect(() => {
    return () => {
      if (result?.previewUrl) URL.revokeObjectURL(result.previewUrl);
    };
  }, [result]);

  const preset =
    COMPRESSION_PRESETS.find((item) => item.id === presetId) ||
    COMPRESSION_PRESETS[1];

  const reset = () => {
    setFile(null);
    setPreviewUrl("");
    setVideoMeta(null);
    setResult(null);
    setAlreadyOptimized(false);
    setProgress(null);
    setStage("");
    setErrorMessage("");
    setSuccessMessage("");
  };

  const handleFiles = (fileList) => {
    const picked = Array.from(fileList || [])[0];
    if (!picked) return;
    const looksLikeVideo =
      picked.type.startsWith("video/") ||
      /\.(mp4|mov|webm|mkv|avi|m4v|3gp|wmv|flv|mpg|mpeg)$/i.test(picked.name);
    if (!looksLikeVideo) {
      setErrorMessage(
        "Please choose a video file to compress (MP4, MOV, WebM, MKV and similar)."
      );
      return;
    }
    setErrorMessage("");
    setSuccessMessage("");
    setResult(null);
    setAlreadyOptimized(false);
    setVideoMeta(null);
    setProgress(null);
    setPreviewUrl(URL.createObjectURL(picked));
    setFile(picked);
  };

  const runCompress = async () => {
    if (!file || isWorking) return;
    setErrorMessage("");
    setSuccessMessage("");
    setResult(null);
    setAlreadyOptimized(false);
    setIsWorking(true);
    setProgress(0);
    try {
      const compressed = await compressVideo(file, preset, {
        onProgress: setProgress,
        onStage: setStage,
      });
      if (compressed.size >= file.size) {
        setAlreadyOptimized(true);
        setSuccessMessage(
          "This video is already well optimised — compressing it would not make it smaller, so we kept your original. Try the WhatsApp / Smallest preset if you need a much smaller file."
        );
        return;
      }
      const baseName = file.name.replace(/\.[^.]+$/, "");
      setResult({
        blob: compressed.blob,
        size: compressed.size,
        name: `${baseName}-compressed.mp4`,
        previewUrl: URL.createObjectURL(compressed.blob),
      });
      const saved = Math.round((1 - compressed.size / file.size) * 100);
      setSuccessMessage(
        `Compressed from ${formatFileSize(file.size)} to ${formatFileSize(compressed.size)} — ${saved}% smaller. Preview it below, then download your MP4.`
      );
    } catch (error) {
      console.error(error);
      setErrorMessage(
        "This video could not be compressed. It may use a format this tool cannot read, or be too large for this browser's memory — try a smaller file, the WhatsApp preset, or a desktop browser."
      );
    } finally {
      setIsWorking(false);
      setProgress(null);
      setStage("");
    }
  };

  const durationLabel =
    videoMeta?.duration && Number.isFinite(videoMeta.duration)
      ? `${Math.floor(videoMeta.duration / 60)}:${String(
          Math.floor(videoMeta.duration % 60)
        ).padStart(2, "0")}`
      : "";

  const estimate = file
    ? estimateOutputBytes(
        preset,
        videoMeta?.duration,
        videoMeta?.width,
        videoMeta?.height
      )
    : null;

  const savedPercent =
    result && file ? Math.round((1 - result.size / file.size) * 100) : null;

  return (
    <div>
      <input
        ref={inputRef}
        type="file"
        accept={VIDEO_ACCEPT}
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
            <Shrink className="h-10 w-10" aria-hidden="true" />
          </div>
          <h2 className="text-xl font-bold text-ink sm:text-2xl">
            Drop your video here to compress it
          </h2>
          <p className="mx-auto mt-2 max-w-lg text-sm leading-relaxed text-ink-muted sm:mt-3 sm:text-base">
            Reduce video size for WhatsApp, email or uploads — free, with no
            watermark. Compression runs in your browser, so your video is
            never uploaded.
          </p>
          <div className="mt-7">
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              className="dp-btn-primary"
            >
              <Upload className="h-5 w-5" aria-hidden="true" />
              <span>Select Video File</span>
            </button>
          </div>
          <p className="mt-5 inline-flex items-center gap-1.5 text-xs text-ink-muted">
            <ShieldCheck className="h-3.5 w-3.5 text-safe" aria-hidden="true" />
            <span>
              Zero uploads — your video never leaves your browser
            </span>
          </p>
        </div>
      ) : (
        <ToolFullscreenPanel
          title="Compress Video"
          subtitle={file.name}
          onClose={reset}
          sidebar={
            <div className="dp-workspace-head">
              <div className="flex min-w-0 items-center gap-3">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-orange-100 text-orange-700 dark:bg-orange-500/15 dark:text-orange-300">
                  <Clapperboard className="h-5 w-5" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <h2 className="truncate text-base font-bold text-ink">
                    {file.name}
                  </h2>
                  <p className="text-xs text-ink-muted">
                    {formatFileSize(file.size)}
                    {durationLabel ? ` • ${durationLabel}` : ""}
                    {videoMeta?.width
                      ? ` • ${videoMeta.width}×${videoMeta.height}`
                      : ""}
                    {result
                      ? ` • Compressed to ${formatFileSize(result.size)} (${savedPercent}% smaller)`
                      : ""}
                  </p>
                </div>
              </div>

              {file.size > LARGE_VIDEO_WARNING_BYTES && !result ? (
                <p className="flex items-start gap-2 rounded-lg border border-tangerine-dream-500/40 bg-tangerine-dream-500/10 px-3 py-2.5 text-xs font-medium leading-relaxed text-tangerine-dream-600 dark:text-tangerine-dream-400">
                  <TriangleAlert
                    className="mt-0.5 h-4 w-4 shrink-0"
                    aria-hidden="true"
                  />
                  <span>
                    This is a large video ({formatFileSize(file.size)}).
                    Compression happens in your browser, so it may be slow or
                    fail on a phone — a desktop browser and the WhatsApp
                    preset work best. Keep this tab open while it works.
                  </span>
                </p>
              ) : null}

              {!result ? (
                <div className="space-y-3">
                  <p className="text-sm font-semibold text-ink">
                    Compression level
                  </p>
                  <div
                    className="space-y-2"
                    role="radiogroup"
                    aria-label="Compression level"
                  >
                    {COMPRESSION_PRESETS.map((item) => {
                      const itemEstimate = estimateOutputBytes(
                        item,
                        videoMeta?.duration,
                        videoMeta?.width,
                        videoMeta?.height
                      );
                      const selected = presetId === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          role="radio"
                          aria-checked={selected}
                          disabled={isWorking}
                          onClick={() => {
                            setPresetId(item.id);
                            setAlreadyOptimized(false);
                          }}
                          className={`w-full rounded-xl border px-3.5 py-3 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                            selected
                              ? "border-tangerine-dream-500 bg-tangerine-dream-500/10"
                              : "border-line bg-app hover:bg-card-hover"
                          }`}
                        >
                          <span className="flex items-center justify-between gap-2">
                            <span className="text-sm font-bold text-ink">
                              {item.label}
                            </span>
                            {itemEstimate ? (
                              <span className="shrink-0 text-xs font-semibold text-ink-muted">
                                ≈ {formatFileSize(itemEstimate)}
                              </span>
                            ) : null}
                          </span>
                          <span className="mt-1 block text-xs leading-relaxed text-ink-muted">
                            {item.detail}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                  <p className="text-xs leading-relaxed text-ink-muted">
                    Output is an MP4 that plays everywhere.
                    {estimate
                      ? ` Estimated size for ${preset.label}: about ${formatFileSize(estimate)} (exact size shown after compression).`
                      : ""}{" "}
                    The first compression downloads the free compression
                    engine (about 30 MB) once; your video itself is never
                    uploaded.
                  </p>

                  {progress !== null ? (
                    <div aria-live="polite">
                      <div className="h-2 overflow-hidden rounded-full bg-card-hover">
                        <div
                          className="h-full rounded-full bg-tangerine-dream-500 transition-[width] duration-200"
                          style={{
                            width: `${Math.round(progress * 100)}%`,
                          }}
                        />
                      </div>
                      <p className="mt-1.5 text-xs font-medium text-ink-muted">
                        {stage === "loading"
                          ? "Loading compression engine…"
                          : `Compressing… ${Math.round(progress * 100)}%`}
                      </p>
                    </div>
                  ) : null}

                  <button
                    type="button"
                    disabled={isWorking}
                    onClick={runCompress}
                    className="dp-btn-action w-full justify-center disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {isWorking ? (
                      <Loader2
                        className="h-4 w-4 animate-spin"
                        aria-hidden="true"
                      />
                    ) : (
                      <Shrink className="h-4 w-4" aria-hidden="true" />
                    )}
                    <span>
                      {isWorking ? "Compressing…" : "Compress Video"}
                    </span>
                  </button>
                </div>
              ) : (
                <div className="rounded-xl border border-tea-green-500/40 bg-tea-green-500/10 px-3.5 py-3">
                  <p className="text-sm font-bold text-ink">
                    {formatFileSize(file.size)} → {formatFileSize(result.size)}
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-ink-muted">
                    {savedPercent}% smaller, saved as MP4. Preview the
                    compressed video, then download it. Want it smaller
                    still? Start a new file and pick the WhatsApp preset.
                  </p>
                </div>
              )}

              {alreadyOptimized && !result ? (
                <p className="rounded-lg border border-line bg-app px-3 py-2.5 text-xs font-medium leading-relaxed text-ink-muted">
                  Already optimised at {formatFileSize(file.size)} — your
                  original is the smallest good-quality version. You can
                  download the original below, or try the WhatsApp /
                  Smallest preset.
                </p>
              ) : null}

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
                  disabled={isWorking || (!result && !alreadyOptimized)}
                  onClick={() =>
                    result
                      ? downloadBlob(result.blob, result.name)
                      : downloadBlob(file, file.name)
                  }
                  className="dp-btn-action disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Download className="h-4 w-4" aria-hidden="true" />
                  <span>
                    {alreadyOptimized && !result
                      ? "Download Original"
                      : "Download Compressed MP4"}
                  </span>
                </button>
              </div>
            </div>
          }
        >
          <div className="dp-workspace space-y-6">
            <figure className="mx-auto w-full max-w-3xl">
              <video
                key={result?.previewUrl || previewUrl}
                src={result?.previewUrl || previewUrl}
                controls
                playsInline
                preload="metadata"
                onLoadedMetadata={(e) => {
                  if (!result) {
                    setVideoMeta({
                      duration: e.currentTarget.duration,
                      width: e.currentTarget.videoWidth,
                      height: e.currentTarget.videoHeight,
                    });
                  }
                }}
                className="max-h-[70vh] w-full rounded-2xl bg-black shadow-lg"
              />
              <figcaption className="mt-2 truncate text-center text-xs text-ink-muted">
                {result
                  ? `${result.name} — compressed preview, ${formatFileSize(result.size)}`
                  : `${file.name} — original, ${formatFileSize(file.size)}`}
              </figcaption>
            </figure>
          </div>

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
      )}

      {errorMessage && !file ? (
        <p className="mt-4 rounded-lg border border-tangerine-dream-500/40 bg-tangerine-dream-500/10 px-4 py-3 text-sm font-medium text-tangerine-dream-600 dark:text-tangerine-dream-400">
          {errorMessage}
        </p>
      ) : null}
    </div>
  );
}
