"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import BrandedLoader from "@/components/ui/BrandedLoader";
import StatusToast from "@/components/ui/StatusToast";
import {
  Upload,
  Download,
  Loader2,
  ShieldCheck,
  RotateCcw,
  FileX,
  Check,
  EyeOff,
} from "lucide-react";
import { downloadPdfBytes, formatFileSize } from "@/lib/pdf-helpers";
import ToolFullscreenPanel from "@/components/tools/ToolFullscreenPanel";

const STANDARD_FIELDS = [
  { key: "Title", label: "Title", getter: "getTitle" },
  { key: "Author", label: "Author", getter: "getAuthor" },
  { key: "Subject", label: "Subject", getter: "getSubject" },
  { key: "Keywords", label: "Keywords", getter: "getKeywords" },
  { key: "Creator", label: "Creator (app that made it)", getter: "getCreator" },
  { key: "Producer", label: "Producer (PDF software)", getter: "getProducer" },
  { key: "CreationDate", label: "Creation date", getter: "getCreationDate" },
  { key: "ModDate", label: "Modification date", getter: "getModificationDate" },
];

function formatValue(value) {
  if (value === undefined || value === null || value === "") return "";
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? "" : value.toLocaleString();
  }
  return String(value);
}

export default function RemovePdfMetadataTool() {
  const inputRef = useRef(null);
  const [pdfData, setPdfData] = useState(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isWorking, setIsWorking] = useState(false);
  const [cleaned, setCleaned] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  const handleFile = async (file) => {
    if (!file) return;
    if (
      file.type !== "application/pdf" &&
      !file.name.toLowerCase().endsWith(".pdf")
    ) {
      setErrorMessage("Please select a valid PDF file (.pdf).");
      return;
    }
    setErrorMessage("");
    setSuccessMessage("");
    setCleaned(false);
    setIsLoading(true);
    try {
      const { PDFDocument, PDFName, PDFString, PDFHexString } =
        await import("pdf-lib");
      const bytes = new Uint8Array(await file.arrayBuffer());
      // updateMetadata false so reading the file does not rewrite fields.
      const doc = await PDFDocument.load(bytes, { updateMetadata: false });

      const fields = STANDARD_FIELDS.map((field) => ({
        label: field.label,
        value: formatValue(doc[field.getter]()),
      }));

      // Any extra custom entries in the document info dictionary.
      const knownKeys = new Set(STANDARD_FIELDS.map((f) => f.key));
      knownKeys.add("Trapped");
      const info = doc.context.lookup(doc.context.trailerInfo.Info);
      const customFields = [];
      if (info && typeof info.entries === "function") {
        for (const [key, value] of info.entries()) {
          const name = key.toString().replace(/^\//, "");
          if (knownKeys.has(name)) continue;
          let text = "";
          const lookedUp = info.lookup(key);
          if (
            lookedUp instanceof PDFString ||
            lookedUp instanceof PDFHexString
          ) {
            text = lookedUp.decodeText();
          }
          customFields.push({ label: name, value: text || "(set)" });
        }
      }

      const hasXmp = Boolean(doc.catalog.get(PDFName.of("Metadata")));
      const hasPieceInfo = Boolean(doc.catalog.get(PDFName.of("PieceInfo")));
      const hasDocumentId = Boolean(doc.context.trailerInfo.ID);
      const foundCount =
        fields.filter((f) => f.value).length +
        customFields.length +
        (hasXmp ? 1 : 0) +
        (hasPieceInfo ? 1 : 0) +
        (hasDocumentId ? 1 : 0);

      setPdfData({
        name: file.name,
        size: file.size,
        pageCount: doc.getPageCount(),
        bytes,
        fields,
        customFields,
        hasXmp,
        hasPieceInfo,
        hasDocumentId,
        foundCount,
      });
    } catch (err) {
      console.error("Failed to load PDF:", err);
      const message = String(err?.message || err || "");
      if (/encrypt|password/i.test(message)) {
        setErrorMessage(
          "This PDF is password protected, so its metadata cannot be read or removed here. Remove the password first with Unlock PDF, using the password you know, then try again."
        );
      } else {
        setErrorMessage(
          "Could not load this PDF. It may be damaged, or password protected. If it needs a password to open, remove it first with Unlock PDF."
        );
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleRemove = async () => {
    if (!pdfData) return;
    setErrorMessage("");
    setIsWorking(true);
    try {
      const { PDFDocument, PDFName, PDFRef } = await import("pdf-lib");
      const doc = await PDFDocument.load(pdfData.bytes, {
        updateMetadata: false,
      });

      // Clear every entry in the document info dictionary, standard and
      // custom alike, rather than blanking values one by one.
      const info = doc.context.lookup(doc.context.trailerInfo.Info);
      if (info && typeof info.keys === "function") {
        info.keys().forEach((key) => info.delete(key));
      }

      // Remove the XMP metadata stream and delete its object, so the data
      // is not left behind as an orphaned object in the file.
      const metadataRef = doc.catalog.get(PDFName.of("Metadata"));
      doc.catalog.delete(PDFName.of("Metadata"));
      if (metadataRef instanceof PDFRef) {
        doc.context.delete(metadataRef);
      }

      // App private data and the trailer document ID can also identify
      // the file, so drop them when present.
      const pieceInfoRef = doc.catalog.get(PDFName.of("PieceInfo"));
      doc.catalog.delete(PDFName.of("PieceInfo"));
      if (pieceInfoRef instanceof PDFRef) {
        doc.context.delete(pieceInfoRef);
      }
      doc.context.trailerInfo.ID = undefined;

      const outBytes = await doc.save();
      const baseName = pdfData.name
        .replace(/\.pdf$/i, "")
        .replace(/[^\w-]+/g, "-");
      downloadPdfBytes(outBytes, `${baseName}-metadata-removed.pdf`);
      setCleaned(true);
      setSuccessMessage(
        pdfData.foundCount > 0
          ? "Metadata removed. Your cleaned PDF has downloaded, with the pages unchanged."
          : "No metadata was found, so a clean copy has downloaded unchanged."
      );
    } catch (err) {
      console.error("Remove metadata failed:", err);
      const message = String(err?.message || err || "");
      setErrorMessage(
        /encrypt|password/i.test(message)
          ? "This PDF is password protected. Remove the password first with Unlock PDF, then try again."
          : "Could not remove the metadata from this PDF. Please try again."
      );
    } finally {
      setIsWorking(false);
    }
  };

  const reset = () => {
    setPdfData(null);
    setCleaned(false);
    setErrorMessage("");
    setSuccessMessage("");
  };

  if (!pdfData) {
    return (
      <div className="space-y-4">
        <input
          ref={inputRef}
          type="file"
          accept="application/pdf"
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
            {isLoading ? (
              <BrandedLoader compact />
            ) : (
              <FileX className="h-10 w-10" aria-hidden="true" />
            )}
          </div>
          <h2 className="text-xl font-bold text-ink sm:text-2xl">
            Drop your PDF here to remove its metadata
          </h2>
          <p className="mx-auto mt-2 max-w-lg text-sm leading-relaxed text-ink-muted sm:mt-3 sm:text-base">
            See the hidden author, title, dates and software details inside
            your PDF, then remove them in one click, free, in your browser,
            with no uploads and no watermark.
          </p>
          <div className="mt-7">
            <button
              type="button"
              disabled={isLoading}
              onClick={() => inputRef.current?.click()}
              className="dp-btn-primary disabled:opacity-60"
            >
              <Upload className="h-5 w-5" aria-hidden="true" />
              <span>Select PDF File</span>
            </button>
          </div>
          <p className="mt-5 inline-flex items-center gap-1.5 text-xs text-ink-muted">
            <ShieldCheck className="h-3.5 w-3.5 text-safe" aria-hidden="true" />
            <span>Zero uploads, your file never leaves your browser</span>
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

  const allFields = [
    ...pdfData.fields,
    ...pdfData.customFields,
    ...(pdfData.hasXmp
      ? [{ label: "XMP metadata stream", value: "Present, will be removed" }]
      : []),
    ...(pdfData.hasPieceInfo
      ? [{ label: "App private data (PieceInfo)", value: "Present, will be removed" }]
      : []),
    ...(pdfData.hasDocumentId
      ? [{ label: "Document ID", value: "Present, will be removed" }]
      : []),
  ];

  return (
    <ToolFullscreenPanel
      title="PDF Metadata Remover"
      subtitle={pdfData.name}
      onClose={reset}
      sidebar={
        <div className="dp-workspace-head">
          <div>
            <h2 className="truncate text-lg font-extrabold tracking-tight text-ink sm:text-xl">
              {pdfData.name}
            </h2>
            <p className="text-xs text-ink-muted">
              {pdfData.pageCount} {pdfData.pageCount === 1 ? "page" : "pages"}{" "}
              &bull; {formatFileSize(pdfData.size)}
            </p>
          </div>
          <div className="dp-fs-prop">
            <h3 className="text-sm font-bold text-ink">Metadata found</h3>
            <p className="mt-1 text-xs leading-relaxed text-ink-muted">
              {cleaned
                ? "Removed from the copy you downloaded. Your original file is untouched."
                : pdfData.foundCount > 0
                  ? "These hidden details travel with your PDF wherever you send it. One click removes them all and downloads a cleaned copy, pages unchanged."
                  : "Good news, this PDF carries no metadata we can find. You can still download a clean copy."}
            </p>
            <p className="mt-3 rounded-lg bg-app px-3 py-2 text-sm font-semibold text-ink">
              {cleaned
                ? "Cleaned copy downloaded"
                : pdfData.foundCount === 0
                  ? "No metadata found"
                  : `${pdfData.foundCount} ${pdfData.foundCount === 1 ? "item" : "items"} will be removed`}
            </p>
          </div>
          <div className="dp-fs-prop">
            <h3 className="text-sm font-bold text-ink">What this does not remove</h3>
            <p className="mt-1 text-xs leading-relaxed text-ink-muted">
              Visible page content, comments and annotations stay exactly as
              they are. To black out names or numbers on the page itself, use{" "}
              <Link href="/tools/redact-pdf" className="font-semibold text-brand hover:underline">
                Redact PDF
              </Link>
              .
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
              disabled={isWorking}
              onClick={handleRemove}
              className="dp-btn-action disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isWorking ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : cleaned ? (
                <Check className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Download className="h-4 w-4" aria-hidden="true" />
              )}
              <span>
                {isWorking
                  ? "Removing…"
                  : cleaned
                    ? "Download Cleaned Copy Again"
                    : "Remove Metadata & Download"}
              </span>
            </button>
          </div>
        </div>
      }
    >
      <div className="dp-workspace space-y-6">
        <div>
          <h2 className="text-base font-extrabold tracking-tight text-ink sm:text-lg">
            {cleaned ? "Metadata removed from your copy" : "Metadata inside this PDF"}
          </h2>
          <p className="mt-1 text-sm text-ink-muted">
            {cleaned
              ? "The fields below were cleared from the downloaded copy. Nothing on the pages was changed."
              : "Anyone who receives this file can read these fields in a PDF reader. Empty fields are already clean."}
          </p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          {allFields.map((field) => {
            const hasValue = Boolean(field.value);
            return (
              <div
                key={field.label}
                className="rounded-xl border border-line bg-card px-4 py-3"
              >
                <p className="text-xs font-bold uppercase tracking-wide text-ink-muted">
                  {field.label}
                </p>
                <p
                  className={`mt-1 break-words text-sm font-semibold ${
                    hasValue
                      ? cleaned
                        ? "text-ink-muted line-through"
                        : "text-ink"
                      : "text-ink-muted"
                  }`}
                >
                  {hasValue ? field.value : "Empty"}
                </p>
                {hasValue && cleaned && (
                  <p className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-safe">
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    Removed
                  </p>
                )}
              </div>
            );
          })}
        </div>
        <p className="flex items-start gap-2 rounded-xl border border-line bg-card px-4 py-3 text-xs leading-relaxed text-ink-muted">
          <EyeOff className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>
            Honest limit: this clears the document info fields, the XMP
            metadata stream, app private data and the document ID. It does
            not touch visible text, images, comments or form answers on the
            pages. For those, use{" "}
            <Link href="/tools/redact-pdf" className="font-semibold text-brand hover:underline">
              Redact PDF
            </Link>{" "}
            before sharing.
          </span>
        </p>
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
