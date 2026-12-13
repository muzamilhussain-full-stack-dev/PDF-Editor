import { Mail, ClipboardList, ShieldCheck } from "lucide-react";
import { socialMetadata } from "@/lib/seo";
import { SITE_CONFIG } from "@/config/site-config";
import ContactForm from "@/components/legal/ContactForm";

const CONTACT_TITLE = "Contact Us — Support & Feedback";
const CONTACT_DESCRIPTION =
  "Contact DocuPulce for support, bug reports, feature requests or privacy questions about our free browser-based PDF tools and how they work.";

export const metadata = {
  title: CONTACT_TITLE,
  description: CONTACT_DESCRIPTION,
  alternates: {
    canonical: "/contact",
  },
  ...socialMetadata({
    title: CONTACT_TITLE,
    description: CONTACT_DESCRIPTION,
    url: "/contact",
  }),
};

export default function ContactPage() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6 lg:px-8">
      <header className="mb-10 space-y-3">
        <h1 className="text-3xl font-extrabold tracking-tight text-ink sm:text-4xl">
          Contact {SITE_CONFIG.name}
        </h1>
        <p className="text-base leading-relaxed text-ink-muted sm:text-lg">
          Have a question about our browser-based PDF tools, found a rendering
          bug, or want to suggest a new utility? Reach out below.
        </p>
      </header>

      <div className="mb-10 grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-line bg-card p-5">
          <Mail
            className="h-5 w-5 text-pearl-aqua-600 dark:text-pearl-aqua-400"
            aria-hidden="true"
          />
          <h2 className="mt-3 text-sm font-semibold text-ink">
            {SITE_CONFIG.contactEmail ? "Support Email" : "Contact Form"}
          </h2>
          {SITE_CONFIG.contactEmail ? (
            <p className="mt-1 break-all text-xs text-ink-muted">
              <a
                href={`mailto:${SITE_CONFIG.contactEmail}`}
                className="font-medium text-pearl-aqua-700 hover:underline dark:text-pearl-aqua-300"
              >
                {SITE_CONFIG.contactEmail}
              </a>
            </p>
          ) : (
            <p className="mt-1 text-xs text-ink-muted">
              A direct support inbox is not set up yet. The form below helps
              you prepare your message on this page — it does not send
              anything by itself.
            </p>
          )}
        </div>
        <div className="rounded-2xl border border-line bg-card p-5">
          <ClipboardList
            className="h-5 w-5 text-tangerine-dream-500 dark:text-tangerine-dream-400"
            aria-hidden="true"
          />
          <h2 className="mt-3 text-sm font-semibold text-ink">
            What to Include
          </h2>
          <p className="mt-1 text-xs text-ink-muted">
            For bug reports, mention the tool, your browser and what happened
            — that helps us reproduce and fix the problem faster.
          </p>
        </div>
        <div className="rounded-2xl border border-line bg-card p-5">
          <ShieldCheck className="h-5 w-5 text-safe" aria-hidden="true" />
          <h2 className="mt-3 text-sm font-semibold text-ink">
            Privacy Reminder
          </h2>
          <p className="mt-1 text-xs text-ink-muted">
            Do not attach sensitive PDFs to support messages.
          </p>
        </div>
      </div>

      <ContactForm contactEmail={SITE_CONFIG.contactEmail} />
    </div>
  );
}

