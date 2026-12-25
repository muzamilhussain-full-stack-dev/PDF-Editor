"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import ToolIcon, { toolAccentClass, toolTintClass } from "@/components/tools/ToolIcon";

const CATEGORIES = [
  { id: "all", label: "All Tools" },
  { id: "ai", label: "AI Tools" },
  { id: "edit-sign", label: "Edit & Sign" },
  { id: "organize", label: "Organize" },
  { id: "convert", label: "Convert" },
  { id: "protect", label: "Protect" },
  { id: "video", label: "Video" },
];

export default function ToolHubGrid({ tools }) {
  const [activeCategory, setActiveCategory] = useState("all");

  const filteredTools =
    activeCategory === "all"
      ? tools
      : activeCategory === "ai"
        ? tools.filter((tool) => tool.isAi)
        : tools.filter((tool) => tool.category === activeCategory);

  return (
    <section id="tools" aria-labelledby="tools-grid-heading" className="py-12">
      <div className="mb-8 flex flex-col justify-between gap-5 lg:flex-row lg:items-end">
        <div className="max-w-2xl">
          <h2
            id="tools-grid-heading"
            className="text-2xl font-extrabold tracking-tight text-ink sm:text-4xl"
          >
            Every tool you need to work with PDFs
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-ink-muted sm:text-base">
            Pick a tool and start right away, everything runs in your
            browser, so your files are never uploaded anywhere.
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Filter PDF tools by category"
          className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 sm:flex-wrap sm:overflow-visible"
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
                className={`shrink-0 rounded-full px-4 py-2 text-sm font-bold sm:px-5 sm:py-2.5 transition-all ${
                  isActive
                    ? "bg-midnight-violet-900 text-white shadow-lg"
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
            className={`group relative flex h-full flex-col rounded-3xl border-2 border-transparent p-6 transition-all duration-200 hover:-translate-y-1.5 hover:shadow-[0_24px_40px_-20px_rgba(15,30,58,0.45)] ${toolTintClass(tool.slug)}`}
          >
            <ArrowUpRight
              className="absolute right-5 top-5 h-5 w-5 text-ink-muted opacity-0 transition-all duration-200 group-hover:translate-x-0.5 group-hover:opacity-100"
              aria-hidden="true"
            />
            <span
              className={`mb-5 inline-flex h-14 w-14 items-center justify-center rounded-2xl transition-transform duration-200 group-hover:-rotate-6 group-hover:scale-110 ${toolAccentClass(tool.slug)}`}
            >
              <ToolIcon name={tool.iconName} className="h-7 w-7" />
            </span>
            <h3 className="text-lg font-extrabold tracking-tight text-ink">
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
