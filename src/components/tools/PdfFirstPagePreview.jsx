"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { FileText, Lock } from "lucide-react";
import { renderPdfPageCanvases } from "@/lib/pdf-helpers";

const MAX_PAGES = 60;

/**
 * Real preview of the user's PDF pages (rendered locally with pdf.js),
 * stacked and scrollable in the dashboard center. `children` renders as a
 * live overlay on every page — pass a node, or a function (pageIndex) => node
 * for per-page overlays (e.g. page numbers). Accepts a File or raw bytes.
 */
export default function PdfFirstPagePreview({ file = null, bytes = null, label = "Your PDF pages", children = null, layout = "stack", pageFooter = null }) {
  const [pages, setPages] = useState(null);
  const [totalPages, setTotalPages] = useState(0);
  const [failed, setFailed] = useState(false);
  const [locked, setLocked] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setPages(null);
    setFailed(false);
    setLocked(false);
    (async () => {
      const data = bytes ?? (file ? new Uint8Array(await file.arrayBuffer()) : null);
      if (!data) return;
      const rendered = await renderPdfPageCanvases(data, 1);
      if (cancelled) return;
      setTotalPages(rendered.length);
      setPages(
        rendered.slice(0, MAX_PAGES).map((r) => r.canvas.toDataURL("image/jpeg", 0.82))
      );
    })().catch((err) => {
      if (cancelled) return;
      // pdf.js cannot render a password-protected PDF without the
      // password — say so plainly instead of "preview unavailable".
      if (err?.name === "PasswordException" || /password/i.test(err?.message || "")) {
        setLocked(true);
      } else {
        setFailed(true);
      }
    });
    return () => { cancelled = true; };
  }, [file, bytes]);

  if (!pages) {
    if (locked) {
      return (
        <div className="flex min-h-[50dvh] flex-col items-center justify-center gap-3 px-6 text-center text-ink-muted">
          <span className="flex h-20 w-20 items-center justify-center rounded-2xl bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300">
            <Lock className="h-9 w-9" aria-hidden="true" />
          </span>
          <p className="text-base font-semibold text-ink">This PDF is password protected</p>
          <p className="max-w-sm text-sm leading-relaxed">
            Its pages cannot be previewed here while it is locked. Remove
            the password first, then bring the unlocked copy back to this tool.
          </p>
          <Link
            href="/tools/unlock-pdf"
            className="text-sm font-bold text-ink underline underline-offset-2"
          >
            Open Unlock PDF
          </Link>
        </div>
      );
    }
    return (
      <div className="flex min-h-[50dvh] flex-col items-center justify-center gap-3 text-ink-muted">
        <FileText className="h-14 w-14 opacity-50" aria-hidden="true" />
        <p className="text-center text-xs">{failed ? "Preview unavailable for this PDF" : "Rendering your pages…"}</p>
      </div>
    );
  }

  if (layout === "cards") {
    return (
      <div className="flex flex-col items-center gap-4">
        <span className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
          {label} &bull; {totalPages} {totalPages === 1 ? "page" : "pages"}
        </span>
        <div className="grid w-full grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
          {pages.map((url, idx) => (
            <div
              key={idx}
              style={{ containerType: "inline-size" }}
              className="flex flex-col overflow-hidden rounded-xl border border-line bg-white shadow-sm"
            >
              <div className="relative">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={url} alt={`Page ${idx + 1} of your PDF`} className="block aspect-[3/4] w-full object-contain" />
                <span className="absolute left-2 top-2 rounded-full bg-midnight-violet-950/60 px-2 py-0.5 text-[11px] font-bold text-white">
                  {idx + 1}
                </span>
                {typeof children === "function" ? children(idx) : children}
              </div>
              {pageFooter ? (
                <div className="border-t border-line bg-app p-2">{pageFooter(idx)}</div>
              ) : null}
            </div>
          ))}
        </div>
        {totalPages > MAX_PAGES ? (
          <p className="text-xs text-ink-muted">Showing the first {MAX_PAGES} of {totalPages} pages.</p>
        ) : null}
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center gap-6">
      <span className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
        {label} &bull; {totalPages} {totalPages === 1 ? "page" : "pages"}
      </span>
      {pages.map((url, idx) => (
        <div
          key={idx}
          style={{ containerType: "inline-size" }}
          className="relative w-[min(640px,94%)] overflow-hidden rounded-lg border border-line bg-white shadow-md"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={url} alt={`Page ${idx + 1} of your PDF`} className="block w-full" />
          <span className="absolute left-2 top-2 rounded-full bg-midnight-violet-950/60 px-2 py-0.5 text-[11px] font-bold text-white">
            {idx + 1}
          </span>
          {typeof children === "function" ? children(idx) : children}
        </div>
      ))}
      {totalPages > MAX_PAGES ? (
        <p className="text-xs text-ink-muted">Showing the first {MAX_PAGES} of {totalPages} pages.</p>
      ) : null}
    </div>
  );
}
