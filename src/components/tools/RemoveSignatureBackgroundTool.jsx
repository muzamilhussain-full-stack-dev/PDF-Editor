"use client";

import { useEffect, useRef, useState } from "react";
import {
  Upload,
  Eraser,
  Download,
  Loader2,
  ShieldCheck,
  CheckCircle2,
} from "lucide-react";
import { formatFileSize } from "@/lib/pdf-helpers";
import { downloadBlob } from "@/lib/zip-store";
import {
  isSupportedSignatureFile,
  removeSignatureBackground,
  transparentNameFor,
} from "@/lib/remove-signature-background";
import ToolFullscreenPanel from "@/components/tools/ToolFullscreenPanel";
import StatusToast from "@/components/ui/StatusToast";

const CHECKER =
  "repeating-conic-gradient(#d4d4d8 0% 25%, #ffffff 0% 50%) 50% / 20px 20px";

export default function RemoveSignatureBackgroundTool() {
  const inputRef = useRef(null);
  const [file, setFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState("");
  const [result, setResult] = useState(null);
  const [resultUrl, setResultUrl] = useState("");
  const [threshold, setThreshold] = useState(55);
  const [feather, setFeather] = useState(35);
  const [inkBoost, setInkBoost] = useState(25);
  const [autoCrop, setAutoCrop] = useState(true);
  const [backdrop, setBackdrop] = useState("checker");
  const [isDragging, setIsDragging] = useState(false);
  const [isWorking, setIsWorking] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const runId = useRef(0);

  const clearResult = () => {
    setResult((prev) => prev);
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
    setErrorMessage("");
    setSuccessMessage("");
  };

  const pickFile = (fileList) => {
    const picked = Array.from(fileList || [])[0];
    if (!picked) return;
    if (!isSupportedSignatureFile(picked)) {
      setErrorMessage(
        "That file is not a JPG, PNG or WebP image. For an iPhone HEIC photo, use the HEIC to JPG tool first."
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

  // Live preview: re-run whenever the file or a slider changes.
  useEffect(() => {
    if (!file) return undefined;
    const id = ++runId.current;
    setIsWorking(true);
    const timer = setTimeout(async () => {
      try {
        const out = await removeSignatureBackground(file, {
          threshold,
          feather,
          inkBoost,
          autoCrop,
        });
        if (runId.current !== id) return;
        setResult(out);
        setResultUrl((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return URL.createObjectURL(out.blob);
        });
        setErrorMessage("");
      } catch (error) {
        console.error(error);
        if (runId.current === id) {
          setErrorMessage("Could not process this image. Try a clearer photo on plain paper.");
        }
      } finally {
        if (runId.current === id) setIsWorking(false);
      }
    }, 250);
    return () => clearTimeout(timer);
  }, [file, threshold, feather, inkBoost, autoCrop]);

  useEffect(
    () => () => {
      runId.current += 1;
    },
    []
  );

  const backdropStyle =
    backdrop === "checker"
      ? { background: CHECKER }
      : backdrop === "dark"
        ? { background: "#27272a" }
        : { background: "#ffffff" };

  const slider = (label, value, setValue, hint) => (
    <div className="dp-fs-prop">
      <label className="dp-fs-prop-label">
        {label} · {value}
      </label>
      <input
        type="range"
        min={0}
        max={100}
        step={1}
        value={value}
        onChange={(e) => setValue(Number(e.target.value))}
        className="w-full accent-tangerine-dream-500"
        aria-label={label}
      />
      <p className="text-xs leading-relaxed text-ink-muted">{hint}</p>
    </div>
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
            <Eraser className="h-8 w-8" aria-hidden="true" />
          </div>
          <h2 className="text-2xl font-extrabold tracking-tight text-ink sm:text-4xl">
            Drop a signature or stamp photo here
          </h2>
          <p className="mx-auto mt-2 max-w-lg text-sm leading-relaxed text-ink-muted sm:mt-3 sm:text-base">
            Sign on plain white paper, take a photo, and get a transparent
            PNG of just your signature or stamp, ready to place on any PDF
            or form. It all happens in your browser, nothing is uploaded.
          </p>
          <div className="mt-6">
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              className="dp-btn-primary"
            >
              <Upload className="h-4 w-4" aria-hidden="true" />
              <span>Select Signature Photo</span>
            </button>
          </div>
          <div className="mt-5 inline-flex items-center gap-1.5 rounded-full border border-tea-green-500/35 bg-tea-green-500/10 px-3.5 py-1 text-xs font-semibold text-tea-green-700 dark:border-tea-green-400/30 dark:bg-tea-green-400/10 dark:text-tea-green-300">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            <span>100% Local Browser Processing</span>
          </div>
        </div>
      ) : (
        <ToolFullscreenPanel
          title="Remove Signature Background"
          subtitle={`${file.name} · ${formatFileSize(file.size)}`}
          onClose={reset}
          sidebar={
            <>
              {slider(
                "Background Removal",
                threshold,
                setThreshold,
                "Higher removes more paper, shadows and grey. If faint pen strokes start disappearing, lower it."
              )}
              {slider(
                "Edge Softness",
                feather,
                setFeather,
                "Smooths the ink edge so it does not look cut out with scissors."
              )}
              {slider(
                "Ink Strength",
                inkBoost,
                setInkBoost,
                "Darkens faint blue or light pen so the signature reads clearly on a document."
              )}
              <div className="dp-fs-prop">
                <span className="dp-fs-prop-label">Options</span>
                <label className="flex items-center gap-2 text-sm font-semibold text-ink">
                  <input
                    type="checkbox"
                    checked={autoCrop}
                    onChange={(e) => setAutoCrop(e.target.checked)}
                    className="h-4 w-4 accent-tangerine-dream-500"
                  />
                  <span>Auto-crop to the signature</span>
                </label>
                <p className="text-xs leading-relaxed text-ink-muted">
                  Trims empty paper around the ink so the PNG drops neatly
                  onto a form or PDF.
                </p>
              </div>
              <div className="dp-fs-prop">
                <span className="dp-fs-prop-label">Preview Background</span>
                <div className="grid grid-cols-3 gap-1.5">
                  {[
                    ["checker", "Checker"],
                    ["white", "White"],
                    ["dark", "Dark"],
                  ].map(([value, label]) => (
                    <button
                      key={value}
                      type="button"
                      onClick={() => setBackdrop(value)}
                      className={`rounded-lg border px-2 py-1.5 text-xs font-bold transition-colors ${
                        backdrop === value
                          ? "border-tangerine-dream-500 bg-tangerine-dream-500/10 text-tangerine-dream-600 dark:text-tangerine-dream-400"
                          : "border-line bg-app text-ink hover:bg-card-hover"
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <p className="text-xs leading-relaxed text-ink-muted">
                  Check the result on white, like a document, and on the
                  checkerboard, which shows true transparency.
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
                  ? `Transparent PNG ready: ${result.width} × ${result.height} px, ${formatFileSize(result.blob.size)}. Place it with Sign PDF or Edit PDF.`
                  : "Your photo stays on your device, the background is removed in your browser."}
              </p>
              <div className="mt-auto flex flex-col gap-2">
                <button
                  type="button"
                  disabled={!result || isWorking}
                  onClick={() => {
                    downloadBlob(result.blob, transparentNameFor(file.name));
                    setSuccessMessage(
                      "Transparent signature PNG downloaded. Add it to a document with Sign PDF or Edit PDF."
                    );
                  }}
                  className="dp-btn-action w-full justify-center disabled:opacity-60"
                >
                  {isWorking ? (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <Download className="h-4 w-4" aria-hidden="true" />
                  )}
                  <span>{isWorking ? "Working…" : "Download Transparent PNG"}</span>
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
                  alt="Original signature or stamp photo with paper background"
                  className="max-h-[60vh] w-full object-contain"
                />
                <figcaption className="px-3 py-2.5 text-xs font-semibold text-ink">
                  Original photo
                </figcaption>
              </figure>
              <figure className="relative overflow-hidden rounded-2xl border border-line bg-app shadow-sm">
                <div style={backdropStyle} className="flex min-h-40 items-center justify-center">
                  {resultUrl ? (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src={resultUrl}
                      alt="Signature or stamp with transparent background"
                      className="max-h-[60vh] w-full object-contain"
                    />
                  ) : (
                    <Loader2 className="h-6 w-6 animate-spin text-ink-muted" aria-hidden="true" />
                  )}
                </div>
                {result ? (
                  <span className="absolute left-2 top-2 inline-flex items-center gap-1 rounded-full bg-tea-green-600/90 px-2 py-0.5 text-[11px] font-bold text-white">
                    <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                    Transparent PNG
                  </span>
                ) : null}
                <figcaption className="px-3 py-2.5 text-xs font-semibold text-ink">
                  Background removed
                  {result ? ` · ${result.width} × ${result.height} px` : ""}
                </figcaption>
              </figure>
            </div>
            <p className="mt-4 text-xs leading-relaxed text-ink-muted">
              Best results: dark pen or a clear stamp on plain white paper,
              photographed straight on in even light with no shadow across
              the ink. Busy or coloured backgrounds will not clean up fully,
              retake the photo on white paper instead.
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
