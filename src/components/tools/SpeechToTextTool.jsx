"use client";

import { useEffect, useRef, useState } from "react";
import BrandedLoader from "@/components/ui/BrandedLoader";
import StatusToast from "@/components/ui/StatusToast";
import {
  Upload,
  Download,
  Loader2,
  ShieldCheck,
  RotateCcw,
  AudioLines,
  Mic,
  Square,
  Copy,
  Check,
  Captions,
  FileText,
  Clock,
} from "lucide-react";
import { formatFileSize } from "@/lib/pdf-helpers";
import { downloadBlob } from "@/lib/zip-store";
import { transcribeAudio, chunksToSrt } from "@/lib/ai-text-tools";
import ToolFullscreenPanel from "@/components/tools/ToolFullscreenPanel";

const ACCEPTED_EXTENSIONS = ["mp3", "wav", "m4a", "ogg", "webm", "mp4", "mov"];

const LANGUAGES = [
  { value: "", label: "Auto detect" },
  { value: "english", label: "English" },
  { value: "urdu", label: "Urdu" },
  { value: "hindi", label: "Hindi" },
];

function formatTime(seconds) {
  const total = Math.max(0, Math.floor(seconds || 0));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (n) => String(n).padStart(2, "0");
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

function isAcceptedFile(item) {
  const ext = item.name.split(".").pop()?.toLowerCase();
  return (
    ACCEPTED_EXTENSIONS.includes(ext) ||
    item.type.startsWith("audio/") ||
    item.type.startsWith("video/")
  );
}

export default function SpeechToTextTool() {
  const inputRef = useRef(null);
  const recorderRef = useRef(null);
  const streamRef = useRef(null);
  const recordedChunksRef = useRef([]);
  const recordTimerRef = useRef(null);
  const mediaUrlRef = useRef("");
  const runSignal = useRef({ cancelled: false });

  const [file, setFile] = useState(null);
  const [mediaUrl, setMediaUrl] = useState("");
  const [language, setLanguage] = useState("");
  const [quality, setQuality] = useState("fast");
  const [isDragging, setIsDragging] = useState(false);
  const [isWorking, setIsWorking] = useState(false);
  const [status, setStatus] = useState("");
  const [result, setResult] = useState(null); // { text, chunks, duration }
  const [transcript, setTranscript] = useState("");
  const [copied, setCopied] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  const stopStream = () => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (recordTimerRef.current) {
      clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
  };

  useEffect(
    () => () => {
      runSignal.current.cancelled = true;
      if (recorderRef.current && recorderRef.current.state !== "inactive") {
        recorderRef.current.onstop = null;
        recorderRef.current.stop();
      }
      stopStream();
      if (mediaUrlRef.current) URL.revokeObjectURL(mediaUrlRef.current);
    },
    []
  );

  const setPickedFile = (picked) => {
    runSignal.current.cancelled = true;
    setResult(null);
    setTranscript("");
    setStatus("");
    setIsWorking(false);
    setErrorMessage("");
    setSuccessMessage("");
    if (mediaUrlRef.current) URL.revokeObjectURL(mediaUrlRef.current);
    const url = URL.createObjectURL(picked);
    mediaUrlRef.current = url;
    setMediaUrl(url);
    setFile(picked);
  };

  const handleFiles = (fileList) => {
    const picked = Array.from(fileList || [])[0];
    if (!picked) return;
    if (!isAcceptedFile(picked)) {
      setErrorMessage(
        "That file type is not supported. Please choose an MP3, WAV, M4A, OGG, WebM, MP4 or MOV file, or record with your microphone."
      );
      return;
    }
    setPickedFile(picked);
  };

  const startRecording = async () => {
    if (isRecording || isWorking) return;
    setErrorMessage("");
    setSuccessMessage("");
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setErrorMessage(
        "Microphone recording is not available in this browser. You can still upload an audio or video file instead."
      );
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const mimeType = [
        "audio/webm;codecs=opus",
        "audio/webm",
        "audio/mp4",
        "audio/ogg;codecs=opus",
      ].find((type) => MediaRecorder.isTypeSupported(type));
      const recorder = new MediaRecorder(
        stream,
        mimeType ? { mimeType } : undefined
      );
      recordedChunksRef.current = [];
      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          recordedChunksRef.current.push(event.data);
        }
      };
      recorder.onstop = () => {
        stopStream();
        setIsRecording(false);
        const type = recorder.mimeType || "audio/webm";
        const ext = type.includes("mp4")
          ? "m4a"
          : type.includes("ogg")
            ? "ogg"
            : "webm";
        const blob = new Blob(recordedChunksRef.current, { type });
        recordedChunksRef.current = [];
        if (!blob.size) {
          setErrorMessage("The recording was empty. Please try recording again.");
          return;
        }
        setPickedFile(
          new File([blob], `voice-recording.${ext}`, { type })
        );
        setSuccessMessage(
          "Recording ready. Pick the language and quality on the side, then press Transcribe."
        );
      };
      recorderRef.current = recorder;
      recorder.start();
      setRecordSeconds(0);
      setIsRecording(true);
      recordTimerRef.current = setInterval(
        () => setRecordSeconds((seconds) => seconds + 1),
        1000
      );
    } catch {
      stopStream();
      setIsRecording(false);
      setErrorMessage(
        "Microphone access was blocked. Allow microphone permission in your browser, or upload an audio or video file instead."
      );
    }
  };

  const stopRecording = () => {
    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      recorderRef.current.stop();
    }
  };

  const runTranscribe = async () => {
    if (!file || isWorking || isRecording) return;
    runSignal.current = { cancelled: false };
    const signal = runSignal.current;
    setIsWorking(true);
    setResult(null);
    setTranscript("");
    setErrorMessage("");
    setSuccessMessage("");
    setStatus("Reading your audio file");
    try {
      const out = await transcribeAudio(file, {
        language: language || null,
        quality,
        onStatus: (next) => {
          if (!signal.cancelled) setStatus(next);
        },
      });
      if (signal.cancelled) return;
      if (!out.text) {
        setErrorMessage(
          "No clear speech was found in this file. Check that voices are audible, try the Better quality, or pick the spoken language instead of Auto detect."
        );
        return;
      }
      setResult(out);
      setTranscript(out.text);
      setSuccessMessage(
        `Transcribed ${formatTime(out.duration)} of audio. Read through it once, accents and background noise can cause mistakes, especially in names and numbers.`
      );
    } catch (error) {
      console.error(error);
      if (!signal.cancelled) {
        setErrorMessage(
          "That file could not be transcribed. Check your connection for the first AI model download, make sure the file plays in your browser, then try again."
        );
      }
    } finally {
      if (!signal.cancelled) {
        setIsWorking(false);
        setStatus("");
      }
    }
  };

  const baseName = file
    ? file.name.replace(/\.[^.]+$/, "").replace(/[^\w-]+/g, "-") || "transcript"
    : "transcript";

  const copyTranscript = async () => {
    if (!transcript.trim()) return;
    try {
      await navigator.clipboard.writeText(transcript);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setErrorMessage("Copy was blocked by the browser, download the .txt file instead.");
    }
  };

  const downloadTxt = () => {
    if (!transcript.trim()) return;
    downloadBlob(
      new Blob([transcript], { type: "text/plain;charset=utf-8" }),
      `${baseName}.txt`
    );
    setSuccessMessage("Transcript downloaded as a .txt file, free with no watermark.");
  };

  const downloadSrt = () => {
    if (!result?.chunks?.length) return;
    downloadBlob(
      new Blob([chunksToSrt(result.chunks)], {
        type: "text/plain;charset=utf-8",
      }),
      `${baseName}.srt`
    );
    setSuccessMessage(
      "Subtitles downloaded as an .srt file. Add it to your video in YouTube Studio, CapCut or any editor."
    );
  };

  const reset = () => {
    runSignal.current.cancelled = true;
    if (isRecording) stopRecording();
    if (mediaUrlRef.current) URL.revokeObjectURL(mediaUrlRef.current);
    mediaUrlRef.current = "";
    setMediaUrl("");
    setFile(null);
    setResult(null);
    setTranscript("");
    setStatus("");
    setIsWorking(false);
    setErrorMessage("");
    setSuccessMessage("");
  };

  const choiceButton = (active, onClick, label, sublabel) => (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`rounded-lg border px-1 py-1.5 text-[11px] font-bold leading-tight transition-colors ${
        active
          ? "border-tangerine-dream-500 bg-tangerine-dream-500/10 text-tangerine-dream-600 dark:text-tangerine-dream-400"
          : "border-line bg-app text-ink hover:bg-card-hover"
      }`}
    >
      {label}
      {sublabel ? (
        <span className="block text-[10px] font-semibold text-ink-muted">
          {sublabel}
        </span>
      ) : null}
    </button>
  );

  const wordCount = transcript.trim()
    ? transcript.trim().split(/\s+/).length
    : 0;
  const isVideo = Boolean(file?.type?.startsWith("video/"));
  const downloadSize = quality === "better" ? "about 80 MB" : "about 40 MB";

  const recordButton = (className) =>
    isRecording ? (
      <button type="button" onClick={stopRecording} className={className}>
        <Square className="h-4 w-4 fill-current" aria-hidden="true" />
        <span>Stop recording ({formatTime(recordSeconds)})</span>
      </button>
    ) : (
      <button
        type="button"
        onClick={startRecording}
        disabled={isWorking}
        className={className}
      >
        <Mic className="h-4 w-4" aria-hidden="true" />
        <span>Record with mic</span>
      </button>
    );

  return (
    <div className="space-y-6">
      <input
        ref={inputRef}
        type="file"
        accept=".mp3,.wav,.m4a,.ogg,.webm,.mp4,.mov,audio/*,video/mp4,video/quicktime,video/webm"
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
            <AudioLines className="h-8 w-8" aria-hidden="true" />
          </div>
          <h2 className="text-2xl font-extrabold tracking-tight text-ink sm:text-4xl">
            Drop audio or video here to get the text
          </h2>
          <p className="mx-auto mt-2 max-w-lg text-sm leading-relaxed text-ink-muted sm:mt-3 sm:text-base">
            Turn voice notes, lectures, meetings and videos into text and
            subtitles with free Whisper AI, in English, Urdu, Hindi and
            more. It runs in your browser, your file is never uploaded.
            First use downloads the AI model once, then it is cached.
          </p>
          {isRecording ? (
            <div className="mt-6 flex flex-col items-center gap-3">
              <p className="inline-flex items-center gap-2 text-sm font-bold text-tangerine-dream-600 dark:text-tangerine-dream-400">
                <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-tangerine-dream-500" aria-hidden="true" />
                Recording {formatTime(recordSeconds)}
              </p>
              {recordButton("dp-btn-primary")}
              <p className="text-xs text-ink-muted">
                Speak normally, close to the microphone. Press stop when you
                are done.
              </p>
            </div>
          ) : (
            <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={() => inputRef.current?.click()}
                className="dp-btn-primary"
              >
                <Upload className="h-4 w-4" aria-hidden="true" />
                <span>Select Audio or Video</span>
              </button>
              {recordButton(
                "inline-flex items-center justify-center gap-1.5 rounded-xl border border-line bg-app px-4 py-3 text-sm font-semibold text-ink transition-colors hover:bg-card-hover disabled:opacity-60"
              )}
            </div>
          )}
          <div className="mt-5 inline-flex items-center gap-1.5 rounded-full border border-tea-green-500/35 bg-tea-green-500/10 px-3.5 py-1 text-xs font-semibold text-tea-green-700 dark:border-tea-green-400/30 dark:bg-tea-green-400/10 dark:text-tea-green-300">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            <span>100% Local Browser Processing</span>
          </div>
        </div>
      ) : (
        <ToolFullscreenPanel
          title="Speech to Text"
          subtitle={`${file.name} · ${formatFileSize(file.size)}${result ? ` · ${formatTime(result.duration)} audio` : ""}`}
          onClose={reset}
          tourSteps={[
            {
              selector: ".dp-fs-main",
              title: "Quick overview",
              text: "Play your file here to check it, then transcribe it into editable text with timestamps. Your audio is never uploaded, the Whisper AI model downloads to your browser the first time, then it is cached.",
            },
            {
              selector: "[data-tour='stt-options'], [aria-label='Toggle options panel']",
              title: "Language and quality",
              text: "Pick the spoken language for the best result, or leave Auto detect. Fast downloads about 40 MB once, Better about 80 MB and is more accurate. On a phone, open these options with the sliders button at the top.",
            },
            {
              selector: "[data-tour='stt-run'], [aria-label='Toggle options panel']",
              title: "Transcribe",
              text: "Press Transcribe and the AI listens on your device. Longer audio takes longer, a few minutes of speech can take a minute or more on a phone.",
            },
            {
              selector: "[data-tour='stt-download'], [aria-label='Toggle options panel']",
              title: "Copy or download",
              text: "Edit the transcript first, then copy it or download a .txt file. The .srt download gives timed subtitles for YouTube, CapCut and other editors.",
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
                  {result ? ` · ${formatTime(result.duration)} audio · ${wordCount} words` : ""}
                </p>
              </div>
              <div className="dp-fs-prop" data-tour="stt-options">
                <label htmlFor="stt-language" className="dp-fs-prop-label">
                  Spoken Language
                </label>
                <select
                  id="stt-language"
                  value={language}
                  onChange={(e) => setLanguage(e.target.value)}
                  className="dp-fs-select"
                >
                  {LANGUAGES.map((item) => (
                    <option key={item.label} value={item.value}>
                      {item.label}
                    </option>
                  ))}
                </select>
                <span className="dp-fs-prop-label">Quality</span>
                <div className="grid grid-cols-2 gap-1.5">
                  {choiceButton(
                    quality === "fast",
                    () => setQuality("fast"),
                    "Fast",
                    "Whisper tiny, ~40 MB"
                  )}
                  {choiceButton(
                    quality === "better",
                    () => setQuality("better"),
                    "Better",
                    "Whisper base, ~80 MB"
                  )}
                </div>
                <p className="text-xs leading-relaxed text-ink-muted">
                  First use downloads the AI model ({downloadSize}) once,
                  then your browser caches it. Your audio is never
                  uploaded, transcription happens on your device.
                </p>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => inputRef.current?.click()}
                  disabled={isWorking || isRecording}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-line bg-app px-3 py-2.5 text-sm font-semibold text-ink transition-colors hover:bg-card-hover disabled:opacity-60"
                >
                  <Upload className="h-4 w-4" aria-hidden="true" />
                  <span>New file</span>
                </button>
                {recordButton(
                  "inline-flex items-center justify-center gap-1.5 rounded-xl border border-line bg-app px-3 py-2.5 text-sm font-semibold text-ink transition-colors hover:bg-card-hover disabled:opacity-60"
                )}
              </div>
              <p className="text-xs leading-relaxed text-ink-muted">
                {isRecording
                  ? "Recording now. Press stop and the recording replaces this file, ready to transcribe."
                  : result
                    ? "Edit the transcript, then copy it or download the text or subtitles."
                    : "Pick the language and quality, then press Transcribe. Clear, close-up speech gives the best result."}
              </p>
              <div className="mt-auto flex flex-col gap-2">
                <button
                  type="button"
                  data-tour="stt-run"
                  disabled={isWorking || isRecording}
                  onClick={runTranscribe}
                  className="dp-btn-action w-full justify-center disabled:opacity-60"
                >
                  {isWorking ? (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <AudioLines className="h-4 w-4" aria-hidden="true" />
                  )}
                  <span>{isWorking ? "Transcribing…" : result ? "Transcribe Again" : "Transcribe"}</span>
                </button>
                <button
                  type="button"
                  disabled={!transcript.trim() || isWorking}
                  onClick={copyTranscript}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-line bg-app px-3.5 py-2.5 text-sm font-semibold text-ink transition-colors hover:bg-card-hover disabled:opacity-60"
                >
                  {copied ? (
                    <Check className="h-4 w-4 text-tea-green-600 dark:text-tea-green-400" aria-hidden="true" />
                  ) : (
                    <Copy className="h-4 w-4" aria-hidden="true" />
                  )}
                  <span>{copied ? "Copied" : "Copy Transcript"}</span>
                </button>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    data-tour="stt-download"
                    disabled={!transcript.trim() || isWorking}
                    onClick={downloadTxt}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-line bg-app px-3 py-2.5 text-sm font-semibold text-ink transition-colors hover:bg-card-hover disabled:opacity-60"
                  >
                    <FileText className="h-4 w-4" aria-hidden="true" />
                    <span>.txt</span>
                  </button>
                  <button
                    type="button"
                    disabled={!result?.chunks?.length || isWorking}
                    onClick={downloadSrt}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-line bg-app px-3 py-2.5 text-sm font-semibold text-ink transition-colors hover:bg-card-hover disabled:opacity-60"
                  >
                    <Captions className="h-4 w-4" aria-hidden="true" />
                    <span>.srt subs</span>
                  </button>
                </div>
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
            <section className="mx-auto w-full max-w-3xl rounded-2xl border border-line bg-card px-4 py-4 shadow-sm sm:px-5">
              <p className="mb-3 flex min-w-0 items-center gap-2 text-sm font-bold text-ink">
                <AudioLines className="h-4 w-4 shrink-0 text-tangerine-dream-500" aria-hidden="true" />
                <span className="truncate">{file.name}</span>
                <span className="shrink-0 text-xs font-semibold text-ink-muted">
                  {formatFileSize(file.size)}
                </span>
              </p>
              {isVideo ? (
                <video
                  src={mediaUrl}
                  controls
                  className="max-h-[40vh] w-full rounded-xl bg-black"
                />
              ) : (
                <audio src={mediaUrl} controls className="w-full" />
              )}
              {isRecording ? (
                <p className="mt-3 inline-flex items-center gap-2 text-sm font-bold text-tangerine-dream-600 dark:text-tangerine-dream-400">
                  <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-tangerine-dream-500" aria-hidden="true" />
                  Recording {formatTime(recordSeconds)}, press stop in the side panel when done.
                </p>
              ) : null}
            </section>

            {isWorking ? (
              <div className="mx-auto w-full max-w-3xl rounded-2xl border border-line bg-card px-5 py-10 text-center shadow-sm">
                <BrandedLoader hideLabel />
                <p className="mt-4 text-sm font-semibold text-ink">
                  {status || "Transcribing on your device"}
                </p>
                <p className="mx-auto mt-2 max-w-md text-xs leading-relaxed text-ink-muted">
                  First time takes longer while the AI model downloads to
                  your device. After that it is cached. Keep this tab open,
                  your audio is not uploaded.
                </p>
              </div>
            ) : result ? (
              <>
                <section className="mx-auto w-full max-w-3xl overflow-hidden rounded-2xl border border-line bg-card shadow-sm">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-app/60 px-4 py-3 sm:px-5">
                    <p className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-ink-muted">
                      <FileText className="h-4 w-4 text-tangerine-dream-500" aria-hidden="true" />
                      Transcript
                      <span className="normal-case tracking-normal text-ink-muted/80">
                        {wordCount} words, editable
                      </span>
                    </p>
                    <button
                      type="button"
                      onClick={copyTranscript}
                      className="inline-flex items-center gap-1.5 rounded-full border border-line bg-card px-3 py-1.5 text-xs font-bold text-ink transition-colors hover:bg-card-hover"
                    >
                      {copied ? (
                        <Check className="h-3.5 w-3.5 text-tea-green-600 dark:text-tea-green-400" aria-hidden="true" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      {copied ? "Copied" : "Copy"}
                    </button>
                  </div>
                  <label htmlFor="stt-transcript" className="sr-only">
                    Editable transcript
                  </label>
                  <textarea
                    id="stt-transcript"
                    value={transcript}
                    onChange={(e) => setTranscript(e.target.value)}
                    rows={10}
                    className="w-full select-text resize-y bg-card px-5 py-4 text-[0.95rem] leading-relaxed text-ink outline-none [-webkit-user-select:text]"
                  />
                </section>

                <p className="mx-auto w-full max-w-3xl rounded-lg border border-tangerine-dream-500/40 bg-tangerine-dream-500/10 px-4 py-3 text-sm font-medium text-tangerine-dream-600 dark:text-tangerine-dream-400">
                  Honest note: accents, background noise and people talking
                  over each other cause mistakes. Always check names,
                  numbers and dates before you share or publish the text.
                </p>

                {result.chunks?.length ? (
                  <section className="mx-auto w-full max-w-3xl overflow-hidden rounded-2xl border border-line bg-card shadow-sm">
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-app/60 px-4 py-3 sm:px-5">
                      <p className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-ink-muted">
                        <Clock className="h-4 w-4 text-tangerine-dream-500" aria-hidden="true" />
                        With timestamps
                      </p>
                      <button
                        type="button"
                        onClick={downloadSrt}
                        className="inline-flex items-center gap-1.5 rounded-full border border-line bg-card px-3 py-1.5 text-xs font-bold text-ink transition-colors hover:bg-card-hover"
                      >
                        <Download className="h-3.5 w-3.5" aria-hidden="true" />
                        Download .srt
                      </button>
                    </div>
                    <ul className="max-h-[26rem] divide-y divide-line overflow-y-auto px-4 sm:px-5">
                      {result.chunks
                        .filter((chunk) => chunk.text)
                        .map((chunk, index) => (
                          <li key={index} className="flex gap-3 py-3">
                            <span className="h-fit shrink-0 rounded-full bg-tangerine-dream-500/10 px-2 py-0.5 font-mono text-[11px] font-bold text-tangerine-dream-600 dark:text-tangerine-dream-400">
                              {formatTime(chunk.start)}
                            </span>
                            <span className="select-text text-sm leading-relaxed text-ink [-webkit-user-select:text]">
                              {chunk.text}
                            </span>
                          </li>
                        ))}
                    </ul>
                    <p className="border-t border-line px-4 py-3 text-xs leading-relaxed text-ink-muted sm:px-5">
                      Subtitles use the original timestamps and wording.
                      Edits in the transcript box above apply to Copy and
                      the .txt download.
                    </p>
                  </section>
                ) : null}
              </>
            ) : (
              <section className="mx-auto w-full max-w-3xl rounded-2xl border border-dashed border-line bg-card/60 px-5 py-8 text-center">
                <Mic className="mx-auto h-8 w-8 text-tangerine-dream-500" aria-hidden="true" />
                <h3 className="mt-3 text-base font-bold text-ink">
                  Ready to transcribe
                </h3>
                <p className="mx-auto mt-1.5 max-w-md text-sm leading-relaxed text-ink-muted">
                  Choose the spoken language and quality in the side panel,
                  then press Transcribe. You will get editable text,
                  timestamps and subtitle download, all made on your
                  device.
                </p>
              </section>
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
