import Link from "next/link";
import { ArrowRight, BookOpen, Home, LayoutGrid } from "lucide-react";
import { TOOLS_REGISTRY } from "@/config/tools-registry";

export const metadata = {
  title: "Page Not Found",
  description:
    "The page you are looking for could not be found. Browse DocuPulce's free browser-based PDF tools and guides instead.",
  robots: {
    index: false,
    follow: false,
  },
};

export default function NotFound() {
  const popularTools = TOOLS_REGISTRY.slice(0, 4);

  return (
    <div className="mx-auto max-w-4xl px-4 py-16 text-center sm:px-6 lg:px-8">
      <p className="text-sm font-bold uppercase tracking-wider text-tangerine-dream-500">
        404
      </p>
      <h1 className="mt-3 text-3xl font-extrabold tracking-tight text-ink sm:text-4xl">
        Page Not Found
      </h1>
      <p className="mx-auto mt-4 max-w-xl text-base leading-relaxed text-ink-muted">
        Sorry, the page you are looking for does not exist or may have moved.
        Your PDFs are still safe, here is where to go next.
      </p>

      <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
        <Link href="/" className="dp-btn-primary w-full sm:w-auto">
          <Home className="h-5 w-5" aria-hidden="true" />
          <span>Go to Homepage</span>
        </Link>
        <Link
          href="/tools"
          className="inline-flex w-full items-center justify-center gap-2 rounded-full border-2 border-ink/15 bg-white/80 px-8 py-4 text-base font-bold text-ink shadow-sm transition-all hover:-translate-y-0.5 hover:border-ink/30 dark:bg-white/10 sm:w-auto"
        >
          <LayoutGrid className="h-5 w-5" aria-hidden="true" />
          <span>Browse All PDF Tools</span>
        </Link>
        <Link
          href="/guides"
          className="inline-flex w-full items-center justify-center gap-2 rounded-full border-2 border-ink/15 bg-white/80 px-8 py-4 text-base font-bold text-ink shadow-sm transition-all hover:-translate-y-0.5 hover:border-ink/30 dark:bg-white/10 sm:w-auto"
        >
          <BookOpen className="h-5 w-5" aria-hidden="true" />
          <span>Read PDF Guides</span>
        </Link>
      </div>

      <section aria-labelledby="popular-tools-heading" className="mt-14 text-left">
        <h2
          id="popular-tools-heading"
          className="mb-5 text-center text-xl font-bold tracking-tight text-ink"
        >
          Popular Free PDF Tools
        </h2>
        <div className="grid gap-4 sm:grid-cols-2">
          {popularTools.map((tool) => (
            <Link
              key={tool.slug}
              href={`/tools/${tool.slug}`}
              className="group flex items-center justify-between gap-4 rounded-2xl border border-line bg-card px-5 py-4 transition-colors hover:bg-card-hover"
            >
              <span>
                <span className="block text-sm font-semibold text-ink">
                  {tool.title}
                </span>
                <span className="mt-0.5 block text-xs leading-relaxed text-ink-muted">
                  {tool.shortDescription}
                </span>
              </span>
              <ArrowRight
                className="h-4 w-4 shrink-0 text-ink-muted transition-transform group-hover:translate-x-0.5"
                aria-hidden="true"
              />
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
