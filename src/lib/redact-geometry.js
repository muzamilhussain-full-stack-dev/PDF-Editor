/**
 * Pure geometry helpers for the Redact PDF tool.
 *
 * Redaction boxes are stored normalised to the page (x, y, w, h as
 * fractions of page width/height, origin top-left) so the same box maps
 * cleanly from the on-screen preview to the high-resolution flattened
 * export image, whatever size either is rendered at.
 */

export function clamp01(value) {
  return Math.min(1, Math.max(0, value));
}

/** Build a normalised box from two opposite corners (drag start/end). */
export function boxFromCorners(start, end) {
  const x = clamp01(Math.min(start.x, end.x));
  const y = clamp01(Math.min(start.y, end.y));
  return {
    x,
    y,
    w: clamp01(Math.max(start.x, end.x)) - x,
    h: clamp01(Math.max(start.y, end.y)) - y,
  };
}

/** Move a box by a normalised delta, keeping it fully on the page. */
export function moveBox(box, dx, dy) {
  return {
    ...box,
    x: Math.min(1 - box.w, Math.max(0, box.x + dx)),
    y: Math.min(1 - box.h, Math.max(0, box.y + dy)),
  };
}

/**
 * Map a normalised box onto image pixels. Edges round OUTWARD
 * (floor for the top-left, ceil for the bottom-right) so the painted
 * box always fully covers the area the user marked — never a pixel less.
 */
export function boxToPixels(box, imageWidth, imageHeight) {
  const x = Math.max(0, Math.floor(box.x * imageWidth));
  const y = Math.max(0, Math.floor(box.y * imageHeight));
  const right = Math.min(imageWidth, Math.ceil((box.x + box.w) * imageWidth));
  const bottom = Math.min(
    imageHeight,
    Math.ceil((box.y + box.h) * imageHeight)
  );
  return { x, y, width: Math.max(0, right - x), height: Math.max(0, bottom - y) };
}
