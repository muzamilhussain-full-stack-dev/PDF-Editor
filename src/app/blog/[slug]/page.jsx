import { Suspense } from "react";
import BrandedLoader from "@/components/ui/BrandedLoader";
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
import { BLOG_POSTS, getBlogPostBySlug, isTrendingBlog } from "@/config/blog-posts";
import JsonLd from "@/components/seo/JsonLd";
import FeedbackCta from "@/components/layout/FeedbackCta";
import { socialMetadata, languageAlternates } from "@/lib/seo";

// Phrases that can be linkified to each tool on first in-body mention.
const TOOL_LINK_PHRASES = {
  "edit-pdf": ["DocuPulce PDF Editor", "Edit PDF tool", "PDF Editor", "Edit PDF"],
  "merge-pdf": ["Merge PDF"],
  "split-pdf": ["Split PDF"],
  "sign-pdf": ["Sign PDF"],
  "organize-pdf": ["Organize PDF"],
  "rotate-pdf": ["Rotate PDF"],
  "watermark-pdf": ["Watermark PDF"],
  "image-to-pdf": ["Image to PDF"],
  "pdf-to-jpg": ["PDF to JPG"],
  "add-page-numbers": ["Add Page Numbers"],
  "compress-pdf": ["Compress PDF"],
  "crop-pdf": ["Crop PDF"],
  "pdf-to-png": ["PDF to PNG"],
  "extract-images-from-pdf": ["Extract Images from PDF", "Extract Images"],
  "pdf-to-word": ["PDF to Word"],
  "pdf-to-excel": ["PDF to Excel"],
  "pdf-to-markdown": ["PDF to Markdown"],
  "unlock-pdf": ["Unlock PDF"],
  "protect-pdf": ["Protect PDF"],
  "redact-pdf": ["Redact PDF"],
  "word-to-pdf": ["Word to PDF"],
  "delete-pdf-pages": ["Delete PDF Pages", "Delete Pages"],
  "protect-video": ["Protect Video"],
  "compress-video": ["Compress Video", "video compressor"],
  "heic-to-jpg": ["HEIC to JPG", "HEIC converter"],
  "compress-image": ["Compress Image", "image compressor"],
  "ocr-pdf": ["OCR PDF", "scanned PDF to text"],
  "remove-signature-background": ["Remove Signature Background", "signature background remover"],
  "qr-code-generator": ["QR Code Generator", "qr code generator"],
  "background-remover": ["Background Remover"],
  "ai-image-upscaler": ["AI Image Upscaler"],
  "ai-object-remover": ["AI Object Remover"],
  "speech-to-text": ["Speech to Text"],
  "ask-pdf": ["Ask PDF"],
  "pdf-summarizer": ["AI PDF Summarizer"],
  "pdf-to-audio": ["PDF to Audio"],
  "smart-redact": ["Smart Redact PDF"],
  "cv-checker": ["AI CV Checker"],
  "remove-pdf-metadata": ["PDF Metadata Remover"],
};

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Plan in-body internal links: blue links on the first mention of every
 * relevant tool named in the article (owner likes these), related tool
 * and Edit PDF first, capped so the text never looks spammy.
 * Returns a Map keyed by block id ("p-<section>-<index>", "b-...", "t-...")
 * with [{ start, end, slug }] sorted by position.
 */
