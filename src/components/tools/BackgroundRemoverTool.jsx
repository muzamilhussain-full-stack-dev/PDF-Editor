"use client";

import { useEffect, useRef, useState } from "react";
import {
  Upload,
  WandSparkles,
  Download,
  Loader2,
  ShieldCheck,
  CheckCircle2,
} from "lucide-react";
import { formatFileSize } from "@/lib/pdf-helpers";
import { downloadBlob } from "@/lib/zip-store";
import {
  BG_MODELS,
  flattenOnColour,
  isSupportedPhotoFile,
  removePhotoBackground,
  transparentNameFor,
} from "@/lib/remove-background";
import ToolFullscreenPanel from "@/components/tools/ToolFullscreenPanel";
import StatusToast from "@/components/ui/StatusToast";

const CHECKER =
  "repeating-conic-gradient(#d4d4d8 0% 25%, #ffffff 0% 50%) 50% / 20px 20px";

const STAGE_LABELS = {
  download: "Downloading the AI model (first time only)",
  load: "Loading the AI model",
  run: "Removing the background",
};

export default function BackgroundRemoverTool() {
  const inputRef = useRef(null);
  const [file, setFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState("");
  const [result, setResult] = useState(null);
  const [resultUrl, setResultUrl] = useState("");
  const [model, setModel] = useState("best");
  const [backdrop, setBackdrop] = useState("checker");
  const [exportBg, setExportBg] = useState("transparent");
  const [customColour, setCustomColour] = useState("#ffffff");
  const [isDragging, setIsDragging] = useState(false);
  const [isWorking, setIsWorking] = useState(false);
  const [progress, setProgress] = useState(null);
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const runId = useRef(0);

  const clearResult = () => {
    setResult(null);
    setResultUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return "";
    });
  };

  const reset = () => {
    runId.current += 1;
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    clearResult();
    setFile(null);
    setPreviewUrl("");
    setProgress(null);
    setIsWorking(false);
    setErrorMessage("");
    setSuccessMessage("");
  };

  const pickFile = (fileList) => {
    const picked = Array.from(fileList || [])[0];
    if (!picked) return;
    if (!isSupportedPhotoFile(picked)) {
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
  };

  // Run automatically when a photo is picked or the quality changes.
  useEffect(() => {
    if (!file) return undefined;
    const id = ++runId.current;
    setIsWorking(true);
    setProgress({ stage: "download", percent: 0 });
    (async () => {
      try {
        const blob = await removePhotoBackground(file, {
          model,
          onProgress: (next) => {
            if (runId.current === id) setProgress(next);
          },
        });
        if (runId.current !== id) return;
        const bitmap = await createImageBitmap(blob);
        const size = { width: bitmap.width, height: bitmap.height };
        bitmap.close?.();
        setResult({ blob, ...size });
        setResultUrl((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return URL.createObjectURL(blob);
        });
        setErrorMessage("");
      } catch (error) {
        console.error(error);
        if (runId.current === id) {
          setErrorMessage(
            "Could not remove this background. Check your connection for the first model download, then try again, or use a clearer photo."
          );
        }
      } finally {
        if (runId.current === id) {
          setIsWorking(false);
          setProgress(null);
        }
      }
    })();
    return () => {
      runId.current += 1;
    };
  }, [file, model]);

  const backdropStyle =
    backdrop === "checker"
      ? { background: CHECKER }
      : backdrop === "dark"
        ? { background: "#27272a" }
        : backdrop === "colour"
          ? { background: customColour }
          : { background: "#ffffff" };

  const handleDownload = async () => {
    if (!result) return;
    try {
      if (exportBg === "transparent") {
        downloadBlob(result.blob, transparentNameFor(file.name));
      } else {
        const colour = exportBg === "white" ? "#ffffff" : customColour;
        const flat = await flattenOnColour(result.blob, colour);
        downloadBlob(flat, transparentNameFor(file.name));
      }
      setSuccessMessage(
        exportBg === "transparent"
          ? "Transparent PNG downloaded. Place it on any design, document or product listing."
          : "PNG with your chosen background downloaded."
      );
    } catch (error) {
      console.error(error);
      setErrorMessage("Download failed. Try again.");
    }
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
            <WandSparkles className="h-8 w-8" aria-hidden="true" />
          </div>
          <h2 className="text-2xl font-extrabold tracking-tight text-ink sm:text-4xl">
            Drop a photo here to remove its background
          </h2>
          <p className="mx-auto mt-2 max-w-lg text-sm leading-relaxed text-ink-muted sm:mt-3 sm:text-base">
            Person, product or pet, get a transparent PNG cutout free, with
            no watermark. The AI runs in your browser, your photo is never
            uploaded. First use downloads the best quality AI model, about 160 MB, then
            it is cached on your device.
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
          title="Background Remover"
          subtitle={`${file.name} · ${formatFileSize(file.size)}`}
          onClose={reset}
          tourSteps={[
            {
              selector: ".dp-fs-main",
              title: "Quick overview",
              text: "Your photo is never uploaded. The best quality AI model downloads to your browser the first time, about 160 MB, then it is cached and starts straight away next time.",
            },
            {
              selector: "[data-tour='bg-quality'], [aria-label='Toggle options panel']",
              title: "Pick the quality",
              text: "Best gives the cleanest hair and edges and is already selected. Balanced and Fast download less if your connection is slow. On a phone, open these options with the sliders button at the top.",
            },
            {
              selector: "[data-tour='bg-download-bg'], [aria-label='Toggle options panel']",
              title: "Choose the download background",
              text: "Keep Transparent for designs and product listings, or pick White or a colour for passport style photos and forms.",
            },
            {
              selector: "[data-tour='bg-download'], [aria-label='Toggle options panel']",
              title: "Download your PNG",
              text: "When the cutout looks right on the checkerboard, download the PNG at the same size as your photo, free with no watermark.",
            },
          ]}
          sidebar={
            <>
              <div className="dp-fs-prop" data-tour="bg-quality">
                <span className="dp-fs-prop-label">Quality</span>
                <div className="grid grid-cols-3 gap-1.5">
                  {Object.entries(BG_MODELS).map(([value, info]) =>
                    choiceButton(
                      model === value,
                      () => setModel(value),
                      `${info.label} (${info.download})`
                    )
                  )}
                </div>
                <p className="text-xs leading-relaxed text-ink-muted">
                  {BG_MODELS[model].hint} The model downloads once and is
                  cached, your photo itself is never uploaded.
                </p>
              </div>
              <div className="dp-fs-prop">
                <span className="dp-fs-prop-label">Preview Background</span>
                <div className="grid grid-cols-2 gap-1.5">
                  {choiceButton(backdrop === "checker", () => setBackdrop("checker"), "Checker")}
                  {choiceButton(backdrop === "white", () => setBackdrop("white"), "White")}
                  {choiceButton(backdrop === "dark", () => setBackdrop("dark"), "Dark")}
                  {choiceButton(backdrop === "colour", () => setBackdrop("colour"), "Colour")}
                </div>
                <p className="text-xs leading-relaxed text-ink-muted">
                  The checkerboard shows true transparency. White is how it
                  will look on a document or product listing.
                </p>
              </div>
              <div className="dp-fs-prop" data-tour="bg-download-bg">
                <span className="dp-fs-prop-label">Download Background</span>
                <div className="grid grid-cols-2 gap-1.5">
                  {choiceButton(exportBg === "transparent", () => setExportBg("transparent"), "Transparent")}
                  {choiceButton(exportBg === "white", () => setExportBg("white"), "White")}
                  {choiceButton(exportBg === "colour", () => setExportBg("colour"), "Colour")}
                </div>
                {(exportBg === "colour" || backdrop === "colour") && (
                  <label className="flex items-center gap-2 text-sm font-semibold text-ink">
                    <input
                      type="color"
                      value={customColour}
                      onChange={(e) => setCustomColour(e.target.value)}
                      className="h-8 w-12 cursor-pointer rounded border border-line bg-app"
                      aria-label="Background colour"
                    />
                    <span>{customColour.toUpperCase()}</span>
                  </label>
                )}
                <p className="text-xs leading-relaxed text-ink-muted">
                  Transparent suits designs and listings. White or a colour
                  suits passport style photos and forms.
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
                  ? `Cutout ready: ${result.width} × ${result.height} px, ${formatFileSize(result.blob.size)}, same size as your photo.`
                  : "Your photo stays on your device, the background is removed in your browser."}
              </p>
              <div className="mt-auto flex flex-col gap-2">
                <button
                  type="button"
                  data-tour="bg-download"
                  disabled={!result || isWorking}
                  onClick={handleDownload}
                  className="dp-btn-action w-full justify-center disabled:opacity-60"
                >
                  {isWorking ? (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <Download className="h-4 w-4" aria-hidden="true" />
                  )}
                  <span>{isWorking ? "Working…" : "Download PNG"}</span>
                </button>
              </div>
            </>
          }
        >
          <div className="dp-workspace">
            <div className="grid gap-4 lg:grid-cols-2">
              <figure className="overflow-hidden rounded-2xl border border-line bg-app shadow-sm">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={previewUrl}
                  alt="Original photo before background removal"
                  className="max-h-[60vh] w-full object-contain"
                />
                <figcaption className="px-3 py-2.5 text-xs font-semibold text-ink">
                  Original photo
                </figcaption>
              </figure>
              <figure className="relative overflow-hidden rounded-2xl border border-line bg-app shadow-sm">
                <div style={backdropStyle} className="flex min-h-40 items-center justify-center">
                  {resultUrl && !isWorking ? (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src={resultUrl}
                      alt="Photo subject with background removed"
                      className="max-h-[60vh] w-full object-contain"
                    />
                  ) : (
                    <div className="flex w-full max-w-xs flex-col items-center gap-3 px-4 py-10 text-center">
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
                  )}
                </div>
                {result && !isWorking ? (
                  <span className="absolute left-2 top-2 inline-flex items-center gap-1 rounded-full bg-tea-green-600/90 px-2 py-0.5 text-[11px] font-bold text-white">
                    <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                    Background removed
                  </span>
                ) : null}
                <figcaption className="px-3 py-2.5 text-xs font-semibold text-ink">
                  Background removed
                  {result ? ` · ${result.width} × ${result.height} px` : ""}
                </figcaption>
              </figure>
            </div>
            <p className="mt-4 text-xs leading-relaxed text-ink-muted">
              Best results: one clear subject, person, product or pet, with
              the whole subject in frame and good light. Very fine hair,
              glass, smoke and busy group photos can leave rough edges, the
              Best quality helps most. For a signature or stamp on paper, use
              Remove Signature Background instead, it is made for ink.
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
