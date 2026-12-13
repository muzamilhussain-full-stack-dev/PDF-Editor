"use client";

import { useRef, useState } from "react";
import { Upload, FileCheck2, ShieldCheck } from "lucide-react";
import ToolIcon from "@/components/tools/ToolIcon";

export default function ToolDropzone({ tool }) {
  const inputRef = useRef(null);
  const [isDragging, setIsDragging] = useState(false);
  const [selectedFiles, setSelectedFiles] = useState([]);

  const acceptAttr =
    tool.slug === "image-to-pdf"
      ? "image/png,image/jpeg,image/webp"
      : "application/pdf,.pdf";
  const allowMultiple =
    tool.slug === "merge-pdf" || tool.slug === "image-to-pdf";

  const handleFiles = (fileList) => {
    if (!fileList || fileList.length === 0) return;
    setSelectedFiles(Array.from(fileList));
  };

  return (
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
      className={`flex min-h-[420px] flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-14 text-center transition-colors sm:min-h-[480px] sm:px-12 ${
        isDragging
          ? "border-tangerine-dream-400 bg-tangerine-dream-500/10"
          : "border-line bg-card hover:border-ink-muted"
      }`}
    >
      <input
        ref={inputRef}
        type="file"
        accept={acceptAttr}
        multiple={allowMultiple}
        className="sr-only"
        onChange={(e) => handleFiles(e.target.files)}
      />

      <div className="mx-auto mb-6 flex h-20 w-20 items-center justify-center rounded-xl bg-pearl-aqua-100 text-pearl-aqua-700 dark:bg-pearl-aqua-500/15 dark:text-pearl-aqua-300">
        <ToolIcon name={tool.iconName} className="h-8 w-8" />
      </div>

      {selectedFiles.length === 0 ? (
        <>
          <h2 className="text-xl font-bold text-ink">
            Drop your {tool.slug === "image-to-pdf" ? "images" : "PDF file"} here
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-ink-muted">
            {allowMultiple
              ? "Select one or multiple files to queue locally in your browser."
              : "Select a file from your computer — processed 100% in browser memory."}
          </p>
        </>
      ) : (
        <div className="mx-auto max-w-md space-y-2">
          <div className="inline-flex items-center gap-2 rounded-full bg-tea-green-500/15 px-3 py-1 text-xs font-semibold text-tea-green-700 dark:text-tea-green-300">
            <FileCheck2 className="h-4 w-4" aria-hidden="true" />
            <span>
              {selectedFiles.length}{" "}
              {selectedFiles.length === 1 ? "file" : "files"} loaded locally
            </span>
          </div>
          <ul className="space-y-1 text-xs text-ink-muted">
            {selectedFiles.map((file) => (
              <li key={`${file.name}-${file.size}`} className="truncate">
                {file.name} ({Math.max(1, Math.round(file.size / 1024))} KB)
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="mt-6 flex flex-col items-center justify-center gap-3 sm:flex-row">
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          className="inline-flex items-center gap-2 rounded-lg bg-cta px-8 py-4 text-base font-semibold text-white shadow-sm transition-colors hover:bg-cta-hover focus:outline-none focus:ring-2 focus:ring-tangerine-dream-400 focus:ring-offset-2 focus:ring-offset-app"
        >
          <Upload className="h-4 w-4" aria-hidden="true" />
          <span>
            {selectedFiles.length > 0
              ? "Choose Different File"
              : `Select ${tool.slug === "image-to-pdf" ? "Images" : "PDF File"}`}
          </span>
        </button>
      </div>

      <p className="mt-4 inline-flex items-center gap-1.5 text-xs text-ink-muted">
        <ShieldCheck className="h-3.5 w-3.5 text-safe" aria-hidden="true" />
        <span>Zero uploads • Private WebAssembly workspace</span>
      </p>
    </div>
  );
}

