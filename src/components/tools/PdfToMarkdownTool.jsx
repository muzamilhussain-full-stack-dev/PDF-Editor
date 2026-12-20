"use client";

import { useCallback, useRef, useState } from "react";
import BrandedLoader from "@/components/ui/BrandedLoader";
import {
  Upload,
  Download,
  Loader2,
  ShieldCheck,
  FileText,
  RotateCcw,
  FileCode2,
  Copy,
  Check,
} from "lucide-react";
import { formatFileSize } from "@/lib/pdf-helpers";
import { downloadBlob } from "@/lib/zip-store";
import {
  itemsToLines,
  pagesToBlocks,
  blocksToPlainText,
} from "@/lib/pdf-to-word";
import { blocksToMarkdown, markdownToBlob } from "@/lib/pdf-to-markdown";
import ToolFullscreenPanel from "@/components/tools/ToolFullscreenPanel";
import PdfFirstPagePreview from "@/components/tools/PdfFirstPagePreview";

export default function PdfToMarkdownTool() {
  const inputRef = useRef(null);
  const [file, setFile] = useState(null);
  const [result, setResult] = useState(null); // { blob, markdown, pages, paragraphs, words }
  const [copied, setCopied] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [isConverting, setIsConverting] = useState(false);
  const [progress, setProgress] = useState(0);
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  const convertFile = useCallback(async (pdfFile) => {
    setErrorMessage("");
    setSuccessMessage("");
    setResult(null);
    setIsConverting(true);
    setProgress(0);

    try {
      const pdfjs = await import("pdfjs-dist");
      pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
      const data = new Uint8Array(await pdfFile.arrayBuffer());
      const pdf = await pdfjs.getDocument({ data }).promise;

      const pagesLines = [];
      for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
        const page = await pdf.getPage(pageNumber);
        const textContent = await page.getTextContent();
        // Loading the operator list resolves the page fonts, whose
        // bold/italic flags the text items alone do not carry.
        await page.getOperatorList();
        const fontFlags = {};
        for (const item of textContent.items) {
          if (!item.fontName || fontFlags[item.fontName]) continue;
          try {
            const font = page.commonObjs.get(item.fontName);
            fontFlags[item.fontName] = {
              bold: Boolean(font?.bold || font?.black),
              italic: Boolean(font?.italic),
            };
          } catch {
            fontFlags[item.fontName] = { bold: false, italic: false };
          }
        }
        pagesLines.push(itemsToLines(textContent.items, fontFlags));
        setProgress(Math.round((pageNumber / pdf.numPages) * 100));
      }

      const blocks = pagesToBlocks(pagesLines);
      const plainText = blocksToPlainText(blocks);
      const wordCount = plainText ? plainText.split(/\s+/).length : 0;

      if (wordCount === 0) {
        setSuccessMessage(
          "No selectable text was found in this PDF — it is probably a scanned document or made of images, which needs OCR before it can become Markdown text. You can still save its pages as images with PDF to PNG or PDF to JPG."
        );
        return;
      }

      const markdown = blocksToMarkdown(blocks);
      setResult({
        blob: markdownToBlob(markdown),
        markdown,
        pages: pdf.numPages,
        paragraphs: blocks.filter((block) => block.style !== "PageBreak").length,
        words: wordCount,
      });
      setSuccessMessage(
        `Converted ${pdf.numPages} ${pdf.numPages === 1 ? "page" : "pages"} to Markdown. Headings, bold text and lists are kept; complex tables and multi-column layouts are simplified into reading-order paragraphs. Copy it straight into your notes or an AI chat, or download the .md file.`
      );
    } catch (error) {
      console.error(error);
      setErrorMessage(
        "That file could not be read. Please choose a valid, unprotected PDF."
      );
    } finally {
      setIsConverting(false);
    }
  }, []);

  const handleFiles = (fileList) => {
    const picked = Array.from(fileList || []).find(
      (item) =>
        item.type === "application/pdf" ||
        item.name.toLowerCase().endsWith(".pdf")
    );
    if (!picked) {
      setErrorMessage("Please choose a PDF file to convert to Markdown.");
      return;
    }
    setFile(picked);
    convertFile(picked);
  };

  const baseName = file
    ? file.name.replace(/\.pdf$/i, "").replace(/[^\w-]+/g, "-")
    : "document";

  const reset = () => {
    setFile(null);
    setResult(null);
    setErrorMessage("");
    setSuccessMessage("");
    setProgress(0);
  };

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
            <FileCode2 className="h-10 w-10" aria-hidden="true" />
          </div>
          <h2 className="text-xl font-bold text-ink sm:text-2xl">
            Drop your PDF here to convert it to Markdown
          </h2>
          <p className="mx-auto mt-2 max-w-lg text-sm leading-relaxed text-ink-muted sm:mt-3 sm:text-base">
            Get clean Markdown (.md) with headings, bold text and lists
            kept — ready for notes, GitHub or an AI chat. Converted in
            your browser, with no uploads and no watermark.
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
            <span>Zero uploads — conversion happens in your browser</span>
          </p>
        </div>
      ) : (
                <ToolFullscreenPanel title="PDF to Markdown" subtitle={file.name} onClose={reset} sidebar={(<div className="dp-workspace-head">
            <div className="flex min-w-0 items-center gap-3">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
                <FileText className="h-5 w-5" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <h2 className="truncate text-base font-bold text-ink">
                  {file.name}
                </h2>
                <p className="text-xs text-ink-muted">
                  {formatFileSize(file.size)}
                  {result
                    ? ` • ${result.pages} ${result.pages === 1 ? "page" : "pages"} • ${result.paragraphs} paragraphs • ${result.words} words`
                    : ""}
                </p>
              </div>
            </div>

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
                disabled={isConverting || !result}
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(result.markdown);
                    setCopied(true);
                    setTimeout(() => setCopied(false), 2000);
                  } catch {
                    setErrorMessage("Copy was blocked by the browser — download the .md file instead.");
                  }
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-app px-4 py-2.5 text-sm font-semibold text-ink transition-colors hover:bg-card-hover disabled:cursor-not-allowed disabled:opacity-50"
              >
                {copied ? (
                  <Check className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Copy className="h-4 w-4" aria-hidden="true" />
                )}
                <span>{copied ? "Copied" : "Copy Markdown"}</span>
              </button>
              <button
                type="button"
                disabled={isConverting || !result}
                onClick={() => downloadBlob(result.blob, `${baseName}.md`)}
                className="dp-btn-action disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                <span>Download Markdown (.md)</span>
              </button>
            </div>
          </div>)}>
