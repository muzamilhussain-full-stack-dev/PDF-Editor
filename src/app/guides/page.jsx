import { SITE_CONFIG } from "@/config/site-config";
import { GUIDE_POSTS } from "@/config/blog-posts";
import ContentHub from "@/components/blog/ContentHub";
import { socialMetadata } from "@/lib/seo";

const TITLE = "PDF Tool Guides | Step-by-Step How-Tos";
const DESCRIPTION = `Step-by-step guides for every ${SITE_CONFIG.name} tool: edit, merge, compress, convert, sign and protect PDFs free in your browser, no uploads, no watermarks.`;

export const metadata = {
  title: TITLE,
  description: DESCRIPTION,
  keywords: [
    "pdf guides",
    "how to merge pdf",
    "how to compress pdf",
    "how to edit pdf",
    "pdf tool tutorials",
    "document privacy",
  ],
  alternates: { canonical: "/guides" },
  ...socialMetadata({ title: TITLE, description: DESCRIPTION, url: "/guides" }),
};

export default function GuidesPage() {
  return (
    <ContentHub
      variant="guides"
      posts={GUIDE_POSTS}
      badge="Tool Guides"
      heading="PDF Tool Guides"
      intro="Step-by-step how-to guides for our tools, editing, merging, compressing, converting, signing and protecting documents. Every fix runs locally in your browser with zero server uploads and no watermarks."
      gridProps={{
        allLabel: "All Guides",
        searchPlaceholder: "Search guides: try merge, compress, sign, unlock…",
        readLabel: "Read guide",
        emptyText:
          "No guides match that search yet. Try a shorter word, or browse All Guides.",
      }}
    />
  );
}
