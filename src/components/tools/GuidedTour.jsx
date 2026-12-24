"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { CircleHelp, X } from "lucide-react";

/**
 * Small guided tour for tool panels. Shows once per tool (localStorage),
 * with a spotlight on each step target, Skip/Back/Next, and a help button
 * in the panel top bar to replay it any time.
 *
 * steps: [{ selector, title, text }], selector may be a comma list, the
 * first visible match wins. Steps with no visible target are skipped
 * (for example the right sidebar on mobile, where it is off-canvas).
 */
export default function GuidedTour({ tourId, steps }) {
  const [open, setOpen] = useState(false);
  const [index, setIndex] = useState(0);
  const [rect, setRect] = useState(null);
  const storageKey = `dp-tour-seen-${tourId}`;
  const stepsRef = useRef(steps);
  stepsRef.current = steps;

  const findRect = useCallback((step) => {
    if (!step?.selector) return null;
    for (const sel of step.selector.split(",")) {
      const el = document.querySelector(sel.trim());
      if (!el) continue;
      const r = el.getBoundingClientRect();
      const visible =
        r.width > 4 && r.height > 4 &&
        r.right > 8 && r.bottom > 8 &&
        r.left < window.innerWidth - 8 && r.top < window.innerHeight - 8;
      if (visible) return r;
    }
    return null;
  }, []);

  const start = useCallback(() => {
    // Jump to the first step that has a visible target.
    const list = stepsRef.current;
    const first = list.findIndex((s) => findRect(s));
    if (first === -1) return;
    setIndex(first);
    setOpen(true);
  }, [findRect]);

  // Auto-start once per tool, shortly after the panel settles.
  useEffect(() => {
    let seen = false;
    try { seen = window.localStorage.getItem(storageKey) === "1"; } catch {}
    if (seen) return;
    const t = window.setTimeout(start, 700);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storageKey]);

  const finish = useCallback(() => {
    setOpen(false);
    setRect(null);
    try { window.localStorage.setItem(storageKey, "1"); } catch {}
  }, [storageKey]);

  const move = useCallback((dir) => {
    const list = stepsRef.current;
    let next = index + dir;
    while (next >= 0 && next < list.length && !findRect(list[next])) next += dir;
    if (next < 0) return;
    if (next >= list.length) { finish(); return; }
    setIndex(next);
  }, [index, findRect, finish]);

  // Track the current target rect (layout shifts, resize, rotation).
  useEffect(() => {
    if (!open) return;
    const update = () => setRect(findRect(stepsRef.current[index]));
    update();
    const t = window.setInterval(update, 350);
    window.addEventListener("resize", update);
    const onKey = (e) => { if (e.key === "Escape") finish(); };
    window.addEventListener("keydown", onKey);
    return () => {
      window.clearInterval(t);
      window.removeEventListener("resize", update);
      window.removeEventListener("keydown", onKey);
    };
  }, [open, index, findRect, finish]);

  const step = steps[index];
  const isLast = steps.slice(index + 1).every((s) => !findRect(s));
  const visibleCount = steps.filter((s) => findRect(s)).length;
  const visiblePos = steps.slice(0, index + 1).filter((s) => findRect(s)).length;

  // Tooltip placement: beside the spotlight when there is room, else a
  // bottom card (mobile). Always clamped inside the viewport.
  let cardStyle = { left: 16, right: 16, bottom: 16 };
  if (rect && window.innerWidth >= 768) {
    const cardW = 320;
    const spaceRight = window.innerWidth - rect.right;
    const spaceLeft = rect.left;
    const top = Math.min(
      Math.max(rect.top, 16),
      Math.max(window.innerHeight - 240, 16)
    );
    if (spaceRight > cardW + 32) {
      cardStyle = { left: rect.right + 16, top, width: cardW };
    } else if (spaceLeft > cardW + 32) {
      cardStyle = { left: rect.left - cardW - 16, top, width: cardW };
    } else {
      cardStyle = {
        left: Math.min(Math.max(rect.left, 16), window.innerWidth - cardW - 16),
        top: Math.min(rect.bottom + 16, Math.max(window.innerHeight - 240, 16)),
        width: cardW,
      };
    }
  }

  return (
    <>
      <button type="button" onClick={start}
        className="dp-fs-iconbtn ml-auto shrink-0" aria-label="Show guided tour" title="How this panel works">
        <CircleHelp className="h-4 w-4" aria-hidden="true" />
      </button>
      {open && step && rect
        ? createPortal(
            <div className="fixed inset-0 z-[80]" role="dialog" aria-modal="true"
              aria-label={`Guided tour: ${step.title}`}>
              {/* Spotlight */}
              <div aria-hidden="true" className="pointer-events-none fixed rounded-2xl"
                style={{
                  left: rect.left - 6, top: rect.top - 6,
                  width: rect.width + 12, height: rect.height + 12,
                  border: "2px solid #f97316",
                  boxShadow: "0 0 0 9999px rgba(15,30,58,.55)",
                  transition: "all .25s ease",
                }} />
              {/* Card */}
              <div className="fixed rounded-2xl border border-line bg-card p-4 shadow-2xl"
                style={cardStyle}>
                <div className="flex items-start justify-between gap-3">
                  <p className="text-sm font-extrabold text-ink">{step.title}</p>
                  <button type="button" onClick={finish} aria-label="Skip tour"
                    className="shrink-0 rounded-lg p-1 text-ink-muted transition-colors hover:bg-card-hover hover:text-ink">
                    <X className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
                <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">{step.text}</p>
                <div className="mt-4 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5" aria-hidden="true">
                    {Array.from({ length: visibleCount }).map((_, i) => (
                      <span key={i} className={`h-1.5 rounded-full transition-all ${
                        i === visiblePos - 1 ? "w-5 bg-tangerine-dream-500" : "w-1.5 bg-line"}`} />
                    ))}
                  </div>
                  <div className="flex items-center gap-2">
                    <button type="button" onClick={finish}
                      className="rounded-full px-3 py-1.5 text-xs font-bold text-ink-muted transition-colors hover:text-ink">
                      Skip
                    </button>
                    {visiblePos > 1 ? (
                      <button type="button" onClick={() => move(-1)}
                        className="rounded-full border border-line bg-app px-3.5 py-1.5 text-xs font-bold text-ink transition-colors hover:bg-card-hover">
                        Back
                      </button>
                    ) : null}
                    <button type="button" onClick={() => move(1)} autoFocus
                      className="dp-btn-action !px-4 !py-1.5 !text-xs">
                      {isLast ? "Done" : "Next"}
                    </button>
                  </div>
                </div>
              </div>
            </div>,
            document.body
          )
        : null}
    </>
  );
}
