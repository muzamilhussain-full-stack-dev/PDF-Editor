import { Mail, Clock, ShieldCheck } from "lucide-react";
import { SITE_CONFIG } from "@/config/site-config";
import ContactForm from "@/components/legal/ContactForm";

export const metadata = {
  title: "Contact Us — Support & Feedback",
  description: `Contact ${SITE_CONFIG.name} for technical support, bug reports, feature suggestions, or privacy inquiries.`,
  alternates: {
    canonical: "/contact",
  },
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
          <h2 className="mt-3 text-sm font-semibold text-ink">Support Email</h2>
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
              Use the form below and we will reply to your email address.
            </p>
          )}
        </div>
        <div className="rounded-2xl border border-line bg-card p-5">
          <Clock
            className="h-5 w-5 text-tangerine-dream-500 dark:text-tangerine-dream-400"
            aria-hidden="true"
          />
          <h2 className="mt-3 text-sm font-semibold text-ink">Response Time</h2>
          <p className="mt-1 text-xs text-ink-muted">
            Typically within 1–2 business days
          </p>
        </div>
        <div className="rounded-2xl border border-line bg-card p-5">
          <ShieldCheck className="h-5 w-5 text-safe" aria-hidden="true" />
          <h2 className="mt-3 text-sm font-semibold text-ink">
            Privacy Reminder
          </h2>
          <p className="mt-1 text-xs text-ink-muted">
            Do not attach sensitive PDFs to support messages
          </p>
        </div>
      </div>

      <ContactForm contactEmail={SITE_CONFIG.contactEmail} />
    </div>
  );
}

