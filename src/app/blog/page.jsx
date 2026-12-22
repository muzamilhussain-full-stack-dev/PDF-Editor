import { BookOpen } from "lucide-react";
import { SITE_CONFIG } from "@/config/site-config";
import { BLOG_POSTS } from "@/config/blog-posts";
import BlogDirectoryGrid from "@/components/blog/BlogDirectoryGrid";
import { socialMetadata } from "@/lib/seo";
import JsonLd from "@/components/seo/JsonLd";

const BLOG_TITLE = "PDF Guides, Tutorials & Document Privacy Tips";
const BLOG_DESCRIPTION = `Browse practical tutorials on editing, signing, merging, splitting, and securing PDFs privately in your browser with ${SITE_CONFIG.name}.`;

export const metadata = {
  title: BLOG_TITLE,
  description: BLOG_DESCRIPTION,
  keywords: ["pdf guides","how to merge pdf","how to compress pdf","pdf tutorials","document privacy"],
  alternates: {
    canonical: "/blog",
  },
  ...socialMetadata({
    title: BLOG_TITLE,
    description: BLOG_DESCRIPTION,
    url: "/blog",
  }),
};

export default function BlogPage() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
      <JsonLd breadcrumbs={[{name:"Home",item:"/"},{name:"Guides",item:"/blog"}]} extraNodes={[{"@type":"ItemList",name:"DocuPulce PDF Guides",numberOfItems:BLOG_POSTS.length,itemListElement:BLOG_POSTS.map((post,index)=>({"@type":"ListItem",position:index+1,name:post.title,url:`${SITE_CONFIG.url}/blog/${post.slug}`}))}]} />
      <header className="mb-10 space-y-4">
        <div className="inline-flex items-center gap-2 rounded-full border border-pearl-aqua-500/35 bg-pearl-aqua-500/10 px-3.5 py-1 text-xs font-semibold text-pearl-aqua-700 dark:border-pearl-aqua-400/30 dark:bg-pearl-aqua-400/10 dark:text-pearl-aqua-300">
          <BookOpen className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>Knowledge Hub</span>
        </div>
        <h1 className="text-3xl font-extrabold tracking-tight text-ink sm:text-4xl">
          PDF Guides, Tutorials &amp; Document Privacy Tips
        </h1>
        <p className="max-w-3xl text-base leading-relaxed text-ink-muted sm:text-lg">
          In-depth walkthroughs on handling everyday PDF workflows locally in
          your browser—with zero server uploads, no watermarks, and full control
          over your documents.
        </p>
      </header>

      <BlogDirectoryGrid posts={BLOG_POSTS} />
    </div>
  );
}
