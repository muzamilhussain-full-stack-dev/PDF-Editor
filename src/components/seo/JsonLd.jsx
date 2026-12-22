import { SITE_CONFIG } from "@/config/site-config";

/**
 * Renders structured JSON-LD schema with a @graph array supporting
 * WebSite, SoftwareApplication, FAQPage, Article, and BreadcrumbList.
 */
export default function JsonLd({
  includeWebSite = false,
  softwareApp = null,
  faqs = null,
  howTo = null,
  article = null,
  breadcrumbs = null,
  extraNodes = [],
}) {
  const graph = [];

  if (includeWebSite) {
    graph.push({
      "@type": "WebSite",
      "@id": `${SITE_CONFIG.url}/#website`,
      name: SITE_CONFIG.name,
      alternateName: ["DocuPulce PDF Tools", "docupulce.dev", "DocuPulse PDF Tools", "docupulse pdf", "free pdf editor", "free pdf merger"],
      url: SITE_CONFIG.url,
      inLanguage: "en",
      description: SITE_CONFIG.description,
      publisher: {
        "@type": "Organization",
        "@id": `${SITE_CONFIG.url}/#organization`,
        name: SITE_CONFIG.name,
        alternateName: "DocuPulce PDF Tools",
        url: SITE_CONFIG.url,
        sameAs: ["https://www.youtube.com/@docupulce", "https://www.instagram.com/docupulce/", "https://www.facebook.com/docupulce"],
        email: SITE_CONFIG.contactEmail,
        contactPoint: {
          "@type": "ContactPoint",
          contactType: "customer support",
          email: SITE_CONFIG.contactEmail,
          availableLanguage: ["en"],
        },
        logo: {
          "@type": "ImageObject",
          url: `${SITE_CONFIG.url}/logo.svg`,
        },
      },
    });
    graph.push({
      "@type": "Organization",
      "@id": `${SITE_CONFIG.url}/#organization`,
      name: SITE_CONFIG.name,
      alternateName: ["DocuPulce PDF Tools", "docupulce.dev"],
      url: SITE_CONFIG.url,
      email: SITE_CONFIG.contactEmail,
      sameAs: ["https://www.youtube.com/@docupulce", "https://www.instagram.com/docupulce/", "https://www.facebook.com/docupulce"],
      logo: { "@type": "ImageObject", url: `${SITE_CONFIG.url}/logo.svg` },
    });
  }

  if (softwareApp) {
    graph.push({
      "@type": "SoftwareApplication",
      "@id": `${softwareApp.url || SITE_CONFIG.url}#software`,
      name: softwareApp.name || SITE_CONFIG.name,
      description: softwareApp.description || SITE_CONFIG.description,
      url: softwareApp.url || SITE_CONFIG.url,
      applicationCategory: "BusinessApplication",
      operatingSystem: "Any (Web Browser)",
      browserRequirements: "Requires JavaScript and a modern web browser",
      isAccessibleForFree: true,
      inLanguage: "en",
      offers: {
        "@type": "Offer",
        price: "0",
        priceCurrency: "USD",
      },
      featureList: softwareApp.featureList || undefined,
      dateModified: softwareApp.dateModified || SITE_CONFIG.lastUpdated,
    });
  }

  if (Array.isArray(faqs) && faqs.length > 0) {
    graph.push({
      "@type": "FAQPage",
      mainEntity: faqs.map((item) => ({
        "@type": "Question",
        name: item.question,
        acceptedAnswer: {
          "@type": "Answer",
          text: item.answer,
        },
      })),
    });
  }

  if (article) {
    graph.push({
      "@type": "Article",
      headline: article.headline,
      description: article.description,
      url: article.url,
      datePublished: article.datePublished || SITE_CONFIG.lastUpdated,
      dateModified: article.dateModified || SITE_CONFIG.lastUpdated,
      inLanguage: "en",
      image: article.image || `${SITE_CONFIG.url}/opengraph-image`,
      mainEntityOfPage: {
        "@type": "WebPage",
        "@id": article.url,
      },
      author: {
        "@type": "Organization",
        name: article.author || SITE_CONFIG.author,
      },
      publisher: {
        "@type": "Organization",
        "@id": `${SITE_CONFIG.url}/#organization`,
        name: SITE_CONFIG.name,
        alternateName: "DocuPulce PDF Tools",
        url: SITE_CONFIG.url,
        sameAs: ["https://www.youtube.com/@docupulce", "https://www.instagram.com/docupulce/", "https://www.facebook.com/docupulce"],
        logo: {
          "@type": "ImageObject",
          url: `${SITE_CONFIG.url}/logo.svg`,
        },
      },
    });
  }

  if (howTo && Array.isArray(howTo.steps) && howTo.steps.length > 0) {
    graph.push({
      "@type": "HowTo",
      name: howTo.name,
      step: howTo.steps.map((step, index) => ({
        "@type": "HowToStep",
        position: index + 1,
        name: step.title,
        text: step.detail,
      })),
    });
  }

  if (Array.isArray(breadcrumbs) && breadcrumbs.length > 0) {
    graph.push({
      "@type": "BreadcrumbList",
      itemListElement: breadcrumbs.map((crumb, index) => ({
        "@type": "ListItem",
        position: index + 1,
        name: crumb.name,
        item: crumb.item.startsWith("http")
          ? crumb.item
          : `${SITE_CONFIG.url}${crumb.item}`,
      })),
    });
  }

  if (Array.isArray(extraNodes) && extraNodes.length > 0) {
    graph.push(...extraNodes);
  }

  if (graph.length === 0) {
    return null;
  }

  const payload = {
    "@context": "https://schema.org",
    "@graph": graph,
  };

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(payload) }}
    />
  );
}

