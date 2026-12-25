"use client";

import { useEffect, useRef, useState } from "react";
import {
  Upload,
  Eraser,
  Brush,
  Undo2,
  Trash2,
  Download,
  Loader2,
  ShieldCheck,
  CheckCircle2,
  X,
} from "lucide-react";
import { formatFileSize } from "@/lib/pdf-helpers";
import { downloadBlob } from "@/lib/zip-store";
import {
  OBJECT_REMOVER_DOWNLOAD,
  isSupportedObjectRemoverFile,
  objectRemovedNameFor,
  removeObject,
} from "@/lib/object-removal";
import ToolFullscreenPanel from "@/components/tools/ToolFullscreenPanel";
import StatusToast from "@/components/ui/StatusToast";

const STAGE_LABELS = {
  download: "Downloading the AI model (first time only)",
  load: "Loading the AI model",
  run: "AI is filling the painted area",
};

export default function AiObjectRemoverTool() {
  const inputRef = useRef(null);
  const maskRef = useRef(null);
  const drawingRef = useRef(false);
  const lastPointRef = useRef(null);
  const undoStackRef = useRef([]);
  const [file, setFile] = useState(null);
  const [baseUrl, setBaseUrl] = useState("");
  const [dims, setDims] = useState(null);
  const [result, setResult] = useState(null);
  const [resultUrl, setResultUrl] = useState("");
  const [brush, setBrush] = useState(48);
  const [mode, setMode] = useState("paint");
  const [hasMask, setHasMask] = useState(false);
  const [format, setFormat] = useState("png");
  const [compare, setCompare] = useState(50);
  const [isDragging, setIsDragging] = useState(false);
  const [isWorking, setIsWorking] = useState(false);
  const [progress, setProgress] = useState(null);
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const runSignal = useRef({ cancelled: false });

  const clearResult = () => {
    setResult(null);
    setResultUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return "";
    });
  };

  const clearMask = () => {
    const canvas = maskRef.current;
    if (canvas) {
      canvas.getContext("2d").clearRect(0, 0, canvas.width, canvas.height);
    }
    undoStackRef.current = [];
    setHasMask(false);
  };

  const reset = () => {
    runSignal.current.cancelled = true;
    if (baseUrl) URL.revokeObjectURL(baseUrl);
    clearResult();
    setFile(null);
    setBaseUrl("");
    setDims(null);
    setProgress(null);
    setIsWorking(false);
    setErrorMessage("");
    setSuccessMessage("");
    undoStackRef.current = [];
    setHasMask(false);
  };

  const pickFile = async (fileList) => {
    const picked = Array.from(fileList || [])[0];
    if (!picked) return;
    if (!isSupportedObjectRemoverFile(picked)) {
      setErrorMessage(
        "That file is not a JPG, PNG or WebP photo. For an iPhone HEIC photo, use the HEIC to JPG tool first."
      );
      return;
    }
    setErrorMessage("");
    setSuccessMessage("");
    clearResult();
    if (baseUrl) URL.revokeObjectURL(baseUrl);
    setFile(picked);
    setBaseUrl(URL.createObjectURL(picked));
    undoStackRef.current = [];
    setHasMask(false);
    try {
      const bitmap = await createImageBitmap(picked);
      setDims({ width: bitmap.width, height: bitmap.height });
      bitmap.close?.();
    } catch {
      setDims(null);
    }
  };

  // Size the brush canvas to the photo (capped, the mask is scaled
  // back up for the AI). Runs whenever a new base photo arrives.
  useEffect(() => {
    const canvas = maskRef.current;
    if (!canvas || !dims || resultUrl) return;
    const scale = Math.min(1, 2048 / Math.max(dims.width, dims.height));
    canvas.width = Math.max(2, Math.round(dims.width * scale));
    canvas.height = Math.max(2, Math.round(dims.height * scale));
    canvas.getContext("2d").clearRect(0, 0, canvas.width, canvas.height);
    setHasMask(false);
  }, [dims, baseUrl, resultUrl]);

  const pointFor = (event) => {
    const canvas = maskRef.current;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * canvas.width,
      y: ((event.clientY - rect.top) / rect.height) * canvas.height,
      scale: canvas.width / rect.width,
    };
  };

  const strokeTo = (point) => {
    const canvas = maskRef.current;
    const ctx = canvas.getContext("2d");
    const last = lastPointRef.current || point;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.lineWidth = brush * point.scale;
    if (mode === "erase") {
      ctx.globalCompositeOperation = "destination-out";
      ctx.strokeStyle = "rgba(0,0,0,1)";
    } else {
      ctx.globalCompositeOperation = "source-over";
      ctx.strokeStyle = "rgba(239,68,68,0.55)";
    }
    ctx.beginPath();
    ctx.moveTo(last.x, last.y);
    ctx.lineTo(point.x, point.y);
    ctx.stroke();
    // A dot for a single tap.
    ctx.beginPath();
    ctx.arc(point.x, point.y, (brush * point.scale) / 2, 0, Math.PI * 2);
    ctx.fillStyle = ctx.strokeStyle;
    ctx.fill();
    ctx.globalCompositeOperation = "source-over";
    lastPointRef.current = point;
  };

  const onPointerDown = (event) => {
    if (isWorking || resultUrl) return;
    event.preventDefault();
    const canvas = maskRef.current;
    undoStackRef.current.push(canvas.toDataURL());
    if (undoStackRef.current.length > 20) undoStackRef.current.shift();
    drawingRef.current = true;
    lastPointRef.current = null;
    canvas.setPointerCapture?.(event.pointerId);
    strokeTo(pointFor(event));
    if (mode === "paint") setHasMask(true);
  };

  const onPointerMove = (event) => {
    if (!drawingRef.current) return;
    event.preventDefault();
    strokeTo(pointFor(event));
  };

  const endStroke = () => {
    drawingRef.current = false;
    lastPointRef.current = null;
  };

  const undo = () => {
    const canvas = maskRef.current;
    const previous = undoStackRef.current.pop();
    if (!canvas || !previous) return;
    const img = new Image();
    img.onload = () => {
      const ctx = canvas.getContext("2d");
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0);
    };
    img.src = previous;
  };

  const runRemove = async () => {
    if (!file || !hasMask || isWorking) return;
    runSignal.current = { cancelled: false };
    const signal = runSignal.current;
    setIsWorking(true);
    setProgress({ stage: "download", percent: 0 });
    setErrorMessage("");
    try {
      const out = await removeObject(baseUrl, maskRef.current, {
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
        "Done, the painted object is gone. Drag the compare slider to check, or press Remove More to clean another spot."
      );
    } catch (error) {
      console.error(error);
      if (!signal.cancelled) {
        setErrorMessage(
          error?.message === "Paint over the object first."
            ? "Paint over the object you want removed first, then press Remove Object."
            : "Could not remove that object. Check your connection for the first model download, then try again. Painting a little wider around the object helps."
        );
      }
    } finally {
      if (!signal.cancelled) {
        setIsWorking(false);
        setProgress(null);
      }
    }
  };

  const removeMore = () => {
    if (!resultUrl) return;
    if (baseUrl) URL.revokeObjectURL(baseUrl);
    setBaseUrl(resultUrl);
    setResult(null);
    setResultUrl("");
    undoStackRef.current = [];
    setHasMask(false);
    setSuccessMessage("Paint the next object, then press Remove Object again.");
  };

  const cancelRun = () => {
    runSignal.current.cancelled = true;
    setIsWorking(false);
    setProgress(null);
  };

  const handleDownload = () => {
    if (!result) return;
    downloadBlob(result.blob, objectRemovedNameFor(file.name, format));
    setSuccessMessage(
      `Cleaned photo downloaded as ${format.toUpperCase()}, free with no watermark.`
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

  const ratio = dims ? dims.width / dims.height : 4 / 3;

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
            Drop a photo here to erase objects with AI
          </h2>
          <p className="mx-auto mt-2 max-w-lg text-sm leading-relaxed text-ink-muted sm:mt-3 sm:text-base">
            Paint over a person, wire, sign or clutter and AI fills the
            background in, free with no watermark. The AI runs in your
            browser, your photo is never uploaded. First use downloads
            the AI model ({OBJECT_REMOVER_DOWNLOAD}), then it is cached.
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
          title="AI Object Remover"
          subtitle={`${file.name} · ${formatFileSize(file.size)}${dims ? ` · ${dims.width} × ${dims.height} px` : ""}`}
          onClose={reset}
          tourSteps={[
            {
              selector: ".dp-fs-main",
              title: "Quick overview",
              text: "Paint over anything you want gone, a person, wire, sign or clutter. Your photo is never uploaded, the AI model downloads to your browser the first time, then it is cached.",
            },
            {
              selector: "[data-tour='object-brush'], [aria-label='Toggle options panel']",
              title: "Brush size",
              text: "Make the brush bigger for large objects, smaller for wires and text. Paint a little wider than the object itself for the cleanest fill. On a phone, open these options with the sliders button at the top.",
            },
            {
              selector: "[data-tour='object-run'], [aria-label='Toggle options panel']",
              title: "Remove it",
              text: "Press Remove Object and the AI fills the painted area with matching background. Undo or clear if you paint the wrong spot.",
            },
            {
              selector: "[data-tour='object-download'], [aria-label='Toggle options panel']",
              title: "Compare and download",
              text: "Drag the compare slider to check before and after. Remove More cleans another spot on the same photo, then download free with no watermark.",
            },
          ]}
          sidebar={
            <>
              <div className="dp-fs-prop" data-tour="object-brush">
                <span className="dp-fs-prop-label">Brush</span>
                <div className="grid grid-cols-2 gap-1.5">
                  {choiceButton(mode === "paint", () => setMode("paint"), "Paint")}
                  {choiceButton(mode === "erase", () => setMode("erase"), "Erase Paint")}
                </div>
                <label className="mt-2 flex items-center gap-3 text-xs font-semibold text-ink">
                  <Brush className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <input
                    type="range"
                    min={8}
                    max={140}
                    value={brush}
                    onChange={(e) => setBrush(Number(e.target.value))}
                    className="w-full accent-tangerine-dream-500"
                    aria-label="Brush size"
                  />
                  <span className="whitespace-nowrap">{brush}px</span>
                </label>
                <p className="text-xs leading-relaxed text-ink-muted">
                  Paint over the whole object and a little beyond its
                  edges. Backgrounds like sky, grass, walls and roads fill
                  best.
                </p>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={undo}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-line bg-app px-3 py-2.5 text-sm font-semibold text-ink transition-colors hover:bg-card-hover"
                >
                  <Undo2 className="h-4 w-4" aria-hidden="true" />
                  <span>Undo</span>
                </button>
                <button
                  type="button"
                  onClick={clearMask}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-line bg-app px-3 py-2.5 text-sm font-semibold text-ink transition-colors hover:bg-card-hover"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                  <span>Clear</span>
                </button>
              </div>
              <div className="dp-fs-prop">
                <span className="dp-fs-prop-label">Download Format</span>
                <div className="grid grid-cols-2 gap-1.5">
                  {choiceButton(format === "png", () => setFormat("png"), "PNG (best)")}
                  {choiceButton(format === "jpg", () => setFormat("jpg"), "JPG (smaller)")}
                </div>
                <p className="text-xs leading-relaxed text-ink-muted">
                  The cleaned photo keeps the original size. First use
                  downloads the AI model ({OBJECT_REMOVER_DOWNLOAD}) once,
                  then it is cached and your photo is never uploaded.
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
                  ? `Cleaned: ${result.width} × ${result.height} px, ${formatFileSize(result.blob.size)}.`
                  : hasMask
                    ? "Painted area ready. Press Remove Object and AI fills it with matching background."
                    : "Paint over the object you want gone to begin."}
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
                {resultUrl ? (
                  <button
                    type="button"
                    onClick={removeMore}
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-line bg-app px-3.5 py-2.5 text-sm font-semibold text-ink transition-colors hover:bg-card-hover"
                  >
                    <Brush className="h-4 w-4" aria-hidden="true" />
                    <span>Remove More</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    data-tour="object-run"
                    disabled={!hasMask || isWorking}
                    onClick={runRemove}
                    className="dp-btn-action w-full justify-center disabled:opacity-60"
                  >
                    {isWorking ? (
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    ) : (
                      <Eraser className="h-4 w-4" aria-hidden="true" />
                    )}
                    <span>{isWorking ? "Removing…" : "Remove Object"}</span>
                  </button>
                )}
                <button
                  type="button"
                  data-tour="object-download"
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
                    alt="Photo with the painted object removed by AI"
                    className="max-h-[62vh] w-full object-contain"
                    draggable={false}
                  />
                  <div
                    className="absolute inset-0 overflow-hidden"
                    style={{ clipPath: `inset(0 ${100 - compare}% 0 0)` }}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={baseUrl}
                      alt="Original photo before AI object removal"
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
                    After AI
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
                  </label>
                </figcaption>
              </figure>
            ) : (
              <figure
                className="relative mx-auto overflow-hidden rounded-2xl border border-line bg-app shadow-sm"
                style={{
                  aspectRatio: dims ? `${dims.width} / ${dims.height}` : "4 / 3",
                  width: `min(100%, 48rem, calc(62vh * ${ratio}))`,
                }}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={baseUrl}
                  alt="Photo to remove an object from with AI"
                  className="absolute inset-0 h-full w-full object-contain"
                  draggable={false}
                />
                <canvas
                  ref={maskRef}
                  className="absolute inset-0 h-full w-full cursor-crosshair touch-none"
                  onPointerDown={onPointerDown}
                  onPointerMove={onPointerMove}
                  onPointerUp={endStroke}
                  onPointerCancel={endStroke}
                  onPointerLeave={endStroke}
                  aria-label="Paint over the object to remove"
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
              </figure>
            )}
            <p className="mx-auto mt-4 max-w-3xl text-xs leading-relaxed text-ink-muted">
              Paint a little wider than the object, edges included. Sky,
              grass, walls, roads and plain backgrounds fill cleanest.
              Faces, hands, detailed patterns and objects covering most
              of the photo can leave smudges, the AI invents plausible
              background, it cannot know what was really behind.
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
