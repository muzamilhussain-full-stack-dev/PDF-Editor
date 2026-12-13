export const SITE_CONFIG = {
  name: "DocuPulce",
  url: (
    process.env.NEXT_PUBLIC_SITE_URL || "https://docupulce.dev"
  ).replace(/\/$/, ""),
  description:
    "Free, private browser-based PDF editor and document toolkit. Edit, sign, merge, split, and organize PDF files locally without uploading to any server.",
  author: "DocuPulce Editorial Team",
  lastUpdated: "2026-12-13",
  // Public support inbox shown on the contact page, footer and legal
  // pages. NEXT_PUBLIC_CONTACT_EMAIL can override it in Netlify.
  contactEmail: process.env.NEXT_PUBLIC_CONTACT_EMAIL || "support@docupulce.dev",
};

