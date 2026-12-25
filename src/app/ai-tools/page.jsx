import Link from "next/link";
import { ArrowRight, ShieldCheck, Sparkles } from "lucide-react";
import { SITE_CONFIG } from "@/config/site-config";
import { TOOLS_REGISTRY } from "@/config/tools-registry";
import ToolIcon, { toolAccentClass, toolTintClass } from "@/components/tools/ToolIcon";
import JsonLd from "@/components/seo/JsonLd";
import { socialMetadata } from "@/lib/seo";

const TITLE = "Free AI Tools Online, Private and No Upload";
const DESCRIPTION =
  "Free AI tools that run in your browser: speech to text, ask PDF, AI summarizer, PDF to audio, image upscaler, object remover and more. No upload, no sign-up.";

export const metadata = {
  title: TITLE,
  description: DESCRIPTION,
  keywords: [
    "free ai tools online",
    "ai tools no upload",
    "private ai tools",
    "ai background remover free",
    "ai image upscaler free",
    "ai object remover free",
    "ocr pdf online free",
    "speech to text free",
    "ask pdf free",
    "ai pdf summarizer free",
    "pdf to audio free",
    "ai cv checker free",
  ],
  alternates: { canonical: "/ai-tools" },
  ...socialMetadata({ title: TITLE, description: DESCRIPTION, url: "/ai-tools" }),
};

const FAQS = [
  {
    question: "Are these AI tools really free?",
    answer:
      "Yes. Every AI tool on this page is free with no sign-up, no credits and no watermark. The AI model runs on your own device instead of a paid server.",
  },
  {
    question: "Are my files uploaded for AI processing?",
    answer:
      "No. Your photo or PDF stays in your browser. Where a tool needs an AI model, the model downloads to your browser once and is cached, then the work happens on your device.",
  },
  {
    question: "Why does the first AI result take longer?",
    answer:
      "The first use downloads the AI model for that tool, which can be tens of megabytes on a slow connection. Later visits use the browser cache and start much faster.",
  },
];

export default function AiToolsPage() {
  const aiTools = TOOLS_REGISTRY.filter((tool) => tool.isAi);
  return (
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
      <JsonLd
        breadcrumbs={[
          { name: "Home", item: "/" },
          { name: "AI Tools", item: "/ai-tools" },
        ]}
        faqs={FAQS}
        extraNodes={[
          {
            "@type": "ItemList",
            name: "Free Private AI Tools",
            numberOfItems: aiTools.length,
            itemListElement: aiTools.map((tool, index) => ({
              "@type": "ListItem",
              position: index + 1,
              name: tool.title,
              url: `${SITE_CONFIG.url}/tools/${tool.slug}`,
            })),
          },
        ]}
      />
      <header className="mb-10 max-w-3xl space-y-4">
        <div className="inline-flex items-center gap-2 rounded-full bg-tangerine-dream-500/12 px-3.5 py-1 text-xs font-extrabold uppercase tracking-wider text-tangerine-dream-600 dark:text-tangerine-dream-400">
          <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
          AI Tools
        </div>
        <h1 className="text-3xl font-extrabold tracking-tight text-ink sm:text-4xl">
          Free AI Tools That Run in Your Browser
        </h1>
        <p className="text-base leading-relaxed text-ink-muted sm:text-lg">
          Most AI websites upload your file, then charge credits for the
          result. DocuPulce AI tools work the other way: the model comes to
          your browser and your file never leaves your device. No upload, no
          sign-up, free with no watermark.
        </p>
        <p className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink-muted">
          <ShieldCheck className="h-4 w-4 text-safe" aria-hidden="true" />
          Private by design, models download once and cache
        </p>
      </header>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        {aiTools.map((tool) => (
          <Link
            key={tool.slug}
            href={`/tools/${tool.slug}`}
            className={`group relative flex h-full flex-col rounded-3xl border-2 border-transparent p-6 transition-all duration-200 hover:-translate-y-1.5 hover:shadow-[0_24px_40px_-20px_rgba(15,30,58,0.45)] ${toolTintClass(tool.slug)}`}
          >
            <span className="absolute right-5 top-5 inline-flex items-center gap-1 rounded-full bg-tangerine-dream-500 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-white">
              <Sparkles className="h-3 w-3" aria-hidden="true" />
              AI
            </span>
            <span className={`mb-5 inline-flex h-14 w-14 items-center justify-center rounded-2xl transition-transform duration-200 group-hover:-rotate-6 group-hover:scale-110 ${toolAccentClass(tool.slug)}`}>
              <ToolIcon name={tool.iconName} className="h-7 w-7" />
            </span>
            <h2 className="text-lg font-extrabold tracking-tight text-ink">{tool.title}</h2>
            <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">{tool.shortDescription}</p>
            <span className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-tangerine-dream-600 dark:text-tangerine-dream-400">
              Open tool
              <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
            </span>
          </Link>
        ))}
      </div>

      <section className="mt-12 max-w-3xl">
        <h2 className="text-2xl font-extrabold tracking-tight text-ink">How browser AI works here</h2>
        <p className="mt-3 text-sm leading-relaxed text-ink-muted sm:text-base">
          Pick a tool and add your file. On first use the tool may download
          its AI model into your browser, with the size shown before it
          starts. The model is cached for later visits, and processing uses
          your device processor and memory. That is why there are no credits
          to buy and no file is uploaded. A slow connection or an older phone
          can make the first result take longer, and each tool page states
          its honest limits.
        </p>
        <p className="mt-3 text-sm leading-relaxed text-ink-muted sm:text-base">
          Looking for PDF editing, merging or converting instead? Browse{" "}
          <Link href="/tools" className="font-bold text-tangerine-dream-600 hover:underline dark:text-tangerine-dream-400">
            all free tools
          </Link>{" "}
          or read the{" "}
          <Link href="/guides" className="font-bold text-tangerine-dream-600 hover:underline dark:text-tangerine-dream-400">
            step by step guides
          </Link>
          .
        </p>
      </section>

      <section aria-labelledby="ai-faq-heading" className="mt-12 max-w-3xl">
        <h2 id="ai-faq-heading" className="text-2xl font-extrabold tracking-tight text-ink">
          Frequently Asked Questions
        </h2>
        <div className="mt-5 space-y-3">
          {FAQS.map((faq) => (
            <details key={faq.question} className="group rounded-xl border border-line bg-card px-5 py-4 transition-colors open:bg-card-hover">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-sm font-semibold text-ink sm:text-base">
                <span>{faq.question}</span>
                <span className="text-lg leading-none text-ink-muted transition-transform group-open:rotate-45">+</span>
              </summary>
              <p className="mt-3 text-sm leading-relaxed text-ink-muted">{faq.answer}</p>
            </details>
          ))}
        </div>
      </section>
    </div>
  );
}
