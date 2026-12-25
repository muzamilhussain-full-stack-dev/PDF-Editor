"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  Clock, ArrowRight, Search, PenLine, Signature, ShieldCheck, Combine, Scissors,
  LayoutGrid, RotateCw, Stamp, ImagePlus, FileImage, ListOrdered,
  Minimize2, Crop, Images, FileText, FileCode2, LockOpen, LockKeyhole, EyeOff, FileUp, Trash2, Clapperboard, Shrink, BookOpen, Eraser, QrCode,
} from "lucide-react";

const CATEGORY_ORDER = [
  "Trending Tips",
  "Guides",
  "Tutorials",
  "Privacy & Security",
  "Productivity",
];

/* Cover art per related tool: rich gradient + icon, pure CSS/SVG (no images) */
const TOOL_COVERS = {
  "edit-pdf": { icon: PenLine, gradient: "linear-gradient(135deg,#f97316,#ef4444 55%,#b91c1c)" },
  "sign-pdf": { icon: Signature, gradient: "linear-gradient(135deg,#8b5cf6,#6d28d9 55%,#4c1d95)" },
  "merge-pdf": { icon: Combine, gradient: "linear-gradient(135deg,#14b8a6,#0d9488 55%,#115e59)" },
  "split-pdf": { icon: Scissors, gradient: "linear-gradient(135deg,#ec4899,#db2777 55%,#9d174d)" },
  "organize-pdf": { icon: LayoutGrid, gradient: "linear-gradient(135deg,#3b82f6,#2563eb 55%,#1e40af)" },
  "rotate-pdf": { icon: RotateCw, gradient: "linear-gradient(135deg,#06b6d4,#0891b2 55%,#155e75)" },
  "watermark-pdf": { icon: Stamp, gradient: "linear-gradient(135deg,#a855f7,#9333ea 55%,#581c87)" },
  "image-to-pdf": { icon: ImagePlus, gradient: "linear-gradient(135deg,#f59e0b,#d97706 55%,#92400e)" },
  "pdf-to-jpg": { icon: FileImage, gradient: "linear-gradient(135deg,#10b981,#059669 55%,#065f46)" },
  "add-page-numbers": { icon: ListOrdered, gradient: "linear-gradient(135deg,#6366f1,#4f46e5 55%,#312e81)" },
  "compress-pdf": { icon: Minimize2, gradient: "linear-gradient(135deg,#0ea5e9,#0284c7 55%,#0c4a6e)" },
  "crop-pdf": { icon: Crop, gradient: "linear-gradient(135deg,#84cc16,#65a30d 55%,#365314)" },
  "pdf-to-png": { icon: FileImage, gradient: "linear-gradient(135deg,#2dd4bf,#0d9488 55%,#134e4a)" },
  "extract-images-from-pdf": { icon: Images, gradient: "linear-gradient(135deg,#fb7185,#e11d48 55%,#881337)" },
  "pdf-to-word": { icon: FileText, gradient: "linear-gradient(135deg,#2563eb,#1d4ed8 55%,#172554)" },
  "pdf-to-markdown": { icon: FileCode2, gradient: "linear-gradient(135deg,#475569,#334155 55%,#0f172a)" },
  "unlock-pdf": { icon: LockOpen, gradient: "linear-gradient(135deg,#facc15,#eab308 55%,#a16207)" },
  "protect-pdf": { icon: LockKeyhole, gradient: "linear-gradient(135deg,#f43f5e,#be123c 55%,#4c0519)" },
  "redact-pdf": { icon: EyeOff, gradient: "linear-gradient(135deg,#404040,#171717 55%,#000000)" },
  "word-to-pdf": { icon: FileUp, gradient: "linear-gradient(135deg,#0ea5e9,#0284c7 55%,#0c4a6e)" },
  "delete-pdf-pages": { icon: Trash2, gradient: "linear-gradient(135deg,#ef4444,#dc2626 55%,#7f1d1d)" },
  "protect-video": { icon: Clapperboard, gradient: "linear-gradient(135deg,#a855f7,#9333ea 55%,#581c87)" },
  "compress-image": { icon: Minimize2, gradient: "linear-gradient(135deg,#f59e0b,#ea580c 55%,#7c2d12)" },
  "ocr-pdf": { icon: FileText, gradient: "linear-gradient(135deg,#0f766e,#0d9488 55%,#042f2e)" },
  "pdf-to-excel": { icon: FileText, gradient: "linear-gradient(135deg,#16a34a,#15803d 55%,#052e16)" },
  "heic-to-jpg": { icon: FileImage, gradient: "linear-gradient(135deg,#db2777,#be185d 55%,#500724)" },
  "compress-video": { icon: Shrink, gradient: "linear-gradient(135deg,#fb923c,#ea580c 55%,#7c2d12)" },
  "remove-signature-background": { icon: Eraser, gradient: "linear-gradient(135deg,#8b5cf6,#7c3aed 55%,#4c1d95)" },
  "qr-code-generator": { icon: QrCode, gradient: "linear-gradient(135deg,#404040,#171717 55%,#000000)" },
};
const DEFAULT_COVER = { icon: BookOpen, gradient: "linear-gradient(135deg,#f97316,#ea580c 55%,#7c2d12)" };
const PRIVACY_COVER = { icon: ShieldCheck, gradient: "linear-gradient(135deg,#0f766e,#115e59 55%,#042f2e)" };

