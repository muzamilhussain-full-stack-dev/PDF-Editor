"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import BrandedLoader from "@/components/ui/BrandedLoader";
import {
  Upload,
  Download,
  Loader2,
  ShieldCheck,
  FileText,
  RotateCcw,
  Minimize2,
} from "lucide-react";
import { formatFileSize, downloadPdfBytes } from "@/lib/pdf-helpers";
import ToolFullscreenPanel from "@/components/tools/ToolFullscreenPanel";
import PdfFirstPagePreview from "@/components/tools/PdfFirstPagePreview";

const MODE_OPTIONS = [
  {
    id: "balanced",
    label: "Balanced (recommended)",
    detail:
      "Re-encodes pages as optimised images. Best for scanned and photo-heavy PDFs that are too large to email or upload.",
    scale: 1.5,
    quality: 0.68,
  },
  {
    id: "strong",
    label: "Strong — smallest file",
    detail:
      "Lower resolution for strict upload limits. Text stays readable on screen but is softer when printed or zoomed.",
    scale: 1.1,
    quality: 0.5,
  },
  {
    id: "keep-text",
    label: "Keep selectable text",
    detail:
      "Rebuilds the PDF structure and strips metadata without touching page content. Text stays selectable, but saving is usually small — pick Balanced for a much smaller file.",
    scale: null,
    quality: null,
  },
];

