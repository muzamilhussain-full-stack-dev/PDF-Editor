import Link from "next/link";
import { ArrowRight, ArrowUpRight, ShieldCheck } from "lucide-react";
import { SITE_CONFIG } from "@/config/site-config";
import { TOOLS_REGISTRY } from "@/config/tools-registry";
import ToolIcon, { toolAccentClass, toolTintClass } from "@/components/tools/ToolIcon";
import JsonLd from "@/components/seo/JsonLd";
import { socialMetadata } from "@/lib/seo";

const TOOLS_TITLE = "All Free PDF Tools Online — No Uploads";
const TOOLS_DESCRIPTION =
  "Browse free PDF tools online — PDF editor, PDF merger, split, sign, compress, crop, unlock, protect, redact and convert to Word, Markdown, JPG or PNG. No uploads.";

export const metadata = {
  title: TOOLS_TITLE,
  description: TOOLS_DESCRIPTION,
  keywords: ["free pdf tools online","pdf editor","pdf merger","pdf converter","compress pdf","compress video online","no upload pdf tools"],
  alternates: {
    canonical: "/tools",
  },
  ...socialMetadata({
    title: TOOLS_TITLE,
    description: TOOLS_DESCRIPTION,
    url: "/tools",
  }),
};

export default function ToolsIndexPage() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
      <JsonLd
        breadcrumbs={[
          { name: "Home", item: "/" },
          { name: "Tools", item: "/tools" },
        ]}
        extraNodes={[
          {
            "@type": "ItemList",
            name: "Free Online PDF Tools",
            numberOfItems: TOOLS_REGISTRY.length,
            itemListElement: TOOLS_REGISTRY.map((tool, index) => ({
              "@type": "ListItem",
              position: index + 1,
              name: tool.title,
              url: `${SITE_CONFIG.url}/tools/${tool.slug}`,
            })),
          },
        ]}
      />

      <header className="mb-10 max-w-3xl space-y-4">
        <div className="inline-flex items-center gap-2 rounded-full border border-tea-green-500/35 bg-tea-green-500/10 px-3.5 py-1 text-xs font-semibold text-tea-green-700 dark:border-tea-green-400/30 dark:bg-tea-green-400/10 dark:text-tea-green-300">
          <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>100% free · No sign-up · No uploads</span>
        </div>
        <h1 className="text-3xl font-extrabold tracking-tight text-ink sm:text-4xl">
          All Free PDF Tools Online
        </h1>
        <p className="text-base leading-relaxed text-ink-muted sm:text-lg">
          Every {SITE_CONFIG.name} tool runs entirely in your browser, so your
          files are never uploaded to a server. Pick a tool below — no
          account, no watermark, no daily limits.
        </p>
      </header>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {TOOLS_REGISTRY.map((tool) => (
          <Link
            key={tool.slug}
            href={`/tools/${tool.slug}`}
            className={`group relative flex h-full flex-col rounded-3xl border-2 border-transparent p-6 transition-all duration-200 hover:-translate-y-1.5 hover:shadow-[0_24px_40px_-20px_rgba(15,30,58,0.45)] ${toolTintClass(tool.slug)}`}
          >
            <ArrowUpRight
              className="absolute right-5 top-5 h-5 w-5 text-ink-muted opacity-0 transition-all duration-200 group-hover:translate-x-0.5 group-hover:opacity-100"
              aria-hidden="true"
            />
            <span
              className={`mb-5 inline-flex h-14 w-14 items-center justify-center rounded-2xl transition-transform duration-200 group-hover:-rotate-6 group-hover:scale-110 ${toolAccentClass(tool.slug)}`}
            >
              <ToolIcon name={tool.iconName} className="h-7 w-7" />
            </span>
            <h2 className="text-lg font-extrabold tracking-tight text-ink">
              {tool.title}
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">
              {tool.shortDescription}
            </p>
            <span className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-pearl-aqua-600 dark:text-pearl-aqua-400">
              Open tool
              <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
            </span>
          </Link>
        ))}
      </div>

      <section className="mt-12 rounded-2xl border border-line bg-card p-6 sm:p-8">
        <h2 className="text-xl font-bold text-ink">Not sure where to start?</h2>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-ink-muted sm:text-base">
          Our step-by-step guides walk through editing, signing, merging and
          converting PDFs privately in your browser.
        </p>
        <Link
          href="/blog"
          className="mt-5 inline-flex items-center gap-2 rounded-xl bg-cta px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-cta-hover"
        >
          <span>Browse PDF Guides</span>
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </section>
    </div>
  );
}
