"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

/**
 * Branded DocuPulce loader.
 * - Default (non-compact): full-screen fixed overlay, perfectly centered
 *   on both axes. Rendered through a portal to <body> so transformed
 *   ancestors (page-enter animation, tool panels) can never offset it
 *   from the viewport center.
 * - compact: small inline spinner for dropzones / buttons.
 */
export default function BrandedLoader({ label = "Loading…", compact = false, hideLabel = false, overlay }) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  const showOverlay = overlay ?? !compact;

  const spinner = (
    <div className={compact ? "dp-loader dp-loader-compact" : "dp-loader"} role="status" aria-label={label}>
      <span className="dp-loader-ring" aria-hidden="true" />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/logo.svg" alt="DocuPulce logo, an orange document page with a white pulse line" className="dp-loader-logo" />
      {!hideLabel && !compact ? <p className="dp-loader-label">{label}</p> : null}
    </div>
  );

  if (!showOverlay) return spinner;

  const overlayEl = (
    <div className="dp-loader-overlay" role="status" aria-live="polite" aria-label={label}>
      {spinner}
    </div>
  );

  return mounted ? createPortal(overlayEl, document.body) : overlayEl;
}
