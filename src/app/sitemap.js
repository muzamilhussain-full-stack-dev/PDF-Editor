import { SITE_CONFIG } from "@/config/site-config";
import { TOOLS_REGISTRY } from "@/config/tools-registry";
import { BLOG_POSTS } from "@/config/blog-posts";

export default function sitemap() {
  const baseUrl = SITE_CONFIG.url;

  const staticPages = [
    { path: "", changeFrequency: "weekly", priority: 1 },
    { path: "/ai-tools", changeFrequency: "weekly", priority: 0.9 },
    { path: "/tools", changeFrequency: "weekly", priority: 0.9 },
    { path: "/guides", changeFrequency: "weekly", priority: 0.85 },
    { path: "/blogs", changeFrequency: "daily", priority: 0.85 },
    { path: "/about", changeFrequency: "monthly", priority: 0.5 },
    { path: "/contact", changeFrequency: "monthly", priority: 0.5 },
    { path: "/privacy-policy", changeFrequency: "monthly", priority: 0.4 },
    { path: "/terms", changeFrequency: "monthly", priority: 0.4 },
  ].map((page) => ({
    url: `${baseUrl}${page.path}`,
    lastModified: SITE_CONFIG.lastUpdated,
    changeFrequency: page.changeFrequency,
    priority: page.priority,
  }));

  const toolPages = TOOLS_REGISTRY.map((tool) => ({
    url: `${baseUrl}/tools/${tool.slug}`,
    lastModified: tool.lastModified || SITE_CONFIG.lastUpdated,
    changeFrequency: "weekly",
    priority: 0.9,
  }));

  const blogPages = BLOG_POSTS.map((post) => ({
    url: `${baseUrl}/blog/${post.slug}`,
    lastModified: post.updatedAt || post.publishedAt,
    changeFrequency: "monthly",
    priority: 0.75,
  }));

  return [...staticPages, ...toolPages, ...blogPages];
}
