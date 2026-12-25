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
  Sparkles,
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
// Columns are 6/6/7/7/7 with 33 tools, balanced for 33
// (Cartoon Animation Maker joins Protect & Video). The AI tools also get their own small
// dropdown next to All Tools.
const TOOL_CATEGORIES = [
  {
    id: "edit-sign",
    label: "Edit & Sign",
    slugs: ["edit-pdf", "sign-pdf", "remove-signature-background", "watermark-pdf", "add-page-numbers", "crop-pdf"],
  },
  {
    id: "organize",
    label: "Organize",
    slugs: ["merge-pdf", "split-pdf", "organize-pdf", "rotate-pdf", "delete-pdf-pages", "compress-pdf"],
  },
  {
    id: "convert-pdf",
    label: "Convert PDF",
    slugs: ["pdf-to-word", "pdf-to-excel", "ocr-pdf", "pdf-to-jpg", "pdf-to-png", "pdf-to-markdown", "word-to-pdf"],
  },
  {
    id: "files-images",
    label: "Files & Images",
    slugs: ["image-to-pdf", "heic-to-jpg", "compress-image", "background-remover", "ai-image-upscaler", "ai-object-remover", "qr-code-generator"],
  },
  {
    id: "protect-video",
    label: "Protect & Video",
    slugs: ["unlock-pdf", "protect-pdf", "redact-pdf", "protect-video", "compress-video", "extract-images-from-pdf", "cartoon-animation-maker"],
  },
];

