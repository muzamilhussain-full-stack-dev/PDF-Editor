import Link from "next/link";
import { SITE_CONFIG } from "@/config/site-config";
import { socialMetadata } from "@/lib/seo";

const TERMS_TITLE = "Terms of Service";
const TERMS_DESCRIPTION =
  "Review the DocuPulce Terms of Service: permitted use, document ownership, local processing, backups and liability for our free browser PDF tools.";

export const metadata = {
  title: TERMS_TITLE,
  description: TERMS_DESCRIPTION,
  alternates: {
    canonical: "/terms",
  },
  ...socialMetadata({
    title: TERMS_TITLE,
    description: TERMS_DESCRIPTION,
    url: "/terms",
  }),
};

export default function TermsPage() {
  return (
    <article className="mx-auto max-w-4xl px-4 py-12 sm:px-6 lg:px-8">
      <header className="mb-10 space-y-3 border-b border-line pb-6">
        <h1 className="text-3xl font-extrabold tracking-tight text-ink sm:text-4xl">
          Terms of Service
        </h1>
        <p className="text-sm text-ink-muted">
          Last updated: {SITE_CONFIG.lastUpdated} &bull; {SITE_CONFIG.name}
        </p>
      </header>

      <div className="space-y-8 text-sm leading-relaxed text-ink-muted sm:text-base">
        <section className="space-y-3">
          <h2 className="text-xl font-bold text-ink">1. Acceptance of Terms</h2>
          <p>
            By accessing or using {SITE_CONFIG.name}, you agree to be bound by
            these Terms of Service. If you do not agree with any part of these
            terms, please discontinue use of the website.
          </p>
        </section>

        <section className="space-y-3">
          <h2 className="text-xl font-bold text-ink">2. Permitted Use</h2>
          <p>
            {SITE_CONFIG.name} provides free browser-based utilities for
            editing, merging, splitting, signing, organizing, rotating and
            watermarking PDFs, converting between PDF and images, and adding
            page numbers. You represent and warrant that you own or have legal
            permission to modify, combine, or distribute any documents you
            process using our tools.
          </p>
          <p>
            You agree not to use {SITE_CONFIG.name} for unlawful purposes,
            including copyright infringement, unauthorized document forgery, or
            automated scraping that disrupts service availability.
          </p>
        </section>

        <section className="space-y-3">
          <h2 className="text-xl font-bold text-ink">
            3. Your Documents Stay Yours
          </h2>
          <p>
            You retain all ownership and intellectual property rights in the
            documents and images you process with {SITE_CONFIG.name}, and in
            the files you download from it. We claim no rights over your
            content — because processing happens entirely in your browser,
            your files are never uploaded to us in the first place.
          </p>
        </section>

        <section className="space-y-3">
          <h2 className="text-xl font-bold text-ink">
            4. Local Execution &amp; Backup Responsibility
          </h2>
          <p>
            Because all processing happens locally in your browser without
            server storage, {SITE_CONFIG.name} cannot recover lost or unsaved
            edits if you close your browser tab. Always keep backups of your
            original documents and verify exported files before deleting source
            copies.
          </p>
        </section>

        <section className="space-y-3">
          <h2 className="text-xl font-bold text-ink">
            5. Changes to the Service
          </h2>
          <p>
            {SITE_CONFIG.name} is an independent project and may add, change
            or remove tools and features at any time, or temporarily suspend
            the service for maintenance. We will try to keep the tools free
            and available, but we do not guarantee that any particular tool
            will remain available indefinitely.
          </p>
        </section>

        <section className="space-y-3">
          <h2 className="text-xl font-bold text-ink">
            6. Disclaimer of Warranties &amp; Limitation of Liability
          </h2>
          <p>
            {SITE_CONFIG.name} is provided on an &ldquo;as-is&rdquo; and
            &ldquo;as-available&rdquo; basis without warranties of any kind,
            express or implied. To the fullest extent permitted by law,{" "}
            {SITE_CONFIG.name} and its operators shall not be liable for any
            indirect, incidental, or consequential damages arising from your use
            of the tools.
          </p>
        </section>

        <section className="space-y-3">
          <h2 className="text-xl font-bold text-ink">
            7. Changes to These Terms
          </h2>
          <p>
            We may update these Terms of Service from time to time. Changes
            will be posted on this page with a revised &ldquo;Last
            updated&rdquo; date, and continuing to use {SITE_CONFIG.name}{" "}
            after changes are posted means you accept the updated terms.
          </p>
        </section>

        <section className="space-y-3">
          <h2 className="text-xl font-bold text-ink">8. Questions</h2>
          <p>
            For questions regarding these Terms, please reach out through our{" "}
            <Link
              href="/contact"
              className="font-medium text-pearl-aqua-600 underline hover:text-pearl-aqua-500 dark:text-pearl-aqua-400"
            >
              Contact page
            </Link>
            .
          </p>
        </section>
      </div>
    </article>
  );
}
