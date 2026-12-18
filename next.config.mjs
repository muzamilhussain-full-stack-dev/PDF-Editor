/** @type {import('next').NextConfig} */
const nextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  // Old markdown-converter URLs still get Google clicks but 404 since the
  // rebuild; send that traffic to the tools hub instead of a dead page.
  async redirects() {
    return [
      { source: "/convert", destination: "/tools", permanent: true },
      { source: "/convert/:path*", destination: "/tools", permanent: true },
    ];
  },
};

export default nextConfig;