function planBodyLinks(post) {
  const blocks = [];
  post.sections.forEach((section, sIdx) => {
    section.paragraphs.forEach((text, pIdx) =>
      blocks.push({ id: `p-${sIdx}-${pIdx}`, text })
    );
    (section.bullets || []).forEach((text, bIdx) =>
      blocks.push({ id: `b-${sIdx}-${bIdx}`, text })
    );
    if (section.tip) blocks.push({ id: `t-${sIdx}`, text: section.tip });
  });

  const firstMention = (slug) => {
    for (const phrase of TOOL_LINK_PHRASES[slug] || []) {
      const pattern = new RegExp(`\\b${escapeRegExp(phrase)}\\b`, "i");
      for (let i = 0; i < blocks.length; i += 1) {
        const match = pattern.exec(blocks[i].text);
        if (match) {
          return {
            slug,
            blockIndex: i,
            blockId: blocks[i].id,
            start: match.index,
            end: match.index + match[0].length,
          };
        }
      }
    }
    return null;
  };

  const plan = new Map();
  const addLink = (mention) => {
    if (!mention) return;
    const existing = plan.get(mention.blockId) || [];
    const overlaps = existing.some(
      (link) => mention.start < link.end && mention.end > link.start
    );
    if (!overlaps) {
      existing.push(mention);
      existing.sort((a, b) => a.start - b.start);
      plan.set(mention.blockId, existing);
    }
  };

  const priority = [post.relatedToolSlug, "edit-pdf"];
  let linked = 0;
  for (const slug of priority) {
    if (firstMention(slug)) { addLink(firstMention(slug)); linked += 1; }
  }
  const otherMentions = TOOLS_REGISTRY.filter(
    (tool) => !priority.includes(tool.slug)
  )
    .map((tool) => firstMention(tool.slug))
    .filter(Boolean)
    .sort((a, b) => a.blockIndex - b.blockIndex || a.start - b.start);
  for (const mention of otherMentions) {
    if (linked >= 6) break;
    addLink(mention);
    linked += 1;
  }

  return plan;
}

