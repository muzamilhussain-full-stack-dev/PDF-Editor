"use client";

import { useCallback, useRef, useState, useSyncExternalStore } from "react";

/**
 * Adjustable right sidebar width, shared by every tool panel and the
 * PDF editor. Drag the handle on the sidebar's left edge to make it
 * smaller or bigger; the chosen width is remembered on this device.
 * Double-click the handle (or press Home) to reset.
 */
export const SIDEBAR_DEFAULT_WIDTH = 280;
export const SIDEBAR_MIN_WIDTH = 220;
export const SIDEBAR_MAX_WIDTH = 440;
const STORAGE_KEY = "dp-sidebar-width";

const clamp = (w) =>
  Math.min(SIDEBAR_MAX_WIDTH, Math.max(SIDEBAR_MIN_WIDTH, Math.round(w)));

let cachedWidth = null;
const widthListeners = new Set();

function readWidth() {
  if (cachedWidth !== null) return cachedWidth;
  try {
    const saved = Number(window.localStorage.getItem(STORAGE_KEY));
    cachedWidth = saved ? clamp(saved) : SIDEBAR_DEFAULT_WIDTH;
  } catch {
    cachedWidth = SIDEBAR_DEFAULT_WIDTH;
  }
  return cachedWidth;
}

function subscribeWidth(listener) {
  widthListeners.add(listener);
  return () => widthListeners.delete(listener);
}

export function useSidebarWidth() {
  const width = useSyncExternalStore(
    subscribeWidth,
    readWidth,
    () => SIDEBAR_DEFAULT_WIDTH
  );

  const setWidth = useCallback((w) => {
    cachedWidth = clamp(w);
    try {
      window.localStorage.setItem(STORAGE_KEY, String(cachedWidth));
    } catch {
      // ignore
    }
    widthListeners.forEach((listener) => listener());
  }, []);

  const resetWidth = useCallback(
    () => setWidth(SIDEBAR_DEFAULT_WIDTH),
    [setWidth]
  );

  return { width, setWidth, resetWidth };
}

export function SidebarResizeHandle({ width, setWidth, resetWidth }) {
  const dragRef = useRef(null);
  const [dragging, setDragging] = useState(false);

  const onPointerDown = (e) => {
    if (e.button !== undefined && e.button !== 0) return;
    e.preventDefault();
    dragRef.current = { startX: e.clientX, startWidth: width };
    setDragging(true);
    const onMove = (ev) => {
      const drag = dragRef.current;
      if (!drag) return;
      // Sidebar sits on the right: dragging left widens it.
      setWidth(drag.startWidth + (drag.startX - ev.clientX));
    };
    const onUp = () => {
      dragRef.current = null;
      setDragging(false);
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  const onKeyDown = (e) => {
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      setWidth(width + 16);
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      setWidth(width - 16);
    } else if (e.key === "Home") {
      e.preventDefault();
      resetWidth();
    }
  };

  return (
    <div
      className={`dp-props-resize ${dragging ? "dp-props-resize-active" : ""}`}
      role="separator"
      aria-orientation="vertical"
      aria-label="Resize options panel. Drag, or use arrow keys. Double-click to reset."
      aria-valuemin={SIDEBAR_MIN_WIDTH}
      aria-valuemax={SIDEBAR_MAX_WIDTH}
      aria-valuenow={width}
      tabIndex={0}
      title="Drag to resize panel"
      onPointerDown={onPointerDown}
      onDoubleClick={resetWidth}
      onKeyDown={onKeyDown}
    />
  );
}
