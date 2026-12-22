import { createZipBlob } from "./zip-store.js";

/**
 * PDF -> Word (.docx) conversion core.
 *
 * Text is pulled from the PDF's own text layer (pdfjs getTextContent),
 * grouped into lines and paragraphs, and written as a real Word document.
 * Headings are detected from font size relative to the body text, bold
 * runs are kept, and each PDF page ends with a page break. Complex
 * layouts (multi-column, tables) are simplified into reading-order
 * paragraphs — this is a text-focused converter, not a layout clone.
 */

function escapeXml(text) {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

/**
 * Map a PDF font (embedded name like "ABCDEE+Calibri-Bold", a pdfjs
 * style family like "sans-serif", and/or the loaded font object's
 * flags) to a Word font family plus bold/italic. Sans must be checked
 * before serif: "sans-serif" contains "serif", which used to turn
 * whole documents into Times New Roman.
 */
export function fontInfoFromName(name = "", styleFamily = "", fontObj = null) {
  const raw = String(name || "").replace(/^[A-Z]{6}\+/, "");
  const lower = `${raw} ${styleFamily || ""}`.toLowerCase();
  const bold =
    Boolean(fontObj?.bold || fontObj?.black) ||
    /bold|black|heavy|semibold|demibold|extrabold|[-_ ]b$/.test(lower) ||
    (fontObj?.weight != null && Number(fontObj.weight) >= 600);
  const italic =
    Boolean(fontObj?.italic) || /italic|oblique/.test(lower);
  let family = "Calibri";
  if (/courier|mono|consolas|menlo/.test(lower)) family = "Courier New";
  else if (/helvetica|arial|liberation ?sans|noto ?sans|roboto|open ?sans|inter|lato|montserrat|poppins|verdana|tahoma|segoe|dejavu ?sans|source ?sans|fira ?sans|ubuntu|arialmt/.test(lower))
    family = "Arial";
  else if (/calibri|carlito/.test(lower)) family = "Calibri";
  else if (/sans/.test(lower)) family = "Arial";
  else if (/times|georgia|garamond|liberation ?serif|noto ?serif|dejavu ?serif|cambria|book ?antiqua|palatino|\bserif\b|roman/.test(lower))
    family = "Times New Roman";
  return { family, bold, italic };
}

/**
 * Walk the operator list and record the fill colour in force for each
 * shown text string, in drawing order. pdfjs text items carry no
 * colour, but the operator list's showText glyphs do pair with the
 * setFillRGBColor ops. Returns [{ text, color: [r,g,b] }].
 */
export function extractTextColors(operatorList, OPS) {
  const shown = [];
  let fill = [0, 0, 0];
  const stack = [];
  const parse = (args) => {
    if (typeof args[0] === "string" && args[0].startsWith("#")) {
      const hex = args[0].slice(1);
      return [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16));
    }
    return args.slice(0, 3).map((v) => (v <= 1 ? v * 255 : v));
  };
  const { fnArray, argsArray } = operatorList;
  for (let i = 0; i < fnArray.length; i += 1) {
    const fn = fnArray[i];
    const args = argsArray[i] || [];
    if (fn === OPS.save) stack.push(fill);
    else if (fn === OPS.restore) fill = stack.pop() || [0, 0, 0];
    else if (fn === OPS.setFillRGBColor) fill = parse(args);
    else if (fn === OPS.setFillGray) fill = [args[0] * 255, args[0] * 255, args[0] * 255];
    else if (fn === OPS.setFillCMYKColor) {
      const [c, m, y, k] = args.map((v) => (v > 1 ? v / 255 : v));
      fill = [255 * (1 - c) * (1 - k), 255 * (1 - m) * (1 - k), 255 * (1 - y) * (1 - k)];
    } else if (
      fn === OPS.showText || fn === OPS.showSpacedText ||
      fn === OPS.nextLineShowText || fn === OPS.nextLineSetSpacingShowText
    ) {
      let text = "";
      const walk = (value) => {
        if (Array.isArray(value)) value.forEach(walk);
        else if (value && typeof value === "object" && value.unicode) text += value.unicode;
        else if (typeof value === "string") text += value;
      };
      walk(args);
      if (text) shown.push({ text, color: [...fill] });
    }
  }
  return shown;
}

/**
 * Assign colours from extractTextColors() to pdfjs text items by
 * aligning the two character streams (both are in drawing order).
 * Sets item.color = [r,g,b] where a match was found.
 */
export function assignTextColors(items, shown) {
  const stream = [];
  for (const entry of shown) {
    for (const ch of entry.text.replace(/\s+/g, "")) {
      stream.push({ ch, color: entry.color });
    }
  }
  let cursor = 0;
  for (const item of items) {
    if (!item.str || !item.str.trim()) continue;
    const chars = item.str.replace(/\s+/g, "");
    if (!chars) continue;
    const counts = new Map();
    let matched = 0;
    for (const ch of chars) {
      // Advance to the next occurrence of this character, but do not
      // scan unboundedly — a mismatch means the streams diverged.
      let probe = cursor;
      while (probe < stream.length && probe < cursor + 40 && stream[probe].ch !== ch) probe += 1;
      if (probe >= stream.length || probe >= cursor + 40) break;
      const key = stream[probe].color.join(",");
      counts.set(key, (counts.get(key) || 0) + 1);
      matched += 1;
      cursor = probe + 1;
    }
    if (matched >= Math.ceil(chars.length / 2) && counts.size) {
      const best = [...counts.entries()].sort((a, b) => b[1] - a[1])[0][0];
      item.color = best.split(",").map(Number);
    }
  }
  return items;
}

const BULLET_MAP = { "\uF0B7": "•", "\uF0A7": "•", "\uF0D8": "•", "\u00B7": "•", "\u2022": "•", "\u25CF": "•", "\u25AA": "•" };
function normalizeText(text) {
  return text.replace(/[\uF0B7\uF0A7\uF0D8\u00B7\u2022\u25CF\u25AA]/g, (ch) => BULLET_MAP[ch] || "•");
}

/**
 * Group pdfjs text items of one page into lines.
 * Item: { str, transform: [a,b,c,d,e,f], width, height, fontName, color? }
 * Returns { lines, rotated } — lines top-to-bottom
 * { y, x, width, size, runs: [{ text, bold, italic, font, size, color }] },
 * rotated = items drawn at an angle (stamp circular text etc.) with
 * their page bbox { x, top, width, height, text } in points, top
 * measured from the page top when pageHeight is given.
 *
 * Parts on the same baseline but separated by a wide horizontal gap
 * (table cells, columns, a heading beside a boxed label) become
 * separate lines at their own x — joining them into one frame is what
 * used to collapse table cells on top of each other.
 */
