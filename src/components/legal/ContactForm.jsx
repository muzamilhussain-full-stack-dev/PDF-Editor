"use client";

import { useState } from "react";
import { Send, CheckCircle2, AlertCircle } from "lucide-react";

// Submissions are delivered by EmailJS (free tier) straight to our
// inbox. The three NEXT_PUBLIC_EMAILJS_* env vars come from the
// EmailJS dashboard (service, template, public key) and must be set
// in Netlify for the live site. We call the EmailJS REST API directly
// instead of adding their SDK as a dependency. Switched from Netlify
// Forms on 2026-12-14 because submissions kept landing in Netlify's
// spam queue and needed manual verification before any email arrived.
const EMAILJS_SERVICE_ID =
  process.env.NEXT_PUBLIC_EMAILJS_SERVICE_ID || "service_0okboki";
const EMAILJS_TEMPLATE_ID =
  process.env.NEXT_PUBLIC_EMAILJS_TEMPLATE_ID || "template_wwfewyj";
const EMAILJS_PUBLIC_KEY =
  process.env.NEXT_PUBLIC_EMAILJS_PUBLIC_KEY || "bmHoThDDU2XnqCUJK";

export default function ContactForm({ contactEmail = "support@docupulce.dev" }) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [topic, setTopic] = useState("General Support");
  const [message, setMessage] = useState("");
  const [botField, setBotField] = useState("");
  const [status, setStatus] = useState("idle"); // idle | sending | sent | error

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!name.trim() || !email.trim() || !message.trim()) return;
    // Honeypot filled means a bot: pretend success, send nothing.
    if (botField) {
      setStatus("sent");
      return;
    }
    // Without EmailJS keys we cannot deliver anything; be honest and
    // point the visitor at the direct email address instead.
    if (!EMAILJS_SERVICE_ID || !EMAILJS_TEMPLATE_ID || !EMAILJS_PUBLIC_KEY) {
      setStatus("error");
      return;
    }
    setStatus("sending");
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
              from_name: name.trim(),
              from_email: email.trim(),
              reply_to: email.trim(),
              topic,
              message: message.trim(),
              to_email: contactEmail,
            },
          }),
        },
      );
      if (!response.ok) throw new Error(`Form submit failed: ${response.status}`);
      setStatus("sent");
    } catch {
      setStatus("error");
    }
  };

  if (status === "sent") {
    return (
      <div className="rounded-2xl border border-tea-green-500/40 bg-tea-green-500/10 p-6 text-center sm:p-8">
        <CheckCircle2
          className="mx-auto h-10 w-10 text-safe"
          aria-hidden="true"
        />
        <h2 className="mt-3 text-xl font-bold text-ink">Message Sent</h2>
        <p className="mx-auto mt-2 max-w-md text-sm text-ink-muted">
          Thank you, {name}. Your message about{" "}
          <span className="font-semibold text-ink">{topic}</span> has been
          delivered to{" "}
          <span className="font-medium text-ink">{contactEmail}</span>.
          We&apos;ll reply to{" "}
          <span className="font-medium text-ink">{email}</span> as soon as
          we can.
        </p>
        <button
          type="button"
          onClick={() => {
            setStatus("idle");
            setName("");
            setEmail("");
            setMessage("");
          }}
          className="mt-5 rounded-xl border border-line bg-card px-5 py-2 text-xs font-semibold text-ink transition-colors hover:bg-card-hover"
        >
          Send Another Message
        </button>
      </div>
    );
  }

  return (
    <form
      name="contact"
      onSubmit={handleSubmit}
      className="space-y-5 rounded-2xl border border-line bg-card p-6 sm:p-8"
    >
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

      <div className="grid gap-5 sm:grid-cols-2">
        <div>
          <label
            htmlFor="contact-name"
            className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-ink-muted"
          >
            Your Name
          </label>
          <input
            id="contact-name"
            name="name"
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Alex Rivera"
            className="w-full rounded-xl border border-line bg-app px-4 py-2.5 text-sm text-ink placeholder:text-ink-muted/60 focus:border-brand focus:outline-none"
          />
        </div>
        <div>
          <label
            htmlFor="contact-email"
            className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-ink-muted"
          >
            Email Address
          </label>
          <input
            id="contact-email"
            name="email"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="alex@example.com"
            className="w-full rounded-xl border border-line bg-app px-4 py-2.5 text-sm text-ink placeholder:text-ink-muted/60 focus:border-brand focus:outline-none"
          />
        </div>
      </div>

      <div>
        <label
          htmlFor="contact-topic"
          className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-ink-muted"
        >
          Topic
        </label>
        <select
          id="contact-topic"
          name="topic"
          value={topic}
          onChange={(e) => setTopic(e.target.value)}
          className="w-full rounded-xl border border-line bg-app px-4 py-2.5 text-sm text-ink focus:border-brand focus:outline-none"
        >
          <option value="General Support">General Support</option>
          <option value="Bug Report">Bug Report</option>
          <option value="Feature Request">Feature Request</option>
          <option value="Privacy & Legal">Privacy &amp; Legal</option>
        </select>
      </div>

      <div>
        <label
          htmlFor="contact-message"
          className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-ink-muted"
        >
          Message
        </label>
        <textarea
          id="contact-message"
          name="message"
          rows={5}
          required
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder="Tell us how we can help, please never include confidential PDF contents."
          className="w-full rounded-xl border border-line bg-app px-4 py-2.5 text-sm text-ink placeholder:text-ink-muted/60 focus:border-brand focus:outline-none"
        />
      </div>

      {status === "error" && (
        <p
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-tangerine-dream-500/40 bg-tangerine-dream-500/10 px-4 py-3 text-sm text-ink"
        >
          <AlertCircle
            className="mt-0.5 h-4 w-4 shrink-0 text-tangerine-dream-600 dark:text-tangerine-dream-400"
            aria-hidden="true"
          />
          <span>
            Sorry, your message could not be sent just now. Please try again,
            or email us directly at{" "}
            <a
              href={`mailto:${contactEmail}`}
              className="font-medium text-pearl-aqua-700 underline hover:no-underline dark:text-pearl-aqua-300"
            >
              {contactEmail}
            </a>
            .
          </span>
        </p>
      )}

      <p className="text-xs leading-relaxed text-ink-muted">
        Submitting sends your message to {contactEmail}. We only use the
        details you provide here to reply to you, never include
        confidential PDF contents.
      </p>

      <button
        type="submit"
        disabled={status === "sending"}
        className="inline-flex items-center gap-2 rounded-xl bg-cta px-6 py-3 text-sm font-semibold text-pearl-aqua-50 transition-colors hover:bg-cta-hover disabled:cursor-not-allowed disabled:cursor-not-allowed disabled:bg-tangerine-dream-100 disabled:text-tangerine-dream-800 disabled:shadow-none"
      >
        <Send className="h-4 w-4" aria-hidden="true" />
        <span>{status === "sending" ? "Sending…" : "Send Message"}</span>
      </button>
    </form>
  );
}
