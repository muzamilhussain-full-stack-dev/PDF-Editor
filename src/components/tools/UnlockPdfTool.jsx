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
  Lock,
  LockOpen,
  Eye,
  EyeOff,
} from "lucide-react";
import { formatFileSize } from "@/lib/pdf-helpers";
import { downloadBlob } from "@/lib/zip-store";
import { probePdfEncryption, unlockPdf } from "@/lib/pdf-password";
import ToolFullscreenPanel from "@/components/tools/ToolFullscreenPanel";
import PdfFirstPagePreview from "@/components/tools/PdfFirstPagePreview";

export default function UnlockPdfTool() {
  const inputRef = useRef(null);
  const [file, setFile] = useState(null);
  const [isEncrypted, setIsEncrypted] = useState(null);
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [result, setResult] = useState(null); // { blob, bytes, pageCount }
  const [isDragging, setIsDragging] = useState(false);
  const [isWorking, setIsWorking] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  const handleFiles = async (fileList) => {
    const picked = Array.from(fileList || []).find(
      (item) =>
        item.type === "application/pdf" ||
        item.name.toLowerCase().endsWith(".pdf")
    );
    if (!picked) {
      setErrorMessage("Please choose a PDF file to unlock.");
      return;
    }
    setErrorMessage("");
    setSuccessMessage("");
    setResult(null);
    setPassword("");
    setFile(picked);
    setIsEncrypted(null);
    setIsWorking(true);
    try {
      const bytes = new Uint8Array(await picked.arrayBuffer());
      const probe = await probePdfEncryption(bytes);
      setIsEncrypted(probe.isEncrypted);
      if (!probe.isEncrypted) {
        setSuccessMessage(
          "This PDF is not password protected, so there is nothing to unlock — it already opens without a password. Choose another file if you meant a different document."
        );
      }
    } catch (error) {
      console.error(error);
      setErrorMessage(
        "That file could not be read. Please choose a valid PDF file."
      );
      setFile(null);
    } finally {
      setIsWorking(false);
    }
  };

  const runUnlock = async () => {
    if (!file) return;
    setErrorMessage("");
    setSuccessMessage("");
    setResult(null);
    setIsWorking(true);
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const unlocked = await unlockPdf(bytes, password);
      setResult(unlocked);
      setSuccessMessage(
        `Password removed from ${unlocked.pageCount} ${
          unlocked.pageCount === 1 ? "page" : "pages"
        }. Download the unlocked PDF — it will open without a password. Bookmarks, form fields and document metadata from the original may not carry over.`
      );
    } catch (error) {
      console.error(error);
      if (/password incorrect/i.test(error?.message || "")) {
        setErrorMessage(
          "That password is not correct for this PDF. Check for typos or caps lock and try again — this tool can only remove a password you already know, it cannot guess or recover a forgotten one."
        );
      } else {
        setErrorMessage(
          "This PDF could not be unlocked. It may use a protection type this tool does not support, or the file may be damaged."
        );
      }
    } finally {
      setIsWorking(false);
    }
  };

  const baseName = file
    ? file.name.replace(/\.pdf$/i, "").replace(/[^\w-]+/g, "-")
    : "document";

  const reset = () => {
    setFile(null);
    setIsEncrypted(null);
    setPassword("");
    setResult(null);
    setErrorMessage("");
    setSuccessMessage("");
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
            <LockOpen className="h-10 w-10" aria-hidden="true" />
          </div>
          <h2 className="text-xl font-bold text-ink sm:text-2xl">
            Drop your password-protected PDF here to unlock it
          </h2>
          <p className="mx-auto mt-2 max-w-lg text-sm leading-relaxed text-ink-muted sm:mt-3 sm:text-base">
            Remove the password from a PDF you own, using the password you
            already know — so it opens without asking every time. Done in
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
            <span>
              Zero uploads — your file and its password never leave your
              browser
            </span>
          </p>
        </div>
      ) : (
                <ToolFullscreenPanel title="Unlock PDF" subtitle={file.name} onClose={reset} sidebar={(<div className="dp-workspace-head">
            <div className="flex min-w-0 items-center gap-3">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300">
                <FileText className="h-5 w-5" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <h2 className="truncate text-base font-bold text-ink">
                  {file.name}
                </h2>
                <p className="text-xs text-ink-muted">
                  {formatFileSize(file.size)}
                  {isEncrypted === true
                    ? " • Password protected"
                    : isEncrypted === false
                      ? " • Not password protected"
                      : ""}
                  {result
                    ? ` • ${result.pageCount} ${
                        result.pageCount === 1 ? "page" : "pages"
                      } unlocked`
                    : ""}
                </p>
              </div>
            </div>

          {isEncrypted && !result ? (
            <form
              className="space-y-3"
              onSubmit={(e) => {
                e.preventDefault();
                runUnlock();
              }}
            >
              <label className="block">
                <span className="mb-2 block text-sm font-semibold text-ink">
                  PDF password
                </span>
                <span className="relative block">
                  <input
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    autoComplete="off"
                    placeholder="PDF password"
                    className="w-full rounded-lg border border-line bg-app py-2.5 pl-3 pr-12 text-sm font-medium text-ink"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((value) => !value)}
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
              <p className="mt-2 text-xs leading-relaxed text-ink-muted">
                Only unlock PDFs you own or have permission to open. If the
                PDF opens without a password but blocks printing or copying,
                leave this blank and click Unlock.
              </p>
              <button
                type="submit"
                disabled={isWorking}
                className="dp-btn-action mt-4 w-full justify-center disabled:cursor-not-allowed disabled:opacity-50"
              >
                {isWorking ? (
                  <Loader2
                    className="h-4 w-4 animate-spin"
                    aria-hidden="true"
                  />
                ) : (
                  <LockOpen className="h-4 w-4" aria-hidden="true" />
                )}
                <span>{isWorking ? "Unlocking…" : "Unlock PDF"}</span>
              </button>
            </form>
          ) : null}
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
                disabled={isWorking || !result}
                onClick={() =>
                  downloadBlob(result.blob, `${baseName}-unlocked.pdf`)
                }
                className="dp-btn-action disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                <span>Download Unlocked PDF</span>
              </button>
            </div>
          </div>)}>