export function analyzeTextItems(items, fontFlags = {}, pageHeight = 0, options = {}) {
  const rotated = [];
  const placed = [];
  for (const item of items) {
    if (!item.str || item.str.trim() === "") continue;
    const [a, b, c, d, e, f] = item.transform;
    const size = Math.hypot(b, d) || item.height || 12;
    const sin = size ? b / size : 0;
    const flags = fontFlags[item.fontName] || {};
    const part = {
      text: normalizeText(item.str),
      x: e,
      y: f,
      size,
      width: item.width || 0,
      font: flags.family || "Calibri",
      bold: Boolean(flags.bold),
      italic: Boolean(flags.italic),
      color: item.color || null,
    };
    if (Math.abs(sin) > 0.14 || a < 0) {
      // Rotated text (circular stamp lettering, watermarks): keep it
      // out of the editable lines; the caller crops that region of
      // the rendered page as an image instead of scattering letters.
      const wUnits = size ? (item.width || size) / size : 1;
      const corners = [[0, 0], [wUnits, 0], [0, 1], [wUnits, 1]].map(([ux, uy]) => [
        e + a * ux + c * uy,
        f + b * ux + d * uy,
      ]);
      const xs = corners.map((p) => p[0]);
      const ys = corners.map((p) => p[1]);
      rotated.push({
        ...part,
        bbox: {
          x: Math.min(...xs),
          top: pageHeight ? pageHeight - Math.max(...ys) : Math.min(...ys),
          width: Math.max(...xs) - Math.min(...xs),
          height: Math.max(...ys) - Math.min(...ys),
        },
      });
    } else {
      placed.push(part);
    }
  }
  placed.sort((p, q) => q.y - p.y || p.x - q.x);

  const groups = [];
  for (const part of placed) {
    const group = groups.find(
      (candidate) => Math.abs(candidate.y - part.y) <= Math.max(2, part.size * 0.35)
    );
    if (group) {
      group.parts.push(part);
      group.size = Math.max(group.size, part.size);
    } else {
      groups.push({ y: part.y, size: part.size, parts: [part] });
    }
  }

  const lines = [];
  for (const group of groups.sort((p, q) => q.y - p.y)) {
    const parts = group.parts.sort((p, q) => p.x - q.x);
    // Split into column segments at wide horizontal gaps.
    const segments = [];
    let segment = [parts[0]];
    for (let i = 1; i < parts.length; i += 1) {
      const prev = parts[i - 1];
      const gap = parts[i].x - (prev.x + prev.width);
      const wideGap = gap > Math.max(16, parts[i].size * 2);
      // A bullet keeps its hanging indent: bullet and text are
      // separate frames at their own x, so the indent survives.
      const afterBullet = !options.joinBullets && /^[•·]\s*$/.test(prev.text.trim()) && gap > 4;
      if (wideGap || afterBullet) {
        segments.push(segment);
        segment = [parts[i]];
      } else {
        segment.push(parts[i]);
      }
    }
    segments.push(segment);

    for (const segParts of segments) {
      const runs = [];
      let previous = null;
      for (const part of segParts) {
        if (previous) {
          const gap = part.x - (previous.x + previous.width);
          const needsSpace =
            gap > part.size * 0.18 &&
            !previous.text.endsWith(" ") &&
            !part.text.startsWith(" ");
          if (needsSpace && runs.length) runs[runs.length - 1].text += " ";
        }
        const last = runs[runs.length - 1];
        const sameStyle =
          last && last.bold === part.bold && last.italic === part.italic &&
          last.font === part.font && Math.abs(last.size - part.size) < 0.6 &&
          String(last.color) === String(part.color);
        if (sameStyle) {
          last.text += part.text;
        } else {
          runs.push({
            text: part.text, bold: part.bold, italic: part.italic,
            font: part.font, size: part.size, color: part.color,
          });
        }
        previous = part;
      }
      runs.forEach((run) => { run.text = run.text.replace(/\s+/g, " "); });
      if (!runs.some((run) => run.text.trim() !== "")) continue;
      const x = Math.min(...segParts.map((part) => part.x));
      const endX = Math.max(...segParts.map((part) => part.x + part.width));
      lines.push({
        y: group.y, x, width: endX - x,
        size: Math.max(...segParts.map((part) => part.size)), runs,
      });
    }
  }
  return { lines, rotated };
}

export function itemsToLines(items, fontFlags = {}) {
  return analyzeTextItems(items, fontFlags, 0, { joinBullets: true }).lines;
}

function median(values) {
  if (values.length === 0) return 12;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
}

/**
 * Turn one page's lines into blocks: { style: "Heading1"|"Heading2"|"Normal", runs }
 * Lines noticeably larger than the body size become headings; neighbouring
 * body lines with normal line spacing merge into one paragraph.
 */
export function linesToBlocks(lines, bodySize) {
  const blocks = [];
  let paragraph = null;

  const flush = () => {
    if (paragraph) blocks.push(paragraph);
    paragraph = null;
  };

  let previousLine = null;
  for (const line of lines) {
    const ratio = line.size / bodySize;
    if (ratio >= 1.35) {
      flush();
      blocks.push({
        style: ratio >= 1.7 ? "Heading1" : "Heading2",
        runs: line.runs,
      });
      previousLine = line;
      continue;
    }

    const gap = previousLine ? previousLine.y - line.y : Infinity;
    const continues =
      paragraph &&
      previousLine &&
      gap > 0 &&
      gap <= line.size * 1.9 &&
      Math.abs(line.size - previousLine.size) <= bodySize * 0.25;

    if (!continues) {
      flush();
      paragraph = { style: "Normal", runs: [] };
    } else {
      // Join wrapped lines: drop a trailing hyphen, otherwise add a space.
      const lastRun = paragraph.runs[paragraph.runs.length - 1];
      if (lastRun) {
        if (/[A-Za-z]-$/.test(lastRun.text.trimEnd())) {
          lastRun.text = lastRun.text.trimEnd().slice(0, -1);
        } else if (!lastRun.text.endsWith(" ")) {
          lastRun.text += " ";
        }
      }
    }
    for (const run of line.runs) {
      const last = paragraph.runs[paragraph.runs.length - 1];
      if (last && last.bold === run.bold && last.italic === run.italic) {
        last.text += run.text;
      } else {
        paragraph.runs.push({ ...run });
      }
    }
    previousLine = line;
  }
  flush();
  return blocks;
}

/** pages: array of lines arrays (one per PDF page) -> blocks with page breaks. */
export function pagesToBlocks(pagesLines) {
  const allSizes = pagesLines.flatMap((lines) => lines.map((line) => line.size));
  const bodySize = median(allSizes) || 12;
  const blocks = [];
  pagesLines.forEach((lines, index) => {
    blocks.push(...linesToBlocks(lines, bodySize));
    if (index < pagesLines.length - 1) blocks.push({ style: "PageBreak", runs: [] });
  });
  return blocks;
}

function blockToXml(block) {
  if (block.style === "PageBreak") {
    return '<w:p><w:r><w:br w:type="page"/></w:r></w:p>';
  }
  const styleXml =
    block.style === "Normal"
      ? ""
      : `<w:pPr><w:pStyle w:val="${block.style}"/></w:pPr>`;
  const runs = block.runs
    .filter((run) => run.text !== "")
    .map((run) => {
      const props = `${run.bold ? "<w:b/>" : ""}${run.italic ? "<w:i/>" : ""}`;
      const rPr = props ? `<w:rPr>${props}</w:rPr>` : "";
      return `<w:r>${rPr}<w:t xml:space="preserve">${escapeXml(run.text)}</w:t></w:r>`;
    })
    .join("");
  return `<w:p>${styleXml}${runs}</w:p>`;
}

