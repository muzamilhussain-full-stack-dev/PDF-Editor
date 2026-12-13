import Link from "next/link";
import { ArrowRight, Check, CheckCircle2, XCircle, ShieldCheck, Zap, Wallet, UserX } from "lucide-react";
import ToolIcon, { toolAccentClass } from "@/components/tools/ToolIcon";
import { SITE_CONFIG } from "@/config/site-config";
import { TOOLS_REGISTRY } from "@/config/tools-registry";
import { BLOG_POSTS } from "@/config/blog-posts";
import JsonLd from "@/components/seo/JsonLd";
import ToolHubGrid from "@/components/tools/ToolHubGrid";

export const metadata = {
  title:
    "Free Online PDF Tools — Edit, Merge, Split & Sign PDFs | DocuPulce",
  description:
    "Free online PDF tools that run entirely in your browser: edit, merge, split, sign, organize, rotate, watermark and convert images to PDF. No sign-up, no watermarks, no uploads — files never leave your device.",
  alternates: {
    canonical: "/",
  },
};

const COMPARISON_ROWS = [
  {
    feature: "Privacy & Data Handling",
    local: "100% client-side in browser RAM; files never leave your device",
    cloud: "Uploaded to third-party servers with temporary cloud retention",
  },
  {
    feature: "Processing Speed",
    local: "Instant local execution with zero upload or download queues",
    cloud: "Dependent on internet bandwidth and server queue congestion",
  },
  {
    feature: "File Size & Page Limits",
    local: "No artificial paywalls or daily task caps",
    cloud: "Often capped at 2–3 tasks per day or strict MB limits",
  },
  {
    feature: "Cost & Watermarks",
    local: "Completely free forever with zero watermarks",
    cloud: "Requires paid subscription for watermark-free exports",
  },
];

