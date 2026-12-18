"use client";

import { useState } from "react";
import Link from "next/link";
import { useTheme } from "next-themes";
import { FileText, ShieldCheck, Sun, Moon, Menu, X } from "lucide-react";
import { SITE_CONFIG } from "@/config/site-config";

const NAV_LINKS = [
  { href: "/", label: "All Tools" },
  { href: "/tools/edit-pdf", label: "PDF Editor" },
  { href: "/tools/merge-pdf", label: "Merge PDF" },
  { href: "/blog", label: "Guides" },
  { href: "/about", label: "About" },
  { href: "/contact", label: "Contact" },
];

export default function Navbar() {
  const { resolvedTheme, setTheme } = useTheme();
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleToggleTheme = () => {
    setTheme(resolvedTheme === "dark" ? "light" : "dark");
  };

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
          className="border-t border-line bg-card px-4 py-3 md:hidden"
        >
          <div className="flex flex-col gap-1">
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

