"use client";

import { useRef, useState } from "react";
import BrandedLoader from "@/components/ui/BrandedLoader";
import {
  Upload,
  Download,
  Loader2,
  ShieldCheck,
  FileText,
  RotateCcw,
  Sparkles,
  Copy,
  Check,
} from "lucide-react";
import { formatFileSize } from "@/lib/pdf-helpers";
import { downloadBlob } from "@/lib/zip-store";
import {
  extractPdfText,
  splitSentences,
  embedTexts,
  cosine,
} from "@/lib/ai-text-tools";
import ToolFullscreenPanel from "@/components/tools/ToolFullscreenPanel";
import PdfFirstPagePreview from "@/components/tools/PdfFirstPagePreview";

const LENGTHS = [
  { id: "short", label: "Short", sentences: 5 },
  { id: "medium", label: "Medium", sentences: 10 },
  { id: "detailed", label: "Detailed", sentences: 16 },
];
const MAX_CANDIDATES = 220;

function countWords(text) {
  const clean = String(text || "").trim();
  return clean ? clean.split(/\s+/).length : 0;
}

/** Pick the top scoring sentences, restored to document order. */
function buildSummary(scored, wanted, meta) {
  const picked = [...scored]
    .sort((a, b) => b.score - a.score)
    .slice(0, Math.min(wanted, scored.length))
    .sort((a, b) => a.index - b.index);
  const summaryText = picked.map((item) => item.text).join(" ");
  return {
    sentences: picked,
    summaryWords: countWords(summaryText),
    summaryText,
    ...meta,
  };
}

