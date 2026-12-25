import Link from "next/link";
import { ArrowRight, Check, CheckCircle2, XCircle, ShieldCheck, Zap, Wallet, UserX, Sparkles } from "lucide-react";
import ToolIcon, { toolAccentClass, toolTintClass } from "@/components/tools/ToolIcon";
import { SITE_CONFIG } from "@/config/site-config";
import { TOOLS_REGISTRY } from "@/config/tools-registry";
import { BLOG_POSTS } from "@/config/blog-posts";
import JsonLd from "@/components/seo/JsonLd";
import ToolHubGrid from "@/components/tools/ToolHubGrid";
import HeroHeadline from "@/components/HeroHeadline";
import FeedbackCta from "@/components/layout/FeedbackCta";
import { socialMetadata } from "@/lib/seo";

const HOME_TITLE = "Free PDF Editor & Online PDF Tools, No Uploads";
const HOME_DESCRIPTION =
  "Edit the actual text in your PDF free, click a word and retype it. Paid elsewhere, free here. Plus merge, split, sign and convert, no sign-up or uploads.";

export const metadata = {
  // The layout title template does not apply to the root segment, so the
  // brand suffix is included here exactly once via `absolute`.
  title: { absolute: `${HOME_TITLE} | DocuPulce` },
  description: HOME_DESCRIPTION,
  keywords: ["free pdf editor","edit pdf text free","free pdf tools online","pdf merger","merge pdf online free","compress pdf online","pdf to word converter","compress video online free","private pdf tools no upload"],
  alternates: {
    canonical: "/",
  },
  ...socialMetadata({
    title: HOME_TITLE,
    description: HOME_DESCRIPTION,
    url: "/",
  }),
};

const HOME_FAQS = [
  {
    question: "Is DocuPulce really free?",
    answer:
      "Yes. All our PDF tools are completely free to use, with no sign-up, no subscription and no watermark added to your files. The site currently shows no ads either.",
  },
  {
    question: "Can I edit the existing text in a PDF for free?",
    answer:
      "Yes. Open Edit PDF, choose Edit Text, and click any existing word or line to retype it in place, keeping the font, size and layout. Most big editors charge for this, on DocuPulce it is free with no watermark. Scanned pages need OCR PDF first, and very complex or rotated text is left untouched so the layout never breaks.",
  },
  {
    question: "Are my files uploaded to a server?",
    answer:
      "No. Every tool runs locally in your browser using JavaScript, so your documents are processed on your own device and are never uploaded to DocuPulce or any other server. Closing the tab clears the file from memory.",
  },
  {
    question: "Do I need an account to use the tools?",
    answer:
      "No account, email address or sign-up is required. Open any tool, add your file and download the result.",
  },
  {
    question: "Will my downloads have watermarks?",
    answer:
      "No. DocuPulce never stamps its own watermark on your documents. The only watermark that can appear is one you deliberately add yourself with the Watermark PDF tool.",
  },
  {
    question: "Which devices and browsers work with DocuPulce?",
    answer:
      "DocuPulce works in modern browsers such as Chrome, Edge, Firefox and Safari on Windows, Mac, Linux, Android and iOS. A larger screen is more comfortable for detailed editing and signing.",
  },
  {
    question: "Is there a file size limit?",
    answer:
      "There is no artificial file size cap or daily task limit. Because processing happens on your device, very large files are limited by your device's available memory and speed, if a huge document struggles, try splitting it into smaller parts first.",
  },
];

const HOW_IT_WORKS = [
  {
    title: "Choose a tool",
    text: "Pick from our free tools, edit, merge, split, sign, compress, crop, unlock, protect, redact, convert and more. No account needed.",
  },
  {
    title: "Add your file",
    text: "Drop your PDF or images into the tool. Everything stays on your device; nothing is uploaded.",
  },
  {
    title: "Download the result",
    text: "Save your finished file straight to your device, clean, with no watermark added.",
  },
];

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
    cloud: "Often capped after a few tasks, or limited by strict MB limits",
  },
  {
    feature: "Editing Existing PDF Text",
    local: "Free: click any word and retype it in place",
    cloud: "Usually locked behind a paid plan or trial",
  },
  {
    feature: "Cost & Watermarks",
    local: "Completely free with zero watermarks",
    cloud: "Often paywalled for watermark-free exports",
  },
];

