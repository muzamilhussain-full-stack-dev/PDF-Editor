import { SITE_CONFIG } from "@/config/site-config";

export const OG_IMAGE = {
  url: "/opengraph-image",
  width: 1200,
  height: 630,
  alt: `${SITE_CONFIG.name} | Free Online PDF Tools`,
};

function brandedTitle(title) {
  return title.includes(SITE_CONFIG.name)
    ? title
    : `${title} | ${SITE_CONFIG.name}`;
}

/**
 * Per-page Open Graph + Twitter metadata so pages do not inherit the
 * homepage og:url/title from the root layout.
 */
export function languageAlternates(path) {
  return { languages: { en: path, "x-default": path } };
}

export function socialMetadata({ title, description, url, type = "website", extraOpenGraph = {} }) {
  const socialTitle = brandedTitle(title);
  return {
    openGraph: {
      type,
      locale: "en_US",
      siteName: SITE_CONFIG.name,
      url,
      title: socialTitle,
      description,
      images: [OG_IMAGE],
      ...extraOpenGraph,
    },
    twitter: {
      card: "summary_large_image",
      title: socialTitle,
      description,
      images: [OG_IMAGE.url],
    },
  };
}
