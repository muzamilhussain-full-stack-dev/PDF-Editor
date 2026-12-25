"use client";

import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  Upload,
  Download,
  Loader2,
  ShieldCheck,
  ShieldAlert,
  FileText,
  RotateCcw,
  CheckCircle2,
  Eraser,
} from "lucide-react";
import BrandedLoader from "@/components/ui/BrandedLoader";
import ToolFullscreenPanel from "@/components/tools/ToolFullscreenPanel";
import PdfFirstPagePreview from "@/components/tools/PdfFirstPagePreview";
import { formatFileSize } from "@/lib/pdf-helpers";
import { downloadBlob } from "@/lib/zip-store";
import {
  extractPdfText,
  detectSensitive,
  redactPdfFlattened,
} from "@/lib/ai-text-tools";

export default function SmartRedactTool() {
  const inputRef = useRef(null);
  const [file, setFile] = useState(null);
  const [findings, setFindings] = useState([]);
  const [selected, setSelected] = useState(() => new Set());
  const [numPages, setNumPages] = useState(0);
  const [totalWords, setTotalWords] = useState(0);
  const [scanned, setScanned] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [isScanning, setIsScanning] = useState(false);
  const [scanProgress, setScanProgress] = useState(0);
  const [isRedacting, setIsRedacting] = useState(false);
  const [redactProgress, setRedactProgress] = useState(0);
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  const groups = useMemo(() => {
    const byType = new Map();
    for (const finding of findings) {
      if (!byType.has(finding.type)) {
        byType.set(finding.type, { type: finding.type, label: finding.label, items: [] });
      }
      byType.get(finding.type).items.push(finding);
    }
    return [...byType.values()];
  }, [findings]);

  const selectedFindings = useMemo(
    () => findings.filter((finding) => selected.has(finding.id)),
    [findings, selected]
  );

  const scanFile = async (pdfFile) => {
    setErrorMessage("");
    setSuccessMessage("");
    setFindings([]);
    setSelected(new Set());
    setScanned(false);
    setIsScanning(true);
    setScanProgress(0);
    try {
      const { pages, totalWords: words, numPages: pagesCount } =
        await extractPdfText(pdfFile, setScanProgress);
      const found = detectSensitive(pages);
      setFindings(found);
      setSelected(new Set(found.map((finding) => finding.id)));
      setNumPages(pagesCount);
      setTotalWords(words);
      setScanned(true);
      if (found.length) {
        setSuccessMessage(
          `Scan complete. Found ${found.length} sensitive ${found.length === 1 ? "item" : "items"} in ${pagesCount} ${pagesCount === 1 ? "page" : "pages"}. Review the list, untick anything you want to keep visible, then redact and download.`
        );
      }
    } catch (error) {
      console.error(error);
      setErrorMessage(
        "That file could not be read. Please choose a valid, unprotected PDF."
      );
    } finally {
      setIsScanning(false);
    }
  };

  const handleFiles = (fileList) => {
    const picked = Array.from(fileList || []).find(
      (item) =>
        item.type === "application/pdf" ||
        item.name.toLowerCase().endsWith(".pdf")
    );
    if (!picked) {
      setErrorMessage("Please choose a PDF file to scan for sensitive details.");
      return;
    }
    setFile(picked);
    scanFile(picked);
  };

  const toggleFinding = (id) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
    setSuccessMessage("");
  };

  const selectAll = () =>
    setSelected(new Set(findings.map((finding) => finding.id)));
  const clearAll = () => setSelected(new Set());

  const baseName = file
    ? file.name.replace(/\.pdf$/i, "").replace(/[^\w-]+/g, "-") || "document"
    : "document";

  const redactAndDownload = async () => {
    if (!file || !selectedFindings.length || isRedacting) return;
    setIsRedacting(true);
    setRedactProgress(0);
    setErrorMessage("");
    setSuccessMessage("");
    try {
      const blob = await redactPdfFlattened(
        file,
        selectedFindings,
        setRedactProgress
      );
      downloadBlob(blob, `${baseName}-redacted.pdf`);
      setSuccessMessage(
        `Done. ${selectedFindings.length} ${selectedFindings.length === 1 ? "item was" : "items were"} blacked out and the PDF was downloaded. Every page was flattened to an image, so the hidden text is truly deleted, not just covered. That also means the file may be larger than the original and its text is no longer selectable. Open it and check every page before you share it.`
      );
    } catch (error) {
      console.error(error);
      setErrorMessage(
        "Redaction failed on this file. Try a smaller PDF, or cover the details by hand with the Redact PDF tool."
      );
    } finally {
      setIsRedacting(false);
    }
  };

  const reset = () => {
    setFile(null);
    setFindings([]);
    setSelected(new Set());
    setNumPages(0);
    setTotalWords(0);
    setScanned(false);
    setIsScanning(false);
    setIsRedacting(false);
    setScanProgress(0);
    setRedactProgress(0);
    setErrorMessage("");
    setSuccessMessage("");
  };

  const busy = isScanning || isRedacting;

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
            <ShieldAlert className="h-10 w-10" aria-hidden="true" />
          </div>
          <h2 className="text-xl font-bold text-ink sm:text-2xl">
            Drop your PDF here to find and hide sensitive details
          </h2>
          <p className="mx-auto mt-2 max-w-lg text-sm leading-relaxed text-ink-muted sm:mt-3 sm:text-base">
            Smart Redact scans for emails, phone numbers, CNIC numbers,
            card numbers, IBANs and long account numbers, then blacks
            out the ones you pick and deletes the hidden text for good.
            The scan runs in your browser, your file is never uploaded.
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
            <span>Zero uploads, scanning happens on your device</span>
          </p>
        </div>
      ) : (
        <ToolFullscreenPanel
          title="Smart Redact"
          subtitle={`${file.name} · ${formatFileSize(file.size)}${numPages ? ` · ${numPages} ${numPages === 1 ? "page" : "pages"}` : ""}`}
          onClose={reset}
          tourSteps={[
            {
              selector: ".dp-fs-main",
              title: "Quick overview",
              text: "Your PDF was scanned on your device for emails, phone numbers, CNIC and card numbers, IBANs and long account numbers. Nothing was uploaded.",
            },
            {
              selector: "[data-tour='smart-redact-list'], [aria-label='Toggle options panel']",
              title: "Review every finding",
              text: "Each item found is listed with its page and the line it sits in. Untick anything you want to keep visible. Detection is pattern based, so always review the list yourself.",
            },
            {
              selector: "[data-tour='smart-redact-counts'], [aria-label='Toggle options panel']",
              title: "Counts and selection",
              text: "See how many of each type were found, and select or clear everything in one tap. On a phone, open these options with the sliders button at the top.",
            },
            {
              selector: "[data-tour='smart-redact-run'], [aria-label='Toggle options panel']",
              title: "Redact and download",
              text: "Pages are flattened to images with black boxes baked in, so the hidden text is truly deleted and cannot be copied out. The file may be larger and its text will no longer be selectable.",
            },
          ]}
          sidebar={
            <>
              <div className="dp-fs-prop" data-tour="smart-redact-counts">
                <span className="dp-fs-prop-label">Found in this PDF</span>
                {isScanning ? (
                  <p className="text-xs leading-relaxed text-ink-muted">
                    Scanning page text on your device, {scanProgress}%.
                  </p>
                ) : findings.length ? (
                  <ul className="space-y-1.5">
                    {groups.map((group) => (
                      <li
                        key={group.type}
                        className="flex items-center justify-between gap-2 text-xs font-semibold text-ink"
                      >
                        <span>{group.label}</span>
                        <span className="rounded-full bg-tangerine-dream-500/10 px-2 py-0.5 font-bold text-tangerine-dream-600 dark:text-tangerine-dream-400">
                          {group.items.length}
                        </span>
                      </li>
                    ))}
                    <li className="flex items-center justify-between gap-2 border-t border-line pt-1.5 text-xs font-bold text-ink">
                      <span>Selected to redact</span>
                      <span>
                        {selectedFindings.length} of {findings.length}
                      </span>
                    </li>
                  </ul>
                ) : (
                  <p className="text-xs leading-relaxed text-ink-muted">
                    {scanned
                      ? "No sensitive patterns were found in the selectable text."
                      : "Waiting for the scan to finish."}
                  </p>
                )}
                {findings.length ? (
                  <div className="mt-2 grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={selectAll}
                      disabled={busy}
                      className="rounded-lg border border-line bg-app px-2 py-1.5 text-[11px] font-bold text-ink transition-colors hover:bg-card-hover disabled:opacity-50"
                    >
                      Select all
                    </button>
                    <button
                      type="button"
                      onClick={clearAll}
                      disabled={busy}
                      className="rounded-lg border border-line bg-app px-2 py-1.5 text-[11px] font-bold text-ink transition-colors hover:bg-card-hover disabled:opacity-50"
                    >
                      Clear
                    </button>
                  </div>
                ) : null}
              </div>

              <div className="dp-fs-prop">
                <span className="dp-fs-prop-label">Please review</span>
                <p className="text-xs leading-relaxed text-ink-muted">
                  Detection is pattern based and runs on your device, so
                  always review the list before sharing. Names, home
                  addresses and other details written in plain words may
                  be missed. Cover those by hand with the{" "}
                  <Link
                    href="/tools/redact-pdf"
                    className="font-bold text-tangerine-dream-600 underline underline-offset-2 dark:text-tangerine-dream-400"
                  >
                    Redact PDF
                  </Link>{" "}
                  tool.
                </p>
              </div>

              <button
                type="button"
                onClick={() => inputRef.current?.click()}
                disabled={busy}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-line bg-app px-3.5 py-2.5 text-sm font-semibold text-ink transition-colors hover:bg-card-hover disabled:opacity-50"
              >
                <Upload className="h-4 w-4" aria-hidden="true" />
                <span>Different PDF</span>
              </button>
              <button
                type="button"
                onClick={reset}
                disabled={busy}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-line bg-app px-3.5 py-2.5 text-sm font-semibold text-ink transition-colors hover:bg-card-hover disabled:opacity-50"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                <span>Start over</span>
              </button>

              <div className="mt-auto flex flex-col gap-2">
                {isRedacting ? (
                  <div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-line">
                      <div
                        className="h-full rounded-full bg-tangerine-dream-500 transition-all"
                        style={{ width: `${redactProgress}%` }}
                      />
                    </div>
                    <p className="mt-1.5 text-center text-xs font-semibold text-ink-muted">
                      Flattening pages and deleting hidden text, {redactProgress}%
                    </p>
                  </div>
                ) : null}
                <button
                  type="button"
                  data-tour="smart-redact-run"
                  disabled={busy || !selectedFindings.length}
                  onClick={redactAndDownload}
                  className="dp-btn-action w-full justify-center disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {isRedacting ? (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <Download className="h-4 w-4" aria-hidden="true" />
                  )}
                  <span>
                    {isRedacting
                      ? "Redacting..."
                      : `Redact selected (${selectedFindings.length}) and Download`}
                  </span>
                </button>
                <p className="text-center text-[11px] leading-relaxed text-ink-muted">
                  Pages are flattened to images, so hidden text is truly
                  deleted. The file may be larger and text will no
                  longer be selectable.
                </p>
              </div>
            </>
          }
        >
          <div className="dp-workspace space-y-6">
            <PdfFirstPagePreview file={file} />

            {isScanning ? (
              <div className="py-10 text-center">
                <BrandedLoader hideLabel />
                <p className="mt-4 text-sm font-medium text-ink">
                  Scanning for sensitive details on your device... {scanProgress}%
                </p>
                <div className="mx-auto mt-3 h-2 w-full max-w-md overflow-hidden rounded-full bg-app">
                  <div
                    className="h-full rounded-full bg-tangerine-dream-500 transition-all"
                    style={{ width: `${scanProgress}%` }}
                  />
                </div>
              </div>
            ) : scanned && !findings.length ? (
              <section className="mx-auto w-full max-w-3xl rounded-2xl border border-line bg-card px-5 py-6 text-center shadow-sm sm:px-7">
                <CheckCircle2
                  className="mx-auto h-10 w-10 text-tea-green-600 dark:text-tea-green-400"
                  aria-hidden="true"
                />
                <h3 className="mt-3 text-lg font-bold text-ink">
                  No sensitive details found
                </h3>
                <p className="mx-auto mt-2 max-w-xl text-sm leading-relaxed text-ink-muted">
                  {totalWords === 0
                    ? "This PDF has no selectable text, it is probably scanned or made of images, so there was nothing for the pattern scan to read. "
                    : "No emails, phone numbers, CNIC numbers, card numbers, IBANs or long account numbers were found in the selectable text. "}
                  Names, addresses and details written in plain words can
                  still be in there, so read through the document yourself
                  before sharing. To black out anything by hand, use the{" "}
                  <Link
                    href="/tools/redact-pdf"
                    className="font-bold text-tangerine-dream-600 underline underline-offset-2 dark:text-tangerine-dream-400"
                  >
                    Redact PDF tool
                  </Link>
                  .
                </p>
                <Link
                  href="/tools/redact-pdf"
                  className="dp-btn-action mt-5 inline-flex"
                >
                  <Eraser className="h-4 w-4" aria-hidden="true" />
                  <span>Redact by hand instead</span>
                </Link>
              </section>
            ) : findings.length ? (
              <section
                data-tour="smart-redact-list"
                className="mx-auto w-full max-w-3xl space-y-5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="inline-flex items-center gap-2 text-base font-bold text-ink">
                    <FileText
                      className="h-5 w-5 text-tangerine-dream-600 dark:text-tangerine-dream-400"
                      aria-hidden="true"
                    />
                    {findings.length} sensitive{" "}
                    {findings.length === 1 ? "item" : "items"} found
                  </h3>
                  <p className="text-xs font-semibold text-ink-muted">
                    {selectedFindings.length} selected to redact
                  </p>
                </div>

                {groups.map((group) => (
                  <div
                    key={group.type}
                    className="overflow-hidden rounded-2xl border border-line bg-card shadow-sm"
                  >
                    <div className="flex items-center justify-between gap-2 border-b border-line bg-app/60 px-4 py-2.5 sm:px-5">
                      <span className="text-xs font-bold uppercase tracking-widest text-ink-muted">
                        {group.label}
                      </span>
                      <span className="rounded-full bg-tangerine-dream-500/10 px-2 py-0.5 text-[11px] font-bold text-tangerine-dream-600 dark:text-tangerine-dream-400">
                        {group.items.length}
                      </span>
                    </div>
                    <ul className="divide-y divide-line">
                      {group.items.map((finding) => {
                        const checked = selected.has(finding.id);
                        return (
                          <li key={finding.id}>
                            <label
                              className={`flex cursor-pointer items-start gap-3 px-4 py-3 transition-colors sm:px-5 ${
                                checked
                                  ? "bg-tangerine-dream-500/5"
                                  : "opacity-60 hover:opacity-100"
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                disabled={busy}
                                onChange={() => toggleFinding(finding.id)}
                                className="mt-1 h-4 w-4 shrink-0 accent-tangerine-dream-500"
                                aria-label={`Redact ${finding.label} ${finding.value} on page ${finding.page}`}
                              />
                              <span className="min-w-0 flex-1">
                                <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                                  <span className="rounded-full border border-tangerine-dream-500/40 bg-tangerine-dream-500/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-tangerine-dream-600 dark:text-tangerine-dream-400">
                                    {finding.label}
                                  </span>
                                  <span
                                    className={`break-all font-mono text-sm font-semibold text-ink ${
                                      checked ? "line-through decoration-tangerine-dream-500/70" : ""
                                    }`}
                                  >
                                    {finding.value}
                                  </span>
                                  <span className="text-[11px] font-bold text-ink-muted">
                                    Page {finding.page}
                                  </span>
                                </span>
                                {finding.context ? (
                                  <span className="mt-1 block break-words text-xs leading-relaxed text-ink-muted">
                                    {finding.context}
                                  </span>
                                ) : null}
                              </span>
                            </label>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                ))}

                <p className="text-xs leading-relaxed text-ink-muted">
                  Untick anything you want to keep visible, for example a
                  public support email or an order number. Anything the
                  scan missed, like a name or home address in plain
                  words, can be covered by hand with the{" "}
                  <Link
                    href="/tools/redact-pdf"
                    className="font-bold text-tangerine-dream-600 underline underline-offset-2 dark:text-tangerine-dream-400"
                  >
                    Redact PDF tool
                  </Link>{" "}
                  after downloading.
                </p>
              </section>
            ) : null}

            {successMessage && !busy ? (
              <p className="mx-auto w-full max-w-3xl rounded-lg border border-tea-green-500/40 bg-tea-green-500/10 px-4 py-3 text-sm font-medium text-tea-green-700 dark:text-tea-green-300">
                {successMessage}
              </p>
            ) : null}
            {errorMessage ? (
              <p className="mx-auto w-full max-w-3xl rounded-lg border border-tangerine-dream-500/40 bg-tangerine-dream-500/10 px-4 py-3 text-sm font-medium text-tangerine-dream-600 dark:text-tangerine-dream-400">
                {errorMessage}
              </p>
            ) : null}
          </div>
        </ToolFullscreenPanel>
      )}

      {!file && errorMessage ? (
        <p className="mt-4 rounded-lg border border-tangerine-dream-500/40 bg-tangerine-dream-500/10 px-4 py-3 text-sm font-medium text-tangerine-dream-600 dark:text-tangerine-dream-400">
          {errorMessage}
        </p>
      ) : null}
    </div>
  );
}