export default function PdfSummarizerTool() {
  const inputRef = useRef(null);
  const runRef = useRef(0);
  const [file, setFile] = useState(null);
  const [doc, setDoc] = useState(null); // { pages, totalWords, numPages }
  const [scored, setScored] = useState(null); // scored candidate sentences
  const [result, setResult] = useState(null);
  const [length, setLength] = useState("medium");
  const [copied, setCopied] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [isExtracting, setIsExtracting] = useState(false);
  const [extractProgress, setExtractProgress] = useState(0);
  const [isSummarizing, setIsSummarizing] = useState(false);
  const [status, setStatus] = useState("");
  const [progress, setProgress] = useState(0);
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  const reset = () => {
    runRef.current += 1;
    setFile(null);
    setDoc(null);
    setScored(null);
    setResult(null);
    setCopied(false);
    setIsExtracting(false);
    setIsSummarizing(false);
    setStatus("");
    setProgress(0);
    setExtractProgress(0);
    setErrorMessage("");
    setSuccessMessage("");
  };

  const loadFile = async (pdfFile) => {
    const run = runRef.current + 1;
    runRef.current = run;
    setFile(pdfFile);
    setDoc(null);
    setScored(null);
    setResult(null);
    setCopied(false);
    setErrorMessage("");
    setSuccessMessage("");
    setIsExtracting(true);
    setExtractProgress(0);
    try {
      const extracted = await extractPdfText(pdfFile, (percent) => {
        if (runRef.current === run) setExtractProgress(percent);
      });
      if (runRef.current !== run) return;
      setDoc(extracted);
      if (extracted.totalWords === 0) {
        setSuccessMessage(
          "No selectable text was found in this PDF, it is probably a scanned document or made of images, so there is nothing to summarize yet. Run it through the OCR PDF tool first to add a text layer, then summarize the OCR result here."
        );
      }
    } catch (error) {
      console.error(error);
      if (runRef.current === run) {
        setErrorMessage(
          "That file could not be read. Please choose a valid, unprotected PDF."
        );
      }
    } finally {
      if (runRef.current === run) setIsExtracting(false);
    }
  };

  const handleFiles = (fileList) => {
    const picked = Array.from(fileList || []).find(
      (item) =>
        item.type === "application/pdf" ||
        item.name.toLowerCase().endsWith(".pdf")
    );
    if (!picked) {
      setErrorMessage("Please choose a PDF file to summarize.");
      return;
    }
    loadFile(picked);
  };

  const summarize = async () => {
    if (!doc || isSummarizing) return;
    const run = runRef.current;
    setErrorMessage("");
    setSuccessMessage("");
    setCopied(false);

    // Candidate sentences per page, so every pick keeps its page number.
    const seen = new Set();
    const candidates = [];
    let index = 0;
    for (const page of doc.pages) {
      for (const sentence of splitSentences(page.text.replace(/\n/g, " "))) {
        const text = sentence.trim();
        const key = text.toLowerCase();
        if (text.length < 40 || text.length > 320 || seen.has(key)) continue;
        seen.add(key);
        candidates.push({ text, page: page.page, index });
        index += 1;
      }
    }

    if (candidates.length < 3) {
      setErrorMessage(
        "This PDF has too little readable text to summarize. It may be mostly images, tables or very short lines. Try the OCR PDF tool if it is a scan, or choose a longer document."
      );
      return;
    }

    // Very long documents are sampled evenly across the whole file so
    // the summary still covers the start, middle and end.
    let considered = candidates;
    const sampled = candidates.length > MAX_CANDIDATES;
    if (sampled) {
      const step = candidates.length / MAX_CANDIDATES;
      considered = Array.from({ length: MAX_CANDIDATES }, (_, i) =>
        candidates[Math.floor(i * step)]
      );
    }

    setIsSummarizing(true);
    setStatus("Preparing the AI model");
    setProgress(0);
    try {
      const vectors = await embedTexts(
        considered.map((item) => item.text),
        (next) => {
          if (runRef.current === run) setStatus(next);
        },
        (percent) => {
          if (runRef.current === run) setProgress(percent);
        }
      );
      if (runRef.current !== run) return;

      const dims = vectors[0]?.length || 0;
      const centroid = new Float32Array(dims);
      for (const vector of vectors) {
        for (let i = 0; i < dims; i += 1) centroid[i] += vector[i];
      }
      for (let i = 0; i < dims; i += 1) centroid[i] /= vectors.length || 1;

      const maxIndex = candidates[candidates.length - 1].index || 1;
      const scoredSentences = considered.map((item, i) => ({
        ...item,
        // Closest to the document centre of meaning wins, with a small
        // bonus for early sentences where introductions usually sit.
        score: cosine(vectors[i], centroid) + 0.04 * (1 - item.index / maxIndex),
      }));

      const wanted =
        LENGTHS.find((option) => option.id === length)?.sentences || 10;
      setScored(scoredSentences);
      setResult(
        buildSummary(scoredSentences, wanted, {
          originalWords: doc.totalWords,
          candidateCount: candidates.length,
          consideredCount: considered.length,
          sampled,
        })
      );
      setSuccessMessage(
        sampled
          ? `Summary ready. This is a long document, so the AI read ${considered.length} sentences sampled evenly from ${candidates.length} across the whole file. The key sentences below are in the document's own words, with the page each one came from.`
          : "Summary ready. The key sentences below are in the document's own words, with the page each one came from. Switch Short, Medium or Detailed any time, it updates straight away."
      );
    } catch (error) {
      console.error(error);
      if (runRef.current === run) {
        setErrorMessage(
          "The AI model could not load or run. Check your connection for the first model download, then press Summarize again. Your PDF was not uploaded."
        );
      }
    } finally {
      if (runRef.current === run) {
        setIsSummarizing(false);
        setStatus("");
        setProgress(0);
      }
    }
  };

  const changeLength = (nextLength) => {
    setLength(nextLength);
    if (!scored || !result) return;
    const wanted =
      LENGTHS.find((option) => option.id === nextLength)?.sentences || 10;
    setResult(
      buildSummary(scored, wanted, {
        originalWords: result.originalWords,
        candidateCount: result.candidateCount,
        consideredCount: result.consideredCount,
        sampled: result.sampled,
      })
    );
  };

  const baseName = file
    ? file.name.replace(/\.pdf$/i, "").replace(/[^\w-]+/g, "-")
    : "document";

  const copySummary = async () => {
    if (!result) return;
    try {
      await navigator.clipboard.writeText(result.summaryText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setErrorMessage("Copy was blocked by the browser, download the .txt file instead.");
    }
  };

  const downloadSummary = () => {
    if (!result) return;
    const percentShorter =
      result.originalWords > 0
        ? Math.round((1 - result.summaryWords / result.originalWords) * 100)
        : 0;
    const grouped = groupByPage(result.sentences)
      .map(
        (group) =>
          `[Page ${group.page}] ${group.sentences.map((item) => item.text).join(" ")}`
      )
      .join("\n\n");
    const text = [
      `Summary of ${file?.name || "document"}`,
      `Original: ${result.originalWords} words. Summary: ${result.summaryWords} words (${percentShorter}% shorter).`,
      "",
      grouped,
      "",
      "Key sentences picked by AI in the document's own words, not rewritten. Check figures and details in the original before relying on them.",
      "Made free with DocuPulce, processed in the browser with no uploads.",
    ].join("\n");
    downloadBlob(
      new Blob([text], { type: "text/plain;charset=utf-8" }),
      `${baseName}-summary.txt`
    );
    setSuccessMessage("Summary downloaded as a .txt file, free with no watermark.");
  };

  const choiceButton = (active, onClick, label, sub) => (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`rounded-lg border px-1 py-1.5 text-[11px] font-bold leading-tight transition-colors ${
        active
          ? "border-tangerine-dream-500 bg-tangerine-dream-500/10 text-tangerine-dream-600 dark:text-tangerine-dream-400"
          : "border-line bg-app text-ink hover:bg-card-hover"
      }`}
    >
      {label}
      <span className="block text-[10px] font-semibold opacity-70">{sub}</span>
    </button>
  );

  const noText = doc && doc.totalWords === 0;
  const percentShorter =
    result && result.originalWords > 0
      ? Math.max(
          0,
          Math.round((1 - result.summaryWords / result.originalWords) * 100)
        )
      : 0;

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
            <Sparkles className="h-10 w-10" aria-hidden="true" />
          </div>
          <h2 className="text-xl font-bold text-ink sm:text-2xl">
            Drop your PDF here to summarize it with AI
          </h2>
          <p className="mx-auto mt-2 max-w-lg text-sm leading-relaxed text-ink-muted sm:mt-3 sm:text-base">
            Get the key sentences of a long report, article or chapter in
            seconds, each with its page number. The AI runs in your
            browser, your PDF is never uploaded. First use downloads the
            AI model (about 23 MB), then it is cached.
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
            <span>Zero uploads, the AI runs on your device</span>
          </p>
        </div>
      ) : (
        <ToolFullscreenPanel
          title="AI PDF Summarizer"
          subtitle={`${file.name} · ${formatFileSize(file.size)}${doc ? ` · ${doc.numPages} ${doc.numPages === 1 ? "page" : "pages"} · ${doc.totalWords} words` : ""}`}
          onClose={reset}
          tourSteps={[
            {
              selector: ".dp-fs-main",
              title: "Quick overview",
              text: "The AI reads your PDF on this device and picks the sentences that carry the main points, each shown with its page number. Your PDF is never uploaded. The model downloads once (about 23 MB), then it is cached.",
            },
            {
              selector: "[data-tour='summary-length'], [aria-label='Toggle options panel']",
              title: "Summary length",
              text: "Short keeps 5 key sentences, Medium 10 and Detailed 16. After summarizing you can switch length and the summary updates straight away. On a phone, open these options with the sliders button at the top.",
            },
            {
              selector: "[data-tour='summary-run'], [aria-label='Toggle options panel']",
              title: "Summarize",
              text: "Press Summarize PDF and the AI scores every sentence against the whole document. Very long files are sampled evenly from start to end so nothing is skipped over.",
            },
            {
              selector: "[data-tour='summary-download'], [aria-label='Toggle options panel']",
              title: "Copy or download",
              text: "Copy the summary into your notes or download it as a .txt file. It is a key sentence summary in the document's own words, not rewritten, so check figures in the original before relying on them.",
            },
          ]}
          sidebar={
            <>
              <div className="dp-fs-prop">
                <span className="dp-fs-prop-label">Your PDF</span>
                <div className="flex min-w-0 items-center gap-2.5">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-tangerine-dream-500/10 text-tangerine-dream-600 dark:text-tangerine-dream-400">
                    <FileText className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-ink">{file.name}</p>
                    <p className="text-xs text-ink-muted">
                      {formatFileSize(file.size)}
                      {doc
                        ? ` · ${doc.numPages} ${doc.numPages === 1 ? "page" : "pages"} · ${doc.totalWords} words`
                        : ""}
                    </p>
                  </div>
                </div>
              </div>
              <div className="dp-fs-prop" data-tour="summary-length">
                <span className="dp-fs-prop-label">Summary Length</span>
                <div className="grid grid-cols-3 gap-1.5">
                  {LENGTHS.map((option) =>
                    choiceButton(
                      length === option.id,
                      () => changeLength(option.id),
                      option.label,
                      `${option.sentences} sentences`
                    )
                  )}
                </div>
                <p className="text-xs leading-relaxed text-ink-muted">
                  First use downloads the AI model (about 23 MB), then it
                  is cached in your browser. Your PDF is never uploaded,
                  everything runs on your device.
                </p>
              </div>
              <div className="dp-fs-prop">
                <span className="dp-fs-prop-label">Good to know</span>
                <p className="text-xs leading-relaxed text-ink-muted">
                  This is a key sentence summary in the document&apos;s own
                  words, not rewritten text. Check figures, dates and
                  names in the original before relying on them.
                </p>
                {result?.sampled ? (
                  <p className="text-xs leading-relaxed text-ink-muted">
                    Long document: {result.consideredCount} sentences were
                    sampled evenly from {result.candidateCount} across the
                    whole file.
                  </p>
                ) : null}
              </div>
              <button
                type="button"
                onClick={() => inputRef.current?.click()}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-line bg-app px-3.5 py-2.5 text-sm font-semibold text-ink transition-colors hover:bg-card-hover"
              >
                <Upload className="h-4 w-4" aria-hidden="true" />
                <span className="whitespace-nowrap">Different PDF</span>
              </button>
              <div className="mt-auto flex flex-col gap-2">
                <button
                  type="button"
                  data-tour="summary-run"
                  disabled={!doc || noText || isExtracting || isSummarizing}
                  onClick={summarize}
                  className="dp-btn-action w-full justify-center disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {isSummarizing ? (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <Sparkles className="h-4 w-4" aria-hidden="true" />
                  )}
                  <span>{isSummarizing ? "Summarizing…" : result ? "Summarize Again" : "Summarize PDF"}</span>
                </button>
                <button
                  type="button"
                  disabled={!result || isSummarizing}
                  onClick={copySummary}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-line bg-app px-3.5 py-2.5 text-sm font-semibold text-ink transition-colors hover:bg-card-hover disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {copied ? (
                    <Check className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Copy className="h-4 w-4" aria-hidden="true" />
                  )}
                  <span>{copied ? "Copied" : "Copy Summary"}</span>
                </button>
                <button
                  type="button"
                  data-tour="summary-download"
                  disabled={!result || isSummarizing}
                  onClick={downloadSummary}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-line bg-app px-3.5 py-2.5 text-sm font-semibold text-ink transition-colors hover:bg-card-hover disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <Download className="h-4 w-4" aria-hidden="true" />
                  <span>Download .txt</span>
                </button>
                <button
                  type="button"
                  onClick={reset}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-line bg-app px-3.5 py-2.5 text-sm font-semibold text-ink transition-colors hover:bg-card-hover"
                >
                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                  <span>New File</span>
                </button>
              </div>
            </>
          }
        >
          <div className="dp-workspace space-y-6">
            {isExtracting ? (
              <div className="py-10 text-center">
                <BrandedLoader hideLabel />
                <p className="mt-4 text-sm font-medium text-ink">
                  Reading your PDF… {extractProgress}%
                </p>
                <div className="mx-auto mt-3 h-2 w-full max-w-md overflow-hidden rounded-full bg-app">
                  <div
                    className="h-full rounded-full bg-tangerine-dream-500 transition-all"
                    style={{ width: `${extractProgress}%` }}
                  />
                </div>
              </div>
            ) : isSummarizing ? (
              <div className="mx-auto w-full max-w-3xl rounded-2xl border border-line bg-card px-5 py-10 text-center shadow-sm">
                <Loader2
                  className="mx-auto h-8 w-8 animate-spin text-tangerine-dream-500"
                  aria-hidden="true"
                />
                <p className="mt-4 text-sm font-semibold text-ink">
                  {status || "Summarizing on your device"}
                  {progress ? `, ${progress}%` : ""}
                </p>
                <div className="mx-auto mt-3 h-2 w-full max-w-md overflow-hidden rounded-full bg-app">
                  <div
                    className="h-full rounded-full bg-tangerine-dream-500 transition-all"
                    style={{ width: `${Math.max(progress, 5)}%` }}
                  />
                </div>
                <p className="mx-auto mt-3 max-w-md text-xs leading-relaxed text-ink-muted">
                  First time takes longer while the AI model (about 23 MB)
                  downloads to your browser. After that it is cached and
                  runs straight away. Your PDF is not uploaded.
                </p>
              </div>
            ) : result ? (
              <section className="mx-auto w-full max-w-3xl overflow-hidden rounded-2xl border border-line bg-card shadow-[0_18px_45px_-24px_rgba(15,30,58,0.35)]">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-app/60 px-4 py-3 sm:px-5">
                  <p className="inline-flex flex-wrap items-center gap-2 text-xs font-bold uppercase tracking-widest text-ink-muted">
                    <Sparkles
                      className="h-4 w-4 text-tangerine-dream-500"
                      aria-hidden="true"
                    />
                    AI summary
                    <span className="normal-case tracking-normal text-ink-muted/80">
                      {result.sentences.length} key sentences
                    </span>
                  </p>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={copySummary}
                      className="inline-flex items-center gap-1.5 rounded-full border border-line bg-card px-3 py-1.5 text-xs font-bold text-ink transition-colors hover:bg-card-hover"
                    >
                      {copied ? (
                        <Check className="h-3.5 w-3.5 text-tea-green-600" aria-hidden="true" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      {copied ? "Copied" : "Copy"}
                    </button>
                    <button
                      type="button"
                      onClick={downloadSummary}
                      className="inline-flex items-center gap-1.5 rounded-full border border-line bg-card px-3 py-1.5 text-xs font-bold text-ink transition-colors hover:bg-card-hover"
                    >
                      <Download className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>.txt</span>
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-2 border-b border-line px-4 py-3 text-center sm:px-5">
                  <div>
                    <p className="text-base font-extrabold text-ink sm:text-lg">
                      {result.originalWords.toLocaleString()}
                    </p>
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-muted">
                      Original words
                    </p>
                  </div>
                  <div>
                    <p className="text-base font-extrabold text-tangerine-dream-600 dark:text-tangerine-dream-400 sm:text-lg">
                      {result.summaryWords.toLocaleString()}
                    </p>
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-muted">
                      Summary words
                    </p>
                  </div>
                  <div>
                    <p className="text-base font-extrabold text-tea-green-600 dark:text-tea-green-400 sm:text-lg">
                      {percentShorter}%
                    </p>
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-muted">
                      Shorter
                    </p>
                  </div>
                </div>
                <div className="select-text space-y-4 px-5 py-5 sm:px-7 sm:py-6 [-webkit-user-select:text]">
                  {groupByPage(result.sentences).map((group) => (
                    <p
                      key={`${group.page}-${group.sentences[0].index}`}
                      className="text-[0.95rem] leading-relaxed text-ink"
                    >
                      <span className="mr-2 inline-flex translate-y-[-1px] items-center rounded-full bg-tangerine-dream-500/10 px-2 py-0.5 align-middle text-[11px] font-bold text-tangerine-dream-600 dark:text-tangerine-dream-400">
                        Page {group.page}
                      </span>
                      {group.sentences.map((item) => item.text).join(" ")}
                    </p>
                  ))}
                  <p className="border-t border-line pt-3 text-xs leading-relaxed text-ink-muted">
                    Key sentences in the document&apos;s own words, not
                    rewritten. Check figures, dates and names in the
                    original before relying on them.
                    {result.sampled
                      ? ` This long document was sampled evenly, ${result.consideredCount} of ${result.candidateCount} sentences were read.`
                      : ""}
                  </p>
                </div>
              </section>
            ) : doc && !noText ? (
              <section className="mx-auto w-full max-w-3xl rounded-2xl border border-line bg-card px-5 py-6 text-center shadow-sm sm:px-7">
                <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-tangerine-dream-500/10 text-tangerine-dream-600 dark:text-tangerine-dream-400">
                  <Sparkles className="h-6 w-6" aria-hidden="true" />
                </span>
                <h3 className="mt-3 text-lg font-bold text-ink">
                  {doc.numPages} {doc.numPages === 1 ? "page" : "pages"},{" "}
                  {doc.totalWords.toLocaleString()} words read
                </h3>
                <p className="mx-auto mt-2 max-w-lg text-sm leading-relaxed text-ink-muted">
                  Pick Short, Medium or Detailed in the options, then press
                  Summarize. The AI picks the sentences that carry the main
                  points and shows the page each one came from. First use
                  downloads the model (about 23 MB), then it is cached.
                  Your PDF never leaves this device.
                </p>
                <button
                  type="button"
                  onClick={summarize}
                  className="dp-btn-action mx-auto mt-5 justify-center"
                >
                  <Sparkles className="h-4 w-4" aria-hidden="true" />
                  <span>Summarize PDF</span>
                </button>
              </section>
            ) : null}

            {successMessage && !isExtracting && !isSummarizing ? (
              <p className="mx-auto w-full max-w-3xl rounded-lg border border-tea-green-500/40 bg-tea-green-500/10 px-4 py-3 text-sm font-medium text-tea-green-700 dark:text-tea-green-300">
                {successMessage}
              </p>
            ) : null}
            {errorMessage ? (
              <p className="mx-auto w-full max-w-3xl rounded-lg border border-tangerine-dream-500/40 bg-tangerine-dream-500/10 px-4 py-3 text-sm font-medium text-tangerine-dream-600 dark:text-tangerine-dream-400">
                {errorMessage}
              </p>
            ) : null}

            {!isExtracting ? <PdfFirstPagePreview file={file} /> : null}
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

/** Group ordered sentences into one paragraph per page. */
function groupByPage(sentences) {
  const groups = [];
  for (const item of sentences) {
    const last = groups[groups.length - 1];
    if (last && last.page === item.page) last.sentences.push(item);
    else groups.push({ page: item.page, sentences: [item] });
  }
  return groups;
}