// Short menu labels so nothing truncates in a column.
const MENU_LABELS = {
  "extract-images-from-pdf": "Extract Images",
  "add-page-numbers": "Page Numbers",
  "delete-pdf-pages": "Delete Pages",
  "remove-signature-background": "Signature Cleanup",
  "qr-code-generator": "QR Generator",
  "ai-image-upscaler": "AI Upscaler",
  "ai-object-remover": "AI Object Remover",
  "cartoon-animation-maker": "Cartoon Maker",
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
  const [aiOpen, setAiOpen] = useState(false);
  const [mobileGroup, setMobileGroup] = useState("edit-sign");
  const toolsRef = useRef(null);
  const aiRef = useRef(null);
  const aiTools = TOOLS_REGISTRY.filter((tool) => tool.isAi);

  const handleToggleTheme = () => {
    setTheme(resolvedTheme === "dark" ? "light" : "dark");
  };

  useEffect(() => {
    if (!toolsOpen) return;
    const onPointerDown = (event) => {
      if (toolsRef.current && !toolsRef.current.contains(event.target)) {
        setToolsOpen(false);
      }
      if (aiRef.current && !aiRef.current.contains(event.target)) {
        setAiOpen(false);
      }
    };
    const onKeyDown = (event) => {
      if (event.key === "Escape") {
        setToolsOpen(false);
        setAiOpen(false);
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [toolsOpen, aiOpen]);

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
          className="hidden items-center gap-1 lg:flex"
        >
          {/* All Tools mega dropdown */}
          <div
            ref={toolsRef}
            className="relative"
            onMouseEnter={() => { setToolsOpen(true); setAiOpen(false); }}
            onMouseLeave={() => setToolsOpen(false)}
          >
            <button
              type="button"
              aria-haspopup="true"
              aria-expanded={toolsOpen}
              onClick={() => { setToolsOpen((prev) => !prev); setAiOpen(false); }}
              className="flex items-center gap-1 rounded-lg px-3 py-2 text-sm font-medium text-ink-muted transition-colors hover:bg-card-hover hover:text-ink"
            >
              All Tools
              <ChevronDown
                className={`h-4 w-4 transition-transform ${toolsOpen ? "rotate-180" : ""}`}
              />
            </button>

            {toolsOpen && (
              <div className="absolute left-1/2 top-full z-50 w-[50rem] max-w-[94vw] -translate-x-[32%] xl:-translate-x-1/2 pt-2">
                <div className="overflow-hidden rounded-2xl border border-line bg-card shadow-[0_20px_44px_-22px_rgba(15,30,58,0.45)]">
                  <div className="px-3.5 py-3">
                  <div className="grid grid-cols-5">
                    {TOOL_CATEGORIES.map((category) => (
                      <div
                        key={category.id}
                        className="px-1.5 first:pl-0 last:pr-0"
                      >
                        <p className="mb-1 flex items-center gap-1.5 px-1 text-[9.5px] font-extrabold uppercase tracking-[0.11em] text-ink-muted">
                          <span className="h-1.5 w-1.5 rounded-full bg-tangerine-dream-500" />
                          {category.label}
                        </p>
                        <ul className="flex flex-col">
                          {toolsInCategory(category).map((tool) => (
                            <li key={tool.slug}>
                              <Link
                                href={`/tools/${tool.slug}`}
                                onClick={() => setToolsOpen(false)}
                                className="group/item flex items-center gap-1.5 whitespace-nowrap rounded-md px-1 py-[2px] text-[12px] font-medium leading-[18px] text-ink transition-colors duration-150 hover:bg-tangerine-dream-500/10 hover:text-tangerine-dream-600 dark:hover:text-tangerine-dream-400"
                              >
                                <span
                                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-[5px] shadow-none ${toolAccentClass(tool.slug)}`}
                                >
                                  <ToolIcon name={tool.iconName} className="h-3 w-3" />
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
                    className="group/all mt-2.5 flex items-center justify-between rounded-lg bg-card-hover px-3 py-1.5 transition-colors hover:bg-tangerine-dream-500/10"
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


          {/* AI Tools dropdown: private browser AI, no upload */}
          <div
            ref={aiRef}
            className="relative"
            onMouseEnter={() => { setAiOpen(true); setToolsOpen(false); }}
            onMouseLeave={() => setAiOpen(false)}
          >
            <button
              type="button"
              aria-haspopup="true"
              aria-expanded={aiOpen}
              onClick={() => { setAiOpen((prev) => !prev); setToolsOpen(false); }}
              className="flex items-center gap-1 rounded-lg px-3 py-2 text-sm font-bold text-tangerine-dream-600 transition-colors hover:bg-tangerine-dream-500/10 dark:text-tangerine-dream-400"
            >
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              AI Tools
              <ChevronDown
                className={`h-4 w-4 transition-transform ${aiOpen ? "rotate-180" : ""}`}
              />
            </button>
            {aiOpen && (
              <div className="absolute left-1/2 top-full z-50 w-72 max-w-[94vw] -translate-x-1/2 pt-2">
                <div className="overflow-hidden rounded-2xl border border-line bg-card shadow-[0_20px_44px_-22px_rgba(15,30,58,0.45)]">
                  <div className="px-3.5 py-3">
                    <p className="mb-1.5 px-1 text-[9.5px] font-extrabold uppercase tracking-[0.11em] text-ink-muted">
                      Private AI and creative tools
                    </p>
                    <ul className="flex flex-col">
                      {aiTools.map((tool) => (
                        <li key={tool.slug}>
                          <Link
                            href={`/tools/${tool.slug}`}
                            onClick={() => setAiOpen(false)}
                            className="group/item flex items-center gap-2 whitespace-nowrap rounded-md px-1 py-1 text-[12.5px] font-semibold leading-[18px] text-ink transition-colors duration-150 hover:bg-tangerine-dream-500/10 hover:text-tangerine-dream-600 dark:hover:text-tangerine-dream-400"
                          >
                            <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-[5px] shadow-none ${toolAccentClass(tool.slug)}`}>
                              <ToolIcon name={tool.iconName} className="h-3 w-3" />
                            </span>
                            <span>{MENU_LABELS[tool.slug] || tool.title}</span>
                          </Link>
                        </li>
                      ))}
                    </ul>
                    <Link
                      href="/#ai-tools"
                      onClick={() => setAiOpen(false)}
                      className="mt-2 flex items-center justify-between rounded-lg bg-card-hover px-3 py-1.5 text-xs font-semibold text-ink-muted transition-colors hover:bg-tangerine-dream-500/10"
                    >
                      <span>No upload, no sign-up, free</span>
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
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
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-line bg-card text-ink-muted transition-colors hover:bg-card-hover hover:text-ink lg:hidden"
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
          className="absolute inset-x-0 top-full flex max-h-[calc(100dvh-4.25rem)] flex-col overflow-hidden border-b border-line bg-card shadow-[0_24px_40px_-24px_rgba(15,30,58,0.45)] lg:hidden"
        >
          <div className="overflow-y-auto px-3 py-2.5">
            <div className="mb-2.5 grid grid-cols-5 gap-1.5">
              <Link href="/#ai-tools" onClick={() => setMobileOpen(false)}
                className="flex items-center justify-center gap-1 rounded-lg bg-tangerine-dream-500/12 px-1 py-1.5 text-center text-[12.5px] font-bold text-tangerine-dream-600 transition-colors active:bg-tangerine-dream-500/20 dark:text-tangerine-dream-400">
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                AI
              </Link>
              {NAV_LINKS.map((link) => (
                <Link key={link.href} href={link.href} onClick={() => setMobileOpen(false)}
                  className="rounded-lg bg-card-hover px-1 py-1.5 text-center text-[12.5px] font-semibold text-ink transition-colors active:bg-tangerine-dream-500/15">
                  {link.label}
                </Link>
              ))}
            </div>
            <div className="flex flex-col gap-1.5">
              {TOOL_CATEGORIES.map((category) => {
                const open = mobileGroup === category.id;
                return (
                  <div key={category.id} className={`overflow-hidden rounded-xl border transition-colors ${open ? "border-tangerine-dream-500/35 bg-tangerine-dream-500/[0.04]" : "border-line bg-card"}`}>
                    <button type="button" aria-expanded={open}
                      onClick={() => setMobileGroup(open ? null : category.id)}
                      className="flex w-full items-center gap-2 px-3 py-2 text-left">
                      <span className="h-1.5 w-1.5 rounded-full bg-tangerine-dream-500" />
                      <span className="flex-1 text-[12px] font-extrabold uppercase tracking-[0.1em] text-ink">{category.label}</span>
                      <span className="rounded-full bg-card-hover px-2 py-0.5 text-[11px] font-bold text-ink-muted">{category.slugs.length}</span>
                      <ChevronDown className={`h-4 w-4 text-ink-muted transition-transform duration-200 ${open ? "rotate-180" : ""}`} />
                    </button>
                    <div className={`grid transition-all duration-200 ease-out ${open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"}`}>
                      <div className="overflow-hidden">
                        <ul className="grid grid-cols-2 gap-1 px-2 pb-2">
                          {toolsInCategory(category).map((tool, i, groupTools) => (
                            <li key={tool.slug} className={i === groupTools.length - 1 && groupTools.length % 2 === 1 ? "col-span-2" : ""}>
                              <Link href={`/tools/${tool.slug}`} onClick={() => setMobileOpen(false)}
                                className="flex items-center gap-2 rounded-lg bg-card px-2 py-1.5 text-[12.5px] font-semibold leading-tight text-ink ring-1 ring-line/70 transition-colors active:bg-tangerine-dream-500/12">
                                <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md shadow-none ${toolAccentClass(tool.slug)}`}>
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
          <div className="shrink-0 border-t border-line bg-card px-3 py-2">
            <Link href="/tools" onClick={() => setMobileOpen(false)}
              className="flex items-center justify-between rounded-xl bg-tangerine-dream-500 px-3.5 py-2 text-white">
              <span className="flex items-center gap-1.5 text-xs font-semibold"><ShieldCheck className="h-3.5 w-3.5" />100% private</span>
              <span className="flex items-center gap-1.5 text-sm font-bold">View all tools<ArrowRight className="h-4 w-4" /></span>
            </Link>
          </div>
        </nav>
      )}
    </header>
  );
}
