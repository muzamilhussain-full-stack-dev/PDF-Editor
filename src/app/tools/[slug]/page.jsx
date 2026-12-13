import { Suspense } from "react";
import { notFound } from "next/navigation";
import { TOOLS_REGISTRY } from "@/config/tools-registry";
import ToolPageShell from "@/components/layout/ToolPageShell";
import ToolWorkspaceRouter from "@/components/tools/ToolWorkspaceRouter";
import { socialMetadata } from "@/lib/seo";

export function generateStaticParams() {
  return TOOLS_REGISTRY.map((tool) => ({ slug: tool.slug }));
}

export async function generateMetadata({ params }) {
  const { slug } = await params;
  const tool = TOOLS_REGISTRY.find((item) => item.slug === slug);

  if (!tool) {
    return {};
  }

  return {
    title: tool.seoTitle,
    description: tool.metaDescription,
    keywords: [tool.primaryKeyword, ...tool.secondaryKeywords],
    alternates: {
      canonical: `/tools/${tool.slug}`,
    },
    ...socialMetadata({
      title: tool.seoTitle,
      description: tool.metaDescription,
      url: `/tools/${tool.slug}`,
    }),
  };
}

async function ToolPageContent({ params }) {
  const { slug } = await params;
  const tool = TOOLS_REGISTRY.find((item) => item.slug === slug);

  if (!tool) {
    notFound();
  }

  return (
    <ToolPageShell tool={tool}>
      <ToolWorkspaceRouter slug={tool.slug} />
    </ToolPageShell>
  );
}

export default function ToolPage({ params }) {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-6xl px-4 py-12 text-sm text-ink-muted sm:px-6 lg:px-8">
          Loading PDF tool workspace...
        </div>
      }
    >
      <ToolPageContent params={params} />
    </Suspense>
  );
}
