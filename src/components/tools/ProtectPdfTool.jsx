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
  LockKeyhole,
  Eye,
  EyeOff,
} from "lucide-react";
import { formatFileSize } from "@/lib/pdf-helpers";
import { downloadBlob } from "@/lib/zip-store";
import { probePdfEncryption, protectPdf } from "@/lib/pdf-password";
import ToolFullscreenPanel from "@/components/tools/ToolFullscreenPanel";
import PdfFirstPagePreview from "@/components/tools/PdfFirstPagePreview";

export default function ProtectPdfTool() {
  const inputRef = useRef(null);
  const [file, setFile] = useState(null);
  const [isEncrypted, setIsEncrypted] = useState(null);
  const [pageCount, setPageCount] = useState(null);
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [result, setResult] = useState(null); // { blob, pageCount }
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
      setErrorMessage("Please choose a PDF file to protect.");
      return;
    }
    setErrorMessage("");
    setSuccessMessage("");
    setResult(null);
    setPassword("");
    setConfirmPassword("");
    setFile(picked);
    setIsEncrypted(null);
    setPageCount(null);
    setIsWorking(true);
    try {
      const bytes = new Uint8Array(await picked.arrayBuffer());
      const probe = await probePdfEncryption(bytes);
      setIsEncrypted(probe.isEncrypted);
      setPageCount(probe.pageCount);
      if (probe.isEncrypted) {
        setErrorMessage(
          "This PDF is already password protected. Remove its current password first with the Unlock PDF tool, then protect it with your new password here."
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

  const runProtect = async () => {
    if (!file) return;
    if (password.length < 4) {
      setErrorMessage(
        "Choose a password of at least 4 characters — longer is stronger."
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
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const protectedPdf = await protectPdf(bytes, password);
      setResult(protectedPdf);
      setSuccessMessage(
        `Password protection added to ${protectedPdf.pageCount} ${
          protectedPdf.pageCount === 1 ? "page" : "pages"
        } with AES-256 encryption. Download the protected PDF and keep the password somewhere safe — it cannot be recovered if you forget it.`
      );
    } catch (error) {
      console.error(error);
      setErrorMessage(
        "This PDF could not be protected. The file may be damaged, or it may already be encrypted."
      );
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
    setPageCount(null);
    setPassword("");
    setConfirmPassword("");
    setResult(null);
    setErrorMessage("");
    setSuccessMessage("");
  };

  const passwordField = (label, value, onChange, placeholder) => (
    <label className="block">
      <span className="mb-2 block text-sm font-semibold text-ink">
        {label}
      </span>
      <span className="relative block">
        <input
          type={showPassword ? "text" : "password"}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          autoComplete="new-password"
          placeholder={placeholder}
          className="w-full rounded-lg border border-line bg-app px-3 py-2.5 pr-11 text-sm font-medium text-ink"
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
            <LockKeyhole className="h-10 w-10" aria-hidden="true" />
          </div>
          <h2 className="text-xl font-bold text-ink sm:text-2xl">
            Drop your PDF here to add a password
          </h2>
          <p className="mx-auto mt-2 max-w-lg text-sm leading-relaxed text-ink-muted sm:mt-3 sm:text-base">
            Protect a PDF with a password and strong AES-256 encryption, so
            only people who know the password can open it. Done in your
            browser, with no uploads and no watermark.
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
                <ToolFullscreenPanel title="Protect PDF" subtitle={file.name} onClose={reset} sidebar={(<div className="dp-workspace-head">
            <div className="flex min-w-0 items-center gap-3">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-slate-200 text-slate-700 dark:bg-slate-500/15 dark:text-slate-300">
                <FileText className="h-5 w-5" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <h2 className="truncate text-base font-bold text-ink">
                  {file.name}
                </h2>
                <p className="text-xs text-ink-muted">
                  {formatFileSize(file.size)}
                  {pageCount
                    ? ` • ${pageCount} ${pageCount === 1 ? "page" : "pages"}`
                    : ""}
                  {isEncrypted === true ? " • Already password protected" : ""}
                  {result ? " • Password added" : ""}
                </p>
              </div>
            </div>

          {isEncrypted === false && !result ? (
            <form
              className="space-y-4"
              onSubmit={(e) => {
                e.preventDefault();
                runProtect();
              }}
            >
              {passwordField(
                "Set a password",
                password,
                setPassword,
                "Min. 4 characters"
              )}
              {passwordField(
                "Confirm password",
                confirmPassword,
                setConfirmPassword,
                "Repeat password"
              )}
              <p className="text-xs leading-relaxed text-ink-muted">
                Anyone opening the protected PDF will need this password.
                Store it somewhere safe — if you forget it, the file cannot
                be opened again.
              </p>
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
                ) : (
                  <LockKeyhole className="h-4 w-4" aria-hidden="true" />
                )}
                <span>{isWorking ? "Protecting…" : "Protect PDF"}</span>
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
                  downloadBlob(result.blob, `${baseName}-protected.pdf`)
                }
                className="dp-btn-action disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                <span>Download Protected PDF</span>
              </button>
            </div>
          </div>)}>
<div className="dp-workspace space-y-6">
          <PdfFirstPagePreview file={file} />
          



          {isWorking && isEncrypted === null ? (
            <div className="py-6 text-center">
              <BrandedLoader hideLabel />
              <p className="mt-3 text-sm font-medium text-ink">
                Checking your PDF…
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
