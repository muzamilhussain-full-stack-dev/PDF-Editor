"use client";

import { useEffect, useRef, useState } from "react";
import {
  Upload,
  Camera,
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
import { isHeicFile, convertHeicToJpeg, jpgNameFor } from "@/lib/heic-to-jpg";
import ToolFullscreenPanel from "@/components/tools/ToolFullscreenPanel";
import StatusToast from "@/components/ui/StatusToast";

export default function HeicToJpgTool() {
  const inputRef = useRef(null);
  const [items, setItems] = useState([]);
  const [quality, setQuality] = useState(92);
  const [isDragging, setIsDragging] = useState(false);
  const [isConverting, setIsConverting] = useState(false);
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
      });
    },
    []
  );

  const addFiles = (fileList) => {
    if (!fileList || fileList.length === 0) return;
    setErrorMessage("");
    const accepted = [];
    const skipped = [];
    for (const file of Array.from(fileList)) {
      if (!isHeicFile(file)) {
        skipped.push(file.name);
        continue;
      }
      accepted.push({
        id: `${file.name}-${file.size}-${Math.random().toString(36).slice(2, 8)}`,
        file,
        name: file.name,
        size: file.size,
        status: "waiting",
        result: null,
        previewUrl: null,
        error: "",
      });
    }
    if (skipped.length > 0) {
      setErrorMessage(
        `Skipped ${skipped.length} file${skipped.length === 1 ? "" : "s"} that ${
          skipped.length === 1 ? "is" : "are"
        } not HEIC/HEIF (${skipped.slice(0, 3).join(", ")}${
          skipped.length > 3 ? "…" : ""
        }). This tool converts iPhone HEIC photos to JPG.`
      );
    }
    if (accepted.length > 0) setItems((prev) => [...prev, ...accepted]);
  };

  const removeItem = (id) => {
    setItems((prev) => {
      const target = prev.find((item) => item.id === id);
      if (target?.previewUrl) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((item) => item.id !== id);
    });
  };

  const reset = () => {
    itemsRef.current.forEach((item) => {
      if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
    });
    setItems([]);
    setProgress(null);
    setErrorMessage("");
    setSuccessMessage("");
  };

  const convertAll = async () => {
    const pending = items.filter((item) => item.status !== "done");
    if (pending.length === 0 || isConverting) return;
    setIsConverting(true);
    setErrorMessage("");
    setSuccessMessage("");
    let done = 0;
    let failed = 0;
    for (const item of pending) {
      setProgress({ current: done + failed + 1, total: pending.length });
      setItems((prev) =>
        prev.map((entry) =>
          entry.id === item.id ? { ...entry, status: "converting" } : entry
        )
      );
      try {
        const result = await convertHeicToJpeg(item.file, quality / 100);
        const previewUrl = URL.createObjectURL(result.blob);
        done += 1;
        setItems((prev) =>
          prev.map((entry) =>
            entry.id === item.id
              ? { ...entry, status: "done", result, previewUrl, error: "" }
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
                  error: "Could not convert this photo.",
                }
              : entry
          )
        );
      }
    }
    setProgress(null);
    setIsConverting(false);
    if (done > 0) {
      setSuccessMessage(
        `Converted ${done} photo${done === 1 ? "" : "s"} to JPG${
          failed ? ` — ${failed} could not be converted` : ""
        }. Download them one by one or all together as a ZIP.`
      );
    } else if (failed > 0) {
      setErrorMessage(
        "None of the photos could be converted. They may be damaged or use a HEIF variant this tool does not support."
      );
    }
  };

  const downloadZip = async () => {
    const done = items.filter((item) => item.status === "done" && item.result);
    if (done.length === 0) return;
    const usedNames = new Map();
    const files = [];
    for (const item of done) {
      let name = jpgNameFor(item.name);
      const seen = usedNames.get(name) || 0;
      usedNames.set(name, seen + 1);
      if (seen > 0) name = name.replace(/\.jpg$/i, `-${seen + 1}.jpg`);
      files.push({
        name,
        data: new Uint8Array(await item.result.blob.arrayBuffer()),
      });
    }
    downloadBlob(createZipBlob(files), "heic-to-jpg.zip");
  };

  const doneCount = items.filter((item) => item.status === "done").length;
  const totalSize = items.reduce((sum, item) => sum + item.size, 0);

  return (
    <div className="space-y-6">
      <input
        ref={inputRef}
        type="file"
        multiple
        accept=".heic,.heif,image/heic,image/heif"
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
            <Camera className="h-8 w-8" aria-hidden="true" />
          </div>
          <h2 className="text-2xl font-extrabold tracking-tight text-ink sm:text-4xl">
            Drop iPhone HEIC photos here
          </h2>
          <p className="mx-auto mt-2 max-w-lg text-sm leading-relaxed text-ink-muted sm:mt-3 sm:text-base">
            Convert HEIC and HEIF photos to JPG that opens everywhere —
            Windows, websites and older apps. Add as many photos as you
            like; conversion happens in your browser, nothing is uploaded.
          </p>
          <div className="mt-6">
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              className="dp-btn-primary"
            >
              <Upload className="h-4 w-4" aria-hidden="true" />
              <span>Select HEIC Photos</span>
            </button>
          </div>
          <div className="mt-5 inline-flex items-center gap-1.5 rounded-full border border-tea-green-500/35 bg-tea-green-500/10 px-3.5 py-1 text-xs font-semibold text-tea-green-700 dark:border-tea-green-400/30 dark:bg-tea-green-400/10 dark:text-tea-green-300">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            <span>100% Local Browser Processing</span>
          </div>
        </div>
      ) : (
        <ToolFullscreenPanel
          title="HEIC to JPG"
          subtitle={`${items.length} photo${items.length === 1 ? "" : "s"} · ${formatFileSize(totalSize)}`}
          onClose={reset}
          sidebar={
            <>
              <div className="dp-fs-prop">
                <label htmlFor="heic-quality" className="dp-fs-prop-label">
                  JPG Quality · {quality}%
                </label>
                <input
                  id="heic-quality"
                  type="range"
                  min={50}
                  max={100}
                  step={1}
                  value={quality}
                  onChange={(e) => setQuality(Number(e.target.value))}
                  className="w-full accent-tangerine-dream-500"
                />
                <p className="mt-1 text-xs leading-relaxed text-ink-muted">
                  92% keeps full photo quality at a sensible size. Lower it
                  for smaller files to email or upload.
                </p>
              </div>
              <button
                type="button"
                onClick={() => inputRef.current?.click()}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-line bg-app px-3.5 py-2.5 text-sm font-semibold text-ink transition-colors hover:bg-card-hover"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>Add Photos</span>
              </button>
              <p className="text-xs leading-relaxed text-ink-muted">
                {doneCount > 0
                  ? `${doneCount} of ${items.length} converted. Download each JPG from its card, or grab them all as one ZIP.`
                  : "Photos stay on your device — the converter runs in your browser. A large batch can take a little while."}
              </p>
              {progress ? (
                <p className="text-xs font-semibold text-ink">
                  Converting photo {progress.current} of {progress.total}…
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
                  disabled={isConverting || doneCount === items.length}
                  onClick={convertAll}
                  className="dp-btn-action w-full justify-center disabled:opacity-60"
                >
                  {isConverting ? (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <Camera className="h-4 w-4" aria-hidden="true" />
                  )}
                  <span>
                    {isConverting
                      ? "Converting…"
                      : doneCount === items.length
                        ? "All Converted"
                        : `Convert ${items.length - doneCount} Photo${
                            items.length - doneCount === 1 ? "" : "s"
                          } to JPG`}
                  </span>
                </button>
              </div>
            </>
          }
        >
          <div className="dp-workspace">
            <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
              {items.map((item) => (
                <li
                  key={item.id}
                  className="group relative overflow-hidden rounded-2xl border border-line bg-app shadow-sm"
                >
                  {item.previewUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={item.previewUrl}
                      alt={`Converted JPG of ${item.name}`}
                      className="aspect-[4/3] w-full bg-pearl-aqua-50 object-cover"
                    />
                  ) : (
                    <div className="flex aspect-[4/3] w-full flex-col items-center justify-center gap-2 bg-pearl-aqua-50 text-ink-muted dark:bg-midnight-violet-900/40">
                      {item.status === "converting" ? (
                        <Loader2 className="h-8 w-8 animate-spin" aria-hidden="true" />
                      ) : item.status === "error" ? (
                        <AlertCircle className="h-8 w-8 text-tangerine-dream-500" aria-hidden="true" />
                      ) : (
                        <Camera className="h-8 w-8" aria-hidden="true" />
                      )}
                      <span className="px-2 text-center text-[11px] font-semibold uppercase tracking-wider">
                        {item.status === "converting"
                          ? "Converting…"
                          : item.status === "error"
                            ? "Failed"
                            : "HEIC photo"}
                      </span>
                    </div>
                  )}
                  {item.status === "done" ? (
                    <span className="absolute left-2 top-2 inline-flex items-center gap-1 rounded-full bg-tea-green-600/90 px-2 py-0.5 text-[11px] font-bold text-white">
                      <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                      JPG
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
                      {item.result
                        ? ` → ${formatFileSize(item.result.blob.size)} · ${item.result.width} × ${item.result.height}`
                        : ""}
                    </p>
                    {item.error ? (
                      <p className="mt-1 text-[11px] font-medium text-tangerine-dream-500">
                        {item.error}
                      </p>
                    ) : null}
                    {item.status === "done" && item.result ? (
                      <button
                        type="button"
                        onClick={() =>
                          downloadBlob(item.result.blob, jpgNameFor(item.name))
                        }
                        className="mt-2 inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-tangerine-dream-500 px-3 py-1.5 text-xs font-bold text-white transition-colors hover:bg-tangerine-dream-600"
                      >
                        <Download className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Download JPG</span>
                      </button>
                    ) : null}
                  </div>
                </li>
              ))}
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
