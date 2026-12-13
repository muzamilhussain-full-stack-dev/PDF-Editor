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

/** Flat, muted accent tile per tool — one recognisable colour per tool. */
export const TOOL_ACCENT_CLASSES = {
  "edit-pdf":
    "bg-teal-100 text-teal-700 dark:bg-teal-500/15 dark:text-teal-300",
  "merge-pdf":
    "bg-orange-100 text-orange-700 dark:bg-orange-500/15 dark:text-orange-300",
  "split-pdf":
    "bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300",
  "sign-pdf":
    "bg-indigo-100 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300",
  "organize-pdf":
    "bg-sky-100 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300",
  "rotate-pdf":
    "bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300",
  "watermark-pdf":
    "bg-slate-200 text-slate-700 dark:bg-slate-500/20 dark:text-slate-300",
  "image-to-pdf":
    "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300",
  "pdf-to-jpg":
    "bg-violet-100 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300",
  "add-page-numbers":
    "bg-cyan-100 text-cyan-700 dark:bg-cyan-500/15 dark:text-cyan-300",
};

export function toolAccentClass(slug) {
  return (
    TOOL_ACCENT_CLASSES[slug] ||
    "bg-pearl-aqua-100 text-pearl-aqua-700 dark:bg-pearl-aqua-500/15 dark:text-pearl-aqua-300"
  );
}

export default function ToolIcon({ name, className = "h-5 w-5" }) {
  const Icon = ICON_MAP[name] || FileText;
  return <Icon className={className} aria-hidden="true" />;
}
