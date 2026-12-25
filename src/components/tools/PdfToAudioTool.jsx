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
  Headphones,
  Volume2,
  Scissors,
  TriangleAlert,
} from "lucide-react";
import { formatFileSize } from "@/lib/pdf-helpers";
import { downloadBlob } from "@/lib/zip-store";
import {
  extractPdfText,
  synthesizeSpeech,
  KOKORO_VOICES,
} from "@/lib/ai-text-tools";
import ToolFullscreenPanel from "@/components/tools/ToolFullscreenPanel";
import PdfFirstPagePreview from "@/components/tools/PdfFirstPagePreview";

const MAX_CHARS = 12000;
const WORDS_PER_MINUTE = 150;

function countWords(text) {
  const clean = String(text || "").trim();
  return clean ? clean.split(/\s+/).length : 0;
}

function formatDuration(seconds) {
  const total = Math.max(0, Math.round(seconds || 0));
  const minutes = Math.floor(total / 60);
  const rest = total % 60;
  if (minutes === 0) return `${rest} seconds`;
  return `${minutes} min ${String(rest).padStart(2, "0")} sec`;
}

function formatEstimate(words) {
  if (!words) return "0 min";
  const minutes = words / WORDS_PER_MINUTE;
  if (minutes < 1) return `about ${Math.max(5, Math.round(minutes * 60))} seconds`;
  return `about ${minutes < 10 ? minutes.toFixed(1) : Math.round(minutes)} min`;
}

