"use client";

import { useEffect, useRef, useState } from "react";
import BrandedLoader from "@/components/ui/BrandedLoader";
import StatusToast from "@/components/ui/StatusToast";
import {
  Upload,
  Loader2,
  ShieldCheck,
  RotateCcw,
  FileText,
  MessageSquareText,
  Send,
  Sparkles,
  Copy,
  Check,
  ScanText,
  Trash2,
} from "lucide-react";
import { formatFileSize } from "@/lib/pdf-helpers";
import {
  extractPdfText,
  chunkPages,
  embedTexts,
  cosine,
} from "@/lib/ai-text-tools";
import ToolFullscreenPanel from "@/components/tools/ToolFullscreenPanel";

const STARTER_QUESTIONS = [
  "What is this document about?",
  "What are the key dates and deadlines?",
  "What amounts, prices or payments are mentioned?",
  "Who is responsible for what?",
];

export default function AskPdfTool() {
  const inputRef = useRef(null);
  const chunksRef = useRef([]);
  const vectorsRef = useRef(null);
  const lastAnswerRef = useRef(null);
  const runSignal = useRef({ cancelled: false });

  const [file, setFile] = useState(null);
  const [docInfo, setDocInfo] = useState(null); // { numPages, totalWords, passageCount }
  const [noText, setNoText] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [isReading, setIsReading] = useState(false);
  const [readProgress, setReadProgress] = useState(0);
  const [question, setQuestion] = useState("");
  const [isAsking, setIsAsking] = useState(false);
  const [status, setStatus] = useState("");
  const [embedProgress, setEmbedProgress] = useState(null);
  const [history, setHistory] = useState([]); // [{ id, question, weak, results }]
  const [copiedKey, setCopiedKey] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  useEffect(() => {
    if (history.length) {
      lastAnswerRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "nearest",
      });
    }
  }, [history.length]);

  const readFile = async (pdfFile) => {
    runSignal.current = { cancelled: false };
    const signal = runSignal.current;
    chunksRef.current = [];
    vectorsRef.current = null;
    setFile(pdfFile);
    setDocInfo(null);
    setNoText(false);
    setHistory([]);
    setQuestion("");
    setStatus("");
    setEmbedProgress(null);
    setErrorMessage("");
    setSuccessMessage("");
    setIsReading(true);
    setReadProgress(0);
    try {
      const { pages, totalWords, numPages } = await extractPdfText(
        pdfFile,
        (percent) => {
          if (!signal.cancelled) setReadProgress(percent);
        }
      );
      if (signal.cancelled) return;
      const chunks = chunkPages(pages);
      chunksRef.current = chunks;
      setDocInfo({ numPages, totalWords, passageCount: chunks.length });
      if (!totalWords || !chunks.length) {
        setNoText(true);
        return;
      }
      setSuccessMessage(
        `Read ${numPages} ${numPages === 1 ? "page" : "pages"} (${totalWords} words). Ask a question below and the exact passages that answer it will be shown with page numbers.`
      );
    } catch (error) {
      console.error(error);
      if (!signal.cancelled) {
        setErrorMessage(
          "That file could not be read. Please choose a valid, unprotected PDF."
        );
        setNoText(true);
      }
    } finally {
      if (!signal.cancelled) setIsReading(false);
    }
  };

  const handleFiles = (fileList) => {
    const picked = Array.from(fileList || []).find(
      (item) =>
        item.type === "application/pdf" ||
        item.name.toLowerCase().endsWith(".pdf")
    );
    if (!picked) {
      setErrorMessage("Please choose a PDF file to ask questions about.");
      return;
    }
    readFile(picked);
  };

  const ask = async (rawQuestion) => {
    const asked = String(rawQuestion || "").trim();
    if (!asked || isAsking || isReading || noText || !chunksRef.current.length) {
      return;
    }
    const signal = runSignal.current;
    setIsAsking(true);
    setErrorMessage("");
    setEmbedProgress(null);
    try {
      if (!vectorsRef.current) {
        setStatus("Preparing your PDF for questions");
        vectorsRef.current = await embedTexts(
          chunksRef.current.map((chunk) => chunk.text),
          (next) => {
            if (!signal.cancelled) setStatus(next);
          },
          (percent) => {
            if (!signal.cancelled) setEmbedProgress(percent);
          }
        );
        if (signal.cancelled) return;
      }
      setStatus("Searching your PDF for the best passages");
      setEmbedProgress(null);
      const [questionVector] = await embedTexts([asked], (next) => {
        if (!signal.cancelled) setStatus(next);
      });
      if (signal.cancelled) return;
      const ranked = chunksRef.current
        .map((chunk, index) => ({
          text: chunk.text,
          page: chunk.page,
          score: cosine(questionVector, vectorsRef.current[index]),
        }))
        .sort((a, b) => b.score - a.score)
        .slice(0, 4);
      const weak = !ranked.length || ranked[0].score < 0.25;
      setHistory((prev) => [
        ...prev,
        {
          id: `${Date.now()}-${prev.length}`,
          question: asked,
          weak,
          results: ranked,
        },
      ]);
      setQuestion("");
    } catch (error) {
      console.error(error);
      if (!signal.cancelled) {
        vectorsRef.current = null;
        setErrorMessage(
          "The question could not be answered. Check your connection for the first AI model download, then ask again."
        );
      }
    } finally {
      if (!signal.cancelled) {
        setIsAsking(false);
        setStatus("");
        setEmbedProgress(null);
      }
    }
  };

  const copyPassage = async (key, text, page) => {
    try {
      await navigator.clipboard.writeText(`${text} (Page ${page})`);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(""), 2000);
    } catch {
      setErrorMessage("Copy was blocked by the browser. Select the passage text and copy it manually.");
    }
  };

  const reset = () => {
    runSignal.current.cancelled = true;
    chunksRef.current = [];
    vectorsRef.current = null;
    setFile(null);
    setDocInfo(null);
    setNoText(false);
    setHistory([]);
    setQuestion("");
    setStatus("");
    setEmbedProgress(null);
    setIsReading(false);
    setIsAsking(false);
    setReadProgress(0);
    setErrorMessage("");
    setSuccessMessage("");
  };

  const canAsk = Boolean(file && docInfo && !noText && !isReading);

  return (
    <div className="space-y-6">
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
            <MessageSquareText className="h-8 w-8" aria-hidden="true" />
          </div>
          <h2 className="text-2xl font-extrabold tracking-tight text-ink sm:text-4xl">
            Drop a PDF here and ask it questions
          </h2>
          <p className="mx-auto mt-2 max-w-lg text-sm leading-relaxed text-ink-muted sm:mt-3 sm:text-base">
            Ask about contracts, notes, reports and books, and get the exact
            passages that answer you, with page numbers. Free AI runs in
            your browser, your PDF is never uploaded. First question
            downloads the AI model (about 23 MB) once, then it is cached.
          </p>
          <div className="mt-6">
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              className="dp-btn-primary"
            >
              <Upload className="h-4 w-4" aria-hidden="true" />
              <span>Select PDF File</span>
            </button>
          </div>
          <div className="mt-5 inline-flex items-center gap-1.5 rounded-full border border-tea-green-500/35 bg-tea-green-500/10 px-3.5 py-1 text-xs font-semibold text-tea-green-700 dark:border-tea-green-400/30 dark:bg-tea-green-400/10 dark:text-tea-green-300">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            <span>100% Local Browser Processing</span>
          </div>
        </div>
      ) : (
        <ToolFullscreenPanel
          title="Ask PDF"
          subtitle={`${file.name} · ${formatFileSize(file.size)}${docInfo ? ` · ${docInfo.numPages} ${docInfo.numPages === 1 ? "page" : "pages"}` : ""}`}
          onClose={reset}
          tourSteps={[
            {
              selector: ".dp-fs-main",
              title: "Quick overview",
              text: "Type a question about your PDF and the exact passages that answer it appear here with page numbers. Your PDF is never uploaded, the AI model downloads to your browser the first time, then it is cached.",
            },
            {
              selector: "[data-tour='ask-input']",
              title: "Ask a question",
              text: "Ask in your own words, or tap a starter question. The first question takes longer while the AI model (about 23 MB) downloads and reads your PDF, follow-up questions are fast.",
            },
            {
              selector: "[data-tour='ask-results']",
              title: "Exact passages, with pages",
              text: "Answers are quoted word for word from your PDF, ranked by relevance, each with its page number so you can check the source. Nothing is invented. If no clear match exists, weak matches are labelled as weak.",
            },
            {
              selector: "[data-tour='ask-how'], [aria-label='Toggle options panel']",
              title: "How it works",
              text: "This side panel explains the honest limits and holds the New PDF and Clear Questions buttons. On a phone, open it with the sliders button at the top.",
            },
          ]}
          sidebar={
            <>
              <div className="dp-fs-prop">
                <p className="dp-fs-prop-label">File</p>
                <h2 className="truncate text-base font-extrabold tracking-tight text-ink">
                  {file.name}
                </h2>
                <p className="text-xs text-ink-muted">
                  {formatFileSize(file.size)}
                  {docInfo
                    ? ` · ${docInfo.numPages} ${docInfo.numPages === 1 ? "page" : "pages"} · ${docInfo.totalWords} words`
                    : ""}
                </p>
              </div>
              <div className="dp-fs-prop" data-tour="ask-how">
                <span className="dp-fs-prop-label">How It Works</span>
                <p className="text-xs leading-relaxed text-ink-muted">
                  Ask in your own words. The AI finds the exact passages in
                  your PDF that match your question and shows them quoted,
                  with page numbers and a relevance score. It does not
                  invent answers, so if the PDF does not cover something,
                  you will be told no clear match was found.
                </p>
                <p className="text-xs leading-relaxed text-ink-muted">
                  First question downloads the AI model (about 23 MB) once,
                  then your browser caches it and follow-up questions are
                  fast. Your PDF is never uploaded.
                </p>
              </div>
              {isAsking ? (
                <div className="dp-fs-prop">
                  <span className="dp-fs-prop-label">Working</span>
                  <p className="inline-flex items-start gap-2 text-xs font-semibold leading-relaxed text-ink">
                    <Loader2 className="mt-0.5 h-3.5 w-3.5 shrink-0 animate-spin text-tangerine-dream-500" aria-hidden="true" />
                    <span>
                      {status || "Searching your PDF"}
                      {embedProgress !== null ? `, ${embedProgress}%` : ""}
                    </span>
                  </p>
                  {embedProgress !== null ? (
                    <div className="h-2 w-full overflow-hidden rounded-full bg-line">
                      <div
                        className="h-full rounded-full bg-tangerine-dream-500 transition-all"
                        style={{ width: `${embedProgress}%` }}
                      />
                    </div>
                  ) : null}
                </div>
              ) : null}
              <p className="text-xs leading-relaxed text-ink-muted">
                {noText
                  ? "No readable text was found in this PDF, so questions cannot be answered yet. See the note in the middle."
                  : history.length
                    ? `${history.length} ${history.length === 1 ? "question" : "questions"} asked. Follow-ups are fast, the PDF is already prepared.`
                    : "Tip: ask one thing at a time, like a date, a price or a rule, for the sharpest passages."}
              </p>
              <div className="mt-auto flex flex-col gap-2">
                <button
                  type="button"
                  onClick={() => inputRef.current?.click()}
                  disabled={isReading || isAsking}
                  className="dp-btn-action w-full justify-center disabled:opacity-60"
                >
                  <Upload className="h-4 w-4" aria-hidden="true" />
                  <span>New PDF</span>
                </button>
                <button
                  type="button"
                  disabled={!history.length || isAsking}
                  onClick={() => setHistory([])}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-line bg-app px-3.5 py-2.5 text-sm font-semibold text-ink transition-colors hover:bg-card-hover disabled:opacity-60"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                  <span>Clear Questions</span>
                </button>
                <button
                  type="button"
                  onClick={reset}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-line bg-app px-3.5 py-2.5 text-sm font-semibold text-ink transition-colors hover:bg-card-hover"
                >
                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                  <span>Start Over</span>
                </button>
              </div>
            </>
          }
        >
          <div className="dp-workspace space-y-5">
            {isReading ? (
              <div className="mx-auto w-full max-w-3xl rounded-2xl border border-line bg-card px-5 py-10 text-center shadow-sm">
                <BrandedLoader hideLabel />
                <p className="mt-4 text-sm font-semibold text-ink">
                  Reading your PDF… {readProgress}%
                </p>
                <div className="mx-auto mt-3 h-2 w-full max-w-md overflow-hidden rounded-full bg-app">
                  <div
                    className="h-full rounded-full bg-tangerine-dream-500 transition-all"
                    style={{ width: `${readProgress}%` }}
                  />
                </div>
                <p className="mx-auto mt-3 max-w-md text-xs leading-relaxed text-ink-muted">
                  The text is read on your device. Your PDF is not uploaded.
                </p>
              </div>
            ) : noText ? (
              <section className="mx-auto w-full max-w-3xl rounded-2xl border border-tangerine-dream-500/40 bg-tangerine-dream-500/10 px-5 py-8 text-center">
                <ScanText className="mx-auto h-9 w-9 text-tangerine-dream-500" aria-hidden="true" />
                <h3 className="mt-3 text-base font-bold text-ink">
                  No readable text in this PDF
                </h3>
                <p className="mx-auto mt-1.5 max-w-lg text-sm leading-relaxed text-ink-muted">
                  This PDF is probably a scan or made of images, so there is
                  no text to search. Run it through the OCR PDF tool first
                  to make the text readable, then bring the OCR result back
                  here and ask your questions.
                </p>
                <button
                  type="button"
                  onClick={() => inputRef.current?.click()}
                  className="dp-btn-primary mt-5"
                >
                  <Upload className="h-4 w-4" aria-hidden="true" />
                  <span>Choose a Different PDF</span>
                </button>
              </section>
            ) : (
              <>
                <p className="mx-auto flex w-full max-w-3xl items-start gap-2.5 rounded-lg border border-tea-green-500/40 bg-tea-green-500/10 px-4 py-3 text-sm font-medium leading-relaxed text-tea-green-700 dark:text-tea-green-300">
                  <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>
                    Honest answers: this tool finds exact passages from your
                    PDF and shows them with page numbers. It does not invent
                    answers, so always check the quoted page before you rely
                    on it.
                  </span>
                </p>

                <div className="mx-auto w-full max-w-3xl space-y-6" data-tour="ask-results">
                  {history.length === 0 ? (
                    <section className="rounded-2xl border border-dashed border-line bg-card/60 px-5 py-8 text-center">
                      <MessageSquareText className="mx-auto h-8 w-8 text-tangerine-dream-500" aria-hidden="true" />
                      <h3 className="mt-3 text-base font-bold text-ink">
                        What do you want to know?
                      </h3>
                      <p className="mx-auto mt-1.5 max-w-md text-sm leading-relaxed text-ink-muted">
                        Type a question below, or start with one of these.
                        The first question downloads the AI model (about
                        23 MB) once, then it is cached.
                      </p>
                    </section>
                  ) : (
                    history.map((entry, entryIndex) => (
                      <div
                        key={entry.id}
                        ref={entryIndex === history.length - 1 ? lastAnswerRef : null}
                        className="space-y-3"
                      >
                        <div className="flex justify-end">
                          <p className="max-w-[85%] select-text rounded-2xl rounded-br-md bg-tangerine-dream-500 px-4 py-2.5 text-sm font-semibold leading-relaxed text-white shadow-sm [-webkit-user-select:text]">
                            {entry.question}
                          </p>
                        </div>
                        {entry.weak ? (
                          <p className="rounded-lg border border-tangerine-dream-500/40 bg-tangerine-dream-500/10 px-4 py-3 text-sm font-medium leading-relaxed text-tangerine-dream-600 dark:text-tangerine-dream-400">
                            No clear match found in this PDF. The closest
                            passages are shown below as weak matches, check
                            them carefully, they may not answer your question.
                            Try asking with different words.
                          </p>
                        ) : null}
                        <div className="space-y-2.5">
                          {entry.results.map((passage, passageIndex) => {
                            const copyKey = `${entry.id}-${passageIndex}`;
                            const relevance = Math.max(
                              0,
                              Math.min(100, Math.round(passage.score * 100))
                            );
                            return (
                              <article
                                key={copyKey}
                                className="rounded-2xl border border-line bg-card px-4 py-3.5 shadow-sm sm:px-5"
                              >
                                <div className="mb-2 flex flex-wrap items-center gap-2">
                                  <span className="inline-flex items-center gap-1 rounded-full bg-tangerine-dream-500 px-2.5 py-0.5 text-[11px] font-bold text-white">
                                    <FileText className="h-3 w-3" aria-hidden="true" />
                                    Page {passage.page}
                                  </span>
                                  <span className="rounded-full bg-app px-2.5 py-0.5 text-[11px] font-bold text-ink-muted">
                                    {relevance}% relevance
                                  </span>
                                  {entry.weak ? (
                                    <span className="rounded-full border border-tangerine-dream-500/50 px-2.5 py-0.5 text-[11px] font-bold text-tangerine-dream-600 dark:text-tangerine-dream-400">
                                      Weak match
                                    </span>
                                  ) : null}
                                  <button
                                    type="button"
                                    onClick={() =>
                                      copyPassage(copyKey, passage.text, passage.page)
                                    }
                                    className="ml-auto inline-flex items-center gap-1 rounded-full border border-line bg-card px-2.5 py-1 text-[11px] font-bold text-ink transition-colors hover:bg-card-hover"
                                  >
                                    {copiedKey === copyKey ? (
                                      <Check className="h-3 w-3 text-tea-green-600 dark:text-tea-green-400" aria-hidden="true" />
                                    ) : (
                                      <Copy className="h-3 w-3" aria-hidden="true" />
                                    )}
                                    {copiedKey === copyKey ? "Copied" : "Copy"}
                                  </button>
                                </div>
                                <blockquote className="select-text border-l-[3px] border-tangerine-dream-500/60 pl-3.5 text-sm leading-relaxed text-ink [-webkit-user-select:text]">
                                  {passage.text}
                                </blockquote>
                              </article>
                            );
                          })}
                        </div>
                      </div>
                    ))
                  )}

                  {isAsking ? (
                    <div className="rounded-2xl border border-line bg-card px-5 py-6 text-center shadow-sm">
                      <BrandedLoader hideLabel />
                      <p className="mt-3 text-sm font-semibold text-ink">
                        {status || "Searching your PDF"}
                        {embedProgress !== null ? `, ${embedProgress}%` : ""}
                      </p>
                      {embedProgress !== null ? (
                        <div className="mx-auto mt-3 h-2 w-full max-w-md overflow-hidden rounded-full bg-app">
                          <div
                            className="h-full rounded-full bg-tangerine-dream-500 transition-all"
                            style={{ width: `${embedProgress}%` }}
                          />
                        </div>
                      ) : null}
                      <p className="mx-auto mt-2 max-w-md text-xs leading-relaxed text-ink-muted">
                        First question takes longer while the AI model
                        downloads and reads your PDF. After that, follow-up
                        questions are fast.
                      </p>
                    </div>
                  ) : null}
                </div>

                <div className="mx-auto w-full max-w-3xl space-y-3">
                  <div className="flex flex-wrap gap-1.5" aria-label="Starter questions">
                    {STARTER_QUESTIONS.map((starter) => (
                      <button
                        key={starter}
                        type="button"
                        disabled={!canAsk || isAsking}
                        onClick={() => ask(starter)}
                        className="inline-flex items-center gap-1.5 rounded-full border border-line bg-card px-3 py-1.5 text-xs font-semibold text-ink transition-colors hover:border-tangerine-dream-400 hover:bg-tangerine-dream-500/10 disabled:opacity-60"
                      >
                        <Sparkles className="h-3.5 w-3.5 text-tangerine-dream-500" aria-hidden="true" />
                        {starter}
                      </button>
                    ))}
                  </div>
                  <form
                    data-tour="ask-input"
                    onSubmit={(e) => {
                      e.preventDefault();
                      ask(question);
                    }}
                    className="flex items-center gap-2 rounded-2xl border border-line bg-card p-2 shadow-sm focus-within:border-tangerine-dream-400"
                  >
                    <label htmlFor="ask-pdf-question" className="sr-only">
                      Your question about this PDF
                    </label>
                    <input
                      id="ask-pdf-question"
                      type="text"
                      value={question}
                      onChange={(e) => setQuestion(e.target.value)}
                      disabled={!canAsk || isAsking}
                      placeholder="Ask about dates, prices, rules, names…"
                      className="min-w-0 flex-1 bg-transparent px-2.5 py-2 text-sm text-ink outline-none placeholder:text-ink-muted disabled:opacity-60"
                    />
                    <button
                      type="submit"
                      disabled={!canAsk || isAsking || !question.trim()}
                      className="dp-btn-action shrink-0 justify-center disabled:opacity-60"
                    >
                      {isAsking ? (
                        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      ) : (
                        <Send className="h-4 w-4" aria-hidden="true" />
                      )}
                      <span>{isAsking ? "Asking…" : "Ask"}</span>
                    </button>
                  </form>
                </div>
              </>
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
