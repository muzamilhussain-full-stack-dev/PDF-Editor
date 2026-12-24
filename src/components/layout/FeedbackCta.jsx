"use client";

import { useId, useState } from "react";
import Link from "next/link";
import { Lightbulb, Mail, Send, CheckCircle2, AlertCircle, X } from "lucide-react";
import { SITE_CONFIG } from "@/config/site-config";

// Same EmailJS setup as the contact form (free tier, REST API, no SDK).
const EMAILJS_SERVICE_ID =
  process.env.NEXT_PUBLIC_EMAILJS_SERVICE_ID || "service_0okboki";
const EMAILJS_TEMPLATE_ID =
  process.env.NEXT_PUBLIC_EMAILJS_TEMPLATE_ID || "template_wwfewyj";
const EMAILJS_PUBLIC_KEY =
  process.env.NEXT_PUBLIC_EMAILJS_PUBLIC_KEY || "bmHoThDDU2XnqCUJK";

/**
 * Feedback box: visitors type their own suggestion or feedback right
 * here and send it. Delivered by EmailJS to the support inbox, with
 * the tool or blog name included as context. Used on the homepage,
 * tool pages and blogs. variant "footer" renders a slim strip.
 */
export default function FeedbackCta({ variant = "card", context = "" }) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const [message, setMessage] = useState("");
  const [email, setEmail] = useState("");
  const [botField, setBotField] = useState("");
  const [status, setStatus] = useState("idle"); // idle | sending | sent | error
  const [toast, setToast] = useState(null); // { kind: "success" | "error", text }

  const subject = encodeURIComponent(
    context ? `Suggestion for ${context}` : "Suggestion for DocuPulce"
  );
  const mailto = `mailto:${SITE_CONFIG.contactEmail}?subject=${subject}`;

  if (variant === "footer") {
    return (
      <div className="mt-10 flex flex-col items-start justify-between gap-3 rounded-2xl border border-white/15 bg-white/5 px-5 py-4 sm:flex-row sm:items-center">
        <p className="flex items-start gap-2.5 text-sm leading-relaxed text-white/80">
          <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" aria-hidden="true" />
          <span>
            <strong className="font-bold text-white">Have an idea?</strong>{" "}
            Suggest an improvement or a new tool. Good suggestions, we build
            them.
          </span>
        </p>
        <div className="flex w-full shrink-0 flex-nowrap items-center gap-2 sm:w-auto">
          <Link href="/contact"
            className="shrink-0 whitespace-nowrap rounded-full bg-cta px-3.5 py-2 text-xs font-bold text-white transition-colors hover:bg-cta-hover sm:px-4">
            Contact us
          </Link>
          <a href={mailto}
            className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-white/25 px-3.5 py-2 text-xs font-bold text-white transition-colors hover:bg-white/10 sm:px-4">
            <Mail className="h-3.5 w-3.5" aria-hidden="true" />
            {SITE_CONFIG.contactEmail}
          </a>
        </div>
      </div>
    );
  }

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!message.trim() || status === "sending") return;
    // Honeypot filled means a bot: pretend success, send nothing.
    if (botField) {
      setStatus("sent");
      setToast({ kind: "success", text: "Thank you, your feedback was sent." });
      return;
    }
    setStatus("sending");
    setToast(null);
    try {
      const response = await fetch(
        "https://api.emailjs.com/api/v1.0/email/send",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            service_id: EMAILJS_SERVICE_ID,
            template_id: EMAILJS_TEMPLATE_ID,
            user_id: EMAILJS_PUBLIC_KEY,
            template_params: {
              from_name: email.trim() || "DocuPulce visitor",
              from_email: email.trim() || SITE_CONFIG.contactEmail,
              reply_to: email.trim() || SITE_CONFIG.contactEmail,
              topic: context ? `Feedback: ${context}` : "Feedback: DocuPulce",
              message: `${message.trim()}\n\nSent from: ${context || "DocuPulce homepage"}`,
              to_email: SITE_CONFIG.contactEmail,
            },
          }),
        },
      );
      if (!response.ok) throw new Error(`Feedback submit failed: ${response.status}`);
      setStatus("sent");
      setMessage("");
      setToast({
        kind: "success",
        text: "Thank you, your feedback was sent. Good suggestions, we build them.",
      });
    } catch {
      setStatus("error");
      setToast({
        kind: "error",
        text: `Sorry, it could not be sent just now. Please try again, or email ${SITE_CONFIG.contactEmail}.`,
      });
    }
  };

  return (
    <section aria-label="Suggest an improvement"
      className="rounded-2xl border border-amber-400/40 bg-amber-400/5 p-6">
      <div className="flex items-start gap-3.5">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-amber-400/15 text-amber-500">
          <Lightbulb className="h-5 w-5" aria-hidden="true" />
        </span>
        <div>
          <h2 className="text-base font-extrabold text-ink">
            Suggest an improvement
          </h2>
          <p className="mt-1 max-w-xl text-sm leading-relaxed text-ink-muted">
            Missing a feature, or want a tool that does not exist yet? Write
            it here and send. Good suggestions, we will build them.
          </p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="mt-4">
        {/* Honeypot: hidden from people, catches spam bots */}
        <p className="hidden" aria-hidden="true">
          <label>
            Don&apos;t fill this out if you&apos;re human:{" "}
            <input
              name="bot-field"
              value={botField}
              onChange={(e) => setBotField(e.target.value)}
              tabIndex={-1}
              autoComplete="off"
            />
          </label>
        </p>

        <label htmlFor={`feedback-message-${uid}`} className="sr-only">
          Your feedback or suggestion
        </label>
        <textarea
          id={`feedback-message-${uid}`}
          name="feedback"
          rows={3}
          required
          maxLength={2000}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder={
            context
              ? `Your idea for ${context}, or anything else you want improved...`
              : "Write your idea, feedback, or the tool you wish existed..."
          }
          className="w-full resize-y rounded-xl border border-line bg-card px-4 py-3 text-sm leading-relaxed text-ink placeholder:text-ink-muted/60 focus:border-brand focus:outline-none"
        />

        <div className="mt-3 flex flex-col gap-2.5 sm:flex-row sm:items-center">
          <label htmlFor={`feedback-email-${uid}`} className="sr-only">
            Your email (optional, only if you want a reply)
          </label>
          <input
            id={`feedback-email-${uid}`}
            name="email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Your email (optional, for a reply)"
            className="w-full rounded-xl border border-line bg-card px-4 py-2.5 text-sm text-ink placeholder:text-ink-muted/60 focus:border-brand focus:outline-none sm:max-w-xs"
          />
          <button
            type="submit"
            disabled={status === "sending" || !message.trim()}
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-full bg-cta px-5 py-2.5 text-sm font-bold text-white transition-colors hover:bg-cta-hover disabled:cursor-not-allowed disabled:cursor-not-allowed disabled:bg-tangerine-dream-100 disabled:text-tangerine-dream-800 disabled:shadow-none"
          >
            <Send className="h-4 w-4" aria-hidden="true" />
            {status === "sending" ? "Sending..." : "Send feedback"}
          </button>
          <p className="text-xs leading-relaxed text-ink-muted">
            Goes straight to {SITE_CONFIG.contactEmail}. Please never include
            confidential PDF contents.
          </p>
        </div>
      </form>

      {toast && (
        <div
          role={toast.kind === "error" ? "alert" : "status"}
          className={`mt-4 flex items-start gap-2 rounded-xl border px-4 py-3 text-sm text-ink ${
            toast.kind === "success"
              ? "border-tea-green-500/40 bg-tea-green-500/10"
              : "border-tangerine-dream-500/40 bg-tangerine-dream-500/10"
          }`}
        >
          {toast.kind === "success" ? (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-safe" aria-hidden="true" />
          ) : (
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-tangerine-dream-600 dark:text-tangerine-dream-400" aria-hidden="true" />
          )}
          <span className="flex-1">{toast.text}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            aria-label="Dismiss"
            className="shrink-0 rounded-full p-0.5 text-ink-muted transition-colors hover:text-ink"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      )}
    </section>
  );
}
