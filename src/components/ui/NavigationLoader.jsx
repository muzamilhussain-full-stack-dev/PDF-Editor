"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import BrandedLoader from "@/components/ui/BrandedLoader";

const MIN_DISPLAY_MS = 750;
const FADE_MS = 280;
const FAILSAFE_MS = 4000;

/**
 * Shows the branded loader as a centered full-screen overlay on internal
 * navigation, holding it for a minimum time so fast (prefetched) page
 * changes still transition smoothly instead of jumping instantly.
 * Purely visual: it never blocks or delays the actual navigation.
 */
export default function NavigationLoader() {
  const pathname = usePathname();
  const search = useSearchParams()?.toString() ?? "";
  const [phase, setPhase] = useState("hidden"); // hidden | show | leaving
  const startedAtRef = useRef(0);
  const timersRef = useRef([]);

  const clearTimers = () => {
    timersRef.current.forEach(clearTimeout);
    timersRef.current = [];
  };

  // Intercept internal link clicks (capture phase, before Next's router
  // handler) so the overlay appears the moment the user clicks.
  useEffect(() => {
    const onClick = (event) => {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const anchor = event.target.closest?.("a[href]");
      if (!anchor) return;
      if (anchor.target && anchor.target !== "_self") return;
      if (anchor.hasAttribute("download")) return;

      let url;
      try {
        url = new URL(anchor.href, window.location.href);
      } catch {
        return;
      }
      if (url.origin !== window.location.origin) return;
      // Same page (hash-only or identical URL): no navigation, no loader.
      if (url.pathname === window.location.pathname && url.search === window.location.search) return;

      clearTimers();
      startedAtRef.current = Date.now();
      setPhase("show");
      // Never trap the user behind the overlay if navigation is cancelled.
      timersRef.current.push(setTimeout(() => setPhase("hidden"), FAILSAFE_MS));
    };

    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, []);

  // Route changed: keep the loader up for the minimum display time,
  // then fade it out over the already-entered page.
  useEffect(() => {
    if (phase !== "show") return;
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const minDisplay = reduced ? 250 : MIN_DISPLAY_MS;
    const remaining = Math.max(0, minDisplay - (Date.now() - startedAtRef.current));
    const leaveTimer = setTimeout(() => {
      setPhase("leaving");
      timersRef.current.push(setTimeout(() => setPhase("hidden"), FADE_MS));
    }, remaining);
    timersRef.current.push(leaveTimer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname, search]);

  useEffect(() => clearTimers, []);

  if (phase === "hidden") return null;

  return (
    <div className={`dp-nav-loader${phase === "leaving" ? " dp-nav-loader-leaving" : ""}`} aria-hidden={phase === "leaving"}>
      <BrandedLoader label="Loading DocuPulce…" overlay={false} />
    </div>
  );
}
