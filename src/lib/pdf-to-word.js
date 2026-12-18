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
          runs.push({ text: part.text, bold: part.bold, italic: part.italic });
        }
        previous = part;
      }
      runs.forEach((run) => {
        run.text = run.text.replace(/\s+/g, " ");
      });
      return { y: line.y, size: line.size, runs };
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
