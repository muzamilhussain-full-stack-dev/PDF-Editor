export const SITE_CONFIG = {
  name: "DocuPulce",
  url: (
    process.env.NEXT_PUBLIC_SITE_URL || "https://docupulce.dev"
  ).replace(/\/$/, ""),
  description:
    "Free, private browser-based PDF editor and document toolkit. Edit, sign, merge, split, and organize PDF files locally without uploading to any server.",
  author: "DocuPulce Editorial Team",
  lastUpdated: "2026-12-13",
  // Set NEXT_PUBLIC_CONTACT_EMAIL in Netlify to a real, monitored inbox.
  // Until then the contact page shows no email rather than a fake one.
  contactEmail: process.env.NEXT_PUBLIC_CONTACT_EMAIL || null,
};

