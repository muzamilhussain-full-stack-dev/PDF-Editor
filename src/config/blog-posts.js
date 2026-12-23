import { BLOG_POSTS_PART_1 } from "@/config/blog-data-1";
import { BLOG_POSTS_PART_2 } from "@/config/blog-data-2";
import { BLOG_POSTS_PART_3 } from "@/config/blog-data-3";

export const BLOG_POSTS = [
  ...BLOG_POSTS_PART_1,
  ...BLOG_POSTS_PART_2,
  ...BLOG_POSTS_PART_3,
];

export function getBlogPostBySlug(slug) {
  return BLOG_POSTS.find((post) => post.slug === slug) || null;
}

