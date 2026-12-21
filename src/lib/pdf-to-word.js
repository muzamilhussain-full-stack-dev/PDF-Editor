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
 * Group pdfjs text items of one page into lines.
 * Item: { str, transform: [a,b,c,d,e,f], width, height, fontName, hasEOL }
 * Returns lines top-to-bottom: { y, size, runs: [{ text, bold, italic }] }
 */
export function itemsToLines(items, fontFlags = {}) {
  const placed = items
    .filter((item) => item.str && item.str.trim() !== "")
    .map((item) => {
      const [, b, , d, e, f] = item.transform;
      const size = Math.hypot(b, d) || item.height || 12;
      return {
        text: item.str,
        x: e,
        y: f,
        size,
        width: item.width || 0,
        // pdfjs fontName is an internal id; real bold/italic flags come
        // from the loaded font objects (see PdfToWordTool).
        font: fontFlags[item.fontName]?.family || '',
        bold: Boolean(fontFlags[item.fontName]?.bold),
        italic: Boolean(fontFlags[item.fontName]?.italic),
      };
    })
    .sort((p, q) => q.y - p.y || p.x - q.x);

  const lines = [];
  for (const part of placed) {
    const line = lines.find(
      (candidate) => Math.abs(candidate.y - part.y) <= Math.max(2, part.size * 0.35)
    );
    if (line) {
      line.parts.push(part);
      line.size = Math.max(line.size, part.size);
    } else {
      lines.push({ y: part.y, size: part.size, parts: [part] });
    }
  }

  return lines
    .sort((p, q) => q.y - p.y)
    .map((line) => {
      const parts = line.parts.sort((p, q) => p.x - q.x);
      const runs = [];
      let previous = null;
      for (const part of parts) {
        // Insert a space when there is a visible gap between fragments
        // and neither side already carries one.
        if (previous) {
          const gap = part.x - (previous.x + previous.width);
          const needsSpace =
            gap > part.size * 0.18 &&
            !previous.text.endsWith(" ") &&
            !part.text.startsWith(" ");
          if (needsSpace) {
            const last = runs[runs.length - 1];
            if (last) last.text += " ";
          }
        }
        const last = runs[runs.length - 1];
        if (last && last.bold === part.bold && last.italic === part.italic) {
          last.text += part.text;
        } else {
          runs.push({ text: part.text, bold: part.bold, italic: part.italic, font: part.font, size: part.size });
        }
        previous = part;
      }
      runs.forEach((run) => {
        run.text = run.text.replace(/\s+/g, " ");
      });
      const x = Math.min(...parts.map((part) => part.x));
      const endX = Math.max(...parts.map((part) => part.x + part.width));
      return { y: line.y, x, width: endX - x, size: line.size, runs };
    })
    .filter((line) => line.runs.some((run) => run.text.trim() !== ""));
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
  const font = run.font
    ? `<w:rFonts w:ascii="${escapeXml(run.font)}" w:hAnsi="${escapeXml(run.font)}"/>`
    : "";
  const props = `${font}${run.bold ? "<w:b/>" : ""}${run.italic ? "<w:i/>" : ""}<w:sz w:val="${size}"/>`;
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
  const graphic = `<a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.microsoft.com/office/word/2010/wordprocessingShape"><wps:wsp><wps:cNvSpPr/><wps:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${Math.round(shape.width * EMU_PER_PT)}" cy="${Math.round(shape.height * EMU_PER_PT)}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:solidFill><a:srgbClr val="${fill}"/></a:solidFill><a:ln><a:noFill/></a:ln></wps:spPr><wps:bodyPr/></wps:wsp></a:graphicData></a:graphic>`;
  return `<w:p><w:pPr><w:spacing w:before="0" w:after="0"/></w:pPr>${anchoredXml(shape, graphic)}</w:p>`;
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
      if (sub.type === "rect") {
        const box = bboxOf(sub.points);
        if (box.width > 0.5 && box.height > 0.5 && box.width <= pageWidth + 2 && box.height <= pageHeight + 2) {
          shapes.push({ ...box, color: mode === "stroke" ? strokeColor : fillColor });
        }
      } else if (sub.points.length === 2) {
        const box = bboxOf(sub.points);
        const thickness = Math.max(0.6, lineWidth);
        if (box.width >= box.height && box.width > 2) {
          shapes.push({ x: box.x, top: box.top + box.height / 2 - thickness / 2, width: box.width, height: thickness, color: strokeColor });
        } else if (box.height > 2) {
          shapes.push({ x: box.x + box.width / 2 - thickness / 2, top: box.top, width: thickness, height: box.height, color: strokeColor });
        }
      } else if (sub.points.length > 2 && mode !== "stroke") {
        // Filled polygon (e.g. a rule built from lines): use its bbox
        // only when it is thin, like a horizontal/vertical rule.
        const box = bboxOf(sub.points);
        if ((box.height <= 3 && box.width > 2) || (box.width <= 3 && box.height > 2)) {
          shapes.push({ ...box, color: fillColor });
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
        for (const [op, coords] of segments) {
          if (op === 0) {
            current = { type: "poly", points: [applyMatrix(ctm, coords[0], coords[1])] };
            path.push(current);
          } else if (op === 1) {
            if (!current) { current = { type: "poly", points: [] }; path.push(current); }
            current.points.push(applyMatrix(ctm, coords[0], coords[1]));
          } else if (op === 2 || op === 3) {
            if (current) current.type = "curve";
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
          else if ([OPS.fill, OPS.eoFill, OPS.fillStroke, OPS.eoFillStroke, OPS.closeFillStroke, OPS.closeEOFillStroke].includes(args[0])) flushPath("fill");
          else if (args[0] === OPS.endPath || args[0] === OPS.clip || args[0] === OPS.eoClip) path = [];
        }
        break;
      }
      case OPS.stroke:
      case OPS.closeStroke:
        flushPath("stroke");
        break;
      case OPS.fill:
      case OPS.eoFill:
      case OPS.fillStroke:
      case OPS.eoFillStroke:
      case OPS.closeFillStroke:
      case OPS.closeEOFillStroke:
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
  // Drop shapes that cover (nearly) the whole page in white — page
  // backgrounds that would hide everything in Word.
  const visibleShapes = shapes.filter(
    (shape) =>
      !(
        shape.width > pageWidth * 0.95 &&
        shape.height > pageHeight * 0.95 &&
        shape.color.every((v) => v > 245)
      )
  );
  return { images, shapes: visibleShapes.slice(0, 400) };
}
