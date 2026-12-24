import { BookOpen, Flame } from "lucide-react";
import { SITE_CONFIG } from "@/config/site-config";
import BlogDirectoryGrid from "@/components/blog/BlogDirectoryGrid";
import JsonLd from "@/components/seo/JsonLd";

// Shared hub layout for the two separate sections:
// Guides (/guides, tool how-tos) and Blogs (/blogs, daily trending).
// Individual posts keep their /blog/<slug> URLs.
export default function ContentHub({
  variant,
  posts,
  badge,
  heading,
  intro,
  gridProps,
}) {
  const isBlogs = variant === "blogs";
  const Icon = isBlogs ? Flame : BookOpen;
  const hubPath = isBlogs ? "/blogs" : "/guides";
  const hubName = isBlogs ? "Blogs" : "Guides";
  return (
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
      <JsonLd
        breadcrumbs={[
          { name: "Home", item: "/" },
          { name: hubName, item: hubPath },
        ]}
        extraNodes={[
          {
            "@type": "ItemList",
            name: `DocuPulce ${hubName}`,
            numberOfItems: posts.length,
            itemListElement: posts.map((post, index) => ({
              "@type": "ListItem",
              position: index + 1,
              name: post.title,
              url: `${SITE_CONFIG.url}/blog/${post.slug}`,
            })),
          },
        ]}
      />
      <header className="mb-10 space-y-4">
        <div className="inline-flex items-center gap-2 rounded-full border border-pearl-aqua-500/35 bg-pearl-aqua-500/10 px-3.5 py-1 text-xs font-semibold text-pearl-aqua-700 dark:border-pearl-aqua-400/30 dark:bg-pearl-aqua-400/10 dark:text-pearl-aqua-300">
          <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{badge}</span>
        </div>
        <h1 className="text-3xl font-extrabold tracking-tight text-ink sm:text-4xl">
          {heading}
        </h1>
        <p className="max-w-3xl text-base leading-relaxed text-ink-muted sm:text-lg">
          {intro}
        </p>
      </header>

      <BlogDirectoryGrid posts={posts} {...gridProps} />
    </div>
  );
}
