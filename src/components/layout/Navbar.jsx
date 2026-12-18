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
  { href: "/blog", label: "Guides" },
  { href: "/about", label: "About" },
  { href: "/contact", label: "Contact" },
];

const TOOL_CATEGORIES = [
  { id: "edit-sign", label: "Edit & Sign" },
  { id: "organize", label: "Organize" },
  { id: "convert", label: "Convert" },
];

function toolsInCategory(id) {
  return TOOLS_REGISTRY.filter((tool) => tool.category === id);
}

export default function Navbar() {
  const { resolvedTheme, setTheme } = useTheme();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [toolsOpen, setToolsOpen] = useState(false);
  const [mobileToolsOpen, setMobileToolsOpen] = useState(false);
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
          className="group flex items-center gap-2.5 focus:outline-none"
        >
          <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-tangerine-dream-500 shadow-lg shadow-tangerine-dream-500/40 transition-transform group-hover:-rotate-6">
            <FileText className="h-5 w-5 text-white" />
          </span>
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
              <div className="absolute left-1/2 top-full z-50 w-[42rem] max-w-[90vw] -translate-x-1/2 pt-2">
                <div className="rounded-2xl border border-line bg-card p-5 shadow-[0_24px_60px_-24px_rgba(15,30,58,0.45)]">
                  <div className="grid grid-cols-3 gap-5">
                    {TOOL_CATEGORIES.map((category) => (
                      <div key={category.id}>
                        <p className="mb-2 px-2 text-xs font-bold uppercase tracking-wider text-ink-muted">
                          {category.label}
                        </p>
                        <ul className="flex flex-col">
                          {toolsInCategory(category.id).map((tool) => (
                            <li key={tool.slug}>
                              <Link
                                href={`/tools/${tool.slug}`}
                                onClick={() => setToolsOpen(false)}
                                className="flex items-center gap-2.5 rounded-lg px-2 py-1.5 text-sm font-medium text-ink transition-colors hover:bg-card-hover"
                              >
                                <span
                                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${toolAccentClass(tool.slug)}`}
                                >
                                  <ToolIcon name={tool.iconName} className="h-4 w-4" />
                                </span>
                                {tool.title}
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
                    className="mt-4 flex items-center justify-center gap-1.5 rounded-xl bg-card-hover px-3 py-2 text-sm font-semibold text-ink transition-colors hover:text-tangerine-dream-500"
                  >
                    View all {TOOLS_REGISTRY.length} tools
                    <ArrowRight className="h-4 w-4" />
                  </Link>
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
          className="absolute inset-x-0 top-full max-h-[80vh] overflow-y-auto border-b border-line bg-card px-4 py-3 shadow-[0_24px_40px_-24px_rgba(15,30,58,0.45)] md:hidden"
        >
          <div className="flex flex-col gap-1">
            <button
              type="button"
              aria-expanded={mobileToolsOpen}
              onClick={() => setMobileToolsOpen((prev) => !prev)}
              className="flex items-center justify-between rounded-lg px-3 py-2 text-sm font-medium text-ink-muted transition-colors hover:bg-card-hover hover:text-ink"
            >
              All Tools
              <ChevronDown
                className={`h-4 w-4 transition-transform ${mobileToolsOpen ? "rotate-180" : ""}`}
              />
            </button>
            {mobileToolsOpen &&
              TOOL_CATEGORIES.map((category) => (
                <div key={category.id} className="px-3 py-1">
                  <p className="mb-1 text-xs font-bold uppercase tracking-wider text-ink-muted">
                    {category.label}
                  </p>
                  <ul className="flex flex-col">
                    {toolsInCategory(category.id).map((tool) => (
                      <li key={tool.slug}>
                        <Link
                          href={`/tools/${tool.slug}`}
                          onClick={() => setMobileOpen(false)}
                          className="flex items-center gap-2.5 rounded-lg px-2 py-1.5 text-sm font-medium text-ink transition-colors hover:bg-card-hover"
                        >
                          <span
                            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${toolAccentClass(tool.slug)}`}
                          >
                            <ToolIcon name={tool.iconName} className="h-4 w-4" />
                          </span>
                          {tool.title}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            {NAV_LINKS.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                onClick={() => setMobileOpen(false)}
                className="rounded-lg px-3 py-2 text-sm font-medium text-ink-muted transition-colors hover:bg-card-hover hover:text-ink"
              >
                {link.label}
              </Link>
            ))}
            <div className="mt-2 flex items-center gap-1.5 rounded-full border border-tea-green-500/35 bg-tea-green-500/10 px-3 py-1.5 text-xs font-semibold text-tea-green-700 dark:border-tea-green-400/30 dark:bg-tea-green-400/10 dark:text-tea-green-300">
              <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
              <span>100% Private • Browser-Only</span>
            </div>
          </div>
        </nav>
      )}
    </header>
  );
}