const CONTENT_TYPES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>`;

const RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`;

const DOCUMENT_RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`;

const STYLES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:pPr><w:spacing w:after="160" w:line="276" w:lineRule="auto"/></w:pPr><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri"/><w:sz w:val="22"/></w:rPr></w:style><w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:pPr><w:keepNext/><w:spacing w:before="480" w:after="160"/></w:pPr><w:rPr><w:b/><w:sz w:val="36"/></w:rPr></w:style><w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:basedOn w:val="Normal"/><w:pPr><w:keepNext/><w:spacing w:before="360" w:after="120"/></w:pPr><w:rPr><w:b/><w:sz w:val="28"/></w:rPr></w:style></w:styles>`;

/** Build a .docx Blob from blocks produced by pagesToBlocks. */
export function blocksToDocxBlob(blocks) {
  const encoder = new TextEncoder();
  const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${blocks
    .map(blockToXml)
    .join("")}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134"/></w:sectPr></w:body></w:document>`;

  const zip = createZipBlob([
    { name: "[Content_Types].xml", data: encoder.encode(CONTENT_TYPES) },
    { name: "_rels/.rels", data: encoder.encode(RELS) },
    { name: "word/document.xml", data: encoder.encode(documentXml) },
    { name: "word/styles.xml", data: encoder.encode(STYLES) },
    { name: "word/_rels/document.xml.rels", data: encoder.encode(DOCUMENT_RELS) },
  ]);
  return new Blob([zip], {
    type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  });
}

export function blocksToPlainText(blocks) {
  return blocks
    .filter((block) => block.style !== "PageBreak")
    .map((block) => block.runs.map((run) => run.text).join("").trim())
    .filter(Boolean)
    .join("\n\n");
}

/* ------------------------------------------------------------------ */
/* Layout-preserving conversion                                        */
/*                                                                     */
/* Each PDF page becomes a Word section with the same page size and  */
/* zero margins. Every text line is a frame paragraph anchored at    */
/* its original (x, y) with its original size/bold/italic, so the    */
/* text stays fully editable but sits where it sat in the PDF.       */
/* Extracted images (stamps, logos, photos) and simple vector        */
/* rectangles/lines are anchored drawings at their original         */
/* positions behind the text.                                        */
/* ------------------------------------------------------------------ */

const EMU_PER_PT = 12700;
const TWIPS_PER_PT = 20;

function hexColor(rgb) {
  if (!rgb) return "000000";
  return rgb
    .map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0"))
    .join("")
    .toUpperCase();
}

function runXml(run, lineSize) {
  const size = Math.max(6, Math.round((run.size || lineSize || 11) * 2));
  const fontName = run.font || "Calibri";
  const font = `<w:rFonts w:ascii="${escapeXml(fontName)}" w:hAnsi="${escapeXml(fontName)}"/>`;
  const color = run.color ? `<w:color w:val="${hexColor(run.color)}"/>` : "";
  const props = `${font}${run.bold ? "<w:b/>" : ""}${run.italic ? "<w:i/>" : ""}${color}<w:sz w:val="${size}"/>`;
  return `<w:r><w:rPr>${props}</w:rPr><w:t xml:space="preserve">${escapeXml(run.text)}</w:t></w:r>`;
}

/** One text line as an absolutely positioned frame paragraph. */
function lineFrameXml(line, page) {
  const widthPt = Math.min(page.width - Math.max(0, line.x), line.width * 1.22 + line.size + 6);
  const heightPt = line.size * 1.35;
  const xTw = Math.round(Math.max(0, line.x) * TWIPS_PER_PT);
  // line.y is the baseline in PDF coords (origin bottom-left).
  const topPt = Math.max(0, page.height - line.y - line.size * 0.92);
  const yTw = Math.round(topPt * TWIPS_PER_PT);
  const runs = line.runs.filter((r) => r.text !== "").map((r) => runXml(r, line.size)).join("");
  return `<w:p><w:pPr><w:framePr w:w="${Math.round(widthPt * TWIPS_PER_PT)}" w:h="${Math.round(heightPt * TWIPS_PER_PT)}" w:hSpace="0" w:vSpace="0" w:wrap="none" w:hAnchor="page" w:vAnchor="page" w:x="${xTw}" w:y="${yTw}"/><w:spacing w:before="0" w:after="0" w:line="${Math.round(line.size * 20 * 1.15)}" w:lineRule="exact"/></w:pPr>${runs}</w:p>`;
}

let drawingId = 1;
function anchoredXml({ x, top, width, height }, innerGraphic) {
  const id = drawingId++;
  return `<w:r><w:drawing><wp:anchor simplePos="0" relativeHeight="${id}" behindDoc="1" locked="0" layoutInCell="1" allowOverlap="1"><wp:simplePos x="0" y="0"/><wp:positionH relativeFrom="page"><wp:posOffset>${Math.round(x * EMU_PER_PT)}</wp:posOffset></wp:positionH><wp:positionV relativeFrom="page"><wp:posOffset>${Math.round(top * EMU_PER_PT)}</wp:posOffset></wp:positionV><wp:extent cx="${Math.round(width * EMU_PER_PT)}" cy="${Math.round(height * EMU_PER_PT)}"/><wp:effectExtent l="0" t="0" r="0" b="0"/><wp:wrapNone/><wp:docPr id="${id}" name="Drawing ${id}"/><wp:cNvGraphicFramePr/>${innerGraphic}</wp:anchor></w:drawing></w:r>`;
}

function imageXml(image, relId) {
  const graphic = `<a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="0" name="image"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${relId}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${Math.round(image.width * EMU_PER_PT)}" cy="${Math.round(image.height * EMU_PER_PT)}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic>`;
  return `<w:p><w:pPr><w:spacing w:before="0" w:after="0"/></w:pPr>${anchoredXml(image, graphic)}</w:p>`;
}

function shapeXml(shape) {
  const fill = hexColor(shape.color);
  // A stroked rectangle (boxed label, cell border) is an outline with
  // no fill — filling it used to paint a solid block over the cell.
  const paint = shape.kind === "rect-outline"
    ? `<a:noFill/><a:ln w="${Math.max(1, Math.round((shape.lineWidth || 0.8) * EMU_PER_PT))}"><a:solidFill><a:srgbClr val="${fill}"/></a:solidFill></a:ln>`
    : `<a:solidFill><a:srgbClr val="${fill}"/></a:solidFill><a:ln><a:noFill/></a:ln>`;
  const graphic = `<a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.microsoft.com/office/word/2010/wordprocessingShape"><wps:wsp><wps:cNvSpPr/><wps:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${Math.round(shape.width * EMU_PER_PT)}" cy="${Math.round(shape.height * EMU_PER_PT)}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom>${paint}</wps:spPr><wps:bodyPr/></wps:wsp></a:graphicData></a:graphic>`;
  return `<w:p><w:pPr><w:spacing w:before="0" w:after="0"/></w:pPr>${anchoredXml(shape, graphic)}</w:p>`;
}

/** A detected grid as a real, editable Word table, floated at its
 *  original page position (w:tblpPr) with exact column widths, row
 *  heights, borders and cell shading. */
