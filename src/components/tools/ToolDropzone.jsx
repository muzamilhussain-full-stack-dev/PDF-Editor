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
      className={`dp-dropzone ${
        isDragging
          ? "border-tangerine-dream-400 bg-tangerine-dream-500/10"
          : "dp-dropzone-idle"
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

      <div className="dp-dropzone-icon">
        <ToolIcon name={tool.iconName} className="h-8 w-8" />
      </div>

      {selectedFiles.length === 0 ? (
        <>
          <h2 className="text-2xl font-extrabold tracking-tight text-ink sm:text-4xl">
            Drop your {tool.slug === "image-to-pdf" ? "images" : "PDF file"} here
          </h2>
          <p className="mx-auto mt-2 max-w-lg text-sm leading-relaxed text-ink-muted sm:mt-3 sm:text-base">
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
          className="dp-btn-primary focus:outline-none focus:ring-2 focus:ring-tangerine-dream-400 focus:ring-offset-2 focus:ring-offset-app"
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
        <span>Zero uploads • Private in-browser workspace</span>
      </p>
    </div>
  );
}

