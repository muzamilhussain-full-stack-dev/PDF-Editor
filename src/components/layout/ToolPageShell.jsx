import Link from "next/link";
import { ChevronRight, ShieldCheck, Lock, Cpu, ArrowRight, Check } from "lucide-react";
import { SITE_CONFIG } from "@/config/site-config";
import { TOOLS_REGISTRY } from "@/config/tools-registry";
import JsonLd from "@/components/seo/JsonLd";
import ToolIcon, { toolAccentClass, toolTintClass } from "@/components/tools/ToolIcon";
import { getBlogPostBySlug } from "@/config/blog-posts";
import FeedbackCta from "@/components/layout/FeedbackCta";

export default function ToolPageShell({ tool, children }) {
  const relatedTools = (tool.relatedSlugs || [])
    .map((slug) => TOOLS_REGISTRY.find((item) => item.slug === slug))
    .filter(Boolean);

  const toolUrl = `${SITE_CONFIG.url}/tools/${tool.slug}`;
  const guide = tool.guideSlug ? getBlogPostBySlug(tool.guideSlug) : null;

  return (
    <div className="mx-auto max-w-7xl px-3 py-4 sm:px-6 sm:py-6 lg:px-8">
      <JsonLd
        softwareApp={{
          name: `${tool.title} | ${SITE_CONFIG.name}`,
          description: tool.metaDescription,
          url: toolUrl,
          dateModified: tool.lastModified,
          featureList: tool.useCases?.length ? tool.useCases : [tool.shortDescription],
        }}
        faqs={tool.faqs}
        howTo={{ name: `How to use ${tool.title}`, steps: tool.howToSteps }}
        breadcrumbs={[
          { name: "Home", item: "/" },
          { name: "Tools", item: "/tools" },
          { name: tool.title, item: `/tools/${tool.slug}` },
        ]}
      />

      {/* Accessible Breadcrumb */}
      <nav
        aria-label="Breadcrumb"
        className="mb-2 flex items-center gap-1.5 text-xs text-ink-muted sm:mb-3"
      >
        <Link
          href="/"
          className="transition-colors hover:text-pearl-aqua-600 dark:hover:text-pearl-aqua-400"
        >
          Home
        </Link>
        <ChevronRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <Link
          href="/tools"
          className="transition-colors hover:text-pearl-aqua-600 dark:hover:text-pearl-aqua-400"
        >
          Tools
        </Link>
        <ChevronRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span className="font-medium text-ink">{tool.title}</span>
      </nav>

      {/* Tool Header */}
      <header className={`mb-2.5 px-1 py-1 max-sm:!bg-transparent sm:mb-4 sm:flex sm:flex-row sm:items-center sm:gap-4 sm:rounded-2xl sm:border sm:border-line sm:px-5 sm:py-3.5 ${toolTintClass(tool.slug)}`}>
        <span
          className={`hidden shrink-0 items-center justify-center sm:inline-flex sm:h-12 sm:w-12 sm:rounded-2xl ${toolAccentClass(tool.slug)}`}
        >
          <ToolIcon name={tool.iconName} className="sm:h-6 sm:w-6" />
        </span>
        <div className="min-w-0">
          <h1 className="text-lg font-extrabold leading-tight tracking-tight text-ink sm:text-2xl sm:leading-snug">
            {tool.h1}
          </h1>
          <p className="hidden max-w-3xl text-ink-muted sm:mt-0.5 sm:block sm:text-sm sm:leading-relaxed">
            {tool.shortDescription}
          </p>
          <p className="hidden font-semibold text-tea-green-700 dark:text-tea-green-300 sm:mt-1 sm:inline-flex sm:items-center sm:gap-1.5 sm:text-xs">
            <ShieldCheck className="sm:h-3.5 sm:w-3.5" aria-hidden="true" />
            <span>
              100% private, files are processed in your browser and never
              uploaded
            </span>
          </p>
        </div>
      </header>

      {/* Interactive Tool Workspace */}
      <section
        aria-label={`${tool.title} workspace`}
        className="relative left-1/2 mb-10 w-[100vw] -translate-x-1/2 px-3 sm:mb-14 sm:px-6"
      >
        <div className="mx-auto max-w-[1500px]">{children}</div>
      </section>

      {/* Guide content framed in the same panel design (all SEO text kept) */}
      <div className="dp-guide-panel">
      {tool.longDescription ? (
        <section aria-label={`About ${tool.title}`} className="mb-12 max-w-3xl">
          <p className="text-base leading-relaxed text-ink-muted">
            {tool.longDescription}
          </p>
        </section>
      ) : null}

      {Array.isArray(tool.useCases) && tool.useCases.length > 0 ? (
        <section aria-labelledby="common-uses-heading" className="mb-12">
          <h2
            id="common-uses-heading"
            className="mb-6 text-2xl font-bold tracking-tight text-ink"
          >
            Common Uses for {tool.title}
          </h2>
          <ul className="grid gap-5 md:grid-cols-3">
            {tool.useCases.map((useCase) => (
              <li
                key={useCase}
                className="flex items-start gap-3 rounded-2xl border border-line bg-card p-6"
              >
                <span className="mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-tea-green-500/15 text-tea-green-700 dark:text-tea-green-300">
                  <Check className="h-4 w-4" aria-hidden="true" />
                </span>
                <span className="text-sm leading-relaxed text-ink-muted">
                  {useCase}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {/* How to Use Section */}
      <section aria-labelledby="how-to-use-heading" className="mb-12">
        <h2
          id="how-to-use-heading"
          className="mb-6 text-2xl font-bold tracking-tight text-ink"
        >
          How to Use {tool.title}
        </h2>
        <ol className="grid gap-5 md:grid-cols-3">
          {tool.howToSteps.map((step, index) => (
            <li
              key={step.title}
              className="rounded-2xl border border-line bg-card p-6"
            >
              <span className="mb-3 inline-flex h-8 w-8 items-center justify-center rounded-lg bg-pearl-aqua-500/15 text-sm font-bold text-pearl-aqua-700 dark:text-pearl-aqua-300">
                {index + 1}
              </span>
              <h3 className="text-base font-semibold text-ink">{step.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-ink-muted">
                {step.detail}
              </p>
            </li>
          ))}
        </ol>
      </section>

      {/* Privacy Explanation Section */}
      <section
        aria-labelledby="privacy-architecture-heading"
        className="mb-12 rounded-2xl border border-line bg-card p-6 sm:p-8"
      >
        <h2
          id="privacy-architecture-heading"
          className="text-2xl font-bold tracking-tight text-ink"
        >
          Why Browser-Based Processing Protects Your Privacy
        </h2>
        <p className="mt-3 text-sm leading-relaxed text-ink-muted sm:text-base">
          Most online PDF utilities upload your contracts, tax records, and
          personal scans to remote cloud servers before processing them.{" "}
          {SITE_CONFIG.name} executes every operation locally inside your
          browser using modern JavaScript running on your own device.
        </p>
        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          <div className="flex items-start gap-3 rounded-xl border border-line bg-app p-4">
            <Lock
              className="mt-0.5 h-5 w-5 shrink-0 text-safe"
              aria-hidden="true"
            />
            <div>
              <h3 className="text-sm font-semibold text-ink">
                Zero Server Uploads
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-ink-muted">
                Your document bytes stay in local RAM and are automatically
                cleared when you close or refresh the tab.
              </p>
            </div>
          </div>
          <div className="flex items-start gap-3 rounded-xl border border-line bg-app p-4">
            <Cpu
              className="mt-0.5 h-5 w-5 shrink-0 text-pearl-aqua-600 dark:text-pearl-aqua-400"
              aria-hidden="true"
            />
            <div>
              <h3 className="text-sm font-semibold text-ink">
                Instant Local Execution
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-ink-muted">
                Skip network upload queues and file size paywalls, your CPU
                processes pages immediately with no watermarks.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Accessible FAQ Section */}
      <section aria-labelledby="faq-heading" className="mb-12">
        <h2
          id="faq-heading"
          className="mb-6 text-2xl font-bold tracking-tight text-ink"
        >
          Frequently Asked Questions
        </h2>
        <div className="space-y-3">
          {tool.faqs.map((faq) => (
            <details
              name="tool-faq"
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

      <div className="mb-12">
        <FeedbackCta context={tool.title} />
      </div>

      {guide ? (
        <section aria-label="Related guide" className="mb-12">
          <Link
            href={`/blog/${guide.slug}`}
            className="group flex items-center justify-between gap-4 rounded-xl border border-line bg-card px-6 py-5 transition-all duration-200 hover:border-ink-muted/50 hover:shadow-[0_10px_30px_-12px_rgba(23,27,30,0.25)]"
          >
            <span>
              <span className="block text-xs font-semibold uppercase tracking-wide text-ink-muted">
                Step-by-step guide
              </span>
              <span className="mt-1 block text-base font-semibold tracking-tight text-ink">
                {guide.title}
              </span>
            </span>
            <ArrowRight
              className="h-5 w-5 shrink-0 text-ink-muted transition-transform group-hover:translate-x-0.5"
              aria-hidden="true"
            />
          </Link>
        </section>
      ) : null}

      {/* Related Tools Grid */}
      {relatedTools.length > 0 && (
        <section aria-labelledby="related-tools-heading">
          <h2
            id="related-tools-heading"
            className="mb-6 text-2xl font-bold tracking-tight text-ink"
          >
            Related PDF Tools
          </h2>
          <div className="grid gap-5 sm:grid-cols-3">
            {relatedTools.map((rel) => (
              <Link
                key={rel.slug}
                href={`/tools/${rel.slug}`}
                className={`group flex flex-col justify-between rounded-3xl border-2 border-transparent p-6 transition-all duration-200 hover:-translate-y-1 hover:shadow-[0_24px_40px_-20px_rgba(15,30,58,0.45)] ${toolTintClass(rel.slug)}`}
              >
                <div>
                  <div
                    className={`mb-4 inline-flex h-12 w-12 items-center justify-center rounded-2xl ${toolAccentClass(rel.slug)}`}
                  >
                    <ToolIcon name={rel.iconName} className="h-5 w-5" />
                  </div>
                  <h3 className="text-base font-semibold tracking-tight text-ink">
                    {rel.title}
                  </h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">
                    {rel.shortDescription}
                  </p>
                </div>
                <span className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-pearl-aqua-600 dark:text-pearl-aqua-400">
                  Open tool
                  <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                </span>
              </Link>
            ))}
          </div>
        </section>
      )}
      </div>
    </div>
  );
}

