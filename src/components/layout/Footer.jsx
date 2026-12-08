import Link from "next/link";
import { ShieldCheck, FileText } from "lucide-react";
import { SITE_CONFIG } from "@/config/site-config";
import { TOOLS_REGISTRY } from "@/config/tools-registry";

const TRUST_LINKS = [
  { href: "/about", label: "About Us" },
  { href: "/contact", label: "Contact" },
  { href: "/privacy-policy", label: "Privacy Policy" },
  { href: "/terms", label: "Terms of Service" },
];

export default function Footer() {
  const copyrightYear = SITE_CONFIG.lastUpdated.slice(0, 4);

  return (
    <footer className="border-t border-line bg-card text-ink-muted">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid gap-10 md:grid-cols-4">
          {/* Brand & Privacy Summary */}
          <div className="md:col-span-1">
            <Link href="/" className="inline-flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-pearl-aqua-500/15 ring-1 ring-pearl-aqua-500/40">
                <FileText className="h-4 w-4 text-pearl-aqua-600 dark:text-pearl-aqua-400" />
              </span>
              <span className="text-base font-bold tracking-tight text-ink">
                Docu
                <span className="text-tangerine-dream-500 dark:text-tangerine-dream-400">
                  Pulce
                </span>
              </span>
            </Link>
            <p className="mt-3 text-sm leading-relaxed text-ink-muted">
              {SITE_CONFIG.description}
            </p>
            <div className="mt-4 inline-flex items-center gap-1.5 rounded-full border border-tea-green-500/35 bg-tea-green-500/10 px-3 py-1 text-xs font-medium text-tea-green-700 dark:border-tea-green-400/30 dark:bg-tea-green-400/10 dark:text-tea-green-300">
              <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
              <span>Local Browser Processing</span>
            </div>
          </div>

          {/* All 8 PDF Tools */}
          <div className="md:col-span-2">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-ink">
              PDF Tools
            </h2>
            <ul className="mt-4 grid grid-cols-2 gap-x-6 gap-y-2.5 text-sm">
              {TOOLS_REGISTRY.map((tool) => (
                <li key={tool.slug}>
                  <Link
                    href={`/tools/${tool.slug}`}
                    className="transition-colors hover:text-pearl-aqua-600 dark:hover:text-pearl-aqua-400"
                  >
                    {tool.title}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Guides & Trust Pages */}
          <div>
            <h2 className="text-sm font-semibold uppercase tracking-wider text-ink">
              Resources &amp; Trust
            </h2>
            <ul className="mt-4 space-y-2.5 text-sm">
              <li>
                <Link
                  href="/blog"
                  className="transition-colors hover:text-pearl-aqua-600 dark:hover:text-pearl-aqua-400"
                >
                  Guides &amp; Tutorials
                </Link>
              </li>
              {TRUST_LINKS.map((item) => (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    className="transition-colors hover:text-pearl-aqua-600 dark:hover:text-pearl-aqua-400"
                  >
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="mt-10 flex flex-col items-start justify-between gap-4 border-t border-line pt-6 text-xs sm:flex-row sm:items-center">
          <p>
            &copy; {copyrightYear} {SITE_CONFIG.name}. All rights reserved.
          </p>
          <p>
            Updated {SITE_CONFIG.lastUpdated} &bull; Built for client-side
            privacy
          </p>
        </div>
      </div>
    </footer>
  );
}

