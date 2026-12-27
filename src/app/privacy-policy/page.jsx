import { SITE_CONFIG } from "@/config/site-config";
import { socialMetadata } from "@/lib/seo";

const PRIVACY_TITLE = "Privacy Policy";
const PRIVACY_DESCRIPTION =
  "Read how DocuPulce protects your privacy: PDFs are processed locally in your browser, never uploaded, and how Google Analytics and Google AdSense cookies are used.";

export const metadata = {
  title: PRIVACY_TITLE,
  description: PRIVACY_DESCRIPTION,
  alternates: {
    canonical: "/privacy-policy",
  },
  ...socialMetadata({
    title: PRIVACY_TITLE,
    description: PRIVACY_DESCRIPTION,
    url: "/privacy-policy",
  }),
};

export default function PrivacyPolicyPage() {
  return (
    <article className="mx-auto max-w-4xl px-4 py-12 sm:px-6 lg:px-8">
      <header className="mb-10 space-y-3 border-b border-line pb-6">
        <h1 className="text-3xl font-extrabold tracking-tight text-ink sm:text-4xl">
          Privacy Policy
        </h1>
        <p className="text-sm text-ink-muted">
          Last updated: 2026-12-27 &bull; {SITE_CONFIG.name}
        </p>
      </header>

      <div className="space-y-8 text-sm leading-relaxed text-ink-muted sm:text-base">
        <section className="space-y-3">
          <h2 className="text-xl font-bold text-ink">
            1. Local Client-Side PDF Processing (Zero File Uploads)
          </h2>
          <p>
            {SITE_CONFIG.name} is engineered as a 100% client-side document
            toolkit. All tools, editing, merging, splitting, signing,
            organizing, rotating, watermarking, compressing and cropping PDFs,
            unlocking, password-protecting and redacting PDFs, converting images to
            PDF, converting PDF pages to JPG and PNG, converting PDFs to Word and Markdown, extracting images from PDFs, and adding page numbers, run
            exclusively inside your web browser&apos;s local memory.
          </p>
          <p>
            Your PDF files and images are{" "}
            <strong className="text-ink">never</strong> uploaded to, stored
            on, or transmitted through our servers. When you close or refresh
            your browser tab, all document data in memory is discarded
            automatically.
          </p>
        </section>

        <section className="space-y-3">
          <h2 className="text-xl font-bold text-ink">
            2. Information We Collect
          </h2>
          <p>
            We collect no information from the files you process: document
            contents, file names and the results you download never reach us,
            and {SITE_CONFIG.name} has no user accounts, so we never ask for
            your name, email address or payment details to use a tool.
          </p>
          <p>
            Like most websites, our hosting provider may automatically log
            standard technical information when your browser requests a page,
           such as your IP address, browser type, the page requested,
            referring page and the time of the request. These logs are used
            for security, reliability and abuse prevention, never include
            document contents, and we do not sell personal information.
          </p>
          <p>
            The one exception is our contact form: if you choose to message
            us, the name, email address and message you submit are
            delivered to our email inbox via EmailJS, a third-party email
            delivery service, and we use them only to reply to you.
          </p>
        </section>

        <section className="space-y-3">
          <h2 className="text-xl font-bold text-ink">
            3. Analytics &amp; Advertising
          </h2>
          <p>
            {SITE_CONFIG.name} uses Google Analytics to understand how many
            people visit the site, which pages they open, and where visits
            come from, for example Google search, social media, or another
            website that links to us. Google Analytics sets cookies and
            collects standard usage information such as pages viewed,
            approximate location, device and browser type, and the referring
            site. It never receives your document contents, file names, or
            the results you download, because every tool runs locally in
            your browser. You can block or clear analytics cookies in your
            browser settings, and learn how Google uses information from
            sites that use its services at
            policies.google.com/technologies/partner-sites.
          </p>
          <p>
            {SITE_CONFIG.name} uses Google AdSense to display advertisements.
            Google and its partners may use cookies, including the DoubleClick
            cookie, to serve ads based on your visits to this and other
            websites. You can opt out of personalized advertising in your
            Google Ads Settings at adssettings.google.com, and learn how
            Google uses information from sites that use its services at
            policies.google.com/technologies/partner-sites. Advertising
            cookies never include your document contents, which stay in your
            browser.
          </p>
        </section>

        <section className="space-y-3">
          <h2 className="text-xl font-bold text-ink">
            4. Cookies &amp; Local Storage
          </h2>
          <p>
            We store only your Light/Dark theme preference locally in your
            browser (via{" "}
            <code className="font-mono text-xs text-ink">localStorage</code>
            ), so the site remembers your chosen appearance on your next
            visit. This value stays on your device, is not used for tracking
            or advertising, and can be cleared at any time through your
            browser settings. Google Analytics and Google AdSense cookies
            may also be set as described above; you can block or clear
            cookies in your browser settings.
          </p>
        </section>

        <section className="space-y-3">
          <h2 className="text-xl font-bold text-ink">5. Children</h2>
          <p>
            {SITE_CONFIG.name} is a general-purpose document toolkit and is
            not directed at children. Because the tools require no account
            and collect no file contents or personal details, we do not
            knowingly collect personal information from children. If you
            believe a child has provided personal information through the
            contact form, please let us know so we can remove it.
          </p>
        </section>

        <section className="space-y-3">
          <h2 className="text-xl font-bold text-ink">
            6. Changes to This Policy
          </h2>
          <p>
            We may update this Privacy Policy from time to time, for
            example if tools, hosting or advertising arrangements change.
            Any changes will be posted on this page with a revised
            &ldquo;Last updated&rdquo; date, and material changes (such as
            introducing advertising) will be reflected here before they take
            effect.
          </p>
        </section>

        <section className="space-y-3">
          <h2 className="text-xl font-bold text-ink">7. Contact Us</h2>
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