function tableXml(table) {
  const borderSz = Math.max(2, Math.round((table.borderWidth || 0.8) * 8));
  const border = `<w:top w:val="single" w:sz="${borderSz}" w:space="0" w:color="${hexColor(table.borderColor)}"/><w:left w:val="single" w:sz="${borderSz}" w:space="0" w:color="${hexColor(table.borderColor)}"/><w:bottom w:val="single" w:sz="${borderSz}" w:space="0" w:color="${hexColor(table.borderColor)}"/><w:right w:val="single" w:sz="${borderSz}" w:space="0" w:color="${hexColor(table.borderColor)}"/><w:insideH w:val="single" w:sz="${borderSz}" w:space="0" w:color="${hexColor(table.borderColor)}"/><w:insideV w:val="single" w:sz="${borderSz}" w:space="0" w:color="${hexColor(table.borderColor)}"/>`;
  const grid = table.colWidths
    .map((w) => `<w:gridCol w:w="${Math.round(w * TWIPS_PER_PT)}"/>`)
    .join("");
  const rows = table.cells.map((row, r) => {
    const cells = row.map((cell, c) => {
      const shading = cell.shading
        ? `<w:shd w:val="clear" w:color="auto" w:fill="${hexColor(cell.shading)}"/>`
        : "";
      const paras = (cell.lines.length ? cell.lines : [null]).map((line) => {
        if (!line) return `<w:p><w:pPr><w:spacing w:before="0" w:after="0"/></w:pPr></w:p>`;
        const runs = line.runs.filter((run) => run.text !== "").map((run) => runXml(run, line.size)).join("");
        return `<w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="${Math.round(line.size * 20 * 1.18)}" w:lineRule="exact"/></w:pPr>${runs}</w:p>`;
      }).join("");
      return `<w:tc><w:tcPr><w:tcW w:w="${Math.round(table.colWidths[c] * TWIPS_PER_PT)}" w:type="dxa"/>${shading}<w:vAlign w:val="center"/></w:tcPr>${paras}</w:tc>`;
    }).join("");
    return `<w:tr><w:trPr><w:trHeight w:val="${Math.round(table.rowHeights[r] * TWIPS_PER_PT)}" w:hRule="atLeast"/></w:trPr>${cells}</w:tr>`;
  }).join("");
  return `<w:tbl><w:tblPr><w:tblpPr w:leftFromText="0" w:rightFromText="0" w:topFromText="0" w:bottomFromText="0" w:vertAnchor="page" w:horzAnchor="page" w:tblpX="${Math.round(table.x * TWIPS_PER_PT)}" w:tblpY="${Math.round(table.top * TWIPS_PER_PT)}"/><w:tblW w:w="${Math.round(table.width * TWIPS_PER_PT)}" w:type="dxa"/><w:tblBorders>${border}</w:tblBorders><w:tblLayout w:type="fixed"/><w:tblCellMar><w:top w:w="40" w:type="dxa"/><w:left w:w="110" w:type="dxa"/><w:bottom w:w="40" w:type="dxa"/><w:right w:w="60" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>${grid}</w:tblGrid>${rows}</w:tbl>`;
}

/**
 * pages: [{ width, height, lines, images: [{x,top,width,height,png}],
 *           shapes: [{x,top,width,height,color:[r,g,b]}] }]
 * Coordinates in PDF points; image/shape top measured from page top.
 */
export function layoutPagesToDocxBlob(pages) {
  drawingId = 1;
  const encoder = new TextEncoder();
  const media = [];
  const imageRels = [];
  let relCounter = 2; // rId1 = styles

  const sections = pages.map((page, pageIndex) => {
    const parts = [];
    for (const shape of page.shapes || []) parts.push(shapeXml(shape));
    for (const image of page.images || []) {
      if (!image.png) continue;
      const relId = `rId${relCounter++}`;
      const name = `word/media/image${media.length + 1}.png`;
      media.push({ name, data: image.png });
      imageRels.push(
        `<Relationship Id="${relId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/image${media.length}.png"/>`
      );
      parts.push(imageXml(image, relId));
    }
    for (const table of page.tables || []) parts.push(tableXml(table));
    for (const line of page.lines || []) parts.push(lineFrameXml(line, page));
    const sectPr = `<w:sectPr>${pageIndex < pages.length - 1 ? '<w:type w:val="nextPage"/>' : ""}<w:pgSz w:w="${Math.round(page.width * TWIPS_PER_PT)}" w:h="${Math.round(page.height * TWIPS_PER_PT)}"/><w:pgMar w:top="0" w:right="0" w:bottom="0" w:left="0" w:header="0" w:footer="0" w:gutter="0"/></w:sectPr>`;
    // Section properties ride on a final empty paragraph (except the
    // last section, whose sectPr is a direct child of w:body).
    if (pageIndex < pages.length - 1) {
      parts.push(`<w:p><w:pPr>${sectPr}</w:pPr></w:p>`);
      return { xml: parts.join(""), lastSectPr: "" };
    }
    return { xml: parts.join(""), lastSectPr: sectPr };
  });

  const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture" xmlns:wps="http://schemas.microsoft.com/office/word/2010/wordprocessingShape" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><w:body>${sections.map((s) => s.xml).join("")}${sections.length ? sections[sections.length - 1].lastSectPr : ""}</w:body></w:document>`;

  const contentTypes = CONTENT_TYPES.replace(
    "</Types>",
    '<Default Extension="png" ContentType="image/png"/></Types>'
  );
  const documentRels = DOCUMENT_RELS.replace("</Relationships>", `${imageRels.join("")}</Relationships>`);

  const zip = createZipBlob([
    { name: "[Content_Types].xml", data: encoder.encode(contentTypes) },
    { name: "_rels/.rels", data: encoder.encode(RELS) },
    { name: "word/document.xml", data: encoder.encode(documentXml) },
    { name: "word/styles.xml", data: encoder.encode(STYLES) },
    { name: "word/_rels/document.xml.rels", data: encoder.encode(documentRels) },
    ...media,
  ]);
  return new Blob([zip], {
    type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  });
}

/* ---------------- PNG encoder (stored zlib, no deps) -------------- */

const PNG_CRC_TABLE = (() => {
  const table = new Int32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c;
  }
  return table;
})();

function pngCrc(bytes) {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i += 1) {
    crc = PNG_CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const out = new Uint8Array(12 + data.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, data.length);
  out.set(new TextEncoder().encode(type), 4);
  out.set(data, 8);
  view.setUint32(8 + data.length, pngCrc(out.subarray(4, 8 + data.length)));
  return out;
}

