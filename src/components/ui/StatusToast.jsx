"use client";

import { useEffect } from "react";
import { createPortal } from "react-dom";
import { CheckCircle2, AlertCircle, X } from "lucide-react";

/** Small pretty status popup pinned top-center (auto-dismisses). */
export default function StatusToast({ message, type = "success", onClose }) {
  useEffect(() => {
    if (!message) return;
    const t = setTimeout(() => onClose?.(), 6000);
    return () => clearTimeout(t);
  }, [message, onClose]);

  if (!message) return null;
  const success = type === "success";
  return createPortal(
    <div
      role="status"
      style={{ transform: "translateX(-50%)" }}
      className={`fixed left-1/2 top-4 z-[95] flex w-[min(92vw,26rem)] items-start gap-2.5 rounded-2xl border px-4 py-3 text-sm font-medium shadow-2xl backdrop-blur dp-toast-in ${
        success
          ? "border-tea-green-500/40 bg-tea-green-500/15 text-tea-green-800 dark:text-tea-green-200"
          : "border-tangerine-dream-500/40 bg-tangerine-dream-500/15 text-tangerine-dream-700 dark:text-tangerine-dream-300"
      }`}
    >
      {success ? (
        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
      ) : (
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
      )}
      <span className="min-w-0 flex-1 leading-relaxed">{message}</span>
      <button type="button" onClick={onClose} aria-label="Dismiss message"
        className="shrink-0 rounded-lg p-1 opacity-70 transition-opacity hover:opacity-100">
        <X className="h-4 w-4" aria-hidden="true" />
      </button>
    </div>,
    document.body
  );
}
