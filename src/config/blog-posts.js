import { BLOG_POSTS_PART_1 } from "@/config/blog-data-1";
import { BLOG_POSTS_PART_2 } from "@/config/blog-data-2";
import { BLOG_POSTS_PART_3 } from "@/config/blog-data-3";
import { BLOG_POSTS_PART_4 } from "@/config/blog-data-4";
import { BLOG_POSTS_PART_5 } from "@/config/blog-data-5";

export const BLOG_POSTS = [
  ...BLOG_POSTS_PART_1,
  ...BLOG_POSTS_PART_2,
  ...BLOG_POSTS_PART_3,
  ...BLOG_POSTS_PART_4,
  ...BLOG_POSTS_PART_5,
];

// Guides and Blogs are separate sections (owner direction 2026-12-24):
// Guides = tool how-to guides; Blogs = daily trending posts
// (category "Trending Tips"). Post URLs stay /blog/<slug> for SEO;
// only the hubs are split: /guides and /blogs.
export const TRENDING_BLOG_POSTS = BLOG_POSTS.filter(
  (post) => post.category === "Trending Tips"
);
export const GUIDE_POSTS = BLOG_POSTS.filter(
  (post) => post.category !== "Trending Tips"
);
export function isTrendingBlog(post) {
  return post?.category === "Trending Tips";
}

export function getBlogPostBySlug(slug) {
  return BLOG_POSTS.find((post) => post.slug === slug) || null;
}

