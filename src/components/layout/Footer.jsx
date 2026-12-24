import Link from "next/link";
import { ShieldCheck, FileText, Mail } from "lucide-react";
import { SITE_CONFIG } from "@/config/site-config";
import { TOOLS_REGISTRY } from "@/config/tools-registry";
import FeedbackCta from "@/components/layout/FeedbackCta";

const TRUST_LINKS = [
  { href: "/about", label: "About Us" },
  { href: "/contact", label: "Contact" },
  { href: "/privacy-policy", label: "Privacy Policy" },
  { href: "/terms", label: "Terms of Service" },
];

export default function Footer() {
  const copyrightYear = SITE_CONFIG.lastUpdated.slice(0, 4);

  return (
    <footer className="border-t border-line bg-midnight-violet-900 text-white/70">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid gap-10 md:grid-cols-4">
          {/* Brand & Privacy Summary */}
          <div className="md:col-span-1">
            <Link href="/" className="inline-flex items-center gap-1">
              <img src="/logo.svg" alt="DocuPulce logo" className="h-10 w-10 -mr-1 rounded-2xl object-contain" />
              <span className="text-lg font-extrabold tracking-tight text-white">
                Docu
                <span className="text-tangerine-dream-500 dark:text-tangerine-dream-400">
                  Pulce
                </span>
              </span>
            </Link>
            <p className="mt-3 text-sm leading-relaxed text-white/70">
              {SITE_CONFIG.description}
            </p>
            <a
              href={`mailto:${SITE_CONFIG.contactEmail}`}
              className="mt-3 inline-flex items-center gap-1.5 text-sm font-medium text-white/85 transition-colors hover:text-pearl-aqua-400"
            >
              <Mail className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{SITE_CONFIG.contactEmail}</span>
            </a>
            <div className="mt-4 flex items-center gap-3">
              <a href="https://www.youtube.com/@docupulce" target="_blank" rel="noopener noreferrer" aria-label="DocuPulce on YouTube" className="text-sm font-medium text-white/70 transition-colors hover:text-pearl-aqua-400">
                YouTube
              </a>
              <a href="https://www.instagram.com/docupulce/" target="_blank" rel="noopener noreferrer" aria-label="DocuPulce on Instagram" className="text-sm font-medium text-white/70 transition-colors hover:text-pearl-aqua-400">
                Instagram
              </a>
              <a href="https://www.facebook.com/docupulce" target="_blank" rel="noopener noreferrer" aria-label="DocuPulce on Facebook" className="text-sm font-medium text-white/70 transition-colors hover:text-pearl-aqua-400">
                Facebook
              </a>
            </div>
            <div className="mt-4 inline-flex items-center gap-1.5 rounded-full border border-tea-green-500/35 bg-tea-green-500/10 px-3 py-1 text-xs font-medium text-tea-green-700 dark:border-tea-green-400/30 dark:bg-tea-green-400/10 dark:text-tea-green-300">
              <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
              <span>Local Browser Processing</span>
            </div>
          </div>

          {/* All PDF Tools */}
          <div className="md:col-span-2">
            <h2 className="text-sm font-bold uppercase tracking-wider text-white">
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
            <h2 className="text-sm font-bold uppercase tracking-wider text-white">
              Resources &amp; Trust
            </h2>
            <ul className="mt-4 space-y-2.5 text-sm">
              <li>
                <Link
                  href="/guides"
                  className="transition-colors hover:text-pearl-aqua-600 dark:hover:text-pearl-aqua-400"
                >
                  PDF Guides
                </Link>
              </li>
              <li>
                <Link
                  href="/blogs"
                  className="transition-colors hover:text-pearl-aqua-600 dark:hover:text-pearl-aqua-400"
                >
                  Blogs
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

        <FeedbackCta variant="footer" />

        <div className="mt-10 flex flex-col items-start justify-between gap-4 border-t border-white/15 pt-6 text-xs sm:flex-row sm:items-center">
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

