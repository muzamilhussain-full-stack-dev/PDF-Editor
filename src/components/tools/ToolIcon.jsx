import {
  FilePenLine,
  Combine,
  Scissors,
  Signature,
  LayoutGrid,
  RotateCw,
  Stamp,
  ImagePlus,
  ImageDown,
  ListOrdered,
  FileText,
} from "lucide-react";

const ICON_MAP = {
  FilePenLine,
  Combine,
  Scissors,
  Signature,
  LayoutGrid,
  RotateCw,
  Stamp,
  ImagePlus,
  ImageDown,
  ListOrdered,
};

/** Saturated solid identity tile per tool — white icon, recognisable colour. */
export const TOOL_ACCENT_CLASSES = {
  "edit-pdf": "bg-red-500 text-white shadow-lg shadow-red-500/40",
  "merge-pdf": "bg-orange-500 text-white shadow-lg shadow-orange-500/40",
  "split-pdf": "bg-rose-500 text-white shadow-lg shadow-rose-500/40",
  "sign-pdf": "bg-indigo-600 text-white shadow-lg shadow-indigo-600/40",
  "organize-pdf": "bg-sky-500 text-white shadow-lg shadow-sky-500/40",
  "rotate-pdf": "bg-amber-500 text-white shadow-lg shadow-amber-500/40",
  "watermark-pdf": "bg-slate-600 text-white shadow-lg shadow-slate-600/40",
  "image-to-pdf": "bg-emerald-500 text-white shadow-lg shadow-emerald-500/40",
  "pdf-to-jpg": "bg-violet-600 text-white shadow-lg shadow-violet-600/40",
  "add-page-numbers": "bg-cyan-600 text-white shadow-lg shadow-cyan-600/40",
};

/** Soft tinted card background per tool, for homepage/related cards. */
export const TOOL_TINT_CLASSES = {
  "edit-pdf": "bg-red-50 hover:border-red-300 dark:bg-red-500/10 dark:hover:border-red-400/50",
  "merge-pdf": "bg-orange-50 hover:border-orange-300 dark:bg-orange-500/10 dark:hover:border-orange-400/50",
  "split-pdf": "bg-rose-50 hover:border-rose-300 dark:bg-rose-500/10 dark:hover:border-rose-400/50",
  "sign-pdf": "bg-indigo-50 hover:border-indigo-300 dark:bg-indigo-500/10 dark:hover:border-indigo-400/50",
  "organize-pdf": "bg-sky-50 hover:border-sky-300 dark:bg-sky-500/10 dark:hover:border-sky-400/50",
  "rotate-pdf": "bg-amber-50 hover:border-amber-300 dark:bg-amber-500/10 dark:hover:border-amber-400/50",
  "watermark-pdf": "bg-slate-100 hover:border-slate-300 dark:bg-slate-500/10 dark:hover:border-slate-400/50",
  "image-to-pdf": "bg-emerald-50 hover:border-emerald-300 dark:bg-emerald-500/10 dark:hover:border-emerald-400/50",
  "pdf-to-jpg": "bg-violet-50 hover:border-violet-300 dark:bg-violet-500/10 dark:hover:border-violet-400/50",
  "add-page-numbers": "bg-cyan-50 hover:border-cyan-300 dark:bg-cyan-500/10 dark:hover:border-cyan-400/50",
};

export function toolTintClass(slug) {
  return TOOL_TINT_CLASSES[slug] || "bg-card hover:border-ink-muted/50";
}

export function toolAccentClass(slug) {
  return (
    TOOL_ACCENT_CLASSES[slug] ||
    "bg-red-500 text-white shadow-lg shadow-red-500/40"
  );
}

export default function ToolIcon({ name, className = "h-5 w-5" }) {
  const Icon = ICON_MAP[name] || FileText;
  return <Icon className={className} aria-hidden="true" />;
}