export default function CompressPdfTool() {
  const inputRef = useRef(null);
  const [file, setFile] = useState(null);
  const [mode, setMode] = useState("balanced");
  const [result, setResult] = useState(null); // { bytes, pageCount }
  const [estimates, setEstimates] = useState(null); // modeId -> { bytes, pageCount }
  const [isDragging, setIsDragging] = useState(false);
  const [isCompressing, setIsCompressing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [errorMessage, setErrorMessage] = useState("");
  const [resultNote, setResultNote] = useState("");

  const compressFile = useCallback(async (pdfFile, modeId) => {
    const option =
      MODE_OPTIONS.find((item) => item.id === modeId) || MODE_OPTIONS[0];
    setErrorMessage("");
    setResult(null);
    setResultNote("");
    setIsCompressing(true);
    setProgress(0);

    try {
      const sourceBytes = new Uint8Array(await pdfFile.arrayBuffer());
      const { PDFDocument } = await import("pdf-lib");

      const keepTextBytes = async () => {
        const pdfDoc = await PDFDocument.load(sourceBytes, {
          ignoreEncryption: false,
        });
        const pageCount = pdfDoc.getPageCount();
        pdfDoc.setTitle("");
        pdfDoc.setAuthor("");
        pdfDoc.setSubject("");
        pdfDoc.setKeywords([]);
        pdfDoc.setProducer("DocuPulce");
        pdfDoc.setCreator("DocuPulce");
        const bytes = await pdfDoc.save({ useObjectStreams: true });
        setProgress(100);
        return { bytes, pageCount };
      };

      const rasterBytes = async (opt) => {
        const pdfjs = await import("pdfjs-dist");
        pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
        const pdf = await pdfjs.getDocument({ data: sourceBytes.slice(0) })
          .promise;
        const pageCount = pdf.numPages;
        const outDoc = await PDFDocument.create();
        for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
          const page = await pdf.getPage(pageNumber);
          const baseViewport = page.getViewport({ scale: 1 });
          const viewport = page.getViewport({ scale: opt.scale });
          const canvas = document.createElement("canvas");
          canvas.width = Math.floor(viewport.width);
          canvas.height = Math.floor(viewport.height);
          const ctx = canvas.getContext("2d");
          ctx.fillStyle = "#ffffff";
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          await page.render({ canvasContext: ctx, viewport }).promise;
          const blob = await new Promise((resolve) =>
            canvas.toBlob(resolve, "image/jpeg", opt.quality)
          );
          if (!blob) throw new Error("A page could not be compressed.");
          const jpg = await outDoc.embedJpg(
            new Uint8Array(await blob.arrayBuffer())
          );
          const outPage = outDoc.addPage([
            baseViewport.width,
            baseViewport.height,
          ]);
          outPage.drawImage(jpg, {
            x: 0,
            y: 0,
            width: baseViewport.width,
            height: baseViewport.height,
          });
          setProgress(Math.round((pageNumber / pdf.numPages) * 100));
        }
        outDoc.setProducer("DocuPulce");
        outDoc.setCreator("DocuPulce");
        const bytes = await outDoc.save({ useObjectStreams: true });
        pdf.destroy?.();
        return { bytes, pageCount };
      };

      const saving = (bytes) => 1 - bytes.length / pdfFile.size;
      const clamp = (r) =>
        r.bytes.length >= pdfFile.size
          ? { bytes: sourceBytes, pageCount: r.pageCount }
          : r;

      // Honest upfront sizes: actually prepare every level once, so the
      // sidebar can tell the user exactly how small each level gets —
      // and switching levels afterwards is instant.
      const keepText = clamp(await keepTextBytes());
      const balanced = clamp(await rasterBytes(MODE_OPTIONS[0]));
      setProgress(0);
      const strong = clamp(
        await rasterBytes(MODE_OPTIONS.find((i) => i.id === "strong"))
      );
      const all = { balanced, strong, "keep-text": keepText };
      setEstimates(all);

      let chosenId = option.id;
      let note = "";
      if (chosenId === "balanced" && saving(balanced.bytes) < 0.05 && strong.bytes.length < balanced.bytes.length) {
        chosenId = "strong";
        setMode("strong");
        note =
          "Balanced barely shrank this file, so we automatically picked Strong to get you a smaller result.";
      }
      if (chosenId === "keep-text" && saving(keepText.bytes) < 0.05) {
        note =
          "Keep-text mode barely shrinks this file. For a much smaller file, use Balanced below — pages become images, so text will not be selectable.";
      }
      const bestBytes = Math.min(...Object.values(all).map((r) => r.bytes.length));
      if (bestBytes >= pdfFile.size) {
        note =
          "This PDF is already at its minimum size — no level could make it smaller. Your download is the original file, unchanged.";
      }
      setResult(all[chosenId]);
      setResultNote(note);
    } catch (error) {
      console.error(error);
      setErrorMessage(
        "That file could not be compressed. Please choose a valid, unprotected PDF."
      );
    } finally {
      setIsCompressing(false);
    }
  }, []);

  const handleFiles = (fileList) => {
    const picked = Array.from(fileList || []).find(
      (item) =>
        item.type === "application/pdf" ||
        item.name.toLowerCase().endsWith(".pdf")
    );
    if (!picked) {
      setErrorMessage("Please choose a PDF file to compress.");
      return;
    }
    setFile(picked);
    compressFile(picked, mode);
  };

  const handleModeChange = (nextMode) => {
    setMode(nextMode);
    if (estimates && estimates[nextMode]) {
      setResult(estimates[nextMode]);
      setResultNote(
        nextMode === "keep-text" &&
          file &&
          1 - estimates[nextMode].bytes.length / file.size < 0.05
          ? "Keep-text mode barely shrinks this file. For a much smaller file, use Balanced below — pages become images, so text will not be selectable."
          : ""
      );
    } else if (file) {
      compressFile(file, nextMode);
    }
  };

  const reset = () => {
    setFile(null);
    setResult(null);
    setEstimates(null);
    setResultNote("");
    setErrorMessage("");
    setProgress(0);
  };

  useEffect(() => () => setResult(null), []);

  const baseName = file
    ? file.name.replace(/\.pdf$/i, "").replace(/[^\w-]+/g, "-")
    : "document";

  const savedPercent =
    file && result
      ? Math.round((1 - result.bytes.length / file.size) * 100)
      : null;
  const activeMode = MODE_OPTIONS.find((item) => item.id === mode);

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
            <Minimize2 className="h-10 w-10" aria-hidden="true" />
          </div>
          <h2 className="text-xl font-bold text-ink sm:text-2xl">
            Drop your PDF here to compress it
          </h2>
          <p className="mx-auto mt-2 max-w-lg text-sm leading-relaxed text-ink-muted sm:mt-3 sm:text-base">
            Shrink a PDF that is too large to email or upload — free, with no
            watermark and no sign-up.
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
            <span>Zero uploads — compression happens in your browser</span>
          </p>
        </div>
      ) : (
                <ToolFullscreenPanel title="Compress PDF" subtitle={file.name} onClose={reset} sidebar={(<div className="dp-workspace-head">
            <div className="flex min-w-0 items-center gap-3">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-teal-100 text-teal-700 dark:bg-teal-500/15 dark:text-teal-300">
                <FileText className="h-5 w-5" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <h2 className="truncate text-base font-bold text-ink">
                  {file.name}
                </h2>
                <p className="text-xs text-ink-muted">
                  Original: {formatFileSize(file.size)}
                  {result
                    ? ` • ${result.pageCount} ${result.pageCount === 1 ? "page" : "pages"}`
                    : ""}
                </p>
              </div>
            </div>

          {estimates && !isCompressing ? (
            <p className="rounded-xl border border-teal-500/40 bg-teal-500/10 px-4 py-3 text-sm font-semibold text-ink">
              Your PDF is {formatFileSize(file.size)} — we can reduce it to{" "}
              {formatFileSize(
                Math.min(
                  ...Object.values(estimates).map((r) => r.bytes.length)
                )
              )}{" "}
              minimum. Pick a level below.
            </p>
          ) : isCompressing ? (
            <p className="rounded-xl border border-line bg-app px-4 py-3 text-sm font-semibold text-ink">
              Your PDF is {formatFileSize(file.size)} — checking how small
              each level can make it…
            </p>
          ) : null}
          <fieldset>
            <legend className="text-sm font-bold text-ink">
              Compression level
            </legend>
            <div className="mt-3 flex flex-col gap-2">
              {MODE_OPTIONS.map((option) => (
                <label
                  key={option.id}
                  className={`cursor-pointer rounded-xl border p-4 transition-colors ${
                    mode === option.id
                      ? "border-teal-500 bg-teal-500/10"
                      : "border-line bg-app hover:bg-card-hover"
                  }`}
                >
                  <span className="flex items-center gap-2 text-sm font-bold text-ink">
                    <input
                      type="radio"
                      name="compress-mode"
                      value={option.id}
                      checked={mode === option.id}
                      disabled={isCompressing}
                      onChange={() => handleModeChange(option.id)}
                      className="h-4 w-4 accent-teal-600"
                    />
                    {option.label}
                  </span>
                  <span className="mt-2 block text-xs leading-relaxed text-ink-muted">
                    {option.detail}
                  </span>
                  {estimates && estimates[option.id] ? (
                    <span className="mt-2 block text-xs font-bold text-teal-700 dark:text-teal-300">
                      → {formatFileSize(estimates[option.id].bytes.length)}
                      {file &&
                      Math.round(
                        (1 - estimates[option.id].bytes.length / file.size) * 100
                      ) > 0
                        ? ` (${Math.round((1 - estimates[option.id].bytes.length / file.size) * 100)}% smaller)`
                        : " (no smaller)"}
                    </span>
                  ) : null}
                </label>
              ))}
            </div>
            {activeMode && activeMode.id !== "keep-text" ? (
              <p className="mt-3 text-xs leading-relaxed text-ink-muted">
                Note: Balanced and Strong rebuild each page as an image, so
                text in the compressed file will not be selectable or
                searchable. Choose “Keep selectable text” if that matters.
              </p>
            ) : null}
          </fieldset>
            {result && !isCompressing ? (
              <div className="rounded-xl border border-tea-green-500/40 bg-tea-green-500/10 px-4 py-3">
                <p className="text-sm font-bold text-tea-green-700 dark:text-tea-green-300">
                  {savedPercent > 0
                    ? `Compressed ${formatFileSize(file.size)} → ${formatFileSize(result.bytes.length)} (${savedPercent}% smaller)`
                    : `Ready: ${formatFileSize(result.bytes.length)}`}
                </p>
                {resultNote ? (
                  <p className="mt-1 text-xs leading-relaxed text-ink-muted">
                    {resultNote}
                  </p>
                ) : null}
                {mode === "keep-text" && savedPercent < 5 ? (
                  <button
                    type="button"
                    onClick={() => handleModeChange("balanced")}
                    className="dp-btn-action mt-3 w-full justify-center"
                  >
                    <Minimize2 className="h-4 w-4" aria-hidden="true" />
                    <span>Compress more (Balanced)</span>
                  </button>
                ) : null}
              </div>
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
                disabled={isCompressing || !result}
                onClick={() =>
                  result &&
                  downloadPdfBytes(result.bytes, `${baseName}-compressed.pdf`)
                }
                className="dp-btn-action disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                <span>Download compressed PDF</span>
              </button>
            </div>
          </div>)}>
<div className="dp-workspace space-y-6">
          <PdfFirstPagePreview file={file} />
          



          {isCompressing ? (
            <div className="py-10 text-center">
              <BrandedLoader hideLabel />
              <p className="mt-4 text-sm font-medium text-ink">
                Checking how small we can make it… {progress}%
              </p>
              <div className="mx-auto mt-3 h-2 w-full max-w-md overflow-hidden rounded-full bg-app">
                <div
                  className="h-full rounded-full bg-pearl-aqua-500 transition-all"
                  style={{ width: `${progress}%` }}
                />
              </div>
            </div>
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
