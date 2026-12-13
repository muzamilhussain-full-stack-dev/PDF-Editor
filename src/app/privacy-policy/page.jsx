import { SITE_CONFIG } from "@/config/site-config";

export const metadata = {
  title: "Privacy Policy",
  description: `Read the ${SITE_CONFIG.name} Privacy Policy covering local browser PDF processing, zero server uploads.`,
  alternates: {
    canonical: "/privacy-policy",
  },
};

export default function PrivacyPolicyPage() {
  return (
    <article className="mx-auto max-w-4xl px-4 py-12 sm:px-6 lg:px-8">
      <header className="mb-10 space-y-3 border-b border-line pb-6">
        <h1 className="text-3xl font-extrabold tracking-tight text-ink sm:text-4xl">
          Privacy Policy
        </h1>
        <p className="text-sm text-ink-muted">
          Last updated: {SITE_CONFIG.lastUpdated} &bull; {SITE_CONFIG.name}
        </p>
      </header>

      <div className="space-y-8 text-sm leading-relaxed text-ink-muted sm:text-base">
        <section className="space-y-3">
          <h2 className="text-xl font-bold text-ink">
            1. Local Client-Side PDF Processing (Zero File Uploads)
          </h2>
          <p>
            {SITE_CONFIG.name} is engineered as a 100% client-side document
            toolkit. All PDF editing, merging, splitting, signing, rotating,
            watermarking, and image-to-PDF conversions happen exclusively inside
            your web browser&apos;s local memory.
          </p>
          <p>
            Your PDF files and images are <strong className="text-ink">never</strong>{" "}
            uploaded to, stored on, or transmitted through our servers. When you
            close or refresh your browser tab, all document data in memory is
            discarded automatically.
          </p>
        </section>

        <section className="space-y-3">
          <h2 className="text-xl font-bold text-ink">
            2. Advertising &amp; Cookies
          </h2>
          <p>
            {SITE_CONFIG.name} currently displays{" "}
            <strong className="text-ink">no advertisements</strong> and uses
            no advertising or cross-site tracking cookies. If that ever
            changes, this policy will be updated before any ads appear, with
            clear information about the advertising partner and how to opt
            out of personalized advertising.
          </p>
        </section>

        <section className="space-y-3">
          <h2 className="text-xl font-bold text-ink">
            3. Browser Preferences &amp; Standard Logs
          </h2>
          <p>
            We store your Light/Dark theme preference locally in your browser
            (via <code className="font-mono text-xs text-ink">localStorage</code>).
            Like most websites, our hosting infrastructure may record standard
            HTTP request metadata (such as browser type, referring page, and
            approximate timestamp) for security and reliability—never document
            contents.
          </p>
        </section>

        <section className="space-y-3">
          <h2 className="text-xl font-bold text-ink">4. Contact Us</h2>
          <p>
            If you have questions about this Privacy Policy, please contact{" "}
            {SITE_CONFIG.author} via our{" "}
            <a
              href="/contact"
              className="font-medium text-pearl-aqua-600 underline hover:text-pearl-aqua-500 dark:text-pearl-aqua-400"
            >
              Contact page
            </a>
            {SITE_CONFIG.contactEmail ? (
              <>
                {" "}
                or at{" "}
                <a
                  href={`mailto:${SITE_CONFIG.contactEmail}`}
                  className="font-medium text-pearl-aqua-600 underline hover:text-pearl-aqua-500 dark:text-pearl-aqua-400"
                >
                  {SITE_CONFIG.contactEmail}
                </a>
              </>
            ) : null}
            .
          </p>
        </section>
      </div>
    </article>
  );
}