/** rgba -> PNG bytes. Uses CompressionStream when available. */
export async function rgbaToPng(rgba, width, height) {
  const stride = width * 4;
  const raw = new Uint8Array((stride + 1) * height);
  for (let y = 0; y < height; y += 1) {
    raw[y * (stride + 1)] = 0; // filter: none
    raw.set(rgba.subarray(y * stride, (y + 1) * stride), y * (stride + 1) + 1);
  }
  // zlib stream of stored (uncompressed) deflate blocks.
  const blocks = [];
  let offset = 0;
  while (offset < raw.length || blocks.length === 0) {
    const len = Math.min(65535, raw.length - offset);
    const last = offset + len >= raw.length ? 1 : 0;
    const header = new Uint8Array(5);
    header[0] = last;
    header[1] = len & 0xff;
    header[2] = (len >> 8) & 0xff;
    header[3] = ~len & 0xff;
    header[4] = (~len >> 8) & 0xff;
    blocks.push(header, raw.subarray(offset, offset + len));
    offset += len;
    if (last) break;
  }
  let adlerA = 1;
  let adlerB = 0;
  for (let i = 0; i < raw.length; i += 1) {
    adlerA = (adlerA + raw[i]) % 65521;
    adlerB = (adlerB + adlerA) % 65521;
  }
  const adler = new Uint8Array(4);
  new DataView(adler.buffer).setUint32(0, ((adlerB << 16) | adlerA) >>> 0);
  let idatParts = [new Uint8Array([0x78, 0x01]), ...blocks, adler];
  if (typeof CompressionStream !== "undefined") {
    try {
      const stream = new Blob([raw]).stream().pipeThrough(new CompressionStream("deflate"));
      const compressed = new Uint8Array(await new Response(stream).arrayBuffer());
      if (compressed.length) idatParts = [compressed];
    } catch { /* keep stored */ }
  }
  const idatLength = idatParts.reduce((sum, part) => sum + part.length, 0);
  const idat = new Uint8Array(idatLength);
  let pos = 0;
  for (const part of idatParts) {
    idat.set(part, pos);
    pos += part.length;
  }
  const ihdr = new Uint8Array(13);
  const ihdrView = new DataView(ihdr.buffer);
  ihdrView.setUint32(0, width);
  ihdrView.setUint32(4, height);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // colour type RGBA
  const signature = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
  const chunks = [signature, pngChunk("IHDR", ihdr), pngChunk("IDAT", idat), pngChunk("IEND", new Uint8Array(0))];
  const total = chunks.reduce((sum, chunk) => sum + chunk.length, 0);
  const png = new Uint8Array(total);
  pos = 0;
  for (const chunk of chunks) {
    png.set(chunk, pos);
    pos += chunk.length;
  }
  return png;
}

/** pdfjs image object {width,height,data,kind} -> PNG bytes (or null). */
export async function pdfImageToPng(img) {
  if (!img || !img.width || !img.height || !img.data) return null;
  const { width, height, data, kind } = img;
  const rgba = new Uint8Array(width * height * 4);
  if (kind === 3) {
    // RGBA_32BPP
    rgba.set(data.subarray(0, rgba.length));
  } else if (kind === 2) {
    // RGB_24BPP
    for (let i = 0, j = 0; i < width * height; i += 1, j += 3) {
      rgba[i * 4] = data[j];
      rgba[i * 4 + 1] = data[j + 1];
      rgba[i * 4 + 2] = data[j + 2];
      rgba[i * 4 + 3] = 255;
    }
  } else if (kind === 1) {
    // GRAYSCALE_1BPP (packed bits); treat as alpha mask in black.
    const rowBytes = Math.ceil(width / 8);
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const byte = data[y * rowBytes + (x >> 3)] || 0;
        const bit = (byte >> (7 - (x & 7))) & 1;
        const i = (y * width + x) * 4;
        rgba[i + 3] = bit ? 0 : 255;
      }
    }
  } else {
    return null;
  }
  return rgbaToPng(rgba, width, height);
}

/* ------------- Operator-list graphics extraction ------------------ */

function multiplyMatrix(m, n) {
  return [
    m[0] * n[0] + m[1] * n[2],
    m[0] * n[1] + m[1] * n[3],
    m[2] * n[0] + m[3] * n[2],
    m[2] * n[1] + m[3] * n[3],
    m[4] * n[0] + m[5] * n[2] + n[4],
    m[4] * n[1] + m[5] * n[3] + n[5],
  ];
}

function applyMatrix(m, x, y) {
  return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
}

/**
 * Walk a pdfjs operator list and collect placed images and simple
 * vector rectangles/lines. getImage(name) -> Promise<pdfjs image|null>.
 * Returns { images, shapes } in page points, top from page top.
 */