<div className="dp-workspace space-y-6">
          <PdfFirstPagePreview file={file} />
          

          {isConverting ? (
            <div className="py-10 text-center">
              <BrandedLoader hideLabel />
              <p className="mt-4 text-sm font-medium text-ink">
                Reading text and building your Markdown… {progress}%
              </p>
              <div className="mx-auto mt-3 h-2 w-full max-w-md overflow-hidden rounded-full bg-app">
                <div
                  className="h-full rounded-full bg-pearl-aqua-500 transition-all"
                  style={{ width: `${progress}%` }}
                />
              </div>
            </div>
          ) : result ? (
            <div className="rounded-xl border border-line bg-app p-5">
              <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">
                Markdown preview
              </p>
              <pre className="mt-3 max-h-96 overflow-auto whitespace-pre-wrap break-words font-mono text-sm leading-relaxed text-ink">
                {result.markdown.slice(0, 4000)}
                {result.markdown.length > 4000 ? "\n…" : ""}
              </pre>
            </div>
          ) : null}

          {successMessage && !isConverting ? (
            <p className="rounded-lg border border-tea-green-500/40 bg-tea-green-500/10 px-4 py-3 text-sm font-medium text-tea-green-700 dark:text-tea-green-300">
              {successMessage}
            </p>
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
