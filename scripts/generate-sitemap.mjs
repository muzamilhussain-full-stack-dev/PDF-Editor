import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { SITE_CONFIG } from "../src/config/site-config.js";
import { TOOLS_REGISTRY } from "../src/config/tools-registry.js";
import { BLOG_POSTS_PART_1 } from "../src/config/blog-data-1.js";
import { BLOG_POSTS_PART_2 } from "../src/config/blog-data-2.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, "..");

const baseUrl = (
  process.env.NEXT_PUBLIC_SITE_URL ||
  SITE_CONFIG.url ||
  "https://docupulce.dev"
).replace(/\/$/, "");

const BLOG_POSTS = [...BLOG_POSTS_PART_1, ...BLOG_POSTS_PART_2];

const staticPages = [
  {
    url: baseUrl,
    lastModified: SITE_CONFIG.lastUpdated,
    changeFrequency: "weekly",
    priority: 1,
  },
  {
    url: `${baseUrl}/blog`,
    lastModified: SITE_CONFIG.lastUpdated,
    changeFrequency: "weekly",
    priority: 0.85,
  },
  {
    url: `${baseUrl}/about`,
    lastModified: SITE_CONFIG.lastUpdated,
    changeFrequency: "monthly",
    priority: 0.5,
  },
  {
    url: `${baseUrl}/contact`,
    lastModified: SITE_CONFIG.lastUpdated,
    changeFrequency: "monthly",
    priority: 0.5,
  },
  {
    url: `${baseUrl}/privacy-policy`,
    lastModified: SITE_CONFIG.lastUpdated,
    changeFrequency: "monthly",
    priority: 0.4,
  },
  {
    url: `${baseUrl}/terms`,
    lastModified: SITE_CONFIG.lastUpdated,
    changeFrequency: "monthly",
    priority: 0.4,
  },
];

const toolPages = TOOLS_REGISTRY.map((tool) => ({
  url: `${baseUrl}/tools/${tool.slug}`,
  lastModified: tool.lastModified,
  changeFrequency: "weekly",
  priority: 0.9,
}));

const blogPages = BLOG_POSTS.map((post) => ({
  url: `${baseUrl}/blog/${post.slug}`,
  lastModified: post.publishedAt,
  changeFrequency: "monthly",
  priority: 0.75,
}));

const allEntries = [...staticPages, ...toolPages, ...blogPages];

function escapeXml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

const xmlLines = [
  '<?xml version="1.0" encoding="UTF-8"?>',
  '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
  ...allEntries.map(
    (entry) => `  <url>
    <loc>${escapeXml(entry.url)}</loc>
    <lastmod>${escapeXml(entry.lastModified)}</lastmod>
    <changefreq>${escapeXml(entry.changeFrequency)}</changefreq>
    <priority>${escapeXml(entry.priority)}</priority>
  </url>`
  ),
  "</urlset>",
  "",
];

const outputPath = path.join(rootDir, "public", "sitemap.xml");
fs.mkdirSync(path.dirname(outputPath), { recursive: true });
fs.writeFileSync(outputPath, xmlLines.join("\n"), "utf8");

console.log(
  `Generated public/sitemap.xml with ${allEntries.length} URLs for ${baseUrl}`
);