<div className="dp-workspace space-y-6">
          {result ? (
            /* Preview the unlocked copy — pdf.js cannot render the
               original encrypted file without the password. */
            <PdfFirstPagePreview bytes={result.bytes} label="Unlocked PDF pages" />
          ) : isEncrypted ? (
            <div className="flex min-h-[50dvh] flex-col items-center justify-center gap-3 px-6 text-center text-ink-muted">
              <span className="flex h-20 w-20 items-center justify-center rounded-2xl bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300">
                <Lock className="h-9 w-9" aria-hidden="true" />
              </span>
              <p className="text-base font-semibold text-ink">
                This PDF is locked
              </p>
              <p className="max-w-sm text-sm leading-relaxed">
                Enter the password to preview and unlock this PDF. The
                pages appear here as soon as it is unlocked.
              </p>
            </div>
          ) : isEncrypted === false ? (
            <PdfFirstPagePreview file={file} />
          ) : null}
          



          {isWorking && isEncrypted === null ? (
            <div className="py-6 text-center">
              <BrandedLoader hideLabel />
              <p className="mt-3 text-sm font-medium text-ink">
                Checking whether this PDF is password protected…
              </p>
            </div>
          ) : null}
        </div>

      {errorMessage ? (
        <p className="mt-4 rounded-lg border border-tangerine-dream-500/40 bg-tangerine-dream-500/10 px-4 py-3 text-sm font-medium text-tangerine-dream-600 dark:text-tangerine-dream-400">
          {errorMessage}
        </p>
      ) : null}
      <StatusToast message={successMessage} type="success" onClose={() => setSuccessMessage("")} />
      <StatusToast message={errorMessage} type="error" onClose={() => setErrorMessage("")} />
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
