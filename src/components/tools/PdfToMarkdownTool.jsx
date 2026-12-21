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

/** Inline **bold**, *italic* and `code` -> React nodes (no raw HTML). */
function renderInline(text, keyPrefix) {
  const parts = text.split(/(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g);
  return parts.map((part, index) => {
    const key = `${keyPrefix}-${index}`;
    if (part.startsWith("**") && part.endsWith("**")) {
      return <strong key={key} className="font-bold text-ink">{part.slice(2, -2)}</strong>;
    }
    if (part.startsWith("*") && part.endsWith("*") && part.length > 2) {
      return <em key={key}>{part.slice(1, -1)}</em>;
    }
    if (part.startsWith("`") && part.endsWith("`")) {
      return (
        <code key={key} className="rounded bg-app px-1 py-0.5 font-mono text-[0.85em] text-ink">
          {part.slice(1, -1)}
        </code>
      );
    }
    return <span key={key}>{part.replace(/\\([`*_[\]\\#>])/g, "$1")}</span>;
  });
}

/** Small, safe Markdown renderer for the preview card. */
function RenderedMarkdown({ markdown }) {
  const blocks = markdown.trim().split(/\n{2,}/);
  return (
    <div className="space-y-4 text-[0.95rem] leading-relaxed text-ink">
      {blocks.map((block, blockIndex) => {
        const lines = block.split("\n").filter((line) => line.trim());
        if (!lines.length) return null;
        if (lines.length === 1 && lines[0].trim() === "---") {
          return (
            <div key={blockIndex} className="flex items-center gap-3 py-1" aria-hidden="true">
              <span className="h-px flex-1 bg-line" />
              <span className="text-[0.65rem] font-bold uppercase tracking-widest text-ink-muted">Page break</span>
              <span className="h-px flex-1 bg-line" />
            </div>
          );
        }
        const heading = lines.length === 1 && lines[0].match(/^(#{1,3})\s+(.*)$/);
        if (heading) {
          const level = heading[1].length;
          const text = renderInline(heading[2], `h${blockIndex}`);
          if (level === 1) return <h3 key={blockIndex} className="border-b border-line pb-2 text-2xl font-extrabold tracking-tight">{text}</h3>;
          if (level === 2) return <h4 key={blockIndex} className="pt-2 text-lg font-bold tracking-tight">{text}</h4>;
          return <h5 key={blockIndex} className="pt-1 text-base font-bold">{text}</h5>;
        }
        if (lines.every((line) => /^[-*•]\s+/.test(line.trim()))) {
          // Some PDFs merge bullet lines into one block; split them back out.
          const items = lines.flatMap((line) =>
            line.trim().replace(/^[-*•]\s+/, "").split(/\s+[-•]\s+(?=[A-Z0-9])/)
          );
          return (
            <ul key={blockIndex} className="space-y-1.5 pl-1">
              {items.map((line, i) => (
                <li key={i} className="flex gap-2.5">
                  <span className="mt-[0.55em] h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500" aria-hidden="true" />
                  <span>{renderInline(line, `li${blockIndex}-${i}`)}</span>
                </li>
              ))}
            </ul>
          );
        }
        if (lines.every((line) => /^\d+[.)]\s+/.test(line.trim()))) {
          return (
            <ol key={blockIndex} className="space-y-1.5 pl-1">
              {lines.map((line, i) => {
                const match = line.trim().match(/^(\d+)[.)]\s+(.*)$/);
                return (
                  <li key={i} className="flex gap-2.5">
                    <span className="shrink-0 font-bold text-emerald-600 dark:text-emerald-400">{match[1]}.</span>
                    <span>{renderInline(match[2], `ol${blockIndex}-${i}`)}</span>
                  </li>
                );
              })}
            </ol>
          );
        }
        return (
          <p key={blockIndex}>
            {lines.map((line, i) => (
              <span key={i}>
                {i > 0 ? <br /> : null}
                {renderInline(line.trim(), `p${blockIndex}-${i}`)}
              </span>
            ))}
          </p>
        );
      })}
    </div>
  );
}

export default function PdfToMarkdownTool() {
  const inputRef = useRef(null);
  const [file, setFile] = useState(null);
  const [result, setResult] = useState(null); // { blob, markdown, pages, paragraphs, words }
  const [copied, setCopied] = useState(false);
  const [previewMode, setPreviewMode] = useState("preview"); // "preview" | "raw"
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

  const copyMarkdown = async () => {
    if (!result) return;
    try {
      await navigator.clipboard.writeText(result.markdown);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setErrorMessage("Copy was blocked by the browser — download the .md file instead.");
    }
  };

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
                onClick={copyMarkdown}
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
            <section className="mx-auto w-full max-w-3xl overflow-hidden rounded-2xl border border-line bg-card shadow-[0_18px_45px_-24px_rgba(15,30,58,0.35)]">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-app/60 px-4 py-3 sm:px-5">
                <p className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-ink-muted">
                  <FileCode2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                  Markdown preview
                  <span className="normal-case tracking-normal text-ink-muted/80">
                    {result.words} words
                  </span>
                </p>
                <div className="flex items-center gap-2">
                  <div className="inline-flex rounded-full border border-line bg-card p-0.5" role="tablist" aria-label="Preview mode">
                    {[
                      ["preview", "Preview"],
                      ["raw", "Raw .md"],
                    ].map(([mode, label]) => (
                      <button
                        key={mode}
                        type="button"
                        role="tab"
                        aria-selected={previewMode === mode}
                        onClick={() => setPreviewMode(mode)}
                        className={`rounded-full px-3 py-1.5 text-xs font-bold transition-colors ${
                          previewMode === mode
                            ? "bg-emerald-600 text-white shadow-sm"
                            : "text-ink-muted hover:text-ink"
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={copyMarkdown}
                    className="inline-flex items-center gap-1.5 rounded-full border border-line bg-card px-3 py-1.5 text-xs font-bold text-ink transition-colors hover:bg-card-hover"
                  >
                    {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" /> : <Copy className="h-3.5 w-3.5" aria-hidden="true" />}
                    {copied ? "Copied" : "Copy"}
                  </button>
                </div>
              </div>
              <div className="max-h-[34rem] select-text overflow-y-auto px-5 py-5 sm:px-7 sm:py-6 [-webkit-user-select:text]">
                {previewMode === "preview" ? (
                  <RenderedMarkdown markdown={result.markdown} />
                ) : (
                  <pre className="whitespace-pre-wrap break-words font-mono text-[0.83rem] leading-relaxed text-ink">
                    {result.markdown}
                  </pre>
                )}
              </div>
            </section>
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
