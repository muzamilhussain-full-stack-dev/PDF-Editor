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
  Minimize2,
  Crop,
  FileImage,
  Images,
  FileType2,
  FileCode2,
  FileSpreadsheet,
  LockOpen,
  LockKeyhole,
  EyeOff,
  FileUp,
  Trash2,
  Clapperboard,
  Shrink,
  Camera,
  ImageMinus,
  ScanText,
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
  Minimize2,
  Crop,
  FileImage,
  Images,
  FileType2,
  FileCode2,
  FileSpreadsheet,
  LockOpen,
  LockKeyhole,
  EyeOff,
  FileUp,
  Trash2,
  Clapperboard,
  Shrink,
  Camera,
  ImageMinus,
  ScanText,
};

/** Saturated solid identity tile per tool, white icon, recognisable colour. */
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
  "compress-pdf": "bg-teal-600 text-white shadow-lg shadow-teal-600/40",
  "crop-pdf": "bg-fuchsia-600 text-white shadow-lg shadow-fuchsia-600/40",
  "pdf-to-png": "bg-pink-600 text-white shadow-lg shadow-pink-600/40",
  "extract-images-from-pdf": "bg-lime-600 text-white shadow-lg shadow-lime-600/40",
  "pdf-to-word": "bg-blue-600 text-white shadow-lg shadow-blue-600/40",
  "pdf-to-excel": "bg-green-700 text-white shadow-lg shadow-green-700/40",
  "pdf-to-markdown": "bg-green-600 text-white shadow-lg shadow-green-600/40",
  "unlock-pdf": "bg-yellow-500 text-white shadow-lg shadow-yellow-500/40",
  "protect-pdf": "bg-zinc-700 text-white shadow-lg shadow-zinc-700/40",
  "redact-pdf": "bg-neutral-800 text-white shadow-lg shadow-neutral-800/40",
  "word-to-pdf": "bg-sky-600 text-white shadow-lg shadow-sky-600/40",
  "delete-pdf-pages": "bg-red-600 text-white shadow-lg shadow-red-600/40",
  "protect-video": "bg-purple-600 text-white shadow-lg shadow-purple-600/40",
  "compress-video": "bg-orange-600 text-white shadow-lg shadow-orange-600/40",
  "heic-to-jpg": "bg-indigo-500 text-white shadow-lg shadow-indigo-500/40",
  "compress-image": "bg-teal-500 text-white shadow-lg shadow-teal-500/40",
  "ocr-pdf": "bg-cyan-700 text-white shadow-lg shadow-cyan-700/40",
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
  "compress-pdf": "bg-teal-50 hover:border-teal-300 dark:bg-teal-500/10 dark:hover:border-teal-400/50",
  "crop-pdf": "bg-fuchsia-50 hover:border-fuchsia-300 dark:bg-fuchsia-500/10 dark:hover:border-fuchsia-400/50",
  "pdf-to-png": "bg-pink-50 hover:border-pink-300 dark:bg-pink-500/10 dark:hover:border-pink-400/50",
  "extract-images-from-pdf": "bg-lime-50 hover:border-lime-300 dark:bg-lime-500/10 dark:hover:border-lime-400/50",
  "pdf-to-word": "bg-blue-50 hover:border-blue-300 dark:bg-blue-500/10 dark:hover:border-blue-400/50",
  "pdf-to-excel": "bg-green-50 hover:border-green-300 dark:bg-green-500/10 dark:hover:border-green-400/50",
  "pdf-to-markdown": "bg-green-50 hover:border-green-300 dark:bg-green-500/10 dark:hover:border-green-400/50",
  "unlock-pdf": "bg-yellow-50 hover:border-yellow-300 dark:bg-yellow-500/10 dark:hover:border-yellow-400/50",
  "protect-pdf": "bg-zinc-100 hover:border-zinc-400 dark:bg-zinc-500/10 dark:hover:border-zinc-400/50",
  "redact-pdf": "bg-neutral-100 hover:border-neutral-400 dark:bg-neutral-500/10 dark:hover:border-neutral-400/50",
  "word-to-pdf": "bg-sky-50 hover:border-sky-300 dark:bg-sky-500/10 dark:hover:border-sky-400/50",
  "delete-pdf-pages": "bg-red-50 hover:border-red-300 dark:bg-red-500/10 dark:hover:border-red-400/50",
  "protect-video": "bg-purple-50 hover:border-purple-300 dark:bg-purple-500/10 dark:hover:border-purple-400/50",
  "compress-video": "bg-orange-50 hover:border-orange-300 dark:bg-orange-500/10 dark:hover:border-orange-400/50",
  "heic-to-jpg": "bg-indigo-50 hover:border-indigo-300 dark:bg-indigo-500/10 dark:hover:border-indigo-400/50",
  "compress-image": "bg-teal-50 hover:border-teal-300 dark:bg-teal-500/10 dark:hover:border-teal-400/50",
  "ocr-pdf": "bg-cyan-50 hover:border-cyan-300 dark:bg-cyan-500/10 dark:hover:border-cyan-400/50",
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
