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
  // rebuild. PDF to Markdown now has a real tool page, so send that old
  // URL straight to it; the rest go to the tools hub instead of a dead page.
  async redirects() {
    return [
      {
        source: "/convert/pdf-to-markdown",
        destination: "/tools/pdf-to-markdown",
        permanent: true,
      },
      { source: "/convert", destination: "/tools", permanent: true },
      { source: "/convert/:path*", destination: "/tools", permanent: true },
    ];
  },
};

export default nextConfig;
