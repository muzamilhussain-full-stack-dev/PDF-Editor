"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ShieldCheck, SlidersHorizontal, X } from "lucide-react";
import GuidedTour from "@/components/tools/GuidedTour";
import {
  SidebarResizeHandle,
  useSidebarWidth,
} from "@/components/tools/SidebarResize";

/**
 * Full-screen workspace panel shown after a file is selected (same pattern
 * as the Edit PDF editor): slim top bar, scrollable main area with the
 * tool's controls/preview, right info rail on desktop. Warns before
 * closing / browser Back / tab close while work is not downloaded yet.
 * The tool page (intro, guide, SEO content) stays in the DOM behind it.
 */
export default function ToolFullscreenPanel({
  title,
  subtitle = "",
  onClose,
  sidebar = null,
  tourSteps = null,
  children,
}) {
  const [showLeavePopup, setShowLeavePopup] = useState(false);
  const [showSidebar, setShowSidebar] = useState(false);
  const downloadedRef = useRef(false);
  const { width: sidebarWidth, setWidth: setSidebarWidth, resetWidth: resetSidebarWidth } =
    useSidebarWidth();

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);

  useEffect(() => {
    const onBeforeUnload = (e) => {
      if (downloadedRef.current) return;
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    window.history.pushState({ dpToolPanel: true }, "");
    const onPopState = () => {
      if (downloadedRef.current) {
        onClose();
      } else {
        window.history.pushState({ dpToolPanel: true }, "");
        setShowLeavePopup(true);
      }
    };
    window.addEventListener("popstate", onPopState);
    return () => {
      window.removeEventListener("beforeunload", onBeforeUnload);
      window.removeEventListener("popstate", onPopState);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const requestClose = () => {
    if (downloadedRef.current) onClose();
    else setShowLeavePopup(true);
  };

  // Mark work as downloaded when the tool's main download/action runs,
  // so closing afterwards does not warn.
  const onClickCapture = (e) => {
    const btn = e.target.closest?.("button");
    if (!btn || btn.disabled) return;
    const label = btn.textContent || "";
    if (
      /download|merge pdfs|convert to pdf|save|apply/i.test(label) &&
      !/new file|reset|clear/i.test(label)
    ) {
      downloadedRef.current = true;
    }
  };

  return createPortal(
    <div className="dp-fs-editor" role="dialog" aria-label={`${title} workspace`}>
      <div className="dp-fs-topbar">
        <div className="flex min-w-0 items-center gap-1.5">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo.svg" alt="DocuPulce logo" className="h-8 w-8 shrink-0" />
          <div className="min-w-0 leading-tight">
            <p className="truncate text-sm font-extrabold text-ink">{title}</p>
            {subtitle ? (
              <p className="truncate text-xs text-ink-muted">{subtitle}</p>
            ) : null}
          </div>
        </div>
        <GuidedTour
          tourId={title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}
          steps={
            tourSteps || [
              {
                selector: ".dp-fs-main",
                title: "Your file is here",
                text: "This middle area shows your file. Preview it here and check everything looks right before downloading.",
              },
              {
                selector: ".dp-fs-props, [aria-label='Toggle options panel']",
                title: "Options on the side",
                text: "All settings for this tool live in the side panel. On a phone, tap the sliders button at the top to open it.",
              },
              {
                selector: ".dp-fs-props .dp-btn-action, .dp-fs-main .dp-btn-action",
                title: "Download when ready",
                text: "When you are happy, use this button to download your finished file. Everything happens in your browser, your file is never uploaded.",
              },
            ]
          }
        />
        {sidebar ? (
          <button type="button" onClick={() => setShowSidebar((v) => !v)}
            className="dp-fs-iconbtn shrink-0 md:hidden" aria-label="Toggle options panel">
            <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
          </button>
        ) : null}
        <button
          type="button"
          onClick={requestClose}
          aria-label="Close workspace"
          className="dp-fs-iconbtn shrink-0"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <div className="dp-fs-body">
        <div className="dp-fs-main" onClickCapture={onClickCapture}>
          {children}
        </div>
        <SidebarResizeHandle
          width={sidebarWidth}
          setWidth={setSidebarWidth}
          resetWidth={resetSidebarWidth}
        />
        {sidebar ? (
          <aside className={`dp-fs-props ${showSidebar ? "dp-fs-props-open" : ""}`} aria-label="Options" onClickCapture={onClickCapture} style={{ "--dp-props-w": `${sidebarWidth}px` }}>
            {sidebar}
          </aside>
        ) : (
        <aside className="dp-fs-props dp-fs-info" aria-label="About this workspace" style={{ "--dp-props-w": `${sidebarWidth}px` }}>
          <div className="dp-fs-prop">
            <p className="dp-fs-prop-label">{title}</p>
            <p className="text-sm leading-relaxed text-ink-muted">
              Adjust the options, preview your file, then use the highlighted
              download button in the toolbar above your file.
            </p>
          </div>
          <div className="dp-fs-prop">
            <p className="dp-fs-prop-label">Privacy</p>
            <p className="flex items-start gap-1.5 text-sm leading-relaxed text-ink-muted">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-safe" aria-hidden="true" />
              100% private, your file is processed in your browser and never
              uploaded.
            </p>
          </div>
          <button
            type="button"
            onClick={requestClose}
            className="mt-auto rounded-xl border border-line bg-app px-4 py-2.5 text-sm font-semibold text-ink transition-colors hover:bg-card-hover"
          >
            Close workspace
          </button>
        </aside>
        )}
      </div>

      {showLeavePopup ? (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-midnight-violet-950/70 p-4 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-2xl border border-line bg-card p-6 shadow-2xl">
            <h2 className="text-lg font-extrabold text-ink">Are you sure?</h2>
            <p className="mt-2 text-sm leading-relaxed text-ink-muted">
              Your work in this panel will be lost. Download your file first
              if you have not already.
            </p>
            <div className="mt-5 flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowLeavePopup(false)}
                className="dp-btn-action"
              >
                Stay
              </button>
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl border border-line bg-app px-4 py-2.5 text-sm font-semibold text-ink transition-colors hover:bg-card-hover"
              >
                Leave anyway
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>,
    document.body
  );
}
