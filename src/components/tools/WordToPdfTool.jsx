"use client";

import { useRef, useState } from "react";
import BrandedLoader from "@/components/ui/BrandedLoader";
import StatusToast from "@/components/ui/StatusToast";
import {
  Upload,
  Download,
  Loader2,
  ShieldCheck,
  FileText,
  RotateCcw,
} from "lucide-react";
import { downloadPdfBytes, formatFileSize } from "@/lib/pdf-helpers";
import { docxToPdfBest } from "@/lib/word-to-pdf";
import ToolFullscreenPanel from "@/components/tools/ToolFullscreenPanel";

const HEADING_CLASSES = {
  1: "text-2xl font-extrabold",
  2: "text-xl font-bold",
  3: "text-lg font-bold",
  4: "text-base font-bold",
  5: "text-sm font-bold",
  6: "text-sm font-semibold",
};

function PreviewBlock({ block, imageUrls }) {
  if (block.type === "table") {
    return (
      <table className="my-3 w-full border-collapse text-sm text-neutral-800">
        <tbody>
          {block.rows.map((row, r) => (
            <tr key={r}>
              {row.map((cell, c) => (
                <td key={c} className="border border-neutral-300 px-2 py-1 align-top">
                  {cell.paragraphs.map((p, i) => (
                    <span key={i} className="block">
                      {p.runs.map((run, j) => (
                        <span
                          key={j}
                          className={`${run.bold ? "font-bold" : ""} ${run.italic ? "italic" : ""}`}
                        >
                          {run.text}
                        </span>
                      ))}
                    </span>
                  ))}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    );
  }
  const alignClass =
    block.align === "center"
      ? "text-center"
      : block.align === "right" || block.align === "end"
        ? "text-right"
        : block.align === "both"
          ? "text-justify"
          : "text-left";
  return (
    <div
      className={`${alignClass} ${block.heading ? `${HEADING_CLASSES[block.heading]} mt-4 mb-2 text-neutral-900` : "my-1.5 text-[15px] leading-relaxed text-neutral-800"} ${block.list ? "pl-6" : ""}`}
      style={block.list ? { marginLeft: block.list.level * 18 } : undefined}
    >
      {block.list ? (
        <span className="mr-1">{block.list.ordered ? "•" : "•"}</span>
      ) : null}
      {block.runs.map((run, i) => (
        <span
          key={i}
          className={`${run.bold ? "font-bold" : ""} ${run.italic ? "italic" : ""} ${run.underline ? "underline" : ""}`}
        >
          {run.text}
        </span>
      ))}
      {block.images.map((image, i) => {
        const url = imageUrls.get(image);
        return url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            key={i}
            src={url}
            alt="Image from your Word document"
            className="my-2 block max-w-full"
            style={{ width: image.widthPt ? Math.min(image.widthPt, 520) : undefined }}
          />
        ) : null;
      })}
    </div>
  );
}

export default function WordToPdfTool() {
  const inputRef = useRef(null);
  const [file, setFile] = useState(null);
  const [result, setResult] = useState(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isConverting, setIsConverting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  const convert = async (docxFile) => {
    setIsConverting(true);
    setErrorMessage("");
    try {
      const buffer = await docxFile.arrayBuffer();
      const converted = await docxToPdfBest(buffer);
      const imageUrls = new Map();
      for (const block of converted.blocks) {
        const images =
          block.type === "paragraph" ? block.images : [];
        for (const image of images) {
          const type = image.name.toLowerCase().endsWith(".png")
            ? "image/png"
            : "image/jpeg";
          imageUrls.set(
            image,
            URL.createObjectURL(new Blob([image.bytes], { type }))
          );
        }
      }
      setResult({ ...converted, imageUrls });
      setSuccessMessage(
        converted.layoutPreserved
          ? `Converted to a ${converted.pageCount}-page PDF — layout kept exactly as in Word.`
          : `Converted to a ${converted.pageCount}-page PDF. Headings, bold text, lists, tables and images are kept.`
      );
    } catch (err) {
      console.error(err);
      setResult(null);
      setErrorMessage(
        "That file could not be converted. Please choose a .docx Word document (older .doc files are not supported)."
      );
    } finally {
      setIsConverting(false);
    }
  };

  const handleFile = (picked) => {
    if (!picked) return;
    if (!picked.name.toLowerCase().endsWith(".docx")) {
      setErrorMessage(
        "Please choose a Word .docx file. Older .doc files need to be saved as .docx first."
      );
      return;
    }
    setFile(picked);
    setSuccessMessage("");
    convert(picked);
  };

  const reset = () => {
    setFile(null);
    setResult(null);
    setErrorMessage("");
    setSuccessMessage("");
  };

  const baseName = file
    ? file.name.replace(/\.docx$/i, "").replace(/[^\w-]+/g, "-")
    : "document";

  if (!file) {
    return (
      <div className="space-y-4">
        <input
          ref={inputRef}
          type="file"
          accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
          className="sr-only"
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (f) handleFile(f);
          }}
        />
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            handleFile(e.dataTransfer.files?.[0]);
          }}
          className={`dp-dropzone ${isDragging ? "border-tangerine-dream-400 bg-tangerine-dream-500/10" : "dp-dropzone-idle"}`}
        >
          <div className="dp-dropzone-icon">
            <FileText className="h-10 w-10" aria-hidden="true" />
          </div>
          <h2 className="text-xl font-bold text-ink sm:text-2xl">
            Drop your Word document here to make a PDF
          </h2>
          <p className="mx-auto mt-2 max-w-lg text-sm leading-relaxed text-ink-muted sm:mt-3 sm:text-base">
            Convert DOCX to PDF free in your browser — your layout, columns,
            text boxes, headers and tables stay exactly in place, with no
            uploads and no watermark.
          </p>
          <div className="mt-7">
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              className="dp-btn-primary"
            >
              <Upload className="h-5 w-5" aria-hidden="true" />
              <span>Select Word File</span>
            </button>
          </div>
          <p className="mt-5 inline-flex items-center gap-1.5 text-xs text-ink-muted">
            <ShieldCheck className="h-3.5 w-3.5 text-safe" aria-hidden="true" />
            <span>Zero uploads — your document never leaves your browser</span>
          </p>
        </div>
        {errorMessage && (
          <p className="text-center text-xs font-medium text-tangerine-dream-500">
            {errorMessage}
          </p>
        )}
      </div>
    );
  }

  return (
    <ToolFullscreenPanel
      title="Word to PDF"
      subtitle={file.name}
      onClose={reset}
      sidebar={
        <div className="dp-workspace-head">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-blue-100 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300">
              <FileText className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h2 className="truncate text-base font-bold text-ink">{file.name}</h2>
              <p className="text-xs text-ink-muted">
                {formatFileSize(file.size)}
                {result
                  ? ` • ${result.pageCount} ${result.pageCount === 1 ? "page" : "pages"} • ${result.wordCount} words`
                  : ""}
              </p>
            </div>
          </div>
          <div className="dp-fs-prop">
            <h3 className="text-sm font-bold text-ink">Layout kept as-is</h3>
            <p className="mt-2 text-xs leading-relaxed text-ink-muted">
              Your document is converted exactly as it looks in Word — page
              size, margins, columns, text boxes, headers and footers,
              coloured headings, shaded tables and images all stay in place.
              If a font in the document is not on this device, the closest
              matching font is used, so give the PDF a quick check before
              sharing. Pages are rendered exactly as previewed, so text in
              the PDF is not selectable — keep your .docx for editing.
            </p>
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
              onClick={() => downloadPdfBytes(result.bytes, `${baseName}.pdf`)}
              className="dp-btn-action disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isConverting ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Download className="h-4 w-4" aria-hidden="true" />
              )}
              <span>{isConverting ? "Converting…" : "Download PDF"}</span>
            </button>
          </div>
        </div>
      }
    >
      <div className="dp-workspace space-y-6">
        {isConverting && !result ? (
          <div className="py-16 text-center">
            <BrandedLoader hideLabel />
            <p className="mt-3 text-sm font-medium text-ink">
              Converting your document…
            </p>
          </div>
        ) : result ? (
          <div className="flex flex-col items-center gap-4">
            <span className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
              Document preview
            </span>
            {result.pageImages?.length ? (
              result.pageImages.map((src, i) => (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  key={i}
                  src={src}
                  alt={`Page ${i + 1} of your converted PDF`}
                  className="w-[min(680px,94%)] rounded-lg border border-line bg-white shadow-md"
                />
              ))
            ) : (
              <div className="w-[min(680px,94%)] rounded-lg border border-line bg-white px-6 py-8 shadow-md sm:px-10">
                {result.blocks.map((block, i) => (
                  <PreviewBlock key={i} block={block} imageUrls={result.imageUrls} />
                ))}
              </div>
            )}
          </div>
        ) : null}
        {errorMessage && (
          <p className="rounded-xl border border-tangerine-dream-500/40 bg-tangerine-dream-500/10 px-4 py-2.5 text-xs font-medium text-tangerine-dream-500">
            {errorMessage}
          </p>
        )}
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
  );
}