export default function HomePage() {
  return (
    <>
      <JsonLd
        includeWebSite
        faqs={HOME_FAQS}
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

      {/* Hero Section, full-bleed: the dotted gradient design is the
          section background itself, edge to edge with no box around it */}
      <section className="dp-hero dp-rise pb-12 pt-10 sm:pb-16 sm:pt-14 text-center sm:pb-20 sm:pt-20">
        <div className="dp-hero-dots pointer-events-none absolute inset-0 opacity-40" aria-hidden="true" />
        {/* Floating tool icons, bare coloured glyphs, no boxes,
            scattered around the headline instead of pinned to corners.
            No background shapes behind them, simple icons only. */}
        <div className="pointer-events-none absolute left-[11%] top-24 hidden lg:block" aria-hidden="true">
          <span className="dp-float relative inline-block text-orange-500" style={{ "--dp-rot": "-10deg", filter: "drop-shadow(0 10px 16px rgba(249,115,22,.35))" }}>
            <ToolIcon name="Combine" className="h-12 w-12" />
          </span>
        </div>
        <div className="pointer-events-none absolute right-[12%] top-36 hidden lg:block" aria-hidden="true">
          <span className="dp-float relative inline-block text-indigo-500" style={{ "--dp-rot": "8deg", animationDelay: ".8s", filter: "drop-shadow(0 10px 16px rgba(99,102,241,.35))" }}>
            <ToolIcon name="Signature" className="h-14 w-14" />
          </span>
        </div>
        <div className="pointer-events-none absolute bottom-32 left-[15%] hidden lg:block" aria-hidden="true">
          <span className="dp-float relative inline-block text-violet-500" style={{ "--dp-rot": "7deg", animationDelay: "1.6s", filter: "drop-shadow(0 10px 16px rgba(139,92,246,.35))" }}>
            <ToolIcon name="ImageDown" className="h-11 w-11" />
          </span>
        </div>
        <div className="pointer-events-none absolute bottom-44 right-[14%] hidden lg:block" aria-hidden="true">
          <span className="dp-float relative inline-block text-emerald-500" style={{ "--dp-rot": "-7deg", animationDelay: "2.2s", filter: "drop-shadow(0 10px 16px rgba(16,185,129,.35))" }}>
            <ToolIcon name="ImagePlus" className="h-11 w-11" />
          </span>
        </div>

        <div className="relative mx-auto max-w-3xl px-5 sm:px-6">
          <p className="mx-auto inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-white/80 px-3 py-1.5 text-[10px] sm:gap-2 sm:px-4 sm:text-xs font-bold uppercase tracking-wider text-tangerine-dream-600 shadow-sm dark:bg-white/10 dark:text-tangerine-dream-300">
            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            100% free · No sign-up · No uploads
          </p>
          <HeroHeadline />
          <p className="mx-auto mt-5 max-w-2xl text-base leading-relaxed sm:mt-6 text-ink-muted sm:text-xl">
            Click any word in your PDF and retype it, free. Editing real
            PDF text is paid on most big editors, here it costs nothing.
            Plus merge, split, sign, convert and more, without uploading a
            single file.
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
              <span>Browse all tools</span>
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

      {/* Trust strip, full-width section, edge to edge, no rounded box */}
      <section aria-label="Why DocuPulce" className="bg-midnight-violet-900 text-white">
        <div className="mx-auto grid max-w-7xl gap-6 px-4 py-10 sm:grid-cols-2 sm:px-6 sm:py-12 lg:grid-cols-4 lg:px-8">
        {[
          { icon: Wallet, title: "Completely free", text: "Even editing existing PDF text, a paid feature elsewhere, is free here. Zero watermarks." },
          { icon: UserX, title: "No sign-up", text: "Open a tool and start working, no account, no email." },
          { icon: ShieldCheck, title: "Private by design", text: "Files are processed in your browser and never uploaded." },
          { icon: Zap, title: "Instant results", text: "No upload queues, your device does the work in seconds." },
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
        </div>
      </section>

      <div className="mx-auto max-w-7xl px-4 pb-10 pt-4 sm:px-6 lg:px-8">


      {/* AI Tools: private browser AI, no upload, no sign-up */}
      <section id="ai-tools" aria-labelledby="ai-tools-heading" className="scroll-mt-24 py-12">
        <div className="mb-8 max-w-2xl">
          <p className="mb-2 inline-flex items-center gap-1.5 rounded-full bg-tangerine-dream-500/12 px-3 py-1 text-xs font-extrabold uppercase tracking-wider text-tangerine-dream-600 dark:text-tangerine-dream-400">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            AI Tools
          </p>
          <h2
            id="ai-tools-heading"
            className="text-2xl font-extrabold tracking-tight text-ink sm:text-4xl"
          >
            Private AI tools that run in your browser
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-ink-muted sm:text-base">
            Most AI websites upload your file, then charge credits for the
            result. Here the work happens on your device instead: no
            upload, no sign-up, free with no watermark. AI models download
            once where a tool needs one, then run from your browser cache.
          </p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {TOOLS_REGISTRY.filter((tool) => tool.isAi).map((tool) => (
            <Link
              key={tool.slug}
              href={`/tools/${tool.slug}`}
              className={`group relative flex h-full flex-col rounded-3xl border-2 border-transparent p-6 transition-all duration-200 hover:-translate-y-1.5 hover:shadow-[0_24px_40px_-20px_rgba(15,30,58,0.45)] ${toolTintClass(tool.slug)}`}
            >
              <span className="absolute right-5 top-5 inline-flex items-center gap-1 rounded-full bg-tangerine-dream-500 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-white">
                <Sparkles className="h-3 w-3" aria-hidden="true" />
                {tool.aiBadge || "AI"}
              </span>
              <span
                className={`mb-5 inline-flex h-14 w-14 items-center justify-center rounded-2xl transition-transform duration-200 group-hover:-rotate-6 group-hover:scale-110 ${toolAccentClass(tool.slug)}`}
              >
                <ToolIcon name={tool.iconName} className="h-7 w-7" />
              </span>
              <h3 className="text-lg font-extrabold tracking-tight text-ink">
                {tool.title}
              </h3>
              <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">
                {tool.shortDescription}
              </p>
            </Link>
          ))}
        </div>
        <Link href="/ai-tools" className="mt-5 inline-flex items-center gap-1.5 text-sm font-bold text-tangerine-dream-600 hover:underline dark:text-tangerine-dream-400">
          View all AI tools <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </section>

      {/* Filterable Tools Grid */}
      <ToolHubGrid tools={TOOLS_REGISTRY} />

      {/* How It Works */}
      <section aria-labelledby="how-it-works-heading" className="py-10">
        <div className="mb-6 max-w-2xl">
          <h2
            id="how-it-works-heading"
            className="text-2xl font-bold tracking-tight text-ink sm:text-3xl"
          >
            How It Works
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-ink-muted sm:text-base">
            Three simple steps, and your files never leave your device.
          </p>
        </div>
        <ol className="grid gap-5 md:grid-cols-3">
          {HOW_IT_WORKS.map((step, index) => (
            <li
              key={step.title}
              className="rounded-2xl border border-line bg-card p-6"
            >
              <span className="mb-3 inline-flex h-8 w-8 items-center justify-center rounded-lg bg-pearl-aqua-500/15 text-sm font-bold text-pearl-aqua-700 dark:text-pearl-aqua-300">
                {index + 1}
              </span>
              <h3 className="text-base font-semibold text-ink">{step.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-ink-muted">
                {step.text}
              </p>
            </li>
          ))}
        </ol>
      </section>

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
          <table className="w-full min-w-[520px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-line bg-app/70">
                <th scope="col" className="px-4 py-3 sm:px-6 sm:py-4 font-semibold text-ink">
                  Feature
                </th>
                <th
                  scope="col"
                  className="px-4 py-3 sm:px-6 sm:py-4 font-semibold text-pearl-aqua-700 dark:text-pearl-aqua-300"
                >
                  {SITE_CONFIG.name} (Client-Side)
                </th>
                <th
                  scope="col"
                  className="px-4 py-3 sm:px-6 sm:py-4 font-semibold text-ink-muted"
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
                    className="px-4 py-3 sm:px-6 sm:py-4 font-semibold text-ink align-top"
                  >
                    {row.feature}
                  </th>
                  <td className="px-4 py-3 sm:px-6 sm:py-4 text-ink align-top">
                    <div className="flex items-start gap-2">
                      <CheckCircle2
                        className="mt-0.5 h-4 w-4 shrink-0 text-safe"
                        aria-hidden="true"
                      />
                      <span>{row.local}</span>
                    </div>
                  </td>
                  <td className="px-4 py-3 sm:px-6 sm:py-4 text-ink-muted align-top">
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

      {/* FAQ */}
      <section aria-labelledby="home-faq-heading" className="py-10">
        <div className="mb-6 max-w-2xl">
          <h2
            id="home-faq-heading"
            className="text-2xl font-bold tracking-tight text-ink sm:text-3xl"
          >
            Frequently Asked Questions
          </h2>
        </div>
        <div className="space-y-3">
          {HOME_FAQS.map((faq) => (
            <details
              name="home-faq"
              key={faq.question}
              className="group rounded-xl border border-line bg-card px-5 py-4 transition-colors open:bg-card-hover"
            >
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-sm font-semibold text-ink sm:text-base">
                <span>{faq.question}</span>
                <span className="text-lg leading-none text-ink-muted transition-transform group-open:rotate-45">
                  +
                </span>
              </summary>
              <p className="mt-3 text-sm leading-relaxed text-ink-muted">
                {faq.answer}
              </p>
            </details>
          ))}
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
              Latest Blogs &amp; PDF Guides
            </h2>
            <p className="mt-1 text-sm text-ink-muted">
              Step-by-step walkthroughs for editing, signing, and protecting
              documents locally.
            </p>
          </div>
          <Link
            href="/blogs"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-pearl-aqua-600 transition-colors hover:text-pearl-aqua-500 dark:text-pearl-aqua-400"
          >
            <span>View All Blogs</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>

        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {[...BLOG_POSTS]
            .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))
            .slice(0, 4)
            .map((post) => (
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
                <span>Read blog</span>
                <ArrowRight
                  className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5"
                  aria-hidden="true"
                />
              </span>
            </Link>
          ))}
        </div>
      </section>

      <section className="py-10">
        <FeedbackCta />
      </section>
      </div>
    </>
  );
}

