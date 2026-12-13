"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import ToolIcon, { toolAccentClass } from "@/components/tools/ToolIcon";

const CATEGORIES = [
  { id: "all", label: "All Tools" },
  { id: "edit-sign", label: "Edit & Sign" },
  { id: "organize", label: "Organize" },
  { id: "convert", label: "Convert" },
];

export default function ToolHubGrid({ tools }) {
  const [activeCategory, setActiveCategory] = useState("all");

  const filteredTools =
    activeCategory === "all"
      ? tools
      : tools.filter((tool) => tool.category === activeCategory);

  return (
    <section id="tools" aria-labelledby="tools-grid-heading" className="py-12">
      <div className="mb-8 flex flex-col justify-between gap-5 lg:flex-row lg:items-end">
        <div className="max-w-2xl">
          <h2
            id="tools-grid-heading"
            className="text-2xl font-bold tracking-tight text-ink sm:text-3xl"
          >
            Every tool you need to work with PDFs
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-ink-muted sm:text-base">
            Pick a tool and start right away — everything runs in your
            browser, so your files are never uploaded anywhere.
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Filter PDF tools by category"
          className="flex flex-wrap gap-2"
        >
          {CATEGORIES.map((category) => {
            const isActive = activeCategory === category.id;
            return (
              <button
                key={category.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setActiveCategory(category.id)}
                className={`rounded-full px-4 py-2 text-sm font-medium transition-colors ${
                  isActive
                    ? "bg-ink text-card"
                    : "border border-line bg-card text-ink-muted hover:border-ink-muted hover:text-ink"
                }`}
              >
                {category.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {filteredTools.map((tool) => (
          <Link
            key={tool.slug}
            href={`/tools/${tool.slug}`}
            className="group relative flex h-full flex-col rounded-xl border border-line bg-card p-6 transition-all duration-200 hover:-translate-y-0.5 hover:border-ink-muted/50 hover:shadow-[0_10px_30px_-12px_rgba(23,27,30,0.25)]"
          >
            <ArrowUpRight
              className="absolute right-5 top-5 h-4 w-4 text-ink-muted opacity-0 transition-opacity duration-200 group-hover:opacity-100"
              aria-hidden="true"
            />
            <span
              className={`mb-5 inline-flex h-12 w-12 items-center justify-center rounded-lg ${toolAccentClass(tool.slug)}`}
            >
              <ToolIcon name={tool.iconName} className="h-6 w-6" />
            </span>
            <h3 className="text-base font-semibold tracking-tight text-ink">
              {tool.title}
            </h3>
            <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">
              {tool.shortDescription}
            </p>
          </Link>
        ))}
      </div>
    </section>
  );
}
