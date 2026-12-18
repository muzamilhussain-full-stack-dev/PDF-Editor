import Link from "next/link";
import { ShieldCheck, Cpu, HeartHandshake, ArrowRight } from "lucide-react";
import { SITE_CONFIG } from "@/config/site-config";
import { socialMetadata } from "@/lib/seo";

const ABOUT_TITLE = "About Us — Privacy-First Browser PDF Toolkit";
const ABOUT_DESCRIPTION = `Learn about ${SITE_CONFIG.name}'s mission to deliver fast, free, and 100% client-side PDF editing and document tools without server uploads.`;

export const metadata = {
  title: ABOUT_TITLE,
  description: ABOUT_DESCRIPTION,
  alternates: {
    canonical: "/about",
  },
  ...socialMetadata({
    title: ABOUT_TITLE,
    description: ABOUT_DESCRIPTION,
    url: "/about",
  }),
};

export default function AboutPage() {
  return (
    <article className="mx-auto max-w-4xl px-4 py-12 sm:px-6 lg:px-8">
      <header className="mb-10 space-y-4">
        <div className="inline-flex items-center gap-2 rounded-full border border-tea-green-500/35 bg-tea-green-500/10 px-3.5 py-1 text-xs font-semibold text-tea-green-700 dark:border-tea-green-400/30 dark:bg-tea-green-400/10 dark:text-tea-green-300">
          <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>Our Mission</span>
        </div>
        <h1 className="text-3xl font-extrabold tracking-tight text-ink sm:text-4xl">
          About {SITE_CONFIG.name}
        </h1>
        <p className="text-base leading-relaxed text-ink-muted sm:text-lg">
          {SITE_CONFIG.name} was built on a straightforward principle: you should
          never have to upload private contracts, tax records, medical forms, or
          identity documents to a stranger&apos;s server just to merge, sign, or
          edit a PDF.
        </p>
        <p className="text-base leading-relaxed text-ink-muted sm:text-lg">
          {SITE_CONFIG.name} is an independent project, built and maintained
          as a small, focused toolkit rather than a large software company —
          which is exactly why it can stay simple, free and private.
        </p>
      </header>

      <div className="space-y-8">
        <section className="rounded-2xl border border-line bg-card p-6 sm:p-8">
          <div className="flex items-start gap-4">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-pearl-aqua-500/15 text-pearl-aqua-600 dark:text-pearl-aqua-400">
              <Cpu className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <h2 className="text-xl font-bold text-ink">
                100% Client-Side Document Architecture
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-ink-muted sm:text-base">
                Every tool on {SITE_CONFIG.name} runs directly inside your
                browser using modern JavaScript PDF engines running on your
                own device.
                When you open a file, it stays in your device&apos;s temporary
                memory. No document bytes are ever transmitted to our servers,
                and closing your browser tab immediately clears your session.
              </p>
            </div>
          </div>
        </section>

        <section className="rounded-2xl border border-line bg-card p-6 sm:p-8">
          <div className="flex items-start gap-4">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-tangerine-dream-500/15 text-tangerine-dream-600 dark:text-tangerine-dream-400">
              <HeartHandshake className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <h2 className="text-xl font-bold text-ink">
                Free, Accessible, and Watermark-Free
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-ink-muted sm:text-base">
                Because your browser performs the computation rather than
                expensive cloud processing clusters, we can keep all 15 PDF
                tools free without artificial page caps, login walls, or
                watermarked exports.
              </p>
            </div>
          </div>
        </section>

        <section className="rounded-2xl border border-line bg-card p-6 sm:p-8">
          <h2 className="text-xl font-bold text-ink">Ready to Get Started?</h2>
          <p className="mt-2 text-sm leading-relaxed text-ink-muted sm:text-base">
            Explore our full suite of local PDF tools or reach out to{" "}
            {SITE_CONFIG.author} if you have feature requests or accessibility
            feedback.
          </p>
          <div className="mt-5 flex flex-wrap gap-3">
            <Link
              href="/tools/edit-pdf"
              className="inline-flex items-center gap-2 rounded-xl bg-cta px-5 py-2.5 text-sm font-semibold text-pearl-aqua-50 transition-colors hover:bg-cta-hover"
            >
              <span>Open PDF Editor</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            <Link
              href="/contact"
              className="inline-flex items-center gap-2 rounded-xl border border-line bg-app px-5 py-2.5 text-sm font-semibold text-ink transition-colors hover:bg-card-hover"
            >
              <span>Contact Us</span>
            </Link>
          </div>
        </section>
      </div>
    </article>
  );
}