function coverFor(post) {
  if (post.category === "Privacy & Security" && !TOOL_COVERS[post.relatedToolSlug]) return PRIVACY_COVER;
  return TOOL_COVERS[post.relatedToolSlug] || DEFAULT_COVER;
}

function GuideCover({ post }) {
  const { icon: Icon, gradient } = coverFor(post);
  return (
    <div className="relative h-36 shrink-0 overflow-hidden" style={{ background: gradient }} aria-hidden="true">
      {/* decorative document sheet */}
      <svg className="absolute -right-4 -top-6 h-40 w-32 rotate-12 opacity-25 transition-transform duration-500 group-hover:rotate-6 group-hover:scale-105" viewBox="0 0 100 130" fill="none">
        <rect x="4" y="4" width="92" height="122" rx="10" fill="white" />
        <rect x="18" y="24" width="64" height="8" rx="4" fill="rgba(15,30,58,.35)" />
        <rect x="18" y="42" width="64" height="6" rx="3" fill="rgba(15,30,58,.22)" />
        <rect x="18" y="56" width="48" height="6" rx="3" fill="rgba(15,30,58,.22)" />
        <rect x="18" y="70" width="56" height="6" rx="3" fill="rgba(15,30,58,.22)" />
        <rect x="18" y="92" width="30" height="14" rx="7" fill="rgba(15,30,58,.3)" />
      </svg>
      <div className="absolute -bottom-10 -left-10 h-32 w-32 rounded-full bg-white/15" />
      <div className="absolute bottom-6 left-24 h-14 w-14 rounded-full bg-white/10" />
      <div className="absolute inset-0 opacity-20 [background-image:radial-gradient(rgba(255,255,255,.7)_1.2px,transparent_1.3px)] [background-size:18px_18px]" />
      <span className="absolute bottom-4 left-5 flex h-14 w-14 items-center justify-center rounded-2xl bg-white/20 text-white shadow-lg ring-1 ring-white/40 backdrop-blur-sm transition-transform duration-500 group-hover:-translate-y-1 group-hover:scale-105">
        <Icon className="h-7 w-7" />
      </span>
      <span className="absolute left-5 top-4 rounded-full bg-black/25 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide text-white backdrop-blur-sm">
        {post.category}
      </span>
      <span className="absolute bottom-4 right-5 inline-flex items-center gap-1 rounded-full bg-black/25 px-2.5 py-1 text-[11px] font-semibold text-white backdrop-blur-sm">
        <Clock className="h-3 w-3" />
        {post.readTime}
      </span>
    </div>
  );
}