function renderLinkedText(text, links) {
  if (!links || links.length === 0) return text;
  const parts = [];
  let cursor = 0;
  links.forEach((link, index) => {
    if (link.start > cursor) parts.push(text.slice(cursor, link.start));
    parts.push(
      <Link
        key={`${link.slug}-${index}`}
        href={`/tools/${link.slug}`}
        className="font-medium text-pearl-aqua-600 underline decoration-pearl-aqua-500/40 underline-offset-2 transition-colors hover:text-pearl-aqua-500 dark:text-pearl-aqua-400"
      >
        {text.slice(link.start, link.end)}
      </Link>
    );
    cursor = link.end;
  });
  if (cursor < text.length) parts.push(text.slice(cursor));
  return parts;
}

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
      ...languageAlternates(`/blog/${post.slug}`),
    },
    ...socialMetadata({
      title: post.seoTitle,
      description: post.metaDescription,
      url: `/blog/${post.slug}`,
      type: "article",
      extraOpenGraph: {
        publishedTime: post.publishedAt,
        modifiedTime: post.updatedAt || post.publishedAt,
      },
    }),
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
  const relatedPosts = BLOG_POSTS.filter((p) => p.slug !== post.slug)
    .map((p) => ({
      post: p,
      score:
        (p.relatedToolSlug === post.relatedToolSlug ? 2 : 0) +
        (p.category === post.category ? 1 : 0),
    }))
    .sort(
      (a, b) =>
        b.score - a.score ||
        b.post.publishedAt.localeCompare(a.post.publishedAt)
    )
    .slice(0, 3)
    .map((entry) => entry.post);
  const bodyLinks = planBodyLinks(post);
  const editTool = TOOLS_REGISTRY.find((t) => t.slug === "edit-pdf");
  const mentionedSlugs = [
    ...new Set([
      post.relatedToolSlug,
      ...[...bodyLinks.values()].flat().map((l) => l.slug),
    ]),
  ].filter((slug) => slug && slug !== "edit-pdf");
  const mentionedTools = mentionedSlugs
    .map((slug) => TOOLS_REGISTRY.find((t) => t.slug === slug))
    .filter(Boolean);
  const hub = isTrendingBlog(post)
    ? { name: "Blogs", item: "/blogs" }
    : { name: "Guides", item: "/guides" };

  return (
    <article className="mx-auto max-w-4xl px-4 py-10 sm:px-6 lg:px-8">
      <JsonLd
        article={{
          headline: post.title,
          description: post.metaDescription,
          url: `${SITE_CONFIG.url}/blog/${post.slug}`,
          datePublished: post.publishedAt,
          dateModified: post.updatedAt || post.publishedAt,
          image: `${SITE_CONFIG.url}/opengraph-image`,
          author: SITE_CONFIG.author,
        }}
        faqs={post.faqs}
        breadcrumbs={[
          { name: "Home", item: "/" },
          hub,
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
          href={hub.item}
          className="transition-colors hover:text-pearl-aqua-600 dark:hover:text-pearl-aqua-400"
        >
          {hub.name}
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

      {/* Edit PDF first: editable text is the headline feature, so its
          mention and link sit high in every blog. Other relevant tools
          are listed lower down, after the article. */}
      {isTrendingBlog(post) && editTool && (
        <div className="mb-8 flex flex-col justify-between gap-3 rounded-2xl border border-tangerine-dream-500/40 bg-tangerine-dream-500/5 p-5 sm:flex-row sm:items-center">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-tangerine-dream-600 dark:text-tangerine-dream-300">
              Edit PDF text free
            </p>
            <p className="mt-1 text-sm leading-relaxed text-ink-muted">
              Need to change a word in your PDF? Click any existing text and
              retype it in place, free here while big editors charge for it.
            </p>
          </div>
          <Link
            href="/tools/edit-pdf"
            className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-cta px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-cta-hover"
          >
            <span>Open Edit PDF</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      )}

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
                  {renderLinkedText(para, bodyLinks.get(`p-${idx}-${pIdx}`))}
                </p>
              ))}

              {Array.isArray(section.bullets) && section.bullets.length > 0 && (
                <ul className="list-disc space-y-2 pl-5 text-sm leading-relaxed text-ink-muted sm:text-base">
                  {section.bullets.map((bullet, bIdx) => (
                    <li key={bullet}>
                      {renderLinkedText(
                        bullet,
                        bodyLinks.get(`b-${idx}-${bIdx}`)
                      )}
                    </li>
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
                    <span className="text-ink-muted">
                      {renderLinkedText(section.tip, bodyLinks.get(`t-${idx}`))}
                    </span>
                  </p>
                </div>
              )}
            </section>
          </div>
        ))}
      </div>

      {/* Relevant tools, lower down: related tool first, then blue links
          to every other usable tool mentioned in the article. */}
      {(mentionedTools.length > 0 || relatedTool) && (
        <section aria-labelledby="tools-mentioned-heading" className="mt-14">
          <h2 id="tools-mentioned-heading" className="mb-4 text-2xl font-bold tracking-tight text-ink">
            Tools Mentioned in This Article
          </h2>
          {relatedTool && relatedTool.slug !== "edit-pdf" && (
            <div className="mb-4 flex flex-col justify-between gap-4 rounded-2xl border border-line bg-card p-6 sm:flex-row sm:items-center">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-pearl-aqua-600 dark:text-pearl-aqua-400">
                  Related tool
                </p>
                <h3 className="mt-1 text-lg font-bold text-ink">{relatedTool.title}</h3>
                <p className="mt-1 text-sm text-ink-muted">{relatedTool.shortDescription}</p>
              </div>
              <Link href={`/tools/${relatedTool.slug}`}
                className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-cta px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-cta-hover">
                <span>Open {relatedTool.title}</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
          )}
          <ul className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
            {mentionedTools.map((tool) => (
              <li key={tool.slug}>
                <Link href={`/tools/${tool.slug}`}
                  className="font-medium text-pearl-aqua-600 underline decoration-pearl-aqua-500/40 underline-offset-2 transition-colors hover:text-pearl-aqua-500 dark:text-pearl-aqua-400">
                  {tool.title}
                </Link>
              </li>
            ))}
            <li>
              <Link href="/tools/edit-pdf"
                className="font-medium text-pearl-aqua-600 underline decoration-pearl-aqua-500/40 underline-offset-2 transition-colors hover:text-pearl-aqua-500 dark:text-pearl-aqua-400">
                Edit PDF
              </Link>
            </li>
          </ul>
        </section>
      )}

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
                name="blog-faq"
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

      <div className="mt-14">
        <FeedbackCta context={post.title} />
      </div>

      {/* Related Blogs & Guides */}
      <section aria-labelledby="related-guides-heading" className="mt-14">
        <h2
          id="related-guides-heading"
          className="mb-5 text-2xl font-bold tracking-tight text-ink"
        >
          Related Blogs & Guides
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
        <div className="mx-auto flex max-w-6xl items-center justify-center px-4 py-16"><BrandedLoader label="Loading guide…" /></div>
      }
    >
      <BlogPostContent params={params} />
    </Suspense>
  );
}

