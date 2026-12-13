"use client";

import { useState } from "react";
import { Send, CheckCircle2, AlertCircle } from "lucide-react";

// Submissions are handled by Netlify Forms (free tier). Netlify detects
// the form from the static copy in public/__forms.html at deploy time;
// this component posts the same fields to "/__forms.html" with
// form-name=contact. Posting to "/" does not reach Netlify Forms on a
// Next.js site (the request is handled by the Next.js runtime instead),
// which was verified live on 2026-12-14.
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
    setStatus("sending");
    try {
      const body = new URLSearchParams({
        "form-name": "contact",
        "bot-field": botField,
        name: name.trim(),
        email: email.trim(),
        topic,
        message: message.trim(),
      });
      const response = await fetch("/__forms.html", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: body.toString(),
      });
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
      method="POST"
      data-netlify="true"
      data-netlify-honeypot="bot-field"
      onSubmit={handleSubmit}
      className="space-y-5 rounded-2xl border border-line bg-card p-6 sm:p-8"
    >
      <input type="hidden" name="form-name" value="contact" />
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
          placeholder="Tell us how we can help—please never include confidential PDF contents."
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
        details you provide here to reply to you — never include
        confidential PDF contents.
      </p>

      <button
        type="submit"
        disabled={status === "sending"}
        className="inline-flex items-center gap-2 rounded-xl bg-cta px-6 py-3 text-sm font-semibold text-pearl-aqua-50 transition-colors hover:bg-cta-hover disabled:cursor-not-allowed disabled:opacity-60"
      >
        <Send className="h-4 w-4" aria-hidden="true" />
        <span>{status === "sending" ? "Sending…" : "Send Message"}</span>
      </button>
    </form>
  );
}
