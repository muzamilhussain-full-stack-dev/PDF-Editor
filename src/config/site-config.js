export const SITE_CONFIG = {
  name: "DocuPulce",
  // Canonical production domain is fixed on purpose: a stale
  // NEXT_PUBLIC_SITE_URL on Netlify (docuforge.duckdns.org, found
  // 2026-12-14) made the live sitemap, robots.txt, canonicals and
  // schema all point at the wrong domain. Canonical/OG/schema URLs
  // must always be the production domain, even on preview deploys.
  url: "https://docupulce.dev",
  description:
    "Free, private browser-based PDF editor and document toolkit. Edit, sign, merge, split, compress, and organize PDF files locally without uploading to any server.",
  author: "DocuPulce Editorial Team",
  lastUpdated: "2026-12-24",
  // Public support inbox shown on the contact page, footer and legal
  // pages. NEXT_PUBLIC_CONTACT_EMAIL can override it in Netlify.
  contactEmail: process.env.NEXT_PUBLIC_CONTACT_EMAIL || "support@docupulce.dev",
};

