"use client";

import { useEffect, useRef, useState } from "react";
import {
  Upload,
  ScanText,
  Download,
  Loader2,
  ShieldCheck,
  Copy,
  CheckCircle2,
  FileText,
} from "lucide-react";
import { formatFileSize, renderPdfPageCanvases } from "@/lib/pdf-helpers";
import { downloadBlob } from "@/lib/zip-store";
import { OCR_LANGUAGES, ocrPages } from "@/lib/ocr-pdf";
import ToolFullscreenPanel from "@/components/tools/ToolFullscreenPanel";
import StatusToast from "@/components/ui/StatusToast";

export default function OcrPdfTool() {
  const inputRef = useRef(null);
  const [file, setFile] = useState(null);
  const [pages, setPages] = useState([]);
  const [language, setLanguage] = useState("eng");
  const [isDragging, setIsDragging] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isRunning, setIsRunning] = useState(false);
  const [progress, setProgress] = useState(null);
  const [result, setResult] = useState(null);
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  const urlsRef = useRef([]);
  useEffect(
    () => () => urlsRef.current.forEach((u) => URL.revokeObjectURL(u)),
    []
  );

  const reset = () => {
    urlsRef.current.forEach((u) => URL.revokeObjectURL(u));
    urlsRef.current = [];
    setFile(null);
    setPages([]);
    setResult(null);
    setProgress(null);
  };

  const loadFile = async (picked) => {
    if (!picked) return;
    if (!/\.pdf$/i.test(picked.name) && picked.type !== "application/pdf") {
      setErrorMessage("That file is not a PDF. Choose a scanned PDF to run OCR on.");
      return;
    }
    setIsLoading(true);
    setErrorMessage("");
    setResult(null);
    try {
      const buffer = await picked.arrayBuffer();
      // ~200 DPI render: sharp enough for OCR, still fast on phones.
      const rendered = await renderPdfPageCanvases(buffer, 2.2);
      if (rendered.length === 0) throw new Error("no pages");
      urlsRef.current.forEach((u) => URL.revokeObjectURL(u));
      urlsRef.current = [];
      const withPreviews = rendered.map((page) => {
        const previewUrl = page.canvas.toDataURL("image/jpeg", 0.7);
        return { ...page, previewUrl };
      });
      setFile(picked);
      setPages(withPreviews);
    } catch {
      setErrorMessage(
        "Could not open this PDF. If it is password-protected, remove the password first with Unlock PDF, then run OCR."
      );
    } finally {
      setIsLoading(false);
    }
  };

  const runOcr = async () => {
    if (pages.length === 0 || isRunning) return;
    setIsRunning(true);
    setErrorMessage("");
    setSuccessMessage("");
    setProgress({ page: 0, total: pages.length, status: "loading" });
    try {
      const ocrResult = await ocrPages(pages, language, (p) => {
        setProgress((prev) => ({ ...prev, ...p, total: pages.length }));
      });
      if (!ocrResult.text.trim()) {
        setErrorMessage(
          "No readable text was found. Try a clearer scan, the right language, or a higher-quality original."
        );
      } else {
        setResult(ocrResult);
        setSuccessMessage(
          `OCR finished, text recognised with about ${ocrResult.confidence}% confidence. Copy it, or download the searchable PDF.`
        );
      }
    } catch (error) {
      console.error(error);
      setErrorMessage(
        "OCR could not run. The first run downloads the OCR engine, so check your connection and try again."
      );
    } finally {
      setIsRunning(false);
      setProgress(null);
    }
  };

  const baseName = (file?.name || "document").replace(/\.pdf$/i, "");
  const wordCount = result ? result.text.split(/\s+/).filter(Boolean).length : 0;

  return (
    <div className="space-y-6">
      <input
        ref={inputRef}
        type="file"
        accept=".pdf,application/pdf"
        className="sr-only"
        onChange={(e) => {
          const picked = e.target.files?.[0];
          e.target.value = "";
          loadFile(picked);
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
            loadFile(e.dataTransfer.files?.[0]);
          }}
          className={`dp-dropzone ${
            isDragging
              ? "border-tangerine-dream-400 bg-tangerine-dream-500/10"
              : "dp-dropzone-idle"
          }`}
        >
          <div className="dp-dropzone-icon">
            <ScanText className="h-8 w-8" aria-hidden="true" />
          </div>
          <h2 className="text-2xl font-extrabold tracking-tight text-ink sm:text-4xl">
            Drop a scanned PDF here
          </h2>
          <p className="mx-auto mt-2 max-w-lg text-sm leading-relaxed text-ink-muted sm:mt-3 sm:text-base">
            Turn scanned pages and photos of documents into searchable,
            copyable text, English, Urdu, Hindi and Arabic. OCR runs in
            your browser; the PDF is never uploaded.
          </p>
          <div className="mt-6">
            <button
              type="button"
              disabled={isLoading}
              onClick={() => inputRef.current?.click()}
              className="dp-btn-primary disabled:opacity-60"
            >
              {isLoading ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Upload className="h-4 w-4" aria-hidden="true" />
              )}
              <span>{isLoading ? "Opening PDF…" : "Select Scanned PDF"}</span>
            </button>
          </div>
          <div className="mt-5 inline-flex items-center gap-1.5 rounded-full border border-tea-green-500/35 bg-tea-green-500/10 px-3.5 py-1 text-xs font-semibold text-tea-green-700 dark:border-tea-green-400/30 dark:bg-tea-green-400/10 dark:text-tea-green-300">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            <span>100% Local Browser Processing</span>
          </div>
        </div>
      ) : (
        <ToolFullscreenPanel
          title="OCR PDF"
          subtitle={`${file.name} · ${pages.length} page${pages.length === 1 ? "" : "s"} · ${formatFileSize(file.size)}`}
          onClose={reset}
          sidebar={
            <>
              <div className="dp-fs-prop">
                <label htmlFor="ocr-language" className="dp-fs-prop-label">
                  Document Language
                </label>
                <select
                  id="ocr-language"
                  value={language}
                  onChange={(e) => setLanguage(e.target.value)}
                  className="w-full rounded-xl border border-line bg-app px-3 py-2.5 text-sm font-semibold text-ink"
                >
                  {OCR_LANGUAGES.map((lang) => (
                    <option key={lang.value} value={lang.value}>
                      {lang.label}
                    </option>
                  ))}
                </select>
                <p className="mt-1 text-xs leading-relaxed text-ink-muted">
                  Pick the language printed in the scan. Mixed English/Urdu
                  documents work best with English + Urdu.
                </p>
              </div>
              <p className="text-xs leading-relaxed text-ink-muted">
                First run downloads the OCR engine once (a few MB), then it
                works offline in this tab. Clear, straight scans read best;
                handwriting and blurry photos will have mistakes, always
                proofread names and numbers.
              </p>
              {progress ? (
                <p className="text-xs font-semibold text-ink">
                  {progress.page > 0
                    ? `Reading page ${progress.page} of ${progress.total}…`
                    : "Loading OCR engine…"}
                </p>
              ) : null}
              {result ? (
                <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-tea-green-700 dark:text-tea-green-300">
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                  {wordCount} words · ~{result.confidence}% confidence
                </p>
              ) : null}
              <div className="mt-auto flex flex-col gap-2">
                {result ? (
                  <>
                    <button
                      type="button"
                      onClick={async () => {
                        await navigator.clipboard.writeText(result.text);
                        setSuccessMessage("Recognised text copied.");
                      }}
                      className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-line bg-app px-3.5 py-2.5 text-sm font-semibold text-ink transition-colors hover:bg-card-hover"
                    >
                      <Copy className="h-4 w-4" aria-hidden="true" />
                      <span>Copy Text</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        downloadBlob(
                          new Blob([result.text], { type: "text/plain" }),
                          `${baseName}-ocr.txt`
                        )
                      }
                      className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-line bg-app px-3.5 py-2.5 text-sm font-semibold text-ink transition-colors hover:bg-card-hover"
                    >
                      <FileText className="h-4 w-4" aria-hidden="true" />
                      <span>Download Text (.txt)</span>
                    </button>
                    {result.searchablePdfBytes ? (
                      <button
                        type="button"
                        onClick={() =>
                          downloadBlob(
                            new Blob([result.searchablePdfBytes], {
                              type: "application/pdf",
                            }),
                            `${baseName}-searchable.pdf`
                          )
                        }
                        className="dp-btn-action w-full justify-center"
                      >
                        <Download className="h-4 w-4" aria-hidden="true" />
                        <span>Download Searchable PDF</span>
                      </button>
                    ) : null}
                  </>
                ) : null}
                <button
                  type="button"
                  disabled={isRunning}
                  onClick={runOcr}
                  className={`${result ? "inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-line bg-app px-3.5 py-2.5 text-sm font-semibold text-ink transition-colors hover:bg-card-hover" : "dp-btn-action w-full justify-center"} disabled:opacity-60`}
                >
                  {isRunning ? (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <ScanText className="h-4 w-4" aria-hidden="true" />
                  )}
                  <span>
                    {isRunning
                      ? "Reading text…"
                      : result
                        ? "Run OCR Again"
                        : `Run OCR on ${pages.length} Page${pages.length === 1 ? "" : "s"}`}
                  </span>
                </button>
              </div>
            </>
          }
        >
          <div className="dp-workspace">
            {result ? (
              <div className="mx-auto max-w-3xl rounded-2xl border border-line bg-app p-5 shadow-sm">
                <p className="mb-3 text-xs font-bold uppercase tracking-wider text-ink-muted">
                  Recognised text, select and copy
                </p>
                <pre className="whitespace-pre-wrap break-words font-sans text-sm leading-relaxed text-ink [user-select:text]">
                  {result.text}
                </pre>
              </div>
            ) : (
              <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
                {pages.map((page, index) => (
                  <li
                    key={index}
                    className="overflow-hidden rounded-2xl border border-line bg-app shadow-sm"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={page.previewUrl}
                      alt={`Scanned page ${index + 1} of ${file.name}`}
                      className="aspect-[3/4] w-full bg-white object-contain"
                    />
                    <p className="px-3 py-2 text-center text-xs font-semibold text-ink">
                      Page {index + 1}
                      {progress?.page === index + 1 ? " · reading…" : ""}
                    </p>
                  </li>
                ))}
              </ul>
            )}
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
