"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useTheme } from "next-themes";
import {
  FileText,
  ShieldCheck,
  Sun,
  Moon,
  Menu,
  X,
  ChevronDown,
  ArrowRight,
} from "lucide-react";
import { SITE_CONFIG } from "@/config/site-config";
import { TOOLS_REGISTRY } from "@/config/tools-registry";
import ToolIcon, { toolAccentClass } from "@/components/tools/ToolIcon";

const NAV_LINKS = [
  { href: "/guides", label: "Guides" },
  { href: "/blogs", label: "Blogs" },
  { href: "/about", label: "About" },
  { href: "/contact", label: "Contact" },
];

// Mega-menu groups (menu-only grouping; registry categories still
// drive the tools hub filters). Every tool appears exactly once.
// Columns are 5/6/6/5/5 with 27 tools (OCR PDF in Convert PDF,
// Compress PDF moved to Organize so no column runs long).
const TOOL_CATEGORIES = [
  {
    id: "edit-sign",
    label: "Edit & Sign",
    slugs: ["edit-pdf", "sign-pdf", "watermark-pdf", "add-page-numbers", "crop-pdf"],
  },
  {
    id: "organize",
    label: "Organize",
    slugs: ["merge-pdf", "split-pdf", "organize-pdf", "rotate-pdf", "delete-pdf-pages", "compress-pdf"],
  },
  {
    id: "convert-pdf",
    label: "Convert PDF",
    slugs: ["pdf-to-word", "pdf-to-excel", "ocr-pdf", "pdf-to-jpg", "pdf-to-png", "pdf-to-markdown"],
  },
  {
    id: "files-images",
    label: "Files & Images",
    slugs: ["image-to-pdf", "word-to-pdf", "heic-to-jpg", "compress-image", "extract-images-from-pdf"],
  },
  {
    id: "protect-video",
    label: "Protect & Video",
    slugs: ["unlock-pdf", "protect-pdf", "redact-pdf", "protect-video", "compress-video"],
  },
];

// Short menu labels so nothing truncates in a column.
const MENU_LABELS = {
  "extract-images-from-pdf": "Extract Images",
  "add-page-numbers": "Page Numbers",
  "delete-pdf-pages": "Delete Pages",
};

function toolsInCategory(category) {
  return category.slugs
    .map((slug) => TOOLS_REGISTRY.find((tool) => tool.slug === slug))
    .filter(Boolean);
}

