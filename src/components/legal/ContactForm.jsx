"use client";

import { useState } from "react";
import { Send, CheckCircle2 } from "lucide-react";

export default function ContactForm({ contactEmail = null }) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [topic, setTopic] = useState("General Support");
  const [message, setMessage] = useState("");
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!name.trim() || !email.trim() || !message.trim()) return;
    if (contactEmail) {
      const subject = encodeURIComponent(`[${topic}] Message from ${name.trim()}`);
      const body = encodeURIComponent(
        `${message.trim()}\n\n— ${name.trim()} (${email.trim()})`
      );
      window.location.href = `mailto:${contactEmail}?subject=${subject}&body=${body}`;
    }
    setSubmitted(true);
  };

  if (submitted) {
    return (
      <div className="rounded-2xl border border-tea-green-500/40 bg-tea-green-500/10 p-6 text-center sm:p-8">
        <CheckCircle2
          className="mx-auto h-10 w-10 text-safe"
          aria-hidden="true"
        />
        <h2 className="mt-3 text-xl font-bold text-ink">
          {contactEmail ? "Opening Your Email App" : "Message Prepared"}
        </h2>
        <p className="mx-auto mt-2 max-w-md text-sm text-ink-muted">
          Thank you, {name}.{" "}
          {contactEmail ? (
            <>
              Your message about{" "}
              <span className="font-semibold text-ink">{topic}</span> is ready
              in your email app — press send there to deliver it to{" "}
              <span className="font-medium text-ink">{contactEmail}</span>.
            </>
          ) : (
            <>
              Direct email contact is being set up. Please keep your message
              about <span className="font-semibold text-ink">{topic}</span>{" "}
              and check back shortly — nothing was sent from this page.
            </>
          )}
        </p>
        <button
          type="button"
          onClick={() => {
            setSubmitted(false);
            setName("");
            setEmail("");
            setMessage("");
          }}
          className="mt-5 rounded-xl border border-line bg-card px-5 py-2 text-xs font-semibold text-ink transition-colors hover:bg-card-hover"
        >
          {contactEmail ? "Send Another Message" : "Prepare Another Message"}
        </button>
      </div>
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="space-y-5 rounded-2xl border border-line bg-card p-6 sm:p-8"
    >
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
          rows={5}
          required
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder="Tell us how we can help—please never include confidential PDF contents."
          className="w-full rounded-xl border border-line bg-app px-4 py-2.5 text-sm text-ink placeholder:text-ink-muted/60 focus:border-brand focus:outline-none"
        />
      </div>

      <p className="text-xs leading-relaxed text-ink-muted">
        {contactEmail
          ? "Submitting opens your email app with this message addressed to us — you still press send there to deliver it. Nothing is sent from this page itself."
          : "Direct email contact is being set up, so this form only prepares your message on this page — nothing is sent or stored when you submit it."}
      </p>

      <button
        type="submit"
        className="inline-flex items-center gap-2 rounded-xl bg-cta px-6 py-3 text-sm font-semibold text-pearl-aqua-50 transition-colors hover:bg-cta-hover"
      >
        <Send className="h-4 w-4" aria-hidden="true" />
        <span>{contactEmail ? "Send via Email" : "Prepare Message"}</span>
      </button>
    </form>
  );
}