export default function PdfToAudioTool() {
  const inputRef = useRef(null);
  const runRef = useRef(0);
  const [file, setFile] = useState(null);
  const [doc, setDoc] = useState(null); // { pages, totalWords, numPages }
  const [text, setText] = useState("");
  const [voice, setVoice] = useState(KOKORO_VOICES[0].id);
  const [result, setResult] = useState(null); // { blob, duration, url, text, voice }
  const [isDragging, setIsDragging] = useState(false);
  const [isExtracting, setIsExtracting] = useState(false);
  const [extractProgress, setExtractProgress] = useState(0);
  const [isGenerating, setIsGenerating] = useState(false);
  const [status, setStatus] = useState("");
  const [progress, setProgress] = useState(0);
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  const clearResult = () => {
    setResult((prev) => {
      if (prev?.url) URL.revokeObjectURL(prev.url);
      return null;
    });
  };

  const reset = () => {
    runRef.current += 1;
    clearResult();
    setFile(null);
    setDoc(null);
    setText("");
    setIsExtracting(false);
    setIsGenerating(false);
    setStatus("");
    setProgress(0);
    setExtractProgress(0);
    setErrorMessage("");
    setSuccessMessage("");
  };

  const loadFile = async (pdfFile) => {
    const run = runRef.current + 1;
    runRef.current = run;
    clearResult();
    setFile(pdfFile);
    setDoc(null);
    setText("");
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
      const joined = extracted.pages
        .map((page) => page.text.trim())
        .filter(Boolean)
        .join("\n\n")
        .replace(/\n{3,}/g, "\n\n")
        .trim();
      setText(joined);
      if (extracted.totalWords === 0) {
        setSuccessMessage(
          "No selectable text was found in this PDF, it is probably a scanned document or made of images, so there is nothing to read aloud yet. Run it through the OCR PDF tool first to add a text layer, then bring the OCR result here."
        );
      } else if (joined.length > MAX_CHARS) {
        setSuccessMessage(
          `Text read from ${extracted.numPages} ${extracted.numPages === 1 ? "page" : "pages"}. It is longer than the ${MAX_CHARS.toLocaleString()} character limit for one audio file, so trim it in the box below before generating. Nothing is cut off silently.`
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
      setErrorMessage("Please choose a PDF file to turn into audio.");
      return;
    }
    loadFile(picked);
  };

  const chars = text.length;
  const words = countWords(text);
  const overLimit = chars > MAX_CHARS;
  const noText = doc && doc.totalWords === 0;
  const canGenerate =
    Boolean(doc) && !noText && !isExtracting && !isGenerating && words > 0 && !overLimit;
  const resultStale =
    result && (result.text !== text.trim() || result.voice !== voice);
  const voiceLabel =
    KOKORO_VOICES.find((option) => option.id === voice)?.label || voice;

  const generate = async () => {
    if (isGenerating) return;
    const clean = text.trim();
    if (!clean) {
      setErrorMessage("There is no text to read aloud. Add some text in the box first.");
      return;
    }
    if (clean.length > MAX_CHARS) {
      setErrorMessage(
        `This text is ${clean.length.toLocaleString()} characters, over the ${MAX_CHARS.toLocaleString()} character limit for one audio file. Trim it down, for example keep one chapter at a time, then press Generate Audio again.`
      );
      return;
    }
    const run = runRef.current;
    setErrorMessage("");
    setSuccessMessage("");
    setIsGenerating(true);
    setStatus("Preparing the voice model");
    setProgress(0);
    try {
      const audio = await synthesizeSpeech(clean, {
        voice,
        onStatus: (next) => {
          if (runRef.current === run) setStatus(next);
        },
        onProgress: (percent) => {
          if (runRef.current === run) setProgress(percent);
        },
      });
      if (runRef.current !== run) {
        if (audio.url) URL.revokeObjectURL(audio.url);
        return;
      }
      setResult((prev) => {
        if (prev?.url) URL.revokeObjectURL(prev.url);
        return { ...audio, text: clean, voice };
      });
      setSuccessMessage(
        `Audio ready, ${formatDuration(audio.duration)} in the ${voiceLabel} voice. Press play to listen, or download the WAV file free with no watermark.`
      );
    } catch (error) {
      console.error(error);
      if (runRef.current === run) {
        setErrorMessage(
          "The voice model could not load or run. Check your connection for the first model download (about 93 MB), then press Generate Audio again. Your text was not uploaded."
        );
      }
    } finally {
      if (runRef.current === run) {
        setIsGenerating(false);
        setStatus("");
        setProgress(0);
      }
    }
  };

  const baseName = file
    ? file.name.replace(/\.pdf$/i, "").replace(/[^\w-]+/g, "-")
    : "document";

  const downloadAudio = () => {
    if (!result) return;
    downloadBlob(result.blob, `${baseName}.wav`);
    setSuccessMessage(
      `Audio downloaded as ${baseName}.wav (${formatFileSize(result.blob.size)}), free with no watermark.`
    );
  };

  const trimToLimit = () => {
    setText((prev) => prev.slice(0, MAX_CHARS).trimEnd());
    setErrorMessage("");
    setSuccessMessage(
      `Kept the first ${MAX_CHARS.toLocaleString()} characters. Check the end of the text, then press Generate Audio. For the rest of the document, generate it as a second audio file.`
    );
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
            <Headphones className="h-10 w-10" aria-hidden="true" />
          </div>
          <h2 className="text-xl font-bold text-ink sm:text-2xl">
            Drop your PDF here to listen to it as audio
          </h2>
          <p className="mx-auto mt-2 max-w-lg text-sm leading-relaxed text-ink-muted sm:mt-3 sm:text-base">
            Turn notes, articles and chapters into natural English speech
            you can play or download as WAV. The voice AI runs in your
            browser, your PDF and text are never uploaded. First use
            downloads the voice model (about 93 MB), then it is cached.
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
            <span>Zero uploads, the voice is made on your device</span>
          </p>
        </div>
      ) : (
        <ToolFullscreenPanel
          title="PDF to Audio"
          subtitle={`${file.name} · ${formatFileSize(file.size)}${doc ? ` · ${doc.numPages} ${doc.numPages === 1 ? "page" : "pages"} · ${doc.totalWords} words` : ""}`}
          onClose={reset}
          tourSteps={[
            {
              selector: ".dp-fs-main",
              title: "Quick overview",
              text: "Your PDF text appears in the box, ready to trim or fix before it is read aloud. The English voice AI runs on this device, your text is never uploaded. The voice model downloads once (about 93 MB), then it is cached.",
            },
            {
              selector: "[data-tour='audio-voice'], [aria-label='Toggle options panel']",
              title: "Pick a voice",
              text: "Choose a US or British, female or male neural voice. These are English voices, Urdu or Hindi script text will not read correctly. On a phone, open these options with the sliders button at the top.",
            },
            {
              selector: "[data-tour='audio-text']",
              title: "Check the text",
              text: `Edit anything you do not want read out, like page numbers or headers. One audio file holds up to ${MAX_CHARS.toLocaleString()} characters, about 13 minutes of speech, longer text must be trimmed first.`,
            },
            {
              selector: "[data-tour='audio-generate'], [aria-label='Toggle options panel']",
              title: "Generate and download",
              text: "Press Generate Audio, then play it right here or download the WAV file. Longer text takes longer to generate on your device.",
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
              <div className="dp-fs-prop" data-tour="audio-voice">
                <span className="dp-fs-prop-label">Voice</span>
                <select
                  value={voice}
                  onChange={(e) => setVoice(e.target.value)}
                  disabled={isGenerating}
                  aria-label="Voice"
                  className="w-full rounded-xl border border-line bg-app px-3 py-2.5 text-sm font-semibold text-ink disabled:opacity-60"
                >
                  {KOKORO_VOICES.map((option) => (
                    <option key={option.id} value={option.id}>
                      {option.label}
                    </option>
                  ))}
                </select>
                <p className="text-xs leading-relaxed text-ink-muted">
                  Natural English neural voices. Urdu or Hindi script text
                  will not read correctly with these voices, English text
                  works best.
                </p>
              </div>
              <div className="dp-fs-prop">
                <span className="dp-fs-prop-label">Length</span>
                <p className="text-xs leading-relaxed text-ink-muted">
                  {chars.toLocaleString()} of {MAX_CHARS.toLocaleString()}{" "}
                  characters, {words.toLocaleString()} words,{" "}
                  {formatEstimate(words)} of speech.
                </p>
                <div className="h-2 w-full overflow-hidden rounded-full bg-app">
                  <div
                    className={`h-full rounded-full transition-all ${
                      overLimit ? "bg-red-500" : "bg-tangerine-dream-500"
                    }`}
                    style={{
                      width: `${Math.min(100, (chars / MAX_CHARS) * 100)}%`,
                    }}
                  />
                </div>
                <p className="text-xs leading-relaxed text-ink-muted">
                  First use downloads the voice model (about 93 MB), then
                  it is cached in your browser. Your text is never
                  uploaded.
                </p>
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
                  data-tour="audio-generate"
                  disabled={!canGenerate}
                  onClick={generate}
                  className="dp-btn-action w-full justify-center disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {isGenerating ? (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <Volume2 className="h-4 w-4" aria-hidden="true" />
                  )}
                  <span>{isGenerating ? "Generating…" : result ? "Generate Again" : "Generate Audio"}</span>
                </button>
                <button
                  type="button"
                  data-tour="audio-download"
                  disabled={!result || isGenerating}
                  onClick={downloadAudio}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-line bg-app px-3.5 py-2.5 text-sm font-semibold text-ink transition-colors hover:bg-card-hover disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <Download className="h-4 w-4" aria-hidden="true" />
                  <span>Download WAV</span>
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
                  Reading text from your PDF… {extractProgress}%
                </p>
                <div className="mx-auto mt-3 h-2 w-full max-w-md overflow-hidden rounded-full bg-app">
                  <div
                    className="h-full rounded-full bg-tangerine-dream-500 transition-all"
                    style={{ width: `${extractProgress}%` }}
                  />
                </div>
              </div>
            ) : doc && !noText ? (
              <>
                <section
                  data-tour="audio-text"
                  className="mx-auto w-full max-w-3xl overflow-hidden rounded-2xl border border-line bg-card shadow-[0_18px_45px_-24px_rgba(15,30,58,0.35)]"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-app/60 px-4 py-3 sm:px-5">
                    <p className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-ink-muted">
                      <FileText
                        className="h-4 w-4 text-tangerine-dream-500"
                        aria-hidden="true"
                      />
                      Text to read aloud
                    </p>
                    <p
                      className={`text-xs font-semibold ${
                        overLimit
                          ? "text-red-600 dark:text-red-400"
                          : "text-ink-muted"
                      }`}
                    >
                      {chars.toLocaleString()} / {MAX_CHARS.toLocaleString()}{" "}
                      characters · {words.toLocaleString()} words ·{" "}
                      {formatEstimate(words)}
                    </p>
                  </div>
                  <div className="px-4 py-4 sm:px-5">
                    <label htmlFor="pdf-audio-text" className="sr-only">
                      Text to read aloud, edit before generating
                    </label>
                    <textarea
                      id="pdf-audio-text"
                      dir="auto"
                      value={text}
                      onChange={(e) => setText(e.target.value)}
                      disabled={isGenerating}
                      rows={12}
                      spellCheck={false}
                      placeholder="The text from your PDF appears here. Trim or fix anything before generating."
                      className="w-full select-text resize-y rounded-xl border border-line bg-app px-4 py-3 text-sm leading-relaxed text-ink outline-none transition-colors focus:border-tangerine-dream-400 disabled:opacity-60 [-webkit-user-select:text]"
                    />
                    <p className="mt-2 text-xs leading-relaxed text-ink-muted">
                      Edit freely, delete page numbers, headers or parts you
                      do not want read out. English voices only, Urdu or
                      Hindi script will not read correctly.
                    </p>
                    {overLimit ? (
                      <div className="mt-3 rounded-lg border border-tangerine-dream-500/40 bg-tangerine-dream-500/10 px-4 py-3">
                        <p className="flex items-start gap-2 text-sm font-medium text-tangerine-dream-600 dark:text-tangerine-dream-400">
                          <TriangleAlert
                            className="mt-0.5 h-4 w-4 shrink-0"
                            aria-hidden="true"
                          />
                          <span>
                            This text is {chars.toLocaleString()} characters,
                            which is {(chars - MAX_CHARS).toLocaleString()}{" "}
                            over the {MAX_CHARS.toLocaleString()} character
                            limit for one audio file, so Generate is blocked.
                            Trim it to one chapter or section at a time, or
                            keep the first part now and generate the rest as
                            a second file. Nothing is cut off silently.
                          </span>
                        </p>
                        <button
                          type="button"
                          onClick={trimToLimit}
                          className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-tangerine-dream-500/50 bg-card px-3 py-2 text-xs font-bold text-tangerine-dream-600 transition-colors hover:bg-tangerine-dream-500/10 dark:text-tangerine-dream-400"
                        >
                          <Scissors className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>
                            Keep first {MAX_CHARS.toLocaleString()} characters
                          </span>
                        </button>
                      </div>
                    ) : null}
                    {isGenerating ? (
                      <div className="mt-4 rounded-xl border border-line bg-app/60 px-4 py-4 text-center">
                        <Loader2
                          className="mx-auto h-7 w-7 animate-spin text-tangerine-dream-500"
                          aria-hidden="true"
                        />
                        <p className="mt-3 text-sm font-semibold text-ink">
                          {status || "Generating voice on your device"}
                          {progress ? `, ${progress}%` : ""}
                        </p>
                        <div className="mx-auto mt-3 h-2 w-full max-w-md overflow-hidden rounded-full bg-card">
                          <div
                            className="h-full rounded-full bg-tangerine-dream-500 transition-all"
                            style={{ width: `${Math.max(progress, 5)}%` }}
                          />
                        </div>
                        <p className="mx-auto mt-3 max-w-md text-xs leading-relaxed text-ink-muted">
                          First time takes longer while the voice model
                          (about 93 MB) downloads to your browser. After
                          that it is cached. Longer text takes longer to
                          speak, and your text is not uploaded.
                        </p>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={!canGenerate}
                        onClick={generate}
                        className="dp-btn-action mx-auto mt-4 flex justify-center disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        <Volume2 className="h-4 w-4" aria-hidden="true" />
                        <span>
                          {result ? "Generate Again" : "Generate Audio"} ·{" "}
                          {voiceLabel}
                        </span>
                      </button>
                    )}
                  </div>
                </section>

                {result && !isGenerating ? (
                  <section className="mx-auto w-full max-w-3xl rounded-2xl border border-line bg-card px-4 py-4 shadow-sm sm:px-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-ink-muted">
                        <Headphones
                          className="h-4 w-4 text-tangerine-dream-500"
                          aria-hidden="true"
                        />
                        Your audio
                        <span className="normal-case tracking-normal text-ink-muted/80">
                          {formatDuration(result.duration)} ·{" "}
                          {formatFileSize(result.blob.size)}
                        </span>
                      </p>
                      <button
                        type="button"
                        onClick={downloadAudio}
                        className="inline-flex items-center gap-1.5 rounded-full border border-line bg-app px-3 py-1.5 text-xs font-bold text-ink transition-colors hover:bg-card-hover"
                      >
                        <Download className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Download WAV</span>
                      </button>
                    </div>
                    <audio
                      key={result.url}
                      src={result.url}
                      controls
                      preload="metadata"
                      className="mt-3 w-full"
                      aria-label="Generated audio from your PDF"
                    />
                    {resultStale ? (
                      <p className="mt-2 text-xs leading-relaxed text-ink-muted">
                        The text or voice changed since this audio was made.
                        Press Generate Again to hear the new version.
                      </p>
                    ) : null}
                  </section>
                ) : null}
              </>
            ) : null}

            {successMessage && !isExtracting && !isGenerating ? (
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
