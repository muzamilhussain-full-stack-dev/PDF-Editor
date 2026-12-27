import Link from "next/link";
import { Mail } from "lucide-react";
import { SITE_CONFIG } from "@/config/site-config";
import { TOOLS_REGISTRY } from "@/config/tools-registry";
import FeedbackCta from "@/components/layout/FeedbackCta";

const TRENDING_TOOL_SLUGS = [
  "edit-pdf",
  "merge-pdf",
  "compress-pdf",
  "pdf-to-word",
  "sign-pdf",
  "split-pdf",
  "ocr-pdf",
  "compress-image",
];

const TRUST_LINKS = [
  { href: "/about", label: "About Us" },
  { href: "/contact", label: "Contact" },
  { href: "/privacy-policy", label: "Privacy Policy" },
  { href: "/terms", label: "Terms of Service" },
];

const SOCIAL_LINKS = [
  {
    href: "https://www.youtube.com/@docupulce",
    label: "DocuPulce on YouTube",
    name: "YouTube",
    path: "M21.6 7.2a2.8 2.8 0 0 0-2-2C17.9 4.8 12 4.8 12 4.8s-5.9 0-7.6.4a2.8 2.8 0 0 0-2 2A29 29 0 0 0 2 12a29 29 0 0 0 .4 4.8 2.8 2.8 0 0 0 2 2c1.7.4 7.6.4 7.6.4s5.9 0 7.6-.4a2.8 2.8 0 0 0 2-2A29 29 0 0 0 22 12a29 29 0 0 0-.4-4.8ZM10 15.2V8.8L15.5 12Z",
  },
  {
    href: "https://www.instagram.com/docupulce/",
    label: "DocuPulce on Instagram",
    name: "Instagram",
    path: "M12 2.2c3.2 0 3.6 0 4.9.1 3.3.1 4.8 1.7 4.9 4.9.1 1.3.1 1.6.1 4.8s0 3.6-.1 4.8c-.1 3.2-1.7 4.8-4.9 4.9-1.3.1-1.6.1-4.9.1s-3.6 0-4.8-.1c-3.3-.1-4.8-1.7-4.9-4.9-.1-1.3-.1-1.6-.1-4.8s0-3.6.1-4.8C2.4 4 4 2.4 7.2 2.3 8.4 2.2 8.8 2.2 12 2.2Zm0 3.6a6.2 6.2 0 1 0 0 12.4 6.2 6.2 0 0 0 0-12.4Zm0 10.2a4 4 0 1 1 0-8 4 4 0 0 1 0 8Zm6.4-11.8a1.4 1.4 0 1 0 0 2.9 1.4 1.4 0 0 0 0-2.9Z",
  },
  {
    href: "https://www.facebook.com/docupulce",
    label: "DocuPulce on Facebook",
    name: "Facebook",
    path: "M13.5 21v-7h2.4l.4-3h-2.8V9.1c0-.9.3-1.5 1.6-1.5h1.3V4.9c-.3 0-1.1-.1-2-.1-2 0-3.4 1.2-3.4 3.5V11H8.5v3H11v7Z",
  },
];

export default function Footer() {
  const copyrightYear = SITE_CONFIG.lastUpdated.slice(0, 4);

  return (
    <footer className="border-t border-line bg-midnight-violet-900 text-white/70">
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="grid grid-cols-2 gap-x-6 gap-y-8 md:grid-cols-4 md:gap-8">
          {/* Brand & Privacy Summary */}
          <div className="col-span-2 md:col-span-1">
            <Link href="/" className="inline-flex items-center gap-1">
              <img src="/logo.svg" alt="DocuPulce logo, an orange document page with a white pulse line" className="h-10 w-10 -mr-1 rounded-2xl object-contain" />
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
              className="mt-3 inline-flex items-center gap-1.5 text-sm font-medium text-white/85 transition-colors hover:text-tangerine-dream-400"
            >
              <Mail className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{SITE_CONFIG.contactEmail}</span>
            </a>
            <div className="mt-4 flex items-center gap-2.5">
              {SOCIAL_LINKS.map((social) => (
                <a
                  key={social.name}
                  href={social.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={social.label}
                  title={social.name}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-white/5 text-white/75 transition-colors hover:border-tangerine-dream-500 hover:bg-tangerine-dream-600 hover:text-white"
                >
                  <svg viewBox="0 0 24 24" className="h-4.5 w-4.5" width="18" height="18" fill="currentColor" aria-hidden="true">
                    <path d={social.path} />
                  </svg>
                  <span className="sr-only">{social.name}</span>
                </a>
              ))}
            </div>
          </div>

          {/* Trending PDF Tools */}
          <div className="md:col-span-2">
            <h2 className="text-sm font-bold uppercase tracking-wider text-white">
              Trending Tools
            </h2>
            <ul className="mt-4 grid grid-cols-1 gap-x-6 gap-y-2.5 text-sm md:grid-cols-2">
              {TRENDING_TOOL_SLUGS.map((slug) => TOOLS_REGISTRY.find((tool) => tool.slug === slug)).filter(Boolean).map((tool) => (
                <li key={tool.slug}>
                  <Link
                    href={`/tools/${tool.slug}`}
                    className="transition-colors hover:text-tangerine-dream-400"
                  >
                    {tool.title}
                  </Link>
                </li>
              ))}
            </ul>
            <Link
              href="/tools"
              className="mt-4 inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-tangerine-dream-600 px-3.5 py-2 text-xs font-bold text-white transition-colors hover:bg-tangerine-dream-700 sm:px-4 sm:text-sm"
            >
              View all tools
            </Link>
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
                  className="transition-colors hover:text-tangerine-dream-400"
                >
                  PDF Guides
                </Link>
              </li>
              <li>
                <Link
                  href="/blogs"
                  className="transition-colors hover:text-tangerine-dream-400"
                >
                  Blogs
                </Link>
              </li>
              {TRUST_LINKS.map((item) => (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    className="transition-colors hover:text-tangerine-dream-400"
                  >
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <FeedbackCta variant="footer" />

        <div className="mt-6 flex flex-col items-start justify-between gap-4 border-t border-white/15 pt-5 text-xs sm:flex-row sm:items-center">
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

