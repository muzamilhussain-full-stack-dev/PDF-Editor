import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ChevronRight,
  Clock,
  Calendar,
  User,
  Lightbulb,
  ArrowRight,
  List,
} from "lucide-react";
import { SITE_CONFIG } from "@/config/site-config";
import { TOOLS_REGISTRY } from "@/config/tools-registry";
import { BLOG_POSTS, getBlogPostBySlug } from "@/config/blog-posts";
import JsonLd from "@/components/seo/JsonLd";

export function generateStaticParams() {
  return BLOG_POSTS.map((post) => ({ slug: post.slug }));
}

export async function generateMetadata({ params }) {
  const { slug } = await params;
  const post = getBlogPostBySlug(slug);

  if (!post) {
    return {};
  }

  return {
    title: post.seoTitle,
    description: post.metaDescription,
    keywords: [post.targetKeyword, ...post.secondaryKeywords],
    alternates: {
      canonical: `/blog/${post.slug}`,
    },
    openGraph: {
      type: "article",
      publishedTime: post.publishedAt,
      title: post.seoTitle,
      description: post.metaDescription,
      url: `/blog/${post.slug}`,
    },
  };
}

async function BlogPostContent({ params }) {
  const { slug } = await params;
  const post = getBlogPostBySlug(slug);

  if (!post) {
    notFound();
  }

  const relatedTool = TOOLS_REGISTRY.find(
    (t) => t.slug === post.relatedToolSlug
  );
  const relatedPosts = BLOG_POSTS.filter((p) => p.slug !== post.slug).slice(
    0,
    3
  );

  return (
    <article className="mx-auto max-w-4xl px-4 py-10 sm:px-6 lg:px-8">
      <JsonLd
        article={{
          headline: post.title,
          description: post.metaDescription,
          url: `${SITE_CONFIG.url}/blog/${post.slug}`,
          datePublished: post.publishedAt,
          dateModified: post.publishedAt,
          author: SITE_CONFIG.author,
        }}
        faqs={post.faqs}
        breadcrumbs={[
          { name: "Home", item: "/" },
          { name: "Guides", item: "/blog" },
          { name: post.title, item: `/blog/${post.slug}` },
        ]}
      />

      {/* Breadcrumb */}
      <nav
        aria-label="Breadcrumb"
        className="mb-6 flex flex-wrap items-center gap-1.5 text-xs text-ink-muted"
      >
        <Link
          href="/"
          className="transition-colors hover:text-pearl-aqua-600 dark:hover:text-pearl-aqua-400"
        >
          Home
        </Link>
        <ChevronRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <Link
          href="/blog"
          className="transition-colors hover:text-pearl-aqua-600 dark:hover:text-pearl-aqua-400"
        >
          Guides
        </Link>
        <ChevronRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span className="truncate font-medium text-ink">{post.title}</span>
      </nav>

      {/* Article Header */}
      <header className="mb-8 space-y-4 border-b border-line pb-8">
        <span className="inline-block rounded-full border border-pearl-aqua-500/35 bg-pearl-aqua-500/10 px-3 py-1 text-xs font-semibold text-pearl-aqua-700 dark:text-pearl-aqua-300">
          {post.category}
        </span>

        <h1 className="text-3xl font-extrabold tracking-tight text-ink sm:text-4xl">
          {post.title}
        </h1>

        <p className="text-base leading-relaxed text-ink-muted sm:text-lg">
          {post.excerpt}
        </p>

        <div className="flex flex-wrap items-center gap-4 pt-1 text-xs text-ink-muted">
          <span className="inline-flex items-center gap-1.5">
            <User className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{SITE_CONFIG.author}</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
            <time dateTime={post.publishedAt}>{post.publishedAt}</time>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Clock className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{post.readTime}</span>
          </span>
        </div>
      </header>

      {/* Table of Contents */}
      <nav
        aria-label="Table of contents"
        className="mb-8 rounded-2xl border border-line bg-card p-5"
      >
        <div className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-ink">
          <List className="h-4 w-4 text-pearl-aqua-500" aria-hidden="true" />
          <span>In This Guide</span>
        </div>
        <ol className="space-y-1.5 text-sm">
          {post.sections.map((section, idx) => (
            <li key={section.heading}>
              <a
                href={`#section-${idx}`}
                className="text-ink-muted transition-colors hover:text-pearl-aqua-600 dark:hover:text-pearl-aqua-400"
              >
                {idx + 1}. {section.heading}
              </a>
            </li>
          ))}
        </ol>
      </nav>

      {/* Try the Free Tool Banner */}
      {relatedTool && (
        <div className="mb-10 flex flex-col justify-between gap-4 rounded-2xl border border-tangerine-dream-500/40 bg-card p-6 sm:flex-row sm:items-center">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-tangerine-dream-500">
              Free Browser Tool
            </p>
            <h2 className="mt-1 text-lg font-bold text-ink">
              Try {relatedTool.title} — 100% Local &amp; Private
            </h2>
            <p className="mt-1 text-sm text-ink-muted">
              {relatedTool.shortDescription}
            </p>
          </div>
          <Link
            href={`/tools/${relatedTool.slug}`}
            className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-cta px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-cta-hover"
          >
            <span>Open {relatedTool.title}</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      )}

      {/* Article Sections */}
      <div className="space-y-10">
        {post.sections.map((section, idx) => (
          <div key={section.heading} className="space-y-10">
            <section id={`section-${idx}`} className="scroll-mt-24 space-y-4">
              <h2 className="text-2xl font-bold tracking-tight text-ink">
                {section.heading}
              </h2>

              {section.paragraphs.map((para, pIdx) => (
                <p
                  key={pIdx}
                  className="text-sm leading-relaxed text-ink-muted sm:text-base"
                >
                  {para}
                </p>
              ))}

              {Array.isArray(section.bullets) && section.bullets.length > 0 && (
                <ul className="list-disc space-y-2 pl-5 text-sm leading-relaxed text-ink-muted sm:text-base">
                  {section.bullets.map((bullet) => (
                    <li key={bullet}>{bullet}</li>
                  ))}
                </ul>
              )}

              {section.tip && (
                <div className="flex items-start gap-3 rounded-xl border border-tea-green-500/35 bg-tea-green-500/10 p-4 text-sm text-ink">
                  <Lightbulb
                    className="mt-0.5 h-4 w-4 shrink-0 text-safe"
                    aria-hidden="true"
                  />
                  <p className="leading-relaxed">
                    <strong className="font-semibold text-ink">Pro Tip:</strong>{" "}
                    <span className="text-ink-muted">{section.tip}</span>
                  </p>
                </div>
              )}
            </section>
          </div>
        ))}
      </div>

      {/* FAQ Section */}
      {Array.isArray(post.faqs) && post.faqs.length > 0 && (
        <section aria-labelledby="guide-faq-heading" className="mt-14">
          <h2
            id="guide-faq-heading"
            className="mb-5 text-2xl font-bold tracking-tight text-ink"
          >
            Frequently Asked Questions
          </h2>
          <div className="space-y-3">
            {post.faqs.map((faq) => (
              <details
                key={faq.question}
                className="group rounded-xl border border-line bg-card px-5 py-4 transition-colors open:bg-card-hover"
              >
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-sm font-semibold text-ink sm:text-base">
                  <span>{faq.question}</span>
                  <span className="text-lg leading-none text-ink-muted transition-transform group-open:rotate-45">
                    +
                  </span>
                </summary>
                <p className="mt-3 text-sm leading-relaxed text-ink-muted">
                  {faq.answer}
                </p>
              </details>
            ))}
          </div>
        </section>
      )}

      {/* Related Guides */}
      <section aria-labelledby="related-guides-heading" className="mt-14">
        <h2
          id="related-guides-heading"
          className="mb-5 text-2xl font-bold tracking-tight text-ink"
        >
          Related Guides
        </h2>
        <div className="grid gap-5 sm:grid-cols-3">
          {relatedPosts.map((rel) => (
            <Link
              key={rel.slug}
              href={`/blog/${rel.slug}`}
              className="group flex flex-col justify-between rounded-2xl border border-line bg-card p-5 transition-colors hover:bg-card-hover"
            >
              <div>
                <span className="text-[11px] font-semibold text-pearl-aqua-600 dark:text-pearl-aqua-400">
                  {rel.category}
                </span>
                <h3 className="mt-1.5 text-sm font-bold leading-snug text-ink group-hover:text-pearl-aqua-600 dark:group-hover:text-pearl-aqua-400">
                  {rel.title}
                </h3>
              </div>
              <span className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-pearl-aqua-600 dark:text-pearl-aqua-400">
                <span>Read guide</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </span>
            </Link>
          ))}
        </div>
      </section>
    </article>
  );
}

export default function BlogPostPage({ params }) {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-4xl px-4 py-12 text-sm text-ink-muted sm:px-6 lg:px-8">
          Loading guide...
        </div>
      }
    >
      <BlogPostContent params={params} />
    </Suspense>
  );
}

