import { SITE_CONFIG } from "@/config/site-config";
import { TRENDING_BLOG_POSTS } from "@/config/blog-posts";
import ContentHub from "@/components/blog/ContentHub";
import { socialMetadata } from "@/lib/seo";

const TITLE = "Trending Blogs | PDF & Everyday IT Tips";
const DESCRIPTION = `Daily trending blogs on the PDF and document problems people search for, with exact fixes using free browser tools from ${SITE_CONFIG.name}, no uploads.`;

export const metadata = {
  title: TITLE,
  description: DESCRIPTION,
  keywords: [
    "pdf blogs",
    "trending document tips",
    "pdf tips",
    "everyday it tips",
    "document problems",
  ],
  alternates: { canonical: "/blogs" },
  ...socialMetadata({ title: TITLE, description: DESCRIPTION, url: "/blogs" }),
};

export default function BlogsPage() {
  return (
    <ContentHub
      variant="blogs"
      posts={TRENDING_BLOG_POSTS}
      badge="Daily Trending Blogs"
      heading="Trending Blogs"
      intro="Fresh blogs every day on the PDF and document problems people are searching for right now, what is going wrong, why, and the exact free fix, running locally in your browser with zero uploads."
      gridProps={{
        allLabel: "All Blogs",
        searchPlaceholder: "Search blogs: try OCR, AI, portal, WhatsApp…",
        readLabel: "Read blog",
        emptyText:
          "No blogs match that search yet. Try a shorter word, or browse All Blogs.",
      }}
    />
  );
}