export default function HomePage() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <JsonLd includeWebSite />

      {/* Hero Section */}
      <section className="dp-hero dp-rise px-5 pb-12 pt-12 text-center sm:px-10 sm:pt-16">
        <div className="dp-hero-dots pointer-events-none absolute inset-0 opacity-40" aria-hidden="true" />
        {/* Floating tool chips */}
        <div className="pointer-events-none absolute left-6 top-10 hidden lg:block" aria-hidden="true">
          <span className={`dp-float inline-flex h-16 w-16 items-center justify-center rounded-3xl ${toolAccentClass("merge-pdf")}`} style={{ "--dp-rot": "-8deg" }}>
            <ToolIcon name="Combine" className="h-8 w-8" />
          </span>
        </div>
        <div className="pointer-events-none absolute right-8 top-16 hidden lg:block" aria-hidden="true">
          <span className={`dp-float inline-flex h-16 w-16 items-center justify-center rounded-3xl ${toolAccentClass("sign-pdf")}`} style={{ "--dp-rot": "7deg", animationDelay: ".8s" }}>
            <ToolIcon name="Signature" className="h-8 w-8" />
          </span>
        </div>
        <div className="pointer-events-none absolute bottom-14 left-14 hidden lg:block" aria-hidden="true">
          <span className={`dp-float inline-flex h-14 w-14 items-center justify-center rounded-3xl ${toolAccentClass("pdf-to-jpg")}`} style={{ "--dp-rot": "6deg", animationDelay: "1.6s" }}>
            <ToolIcon name="ImageDown" className="h-7 w-7" />
          </span>
        </div>
        <div className="pointer-events-none absolute bottom-20 right-16 hidden lg:block" aria-hidden="true">
          <span className={`dp-float inline-flex h-14 w-14 items-center justify-center rounded-3xl ${toolAccentClass("image-to-pdf")}`} style={{ "--dp-rot": "-6deg", animationDelay: "2.2s" }}>
            <ToolIcon name="ImagePlus" className="h-7 w-7" />
          </span>
        </div>

        <div className="relative mx-auto max-w-3xl">
          <p className="mx-auto inline-flex items-center gap-2 rounded-full bg-white/80 px-4 py-1.5 text-xs font-bold uppercase tracking-wider text-tangerine-dream-600 shadow-sm dark:bg-white/10 dark:text-tangerine-dream-300">
            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            100% free · No sign-up · No uploads
          </p>
          <h1 className="mt-6 text-5xl font-extrabold leading-[1.05] tracking-tight text-ink sm:text-6xl lg:text-7xl">
            Every PDF tool you need,{" "}
            <span className="text-tangerine-dream-500">free</span> in your
            browser
          </h1>
          <p className="mx-auto mt-6 max-w-2xl text-lg leading-relaxed text-ink-muted sm:text-xl">
            Edit, merge, split, sign, organize, rotate and watermark PDFs — or
            turn images into a PDF — without uploading a single file. Your
            documents stay on your own device, always.
          </p>

          <div className="mt-9 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <Link href="/tools/edit-pdf" className="dp-btn-primary w-full sm:w-auto">
              <span>Open PDF Editor</span>
              <ArrowRight className="h-5 w-5" aria-hidden="true" />
            </Link>
            <Link
              href="#tools"
              className="inline-flex w-full items-center justify-center gap-2 rounded-full border-2 border-ink/15 bg-white/80 px-8 py-4 text-base font-bold text-ink shadow-sm transition-all hover:-translate-y-0.5 hover:border-ink/30 dark:bg-white/10 sm:w-auto"
            >
              <span>Browse all {TOOLS_REGISTRY.length} tools</span>
            </Link>
          </div>

          <ul className="mt-8 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-sm font-semibold text-ink-muted">
            {[
              "100% free, no watermarks",
              "No sign-up required",
              "Files never leave your device",
            ].map((item) => (
              <li key={item} className="inline-flex items-center gap-1.5">
                <Check className="h-4 w-4 text-safe" aria-hidden="true" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Trust strip */}
      <section aria-label="Why DocuPulce" className="mt-6 grid gap-4 rounded-[2rem] bg-midnight-violet-900 px-6 py-8 text-white shadow-xl sm:grid-cols-2 sm:px-10 lg:grid-cols-4">
        {[
          { icon: Wallet, title: "Completely free", text: "Every tool, unlimited use, zero watermarks on your files." },
          { icon: UserX, title: "No sign-up", text: "Open a tool and start working — no account, no email." },
          { icon: ShieldCheck, title: "Private by design", text: "Files are processed in your browser and never uploaded." },
          { icon: Zap, title: "Instant results", text: "No upload queues — your device does the work in seconds." },
        ].map(({ icon: Icon, title, text }) => (
          <div key={title} className="flex items-start gap-3.5">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white/10 text-amber-300">
              <Icon className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <h2 className="text-base font-bold">{title}</h2>
              <p className="mt-1 text-sm leading-relaxed text-white/70">{text}</p>
            </div>
          </div>
        ))}
      </section>

      {/* Filterable Tools Grid */}
      <ToolHubGrid tools={TOOLS_REGISTRY} />

      {/* Comparison Table */}
      <section aria-labelledby="comparison-heading" className="py-10">
        <div className="mb-6 max-w-2xl">
          <h2
            id="comparison-heading"
            className="text-2xl font-bold tracking-tight text-ink sm:text-3xl"
          >
            Why Choose Browser-Only PDF Tools?
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-ink-muted sm:text-base">
            See how {SITE_CONFIG.name}&apos;s client-side architecture compares to
            traditional cloud PDF uploaders.
          </p>
        </div>

        <div className="overflow-x-auto rounded-2xl border border-line bg-card">
          <table className="w-full min-w-[640px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-line bg-app/70">
                <th scope="col" className="px-6 py-4 font-semibold text-ink">
                  Feature
                </th>
                <th
                  scope="col"
                  className="px-6 py-4 font-semibold text-pearl-aqua-700 dark:text-pearl-aqua-300"
                >
                  {SITE_CONFIG.name} (Client-Side)
                </th>
                <th
                  scope="col"
                  className="px-6 py-4 font-semibold text-ink-muted"
                >
                  Traditional Cloud PDF Uploaders
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {COMPARISON_ROWS.map((row) => (
                <tr key={row.feature} className="hover:bg-card-hover/50">
                  <th
                    scope="row"
                    className="px-6 py-4 font-semibold text-ink align-top"
                  >
                    {row.feature}
                  </th>
                  <td className="px-6 py-4 text-ink align-top">
                    <div className="flex items-start gap-2">
                      <CheckCircle2
                        className="mt-0.5 h-4 w-4 shrink-0 text-safe"
                        aria-hidden="true"
                      />
                      <span>{row.local}</span>
                    </div>
                  </td>
                  <td className="px-6 py-4 text-ink-muted align-top">
                    <div className="flex items-start gap-2">
                      <XCircle
                        className="mt-0.5 h-4 w-4 shrink-0 text-tangerine-dream-500"
                        aria-hidden="true"
                      />
                      <span>{row.cloud}</span>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Latest PDF Guides & Tutorials */}
      <section aria-labelledby="latest-guides-heading" className="py-10">
        <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <h2
              id="latest-guides-heading"
              className="text-2xl font-bold tracking-tight text-ink sm:text-3xl"
            >
              Latest PDF Guides &amp; Tutorials
            </h2>
            <p className="mt-1 text-sm text-ink-muted">
              Step-by-step walkthroughs for editing, signing, and protecting
              documents locally.
            </p>
          </div>
          <Link
            href="/blog"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-pearl-aqua-600 transition-colors hover:text-pearl-aqua-500 dark:text-pearl-aqua-400"
          >
            <span>View All Guides</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>

        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {BLOG_POSTS.slice(0, 4).map((post) => (
            <Link
              key={post.slug}
              href={`/blog/${post.slug}`}
              className="group flex flex-col justify-between rounded-xl border border-line bg-card p-6 transition-all duration-200 hover:-translate-y-0.5 hover:border-ink-muted/50 hover:shadow-[0_10px_30px_-12px_rgba(23,27,30,0.25)]"
            >
              <div>
                <div className="mb-2.5 flex items-center justify-between text-[11px]">
                  <span className="rounded-full bg-pearl-aqua-500/15 px-2.5 py-0.5 font-semibold text-pearl-aqua-700 dark:text-pearl-aqua-300">
                    {post.category}
                  </span>
                  <span className="text-ink-muted">{post.readTime}</span>
                </div>
                <h3 className="text-base font-semibold leading-snug tracking-tight text-ink">
                  {post.title}
                </h3>
                <p className="mt-2 line-clamp-3 text-xs leading-relaxed text-ink-muted">
                  {post.excerpt}
                </p>
              </div>
              <span className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-pearl-aqua-600 dark:text-pearl-aqua-400">
                <span>Read guide</span>
                <ArrowRight
                  className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5"
                  aria-hidden="true"
                />
              </span>
            </Link>
          ))}
        </div>
      </section>

    </div>
  );
}