export async function extractGraphics(operatorList, OPS, pageWidth, pageHeight, getImage) {
  const images = [];
  const shapes = [];
  const curves = [];
  let ctm = [1, 0, 0, 1, 0, 0];
  const stack = [];
  let fillColor = [0, 0, 0];
  let strokeColor = [0, 0, 0];
  let lineWidth = 1;
  let path = []; // [{type:'move'|'line'|'rect', points:[[x,y],...]}]
  const colorStack = [];

  const bboxOf = (points) => {
    const xs = points.map((p) => p[0]);
    const ys = points.map((p) => p[1]);
    const x = Math.min(...xs);
    const yBottom = Math.min(...ys);
    const width = Math.max(...xs) - x;
    const height = Math.max(...ys) - yBottom;
    return { x, top: pageHeight - (yBottom + height), width, height };
  };

  const flushPath = (mode) => {
    for (const sub of path) {
      if (sub.type === "curve") {
        // Stamp circles, signature scribbles, logos: record the bbox
        // so the caller can crop that region of the rendered page.
        if (sub.points.length >= 2) {
          const box = bboxOf(sub.points);
          if (box.width > 4 && box.height > 3) {
            curves.push({ ...box, segments: sub.segments || 1 });
          }
        }
        continue;
      }
      if (sub.type === "rect") {
        const box = bboxOf(sub.points);
        if (box.width > 0.5 && box.height > 0.5 && box.width <= pageWidth + 2 && box.height <= pageHeight + 2) {
          if (mode === "stroke") {
            shapes.push({ ...box, kind: "rect-outline", color: strokeColor, lineWidth });
          } else if (mode === "fillStroke") {
            shapes.push({ ...box, kind: "fill", color: fillColor });
            shapes.push({ ...box, kind: "rect-outline", color: strokeColor, lineWidth });
          } else {
            shapes.push({ ...box, kind: "fill", color: fillColor });
          }
        }
      } else if (sub.points.length === 2) {
        const box = bboxOf(sub.points);
        const thickness = Math.max(0.6, lineWidth);
        if (box.width >= box.height && box.width > 2 && box.height <= 3) {
          shapes.push({ x: box.x, top: box.top + box.height / 2 - thickness / 2, width: box.width, height: thickness, kind: "line", color: strokeColor, lineWidth });
        } else if (box.height > 2 && box.width <= 3) {
          shapes.push({ x: box.x + box.width / 2 - thickness / 2, top: box.top, width: thickness, height: box.height, kind: "line", color: strokeColor, lineWidth });
        }
      } else if (sub.points.length > 2) {
        const box = bboxOf(sub.points);
        // Axis-aligned rectangle drawn with lines (common for table
        // cells and boxed labels): treat it as a rect.
        const xs = [...new Set(sub.points.map((p) => Math.round(p[0] * 2) / 2))];
        const ys = [...new Set(sub.points.map((p) => Math.round(p[1] * 2) / 2))];
        if (xs.length <= 2 && ys.length <= 2 && box.width > 2 && box.height > 2) {
          if (mode === "stroke") shapes.push({ ...box, kind: "rect-outline", color: strokeColor, lineWidth });
          else if (mode === "fillStroke") {
            shapes.push({ ...box, kind: "fill", color: fillColor });
            shapes.push({ ...box, kind: "rect-outline", color: strokeColor, lineWidth });
          } else shapes.push({ ...box, kind: "fill", color: fillColor });
        } else if (mode !== "stroke" && ((box.height <= 3 && box.width > 2) || (box.width <= 3 && box.height > 2))) {
          // Filled thin polygon = a rule.
          shapes.push({ ...box, kind: "fill", color: fillColor });
        } else if (mode === "stroke" && sub.points.length >= 5) {
          // Closed polyline approximating a circle/shape (stamp ring).
          curves.push({ ...box, segments: sub.points.length });
        }
      }
    }
    path = [];
  };

  const parseColor = (args) => {
    if (typeof args[0] === "string" && args[0].startsWith("#")) {
      const hex = args[0].slice(1);
      return [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16));
    }
    return args.slice(0, 3).map((v) => (v <= 1 ? v * 255 : v));
  };
  const { fnArray, argsArray } = operatorList;
  for (let i = 0; i < fnArray.length; i += 1) {
    const fn = fnArray[i];
    const args = argsArray[i] || [];
    switch (fn) {
      case OPS.save:
        stack.push(ctm);
        colorStack.push({ fillColor, strokeColor, lineWidth });
        break;
      case OPS.restore:
        ctm = stack.pop() || [1, 0, 0, 1, 0, 0];
        ({ fillColor, strokeColor, lineWidth } = colorStack.pop() || { fillColor, strokeColor, lineWidth });
        break;
      case OPS.transform:
        ctm = multiplyMatrix(args, ctm);
        break;
      case OPS.setFillRGBColor:
        fillColor = parseColor(args);
        break;
      case OPS.setStrokeRGBColor:
        strokeColor = parseColor(args);
        break;
      case OPS.setFillGray:
        fillColor = [args[0] * 255, args[0] * 255, args[0] * 255];
        break;
      case OPS.setFillCMYKColor: {
        const [c, m, y, k] = args.map((v) => (v > 1 ? v / 255 : v));
        fillColor = [255 * (1 - c) * (1 - k), 255 * (1 - m) * (1 - k), 255 * (1 - y) * (1 - k)];
        break;
      }
      case OPS.setStrokeCMYKColor: {
        const [c, m, y, k] = args.map((v) => (v > 1 ? v / 255 : v));
        strokeColor = [255 * (1 - c) * (1 - k), 255 * (1 - m) * (1 - k), 255 * (1 - y) * (1 - k)];
        break;
      }
      case OPS.setStrokeGray:
        strokeColor = [args[0] * 255, args[0] * 255, args[0] * 255];
        break;
      case OPS.setLineWidth:
        lineWidth = args[0];
        break;
      case OPS.constructPath: {
        // pdfjs >= 4: args = [paintOp, [pathData], minMax] where
        // pathData interleaves DrawOPS codes with coordinates.
        // Older: args = [ops, coords, minMax].
        let data = null;
        if (Array.isArray(args[1]) && args[1][0] != null && typeof args[1][0] === "object") {
          data = Array.from(args[1][0]);
        } else if (args[1] && typeof args[1] === "object" && "length" in args[1] && typeof args[0] === "number") {
          data = Array.from(args[1]);
        }
        const segments = [];
        if (data) {
          let cursor = 0;
          while (cursor < data.length) {
            const op = data[cursor++];
            const count = { 0: 2, 1: 2, 2: 6, 3: 4, 4: 0, 5: 4 }[op];
            if (count === undefined) break;
            segments.push([op, data.slice(cursor, cursor + count)]);
            cursor += count;
          }
        } else if (Array.isArray(args[0])) {
          let cursor = 0;
          for (const op of args[0]) {
            const count = { 0: 2, 1: 2, 2: 6, 3: 4, 4: 0, 5: 4 }[op] ?? 0;
            segments.push([op, (args[1] || []).slice(cursor, cursor + count)]);
            cursor += count;
          }
        }
        let current = null;
        let currentPoint = null;
        for (const [op, coords] of segments) {
          if (op === 0) {
            currentPoint = [coords[0], coords[1]];
            current = { type: "poly", points: [applyMatrix(ctm, coords[0], coords[1])] };
            path.push(current);
          } else if (op === 1) {
            if (!current) { current = { type: "poly", points: [] }; path.push(current); }
            currentPoint = [coords[0], coords[1]];
            current.points.push(applyMatrix(ctm, coords[0], coords[1]));
          } else if (op === 2 || op === 3) {
            if (!current) { current = { type: "curve", points: [], segments: 0 }; path.push(current); }
            current.type = "curve";
            current.segments = (current.segments || 0) + 1;
            // Sample the Bézier so the bbox hugs the ink — control
            // points overshoot and would swallow neighbouring text.
            const start = currentPoint || [coords[0], coords[1]];
            const pts = [];
            for (let k = 0; k + 1 < coords.length; k += 2) pts.push([coords[k], coords[k + 1]]);
            for (const t of [0.25, 0.5, 0.75, 1]) {
              let point;
              if (pts.length === 3) {
                const [c1, c2, end] = pts;
                const u = 1 - t;
                point = [
                  u ** 3 * start[0] + 3 * u * u * t * c1[0] + 3 * u * t * t * c2[0] + t ** 3 * end[0],
                  u ** 3 * start[1] + 3 * u * u * t * c1[1] + 3 * u * t * t * c2[1] + t ** 3 * end[1],
                ];
              } else {
                const [c1, end] = pts;
                const u = 1 - t;
                point = [
                  u * u * start[0] + 2 * u * t * c1[0] + t * t * end[0],
                  u * u * start[1] + 2 * u * t * c1[1] + t * t * end[1],
                ];
              }
              current.points.push(applyMatrix(ctm, point[0], point[1]));
            }
            currentPoint = pts[pts.length - 1];
          } else if (op === 4) {
            current = null;
          } else if (op === 5) {
            const [rx, ry, rw, rh] = coords;
            path.push({
              type: "rect",
              points: [
                applyMatrix(ctm, rx, ry),
                applyMatrix(ctm, rx + rw, ry),
                applyMatrix(ctm, rx, ry + rh),
                applyMatrix(ctm, rx + rw, ry + rh),
              ],
            });
            current = null;
          }
        }
        // pdfjs >= 4 carries the paint op inside constructPath.
        if (typeof args[0] === "number") {
          if ([OPS.stroke, OPS.closeStroke].includes(args[0])) flushPath("stroke");
          else if ([OPS.fillStroke, OPS.eoFillStroke, OPS.closeFillStroke, OPS.closeEOFillStroke].includes(args[0])) flushPath("fillStroke");
          else if ([OPS.fill, OPS.eoFill].includes(args[0])) flushPath("fill");
          else if (args[0] === OPS.endPath || args[0] === OPS.clip || args[0] === OPS.eoClip) path = [];
        }
        break;
      }
      case OPS.stroke:
      case OPS.closeStroke:
        flushPath("stroke");
        break;
      case OPS.fillStroke:
      case OPS.eoFillStroke:
      case OPS.closeFillStroke:
      case OPS.closeEOFillStroke:
        flushPath("fillStroke");
        break;
      case OPS.fill:
      case OPS.eoFill:
        flushPath("fill");
        break;
      case OPS.endPath:
        path = [];
        break;
      case OPS.paintImageXObject:
      case OPS.paintImageMaskXObject:
      case OPS.paintInlineImageXObject: {
        const corners = [
          applyMatrix(ctm, 0, 0),
          applyMatrix(ctm, 1, 0),
          applyMatrix(ctm, 0, 1),
          applyMatrix(ctm, 1, 1),
        ];
        const box = bboxOf(corners);
        if (box.width < 2 || box.height < 2) break;
        let img = null;
        if (fn === OPS.paintInlineImageXObject) {
          img = args[0];
        } else {
          try { img = await getImage(args[0]); } catch { img = null; }
        }
        const png = await pdfImageToPng(img);
        if (png) images.push({ ...box, png });
        break;
      }
      default:
        break;
    }
  }
  // Drop pure-white fills (page/cell backgrounds — invisible in Word
  // and they only clutter), and exact duplicates (borders are often
  // drawn twice).
  const seen = new Set();
  const visibleShapes = shapes.filter((shape) => {
    if (shape.kind === "fill" && shape.color.every((v) => v > 250)) return false;
    const key = [shape.kind, shape.x, shape.top, shape.width, shape.height, shape.color.join(",")]
      .map((v) => (typeof v === "number" ? Math.round(v * 2) / 2 : v))
      .join("|");
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  return { images, shapes: visibleShapes.slice(0, 400), curves: curves.slice(0, 200) };
}

/* ---------------- Table detection --------------------------------- */

function clusterCoords(values, tolerance = 2.5) {
  const sorted = [...values].sort((a, b) => a - b);
  const clusters = [];
  for (const value of sorted) {
    const last = clusters[clusters.length - 1];
    if (last && Math.abs(value - last.mean) <= tolerance) {
      last.values.push(value);
      last.mean = last.values.reduce((s, v) => s + v, 0) / last.values.length;
    } else {
      clusters.push({ mean: value, values: [value] });
    }
  }
  return clusters.map((c) => c.mean);
}

/** Segments {vertical, at, from, to, color, lineWidth} from shapes. */
function shapeSegments(shapes) {
  const segments = [];
  for (const shape of shapes) {
    if (shape.kind === "line") {
      if (shape.width >= shape.height) {
        segments.push({ vertical: false, at: shape.top + shape.height / 2, from: shape.x, to: shape.x + shape.width, color: shape.color, lineWidth: shape.lineWidth || shape.height });
      } else {
        segments.push({ vertical: true, at: shape.x + shape.width / 2, from: shape.top, to: shape.top + shape.height, color: shape.color, lineWidth: shape.lineWidth || shape.width });
      }
    } else if (shape.kind === "rect-outline") {
      segments.push(
        { vertical: false, at: shape.top, from: shape.x, to: shape.x + shape.width, color: shape.color, lineWidth: shape.lineWidth || 0.8 },
        { vertical: false, at: shape.top + shape.height, from: shape.x, to: shape.x + shape.width, color: shape.color, lineWidth: shape.lineWidth || 0.8 },
        { vertical: true, at: shape.x, from: shape.top, to: shape.top + shape.height, color: shape.color, lineWidth: shape.lineWidth || 0.8 },
        { vertical: true, at: shape.x + shape.width, from: shape.top, to: shape.top + shape.height, color: shape.color, lineWidth: shape.lineWidth || 0.8 }
      );
    }
  }
  return segments;
}

function coverage(segments, vertical, at, from, to) {
  // Fraction of [from,to] covered by segments on the line `at`.
  const spans = segments
    .filter((s) => s.vertical === vertical && Math.abs(s.at - at) <= 2.5)
    .map((s) => [Math.max(from, s.from), Math.min(to, s.to)])
    .filter(([a, b]) => b > a)
    .sort((a, b) => a[0] - b[0]);
  let covered = 0;
  let cursor = from;
  for (const [a, b] of spans) {
    if (a > cursor) covered += 0;
    if (b > cursor) {
      covered += b - Math.max(a, cursor);
      cursor = b;
    }
  }
  return covered / Math.max(1, to - from);
}

/**
 * Detect grid tables from border line segments and assign the text
 * lines inside them to cells. Returns { tables, lines, shapes } with
 * table lines/borders/shading removed from lines/shapes.
 */
export function detectTables(lines, shapes, page) {
  let remainingLines = [...lines];
  let remainingShapes = [...shapes];
  const tables = [];

  for (let attempt = 0; attempt < 4; attempt += 1) {
    const segments = shapeSegments(remainingShapes);
    const xs = clusterCoords(segments.filter((s) => s.vertical && s.to - s.from >= 14).map((s) => s.at));
    const ys = clusterCoords(segments.filter((s) => !s.vertical && s.to - s.from >= 30).map((s) => s.at));
    let best = null;
    // Candidate borders from segment coordinates; interior grid lines
    // are the coordinates between them that actually span the grid.
    // (A boxed label elsewhere on the page contributes x coordinates
    // that must not poison an otherwise valid table grid.)
    for (let xi = 0; xi < xs.length; xi += 1) {
      for (let xj = xi + 1; xj < xs.length; xj += 1) {
        for (let yi = 0; yi < ys.length; yi += 1) {
          for (let yj = yi + 1; yj < ys.length; yj += 1) {
            const [left, right, top, bottom] = [xs[xi], xs[xj], ys[yi], ys[yj]];
            if (right - left < 60 || bottom - top < 12) continue;
            if (coverage(segments, true, left, top, bottom) <= 0.82) continue;
            if (coverage(segments, true, right, top, bottom) <= 0.82) continue;
            if (coverage(segments, false, top, left, right) <= 0.82) continue;
            if (coverage(segments, false, bottom, left, right) <= 0.82) continue;
            const colXs = [left];
            for (const x of xs) {
              if (x <= left + 2 || x >= right - 2) continue;
              if (coverage(segments, true, x, top, bottom) <= 0.82) continue;
              if (x - colXs[colXs.length - 1] < 18) continue;
              colXs.push(x);
            }
            colXs.push(right);
            if (colXs.length < 3) continue; // need at least 2 columns
            if (right - colXs[colXs.length - 2] < 18) continue;
            const rowYs = [top];
            for (const y of ys) {
              if (y <= top + 2 || y >= bottom - 2) continue;
              if (coverage(segments, false, y, left, right) <= 0.82) continue;
              if (y - rowYs[rowYs.length - 1] < 10) continue;
              rowYs.push(y);
            }
            rowYs.push(bottom);
            if (bottom - rowYs[rowYs.length - 2] < 10) continue;
            const area = (right - left) * (bottom - top);
            // Prefer larger area, then more cells.
            const score = area + (colXs.length - 1) * (rowYs.length - 1);
            if (!best || score > best.score) best = { colXs, rowYs, area, score };
          }
        }
      }
    }
    if (!best) break;
    const { colXs, rowYs } = best;
    const left = colXs[0];
    const right = colXs[colXs.length - 1];
    const top = rowYs[0];
    const bottom = rowYs[rowYs.length - 1];

    const cells = [];
    for (let r = 0; r < rowYs.length - 1; r += 1) {
      const row = [];
      for (let c = 0; c < colXs.length - 1; c += 1) {
        row.push({ lines: [], shading: null });
      }
      cells.push(row);
    }
    const outsideLines = [];
    for (const line of remainingLines) {
      const lineTop = page.height - line.y - line.size;
      const centerY = lineTop + line.size / 2;
      const centerX = line.x + Math.min(line.width, 30) / 2;
      if (centerX > left && centerX < right && centerY > top && centerY < bottom) {
        const c = colXs.findIndex((x, i) => i < colXs.length - 1 && centerX >= x && centerX < colXs[i + 1]);
        const r = rowYs.findIndex((y, i) => i < rowYs.length - 1 && centerY >= y && centerY < rowYs[i + 1]);
        if (r >= 0 && c >= 0) cells[r][c].lines.push(line);
        else outsideLines.push(line);
      } else {
        outsideLines.push(line);
      }
    }
    cells.forEach((row) => row.forEach((cell) => cell.lines.sort((a, b) => b.y - a.y)));

    // Cell shading from filled rects covering most of a cell.
    const outsideShapes = [];
    for (const shape of remainingShapes) {
      const cx = shape.x + shape.width / 2;
      const cy = shape.top + shape.height / 2;
      const inside = cx > left - 2 && cx < right + 2 && cy > top - 2 && cy < bottom + 2;
      if (!inside) { outsideShapes.push(shape); continue; }
      if (shape.kind === "fill") {
        const c = colXs.findIndex((x, i) => i < colXs.length - 1 && cx >= x && cx < colXs[i + 1]);
        const r = rowYs.findIndex((y, i) => i < rowYs.length - 1 && cy >= y && cy < rowYs[i + 1]);
        if (r >= 0 && c >= 0 && shape.width > (colXs[c + 1] - colXs[c]) * 0.5 && shape.height > (rowYs[r + 1] - rowYs[r]) * 0.5) {
          cells[r][c].shading = shape.color;
          continue;
        }
        outsideShapes.push(shape);
      }
      // Border lines / cell outlines inside the grid are drawn by
      // the table itself — drop them.
    }

    const borderSegs = segments.filter((s) => {
      const atIn = s.vertical
        ? colXs.some((x) => Math.abs(s.at - x) <= 2.5)
        : rowYs.some((y) => Math.abs(s.at - y) <= 2.5);
      const spanIn = s.vertical
        ? s.from < bottom && s.to > top
        : s.from < right && s.to > left;
      return atIn && spanIn;
    });
    const borderColor = borderSegs[0]?.color || [0, 0, 0];
    const borderWidth = borderSegs.length
      ? borderSegs.reduce((sum, s) => sum + (s.lineWidth || 0.8), 0) / borderSegs.length
      : 0.8;

    tables.push({
      x: left, top, width: right - left, height: bottom - top,
      colWidths: colXs.slice(1).map((x, i) => x - colXs[i]),
      rowHeights: rowYs.slice(1).map((y, i) => y - rowYs[i]),
      cells, borderColor, borderWidth,
    });
    remainingLines = outsideLines;
    remainingShapes = outsideShapes;
  }
  return { tables, lines: remainingLines, shapes: remainingShapes };
}

/* ---------------- Stamp / signature crop regions ------------------ */

function unionBox(a, b) {
  const x = Math.min(a.x, b.x);
  const top = Math.min(a.top, b.top);
  return {
    x, top,
    width: Math.max(a.x + a.width, b.x + b.width) - x,
    height: Math.max(a.top + a.height, b.top + b.height) - top,
  };
}
function boxesNear(a, b, pad) {
  return (
    a.x - pad < b.x + b.width && b.x - pad < a.x + a.width &&
    a.top - pad < b.top + b.height && b.top - pad < a.top + a.height
  );
}

/**
 * Regions of the rendered page to crop as images: clusters of rotated
 * text (circular stamp lettering) expanded to nearby curve outlines
 * (the stamp rings), plus standalone dense curve clusters with no
 * editable text inside (signatures). Returns { regions, lines } with
 * lines whose centre falls inside a region removed (stamp centre
 * text is part of the crop).
 */
export function findCropRegions(rotated, curves, lines, page) {
  const regions = [];
  // Cluster rotated items.
  const clusters = [];
  for (const item of rotated || []) {
    const hit = clusters.find((cluster) => boxesNear(cluster.box, item.bbox, 16));
    if (hit) {
      hit.box = unionBox(hit.box, item.bbox);
      hit.count += 1;
      hit.chars += item.text.trim().length;
    } else {
      clusters.push({ box: { ...item.bbox }, count: 1, chars: item.text.trim().length });
    }
  }
  for (const cluster of clusters) {
    if (cluster.count < 3 && cluster.chars < 4) continue;
    let box = cluster.box;
    // Grow to include nearby curve outlines (stamp circles).
    for (const curve of curves || []) {
      if (boxesNear(box, curve, 12)) box = unionBox(box, curve);
    }
    regions.push({ ...box, reason: "rotated-text" });
  }
  // Standalone curve clusters (signatures, vector logos).
  const curveClusters = [];
  for (const curve of curves || []) {
    if (regions.some((region) => boxesNear(region, curve, 6))) continue;
    const hit = curveClusters.find((cluster) => boxesNear(cluster.box, curve, 10));
    if (hit) {
      hit.box = unionBox(hit.box, curve);
      hit.segments += curve.segments || 1;
    } else {
      curveClusters.push({ box: { ...curve }, segments: curve.segments || 1 });
    }
  }
  for (const cluster of curveClusters) {
    const { box } = cluster;
    if (cluster.segments < 2) continue;
    if (box.width < 24 || box.height < 10) continue;
    if (box.width > page.width * 0.62 || box.height > page.height * 0.4) continue;
    const textInside = (lines || []).some((line) => {
      const lineTop = page.height - line.y - line.size;
      const cx = line.x + line.width / 2;
      const cy = lineTop + line.size / 2;
      return cx > box.x && cx < box.x + box.width && cy > box.top && cy < box.top + box.height;
    });
    if (textInside) continue;
    regions.push({ ...box, reason: "curves" });
  }
  // Merge overlaps, pad slightly, clamp to page.
  const merged = [];
  for (const region of regions) {
    const hit = merged.find((m) => boxesNear(m, region, 4));
    if (hit) Object.assign(hit, unionBox(hit, region));
    else merged.push({ ...region });
  }
  const finalRegions = merged.map((region) => {
    const x = Math.max(0, region.x - 3);
    const top = Math.max(0, region.top - 3);
    return {
      ...region, x, top,
      width: Math.min(page.width - x, region.width + 6),
      height: Math.min(page.height - top, region.height + 6),
    };
  }).filter((r) => r.width > 8 && r.height > 8);

  const keptLines = (lines || []).filter((line) => {
    const lineTop = page.height - line.y - line.size;
    const cx = line.x + Math.min(line.width, 40) / 2;
    const cy = lineTop + line.size / 2;
    return !finalRegions.some(
      (r) => r.reason === "rotated-text" && cx > r.x && cx < r.x + r.width && cy > r.top && cy < r.top + r.height
    );
  });
  return { regions: finalRegions, lines: keptLines };
}
