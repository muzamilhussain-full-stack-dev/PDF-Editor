"use client";

import { useEffect, useRef, useState } from "react";
import StatusToast from "@/components/ui/StatusToast";
import {
  Upload,
  Download,
  Loader2,
  ShieldCheck,
  RotateCcw,
  LockKeyhole,
  LockOpen,
  Eye,
  EyeOff,
  Clapperboard,
  TriangleAlert,
} from "lucide-react";
import { formatFileSize } from "@/lib/pdf-helpers";
import { downloadBlob } from "@/lib/zip-store";
import {
  LOCKED_EXTENSION,
  LARGE_FILE_WARNING_BYTES,
  NotLockedFileError,
  WrongPasswordError,
  isLockedFile,
  lockFile,
  unlockFile,
} from "@/lib/video-locker";
import ToolFullscreenPanel from "@/components/tools/ToolFullscreenPanel";

const VIDEO_ACCEPT =
  "video/*,.mp4,.mov,.webm,.mkv,.avi,.m4v,.3gp,.wmv,.flv,.mpg,.mpeg";

export default function VideoLockerTool() {
  const inputRef = useRef(null);
  const [mode, setMode] = useState("lock"); // "lock" | "unlock"
  const [file, setFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState("");
  const [videoMeta, setVideoMeta] = useState(null); // { duration, width, height }
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [result, setResult] = useState(null); // { blob, name, previewUrl? }
  const [progress, setProgress] = useState(null); // 0..1 while working
  const [isDragging, setIsDragging] = useState(false);
  const [isWorking, setIsWorking] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  useEffect(() => {
    return () => {
      if (result?.previewUrl) URL.revokeObjectURL(result.previewUrl);
    };
  }, [result]);

  const reset = (nextMode = mode) => {
    setMode(nextMode);
    setFile(null);
    setPreviewUrl("");
    setVideoMeta(null);
    setPassword("");
    setConfirmPassword("");
    setResult(null);
    setProgress(null);
    setErrorMessage("");
    setSuccessMessage("");
  };

  const handleFiles = async (fileList) => {
    const picked = Array.from(fileList || [])[0];
    if (!picked) return;
    setErrorMessage("");
    setSuccessMessage("");
    setResult(null);
    setPassword("");
    setConfirmPassword("");
    setVideoMeta(null);
    setProgress(null);

    const locked =
      picked.name.toLowerCase().endsWith(LOCKED_EXTENSION) ||
      (await isLockedFile(picked).catch(() => false));

    if (locked) {
      if (mode !== "unlock") {
        setSuccessMessage(
          "That is a locked file, so we switched to Unlock mode for you."
        );
      }
      setMode("unlock");
      setPreviewUrl("");
      setFile(picked);
      return;
    }

    const looksLikeVideo =
      picked.type.startsWith("video/") ||
      /\.(mp4|mov|webm|mkv|avi|m4v|3gp|wmv|flv|mpg|mpeg)$/i.test(picked.name);
    if (!looksLikeVideo) {
      setErrorMessage(
        mode === "unlock"
          ? `Please choose a ${LOCKED_EXTENSION} file to unlock.`
          : "Please choose a video file to protect (MP4, MOV, WebM and similar)."
      );
      return;
    }
    if (mode !== "lock") {
      setSuccessMessage(
        "That is a normal video, so we switched to Lock mode for you."
      );
    }
    setMode("lock");
    setPreviewUrl(URL.createObjectURL(picked));
    setFile(picked);
  };

  const runLock = async () => {
    if (!file) return;
    if (password.length < 4) {
      setErrorMessage(
        "Choose a password of at least 4 characters, longer is stronger."
      );
      return;
    }
    if (password !== confirmPassword) {
      setErrorMessage(
        "The two passwords do not match. Type the same password in both boxes."
      );
      return;
    }
    setErrorMessage("");
    setSuccessMessage("");
    setResult(null);
    setIsWorking(true);
    setProgress(0);
    try {
      const blob = await lockFile(file, password, setProgress);
      setResult({ blob, name: `${file.name}${LOCKED_EXTENSION}` });
      setSuccessMessage(
        "Video locked with AES-256 encryption. Download the locked file and keep the password somewhere safe, it cannot be recovered if you forget it, and the locked file only opens again here with that password."
      );
    } catch (error) {
      console.error(error);
      setErrorMessage(
        "This video could not be locked. It may be too large for this browser's memory, try a smaller file or a desktop browser."
      );
    } finally {
      setIsWorking(false);
      setProgress(null);
    }
  };

  const runUnlock = async () => {
    if (!file) return;
    if (!password) {
      setErrorMessage("Type the password this video was locked with.");
      return;
    }
    setErrorMessage("");
    setSuccessMessage("");
    setResult(null);
    setIsWorking(true);
    setProgress(0);
    try {
      const unlocked = await unlockFile(file, password, setProgress);
      setResult({
        blob: unlocked.blob,
        name: unlocked.name,
        previewUrl: unlocked.type.startsWith("video/")
          ? URL.createObjectURL(unlocked.blob)
          : "",
      });
      setSuccessMessage(
        `Unlocked, your original video "${unlocked.name}" is restored exactly as it was. Download it below.`
      );
    } catch (error) {
      console.error(error);
      if (error instanceof WrongPasswordError) {
        setErrorMessage(
          "Wrong password, this locked file did not open. Check the password and try again. There is no way to recover a forgotten password."
        );
      } else if (error instanceof NotLockedFileError) {
        setErrorMessage(
          `That file is not a DocuPulce locked file (${LOCKED_EXTENSION}). Choose the locked file you downloaded from this tool.`
        );
      } else {
        setErrorMessage(
          "This file could not be unlocked. It may be damaged, or too large for this browser's memory."
        );
      }
    } finally {
      setIsWorking(false);
      setProgress(null);
    }
  };

  const passwordField = (label, value, onChange, placeholder, autoComplete) => (
    <label className="block">
      <span className="mb-2 block text-sm font-semibold text-ink">
        {label}
      </span>
      <span className="relative block">
        <input
          type={showPassword ? "text" : "password"}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          autoComplete={autoComplete}
          placeholder={placeholder}
          className="w-full rounded-lg border border-line bg-app py-2.5 pl-3 pr-12 text-sm font-medium text-ink"
        />
        <button
          type="button"
          onClick={() => setShowPassword((current) => !current)}
          aria-label={showPassword ? "Hide password" : "Show password"}
          className="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-ink-muted transition-colors hover:text-ink"
        >
          {showPassword ? (
            <EyeOff className="h-4 w-4" aria-hidden="true" />
          ) : (
            <Eye className="h-4 w-4" aria-hidden="true" />
          )}
        </button>
      </span>
    </label>
  );

  const modeTabs = (
    <div
      className="inline-flex rounded-xl border border-line bg-app p-1"
      role="tablist"
      aria-label="Lock or unlock"
    >
      {[
        { id: "lock", label: "Lock Video", Icon: LockKeyhole },
        { id: "unlock", label: "Unlock Video", Icon: LockOpen },
      ].map(({ id, label, Icon }) => (
        <button
          key={id}
          type="button"
          role="tab"
          aria-selected={mode === id}
          onClick={() => reset(id)}
          className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-2 text-[13px] font-semibold transition-colors ${
            mode === id
              ? "bg-tangerine-dream-600 text-white hover:bg-tangerine-dream-700"
              : "text-ink-muted hover:text-ink"
          }`}
        >
          <Icon className="h-4 w-4" aria-hidden="true" />
          {label}
        </button>
      ))}
    </div>
  );

  const durationLabel =
    videoMeta?.duration && Number.isFinite(videoMeta.duration)
      ? `${Math.floor(videoMeta.duration / 60)}:${String(
          Math.floor(videoMeta.duration % 60)
        ).padStart(2, "0")}`
      : "";

  return (
    <div>
      <input
        ref={inputRef}
        type="file"
        accept={mode === "unlock" ? LOCKED_EXTENSION : VIDEO_ACCEPT}
        className="sr-only"
        onChange={(e) => {
          handleFiles(e.target.files);
          e.target.value = "";
        }}
      />

      {!file ? (
        <div>
          <div className="mb-4 flex justify-center">{modeTabs}</div>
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
              {mode === "lock" ? (
                <LockKeyhole className="h-10 w-10" aria-hidden="true" />
              ) : (
                <LockOpen className="h-10 w-10" aria-hidden="true" />
              )}
            </div>
            <h2 className="text-xl font-bold text-ink sm:text-2xl">
              {mode === "lock"
                ? "Drop your video here to lock it with a password"
                : "Drop your locked file here to unlock it"}
            </h2>
            <p className="mx-auto mt-2 max-w-lg text-sm leading-relaxed text-ink-muted sm:mt-3 sm:text-base">
              {mode === "lock"
                ? `Protect a video with a password and strong AES-256 encryption. You get a ${LOCKED_EXTENSION} file that only opens again here, with your password.`
                : `Enter the password and get your original video back, exactly as it was, same name, same quality.`}
            </p>
            <div className="mt-7">
              <button
                type="button"
                onClick={() => inputRef.current?.click()}
                className="dp-btn-primary"
              >
                <Upload className="h-5 w-5" aria-hidden="true" />
                <span>
                  {mode === "lock" ? "Select Video File" : "Select Locked File"}
                </span>
              </button>
            </div>
            <p className="mt-5 inline-flex items-center gap-1.5 text-xs text-ink-muted">
              <ShieldCheck
                className="h-3.5 w-3.5 text-safe"
                aria-hidden="true"
              />
              <span>
                Zero uploads, your video and its password never leave your
                browser
              </span>
            </p>
          </div>
        </div>
      ) : (
        <ToolFullscreenPanel
          title={mode === "lock" ? "Protect Video" : "Unlock Video"}
          subtitle={file.name}
          onClose={() => reset()}
          sidebar={
            <div className="dp-workspace-head">
              <div className="flex min-w-0 items-center gap-3">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-slate-200 text-slate-700 dark:bg-slate-500/15 dark:text-slate-300">
                  <Clapperboard className="h-5 w-5" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <h2 className="truncate text-base font-bold text-ink">
                    {file.name}
                  </h2>
                  <p className="text-xs text-ink-muted">
                    {formatFileSize(file.size)}
                    {durationLabel ? ` • ${durationLabel}` : ""}
                    {videoMeta?.width
                      ? ` • ${videoMeta.width}×${videoMeta.height}`
                      : ""}
                    {result
                      ? mode === "lock"
                        ? " • Locked"
                        : " • Unlocked"
                      : ""}
                  </p>
                </div>
              </div>

              <div className="flex justify-center">{modeTabs}</div>

              {file.size > LARGE_FILE_WARNING_BYTES && !result ? (
                <p className="flex items-start gap-2 rounded-lg border border-tangerine-dream-500/40 bg-tangerine-dream-500/10 px-3 py-2.5 text-xs font-medium leading-relaxed text-tangerine-dream-600 dark:text-tangerine-dream-400">
                  <TriangleAlert
                    className="mt-0.5 h-4 w-4 shrink-0"
                    aria-hidden="true"
                  />
                  <span>
                    This is a large file ({formatFileSize(file.size)}).
                    Locking happens in your browser&apos;s memory, so it may
                    take a while, keep this tab open. Very large videos work
                    best on a desktop browser.
                  </span>
                </p>
              ) : null}

              {!result ? (
                <form
                  className="space-y-4"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (mode === "lock") runLock();
                    else runUnlock();
                  }}
                >
                  {mode === "lock" ? (
                    <>
                      {passwordField(
                        "Set a password",
                        password,
                        setPassword,
                        "Min. 4 characters",
                        "new-password"
                      )}
                      {passwordField(
                        "Confirm password",
                        confirmPassword,
                        setConfirmPassword,
                        "Repeat password",
                        "new-password"
                      )}
                      <p className="text-xs leading-relaxed text-ink-muted">
                        The locked file will not play in any video player. It
                        only opens again on this page with this password, so
                        store the password somewhere safe, if you forget it,
                        the video cannot be recovered.
                      </p>
                    </>
                  ) : (
                    <>
                      {passwordField(
                        "Password",
                        password,
                        setPassword,
                        "Password used to lock it",
                        "current-password"
                      )}
                      <p className="text-xs leading-relaxed text-ink-muted">
                        Type the password this video was locked with. A
                        forgotten password cannot be recovered, not even by
                        us, because your file never leaves your browser.
                      </p>
                    </>
                  )}

                  {progress !== null ? (
                    <div aria-live="polite">
                      <div className="h-2 overflow-hidden rounded-full bg-card-hover">
                        <div
                          className="h-full rounded-full bg-tangerine-dream-500 transition-[width] duration-200"
                          style={{
                            width: `${Math.round(progress * 100)}%`,
                          }}
                        />
                      </div>
                      <p className="mt-1.5 text-xs font-medium text-ink-muted">
                        {mode === "lock" ? "Locking" : "Unlocking"}…{" "}
                        {Math.round(progress * 100)}%
                      </p>
                    </div>
                  ) : null}

                  <button
                    type="submit"
                    disabled={isWorking}
                    className="dp-btn-action w-full justify-center disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {isWorking ? (
                      <Loader2
                        className="h-4 w-4 animate-spin"
                        aria-hidden="true"
                      />
                    ) : mode === "lock" ? (
                      <LockKeyhole className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <LockOpen className="h-4 w-4" aria-hidden="true" />
                    )}
                    <span>
                      {isWorking
                        ? mode === "lock"
                          ? "Locking…"
                          : "Unlocking…"
                        : mode === "lock"
                          ? "Lock Video"
                          : "Unlock Video"}
                    </span>
                  </button>
                </form>
              ) : null}

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => reset()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-app px-4 py-2.5 text-sm font-semibold text-ink transition-colors hover:bg-card-hover"
                >
                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                  <span>New file</span>
                </button>
                <button
                  type="button"
                  disabled={isWorking || !result}
                  onClick={() => downloadBlob(result.blob, result.name)}
                  className="dp-btn-action disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Download className="h-4 w-4" aria-hidden="true" />
                  <span>
                    {mode === "lock"
                      ? "Download Locked File"
                      : "Download Video"}
                  </span>
                </button>
              </div>
            </div>
          }
        >
          <div className="dp-workspace space-y-6">
            {mode === "lock" && previewUrl ? (
              <figure className="mx-auto w-full max-w-3xl">
                <video
                  src={previewUrl}
                  controls
                  playsInline
                  preload="metadata"
                  onLoadedMetadata={(e) =>
                    setVideoMeta({
                      duration: e.currentTarget.duration,
                      width: e.currentTarget.videoWidth,
                      height: e.currentTarget.videoHeight,
                    })
                  }
                  className="max-h-[70vh] w-full rounded-2xl bg-black shadow-lg"
                />
                <figcaption className="mt-2 truncate text-center text-xs text-ink-muted">
                  {file.name}, this preview is your original video, before
                  locking
                </figcaption>
              </figure>
            ) : null}

            {mode === "unlock" && !result ? (
              <div className="mx-auto flex w-full max-w-3xl flex-col items-center rounded-2xl border border-line bg-card px-6 py-16 text-center shadow-sm">
                <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-slate-200 text-slate-700 dark:bg-slate-500/15 dark:text-slate-300">
                  <LockKeyhole className="h-8 w-8" aria-hidden="true" />
                </span>
                <p className="mt-4 max-w-md break-all text-sm font-semibold text-ink">
                  {file.name}
                </p>
                <p className="mt-1.5 max-w-md text-sm leading-relaxed text-ink-muted">
                  This video is locked. Enter its password in the sidebar to
                  unlock and preview it here.
                </p>
              </div>
            ) : null}

            {mode === "unlock" && result?.previewUrl ? (
              <figure className="mx-auto w-full max-w-3xl">
                <video
                  src={result.previewUrl}
                  controls
                  playsInline
                  preload="metadata"
                  className="max-h-[70vh] w-full rounded-2xl bg-black shadow-lg"
                />
                <figcaption className="mt-2 truncate text-center text-xs text-ink-muted">
                  {result.name}, unlocked, ready to download
                </figcaption>
              </figure>
            ) : null}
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
      )}

      {errorMessage && !file ? (
        <p className="mt-4 rounded-lg border border-tangerine-dream-500/40 bg-tangerine-dream-500/10 px-4 py-3 text-sm font-medium text-tangerine-dream-600 dark:text-tangerine-dream-400">
          {errorMessage}
        </p>
      ) : null}
      {!file ? (
        <StatusToast
          message={successMessage}
          type="success"
          onClose={() => setSuccessMessage("")}
        />
      ) : null}
    </div>
  );
}