export default function BlogDirectoryGrid({
  posts,
  allLabel = "All Blogs",
  searchPlaceholder = "Search blogs: try OCR, compress, WhatsApp, exam form…",
  readLabel = "Read blog",
  emptyText = "{emptyText}",
}) {
  const [activeCategory, setActiveCategory] = useState(allLabel);
  const [query, setQuery] = useState("");

  const categories = useMemo(() => {
    const present = new Set(posts.map((post) => post.category));
    return [
      allLabel,
      ...CATEGORY_ORDER.filter((category) => present.has(category)),
      ...[...present].filter((category) => !CATEGORY_ORDER.includes(category)),
    ];
  }, [posts, allLabel]);

  const filteredPosts = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return [...posts]
      .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))
      .filter(
        (post) =>
          activeCategory === allLabel || post.category === activeCategory
      )
      .filter(
        (post) =>
          !needle ||
          `${post.title} ${post.excerpt} ${post.category} ${post.targetKeyword || ""}`
            .toLowerCase()
            .includes(needle)
      );
  }, [posts, activeCategory, query, allLabel]);

  return (
    <div>
      {/* Search + Category Filter Pills */}
      <label className="mb-5 flex max-w-xl items-center gap-2 rounded-2xl border border-line bg-card px-4 py-3 shadow-sm focus-within:border-pearl-aqua-500">
        <Search className="h-4 w-4 shrink-0 text-ink-muted" aria-hidden="true" />
        <span className="sr-only">Search</span>
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={searchPlaceholder}
          className="w-full bg-transparent text-sm text-ink outline-none placeholder:text-ink-muted"
        />
      </label>
      <div
        role="tablist"
        aria-label="Filter by category"
        className="mb-8 flex flex-wrap gap-2"
      >
        {categories.map((category) => {
          const isActive = activeCategory === category;
          return (
            <button
              key={category}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setActiveCategory(category)}
              className={`rounded-full px-4 py-2 text-xs font-bold transition-all ${
                isActive
                  ? "bg-tangerine-dream-600 text-white shadow-md hover:bg-tangerine-dream-700"
                  : "border border-line bg-card text-ink-muted hover:-translate-y-px hover:bg-card-hover hover:text-ink"
              }`}
            >
              {category}
            </button>
          );
        })}
      </div>

      {/* Article Cards Grid */}
      <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {filteredPosts.map((post) => (
          <Link
            key={post.slug}
            href={`/blog/${post.slug}`}
            className="group flex flex-col overflow-hidden rounded-3xl border border-line bg-card shadow-sm transition-all duration-300 hover:-translate-y-1.5 hover:shadow-2xl"
          >
            <GuideCover post={post} />
            <div className="flex flex-1 flex-col p-6">
              <h2 className="text-xl font-extrabold leading-snug tracking-tight text-ink transition-colors group-hover:text-pearl-aqua-600 dark:group-hover:text-pearl-aqua-400">
                {post.title}
              </h2>
              <p className="mb-5 mt-2.5 line-clamp-3 text-sm leading-relaxed text-ink-muted">
                {post.excerpt}
              </p>
              <div className="mt-auto flex items-center justify-between border-t border-line pt-4 text-xs">
                <span className="font-medium text-ink-muted">{post.publishedAt}</span>
                <span className="inline-flex items-center gap-1 font-bold text-pearl-aqua-600 dark:text-pearl-aqua-400">
                  <span>{readLabel}</span>
                  <ArrowRight
                    className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1"
                    aria-hidden="true"
                  />
                </span>
              </div>
            </div>
          </Link>
        ))}
      </div>
      {filteredPosts.length === 0 && (
        <p className="rounded-2xl border border-line bg-card p-6 text-sm text-ink-muted">
          {emptyText}
        </p>
      )}
    </div>
  );
}