export default function Navbar() {
  const { resolvedTheme, setTheme } = useTheme();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [toolsOpen, setToolsOpen] = useState(false);
  const [mobileGroup, setMobileGroup] = useState("edit-sign");
  const toolsRef = useRef(null);

  const handleToggleTheme = () => {
    setTheme(resolvedTheme === "dark" ? "light" : "dark");
  };

  useEffect(() => {
    if (!toolsOpen) return;
    const onPointerDown = (event) => {
      if (toolsRef.current && !toolsRef.current.contains(event.target)) {
        setToolsOpen(false);
      }
    };
    const onKeyDown = (event) => {
      if (event.key === "Escape") setToolsOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [toolsOpen]);

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-card/90 shadow-[0_10px_30px_-24px_rgba(15,30,58,0.5)] backdrop-blur">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6 lg:px-8">
        {/* Brand Logo */}
        <Link
          href="/"
          className="group flex items-center gap-1 focus:outline-none"
        >
          <img src="/logo.svg" alt="DocuPulce logo" className="h-11 w-11 -mr-1 rounded-2xl object-contain" />
          <span className="text-xl font-extrabold tracking-tight text-ink">
            Docu
            <span className="text-tangerine-dream-500 dark:text-tangerine-dream-400">
              Pulce
            </span>
          </span>
          <span className="sr-only">{SITE_CONFIG.name}</span>
        </Link>

        {/* Desktop Navigation */}
        <nav
          aria-label="Main navigation"
          className="hidden items-center gap-1 md:flex"
        >
          {/* All Tools mega dropdown */}
          <div
            ref={toolsRef}
            className="relative"
            onMouseEnter={() => setToolsOpen(true)}
            onMouseLeave={() => setToolsOpen(false)}
          >
            <button
              type="button"
              aria-haspopup="true"
              aria-expanded={toolsOpen}
              onClick={() => setToolsOpen((prev) => !prev)}
              className="flex items-center gap-1 rounded-lg px-3 py-2 text-sm font-medium text-ink-muted transition-colors hover:bg-card-hover hover:text-ink"
            >
              All Tools
              <ChevronDown
                className={`h-4 w-4 transition-transform ${toolsOpen ? "rotate-180" : ""}`}
              />
            </button>

            {toolsOpen && (
              <div className="absolute left-1/2 top-full z-50 w-[60rem] max-w-[94vw] -translate-x-1/2 pt-2">
                <div className="overflow-hidden rounded-3xl border border-line bg-card shadow-[0_32px_70px_-28px_rgba(15,30,58,0.5)]">
                  <div className="p-5 pb-4">
                  <div className="grid grid-cols-5">
                    {TOOL_CATEGORIES.map((category) => (
                      <div
                        key={category.id}
                        className="border-l border-line/70 px-3 first:border-l-0 first:pl-0 last:pr-0"
                      >
                        <p className="mb-2.5 flex items-center gap-1.5 px-1.5 text-[11px] font-extrabold uppercase tracking-[0.12em] text-ink-muted">
                          <span className="h-1.5 w-1.5 rounded-full bg-tangerine-dream-500" />
                          {category.label}
                        </p>
                        <ul className="flex flex-col">
                          {toolsInCategory(category).map((tool) => (
                            <li key={tool.slug}>
                              <Link
                                href={`/tools/${tool.slug}`}
                                onClick={() => setToolsOpen(false)}
                                className="group/item flex items-center gap-2.5 whitespace-nowrap rounded-xl px-1.5 py-[5px] text-[13.5px] font-medium text-ink transition-all duration-150 hover:translate-x-0.5 hover:bg-tangerine-dream-500/10 hover:text-tangerine-dream-600 dark:hover:text-tangerine-dream-400"
                              >
                                <span
                                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg shadow-sm ring-1 ring-black/5 transition-transform duration-150 group-hover/item:scale-110 dark:ring-white/10 ${toolAccentClass(tool.slug)}`}
                                >
                                  <ToolIcon name={tool.iconName} className="h-4 w-4" />
                                </span>
                                <span>{MENU_LABELS[tool.slug] || tool.title}</span>
                              </Link>
                            </li>
                          ))}
                        </ul>
                      </div>
                    ))}
                  </div>
                  <Link
                    href="/tools"
                    onClick={() => setToolsOpen(false)}
                    className="group/all mt-4 flex items-center justify-between rounded-2xl bg-gradient-to-r from-tangerine-dream-500/12 via-card-hover to-card-hover px-4 py-2.5 transition-colors hover:from-tangerine-dream-500/20"
                  >
                    <span className="flex items-center gap-1.5 text-xs font-semibold text-ink-muted">
                      <ShieldCheck className="h-3.5 w-3.5 text-tea-green-600 dark:text-tea-green-400" />
                      100% private, files never leave your browser
                    </span>
                    <span className="flex items-center gap-1.5 text-sm font-bold text-tangerine-dream-600 dark:text-tangerine-dream-400">
                      View all tools
                      <ArrowRight className="h-4 w-4 transition-transform group-hover/all:translate-x-0.5" />
                    </span>
                  </Link>
                  </div>
                </div>
              </div>
            )}
          </div>

          {NAV_LINKS.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="rounded-lg px-3 py-2 text-sm font-medium text-ink-muted transition-colors hover:bg-card-hover hover:text-ink"
            >
              {link.label}
            </Link>
          ))}
        </nav>

        {/* Privacy Badge + Theme Toggle + Mobile Menu Button */}
        <div className="flex items-center gap-2.5">
          <div className="hidden items-center gap-1.5 rounded-full border border-tea-green-500/35 bg-tea-green-500/10 px-3 py-1 text-xs font-semibold text-tea-green-700 dark:border-tea-green-400/30 dark:bg-tea-green-400/10 dark:text-tea-green-300 sm:flex">
            <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
            <span>100% Private • Browser-Only</span>
          </div>

          <button
            type="button"
            onClick={handleToggleTheme}
            aria-label="Toggle color theme"
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-line bg-card text-ink-muted transition-colors hover:bg-card-hover hover:text-ink"
          >
            <Sun className="hidden h-4 w-4 text-tangerine-dream-400 dark:block" />
            <Moon className="block h-4 w-4 text-midnight-violet-700 dark:hidden" />
          </button>

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label="Toggle navigation menu"
            aria-expanded={mobileOpen}
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-line bg-card text-ink-muted transition-colors hover:bg-card-hover hover:text-ink md:hidden"
          >
            {mobileOpen ? (
              <X className="h-4 w-4" />
            ) : (
              <Menu className="h-4 w-4" />
            )}
          </button>
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileOpen && (
        <nav
          aria-label="Mobile navigation"
          className="absolute inset-x-0 top-full flex max-h-[calc(100dvh-4.25rem)] flex-col overflow-hidden border-b border-line bg-card shadow-[0_24px_40px_-24px_rgba(15,30,58,0.45)] md:hidden"
        >
          <div className="overflow-y-auto px-3 py-3">
            <div className="mb-3 grid grid-cols-4 gap-2">
              {NAV_LINKS.map((link) => (
                <Link key={link.href} href={link.href} onClick={() => setMobileOpen(false)}
                  className="rounded-xl bg-card-hover px-1 py-2 text-center text-[13px] font-semibold text-ink transition-colors active:bg-tangerine-dream-500/15">
                  {link.label}
                </Link>
              ))}
            </div>
            <div className="flex flex-col gap-2">
              {TOOL_CATEGORIES.map((category) => {
                const open = mobileGroup === category.id;
                return (
                  <div key={category.id} className={`overflow-hidden rounded-2xl border transition-colors ${open ? "border-tangerine-dream-500/35 bg-tangerine-dream-500/[0.04]" : "border-line bg-card"}`}>
                    <button type="button" aria-expanded={open}
                      onClick={() => setMobileGroup(open ? null : category.id)}
                      className="flex w-full items-center gap-2 px-3.5 py-2.5 text-left">
                      <span className="h-1.5 w-1.5 rounded-full bg-tangerine-dream-500" />
                      <span className="flex-1 text-[13px] font-extrabold uppercase tracking-[0.1em] text-ink">{category.label}</span>
                      <span className="rounded-full bg-card-hover px-2 py-0.5 text-[11px] font-bold text-ink-muted">{category.slugs.length}</span>
                      <ChevronDown className={`h-4 w-4 text-ink-muted transition-transform duration-200 ${open ? "rotate-180" : ""}`} />
                    </button>
                    <div className={`grid transition-all duration-200 ease-out ${open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"}`}>
                      <div className="overflow-hidden">
                        <ul className="grid grid-cols-2 gap-1.5 px-2.5 pb-2.5">
                          {toolsInCategory(category).map((tool, i, groupTools) => (
                            <li key={tool.slug} className={i === groupTools.length - 1 && groupTools.length % 2 === 1 ? "col-span-2" : ""}>
                              <Link href={`/tools/${tool.slug}`} onClick={() => setMobileOpen(false)}
                                className="flex items-center gap-2 rounded-xl bg-card px-2.5 py-2 text-[13px] font-semibold text-ink ring-1 ring-line/80 transition-colors active:bg-tangerine-dream-500/12">
                                <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg shadow-sm ring-1 ring-black/5 dark:ring-white/10 ${toolAccentClass(tool.slug)}`}>
                                  <ToolIcon name={tool.iconName} className="h-4 w-4" />
                                </span>
                                <span className="leading-tight">{MENU_LABELS[tool.slug] || tool.title}</span>
                              </Link>
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
          <div className="shrink-0 border-t border-line bg-card px-3 py-2.5">
            <Link href="/tools" onClick={() => setMobileOpen(false)}
              className="flex items-center justify-between rounded-2xl bg-gradient-to-r from-tangerine-dream-500 to-amber-500 px-4 py-2.5 text-white shadow-sm">
              <span className="flex items-center gap-1.5 text-xs font-semibold"><ShieldCheck className="h-3.5 w-3.5" />100% private</span>
              <span className="flex items-center gap-1.5 text-sm font-bold">View all tools<ArrowRight className="h-4 w-4" /></span>
            </Link>
          </div>
        </nav>
      )}
    </header>
  );
}
