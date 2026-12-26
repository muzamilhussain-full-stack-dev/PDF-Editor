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
  // The old generic favicon.ico in src/app is what Google kept showing in
  // search results. Serve the exact logo PNG (192x192) at that classic URL
  // instead, before the filesystem file is checked.
  async rewrites() {
    return {
      beforeFiles: [{ source: "/favicon.ico", destination: "/icon" }],
      afterFiles: [],
      fallback: [],
    };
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
      { source: "/pdf-editor", destination: "/tools/edit-pdf", permanent: true },
      { source: "/merge-pdf", destination: "/tools/merge-pdf", permanent: true },
      { source: "/compress-pdf", destination: "/tools/compress-pdf", permanent: true },
      { source: "/pdf-to-word", destination: "/tools/pdf-to-word", permanent: true },
      { source: "/compress-video", destination: "/tools/compress-video", permanent: true },
      { source: "/ocr-pdf", destination: "/tools/ocr-pdf", permanent: true },
      { source: "/compress-image", destination: "/tools/compress-image", permanent: true },
      { source: "/heic-to-jpg", destination: "/tools/heic-to-jpg", permanent: true },
      { source: "/pdf-to-excel", destination: "/tools/pdf-to-excel", permanent: true },
      { source: "/split-pdf", destination: "/tools/split-pdf", permanent: true },
      { source: "/sign-pdf", destination: "/tools/sign-pdf", permanent: true },
      { source: "/unlock-pdf", destination: "/tools/unlock-pdf", permanent: true },
      { source: "/remove-signature-background", destination: "/tools/remove-signature-background", permanent: true },
      { source: "/qr-code-generator", destination: "/tools/qr-code-generator", permanent: true },
      { source: "/background-remover", destination: "/tools/background-remover", permanent: true },
      { source: "/ai-image-upscaler", destination: "/tools/ai-image-upscaler", permanent: true },
      { source: "/image-upscaler", destination: "/tools/ai-image-upscaler", permanent: true },
      { source: "/ai-object-remover", destination: "/tools/ai-object-remover", permanent: true },
      { source: "/object-remover", destination: "/tools/ai-object-remover", permanent: true },
      { source: "/speech-to-text", destination: "/tools/speech-to-text", permanent: true },
      { source: "/audio-to-text", destination: "/tools/speech-to-text", permanent: true },
      { source: "/ask-pdf", destination: "/tools/ask-pdf", permanent: true },
      { source: "/chat-with-pdf", destination: "/tools/ask-pdf", permanent: true },
      { source: "/pdf-summarizer", destination: "/tools/pdf-summarizer", permanent: true },
      { source: "/summarize-pdf", destination: "/tools/pdf-summarizer", permanent: true },
      { source: "/pdf-to-audio", destination: "/tools/pdf-to-audio", permanent: true },
      { source: "/listen-to-pdf", destination: "/tools/pdf-to-audio", permanent: true },
      { source: "/smart-redact", destination: "/tools/smart-redact", permanent: true },
      { source: "/cv-checker", destination: "/tools/cv-checker", permanent: true },
      { source: "/resume-checker", destination: "/tools/cv-checker", permanent: true },
      { source: "/cartoon-animation-maker", destination: "/tools", permanent: true },
      { source: "/cartoon-maker", destination: "/tools", permanent: true },
      { source: "/tools/cartoon-animation-maker", destination: "/tools", permanent: true },
      { source: "/blog/how-to-make-cartoon-animation-from-script-free", destination: "/ai-tools", permanent: true },
      { source: "/blog", destination: "/blogs", permanent: true },
      { source: "/guides/:path+", destination: "/blog/:path+", permanent: true },
      { source: "/convert/:path*", destination: "/tools", permanent: true },
    ];
  },
};

export default nextConfig;
