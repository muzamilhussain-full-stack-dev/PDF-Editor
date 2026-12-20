"use client";

import { useRef, useState } from "react";
import BrandedLoader from "@/components/ui/BrandedLoader";
import {
  Upload,
  ArrowUp,
  ArrowDown,
  Trash2,
  Plus,
  Combine,
  Loader2,
  ShieldCheck,
  FileText,
  CheckCircle2,
  RotateCcw,
} from "lucide-react";
import { downloadPdfBytes, formatFileSize } from "@/lib/pdf-helpers";
import ToolFullscreenPanel from "@/components/tools/ToolFullscreenPanel";

export default function MergePdfTool() {
  const inputRef = useRef(null);
  const [files, setFiles] = useState([]);
  const [isDragging, setIsDragging] = useState(false);
  const [isReading, setIsReading] = useState(false);
  const [isMerging, setIsMerging] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  const addPdfFiles = async (fileList) => {
    const incomingFiles = Array.from(fileList || []);
    if (incomingFiles.length === 0) return;
    setErrorMessage("");
    setSuccessMessage("");
    setIsReading(true);

    try {
      const { PDFDocument } = await import("pdf-lib");
      const loaded = [];

      for (const file of incomingFiles) {
        if (
          file.type !== "application/pdf" &&
          !file.name.toLowerCase().endsWith(".pdf")
        ) {
          setErrorMessage(`Skipped "${file.name}" because it is not a PDF.`);
          continue;
        }
        const buffer = await file.arrayBuffer();
        const bytes = new Uint8Array(buffer);
        const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
        loaded.push({
          id: `${file.name}-${file.size}-${Math.random().toString(36).slice(2, 8)}`,
          name: file.name,
          size: file.size,
          pageCount: doc.getPageCount(),
          bytes,
        });
      }

      if (loaded.length > 0) {
        setFiles((prev) => [...prev, ...loaded]);
      }
    } catch (err) {
      console.error("Failed to read PDF:", err);
      setErrorMessage(
        "One or more PDFs could not be read (it may be password-protected or corrupted)."
      );
    } finally {
      setIsReading(false);
    }
  };

  const moveItem = (index, direction) => {
    setSuccessMessage("");
    setFiles((prev) => {
      const target = index + direction;
      if (target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      const [item] = next.splice(index, 1);
      next.splice(target, 0, item);
      return next;
    });
  };

  const removeItem = (id) => {
    setSuccessMessage("");
    setFiles((prev) => prev.filter((item) => item.id !== id));
  };

  const handleMerge = async () => {
    if (files.length < 2) {
      setErrorMessage("Add at least 2 PDF files to merge.");
      return;
    }

    setErrorMessage("");
    setSuccessMessage("");
    setIsMerging(true);

    try {
      const { PDFDocument } = await import("pdf-lib");
      const mergedPdf = await PDFDocument.create();

      for (const item of files) {
        const srcDoc = await PDFDocument.load(item.bytes, {
          ignoreEncryption: true,
        });
        const copiedPages = await mergedPdf.copyPages(
          srcDoc,
          srcDoc.getPageIndices()
        );
        copiedPages.forEach((page) => mergedPdf.addPage(page));
      }

      const mergedBytes = await mergedPdf.save();
      downloadPdfBytes(mergedBytes, "merged-document.pdf");
      setSuccessMessage(
        `Merged ${files.length} PDFs (${mergedPdf.getPageCount()} pages) — download started.`
      );
    } catch (err) {
      console.error("Merge failed:", err);
      setErrorMessage(
        "Failed to merge one of the PDFs. Ensure none require a user password to open."
      );
    } finally {
      setIsMerging(false);
    }
  };

  const totalPages = files.reduce((sum, item) => sum + item.pageCount, 0);

  return (
    <div className="space-y-6">
      <input
        ref={inputRef}
        type="file"
        multiple
        accept="application/pdf"
        className="sr-only"
        onChange={(e) => {
          const picked = Array.from(e.target.files || []);
          e.target.value = "";
          addPdfFiles(picked);
        }}
      />

      {files.length === 0 ? (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            addPdfFiles(e.dataTransfer.files);
          }}
          className={`dp-dropzone ${
            isDragging
              ? "border-tangerine-dream-400 bg-tangerine-dream-500/10"
              : "dp-dropzone-idle"
          }`}
        >
          <div className="dp-dropzone-icon">
            {isReading ? (
              <BrandedLoader compact />
            ) : (
              <Upload className="h-8 w-8" aria-hidden="true" />
            )}
          </div>
          <h2 className="text-2xl font-extrabold tracking-tight text-ink sm:text-4xl">
            Drop multiple PDF files to combine
          </h2>
          <p className="mx-auto mt-2 max-w-lg text-sm leading-relaxed text-ink-muted sm:mt-3 sm:text-base">
            Select two or more PDFs. Reorder them freely before merging locally
            in your browser.
          </p>
          <div className="mt-6">
            <button
              type="button"
              disabled={isReading}
              onClick={() => inputRef.current?.click()}
              className="dp-btn-primary disabled:opacity-60"
            >
              <Upload className="h-4 w-4" aria-hidden="true" />
              <span>Select PDF Files</span>
            </button>
          </div>
          <div className="mt-5 inline-flex items-center gap-1.5 rounded-full border border-tea-green-500/35 bg-tea-green-500/10 px-3.5 py-1 text-xs font-semibold text-tea-green-700 dark:border-tea-green-400/30 dark:bg-tea-green-400/10 dark:text-tea-green-300">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            <span>100% Local Browser Processing</span>
          </div>
        </div>
      ) : (
        <ToolFullscreenPanel title="Merge PDF" onClose={() => { setFiles([]); setErrorMessage(""); setSuccessMessage(""); }} sidebar={(<div className="dp-workspace-head mb-2">
            <div>
              <h2 className="truncate text-lg font-extrabold tracking-tight text-ink sm:text-xl">
                Merge Queue ({files.length}{" "}
                {files.length === 1 ? "file" : "files"} &bull; {totalPages}{" "}
                {totalPages === 1 ? "page" : "pages"})
              </h2>
              <p className="text-xs text-ink-muted">
                {files.length < 2
                  ? "Add at least 1 more PDF (or drop files here) to enable merging."
                  : "Use the arrows to set the order of your combined PDF, or drop more files here."}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setFiles([]);
                  setErrorMessage("");
                  setSuccessMessage("");
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-app px-3.5 py-2 text-xs font-semibold text-ink-muted transition-colors hover:bg-card-hover hover:text-ink"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Clear</span>
              </button>
              <button
                type="button"
                disabled={isReading}
                onClick={() => inputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-app px-4 py-2 text-xs font-semibold text-ink transition-colors hover:bg-card-hover"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Add More PDFs</span>
              </button>
              <button
                type="button"
                disabled={isMerging || files.length < 2}
                onClick={handleMerge}
                className="dp-btn-action disabled:cursor-not-allowed disabled:opacity-50"
              >
                {isMerging ? (
                  <Loader2
                    className="h-3.5 w-3.5 animate-spin"
                    aria-hidden="true"
                  />
                ) : (
                  <Combine className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>{isMerging ? "Merging..." : "Merge PDFs"}</span>
              </button>
            </div>
          </div>)}>
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            addPdfFiles(e.dataTransfer.files);
          }}
          className={`dp-workspace space-y-4 ${
            isDragging
              ? "dp-workspace-dragging"
              : ""
          }`}
        >
          

          <ul className="space-y-3">
            {files.map((item, idx) => (
              <li
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-app px-4 py-3"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-pearl-aqua-500/15 text-pearl-aqua-600 dark:text-pearl-aqua-400">
                    <FileText className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-ink">
                      {idx + 1}. {item.name}
                    </p>
                    <p className="text-xs text-ink-muted">
                      {item.pageCount}{" "}
                      {item.pageCount === 1 ? "page" : "pages"} &bull;{" "}
                      {formatFileSize(item.size)}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => moveItem(idx, -1)}
                    aria-label={`Move ${item.name} up`}
                    className="rounded-lg border border-line bg-card p-2 text-ink-muted transition-colors hover:bg-card-hover hover:text-ink disabled:opacity-40"
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === files.length - 1}
                    onClick={() => moveItem(idx, 1)}
                    aria-label={`Move ${item.name} down`}
                    className="rounded-lg border border-line bg-card p-2 text-ink-muted transition-colors hover:bg-card-hover hover:text-ink disabled:opacity-40"
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => removeItem(item.id)}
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

      {successMessage && (
        <p className="flex items-center gap-2 rounded-xl border border-tea-green-500/40 bg-tea-green-500/10 px-4 py-2.5 text-xs font-medium text-tea-green-700 dark:text-tea-green-300">
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{successMessage}</span>
        </p>
      )}

      {errorMessage && (
        <p className="rounded-xl border border-tangerine-dream-500/40 bg-tangerine-dream-500/10 px-4 py-2.5 text-xs font-medium text-tangerine-dream-500">
          {errorMessage}
        </p>
      )}
        </ToolFullscreenPanel>
      )}

      {successMessage && (
        <p className="flex items-center gap-2 rounded-xl border border-tea-green-500/40 bg-tea-green-500/10 px-4 py-2.5 text-xs font-medium text-tea-green-700 dark:text-tea-green-300">
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{successMessage}</span>
        </p>
      )}

      {errorMessage && (
        <p className="rounded-xl border border-tangerine-dream-500/40 bg-tangerine-dream-500/10 px-4 py-2.5 text-xs font-medium text-tangerine-dream-500">
          {errorMessage}
        </p>
      )}
    </div>
  );
}
