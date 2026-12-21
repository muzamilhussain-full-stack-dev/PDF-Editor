/**
 * Word (.docx) to PDF, entirely in the browser.
 *
 * Primary path (docxToPdfLayout, bottom of file): docx-preview renders the
 * document with its real layout — page size, margins, columns, text boxes,
 * headers/footers, shaded tables, colours — each page is captured at high
 * resolution and placed on a same-size PDF page, so the format does not
 * change. Fonts that are not on the device are substituted with the closest
 * available match.
 *
 * Fallback path (docxToPdf): a .docx is a zip of XML; we read the zip
 * ourselves, parse word/document.xml and lay the text out with pdf-lib.
 * Used only if the layout renderer fails on a file.
 */

const EMU_PER_POINT = 12700;

async function inflateRaw(bytes) {
  const stream = new Blob([bytes])
    .stream()
    .pipeThrough(new DecompressionStream("deflate-raw"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/** Read a zip archive into a Map of name -> Uint8Array. */
export async function unzipDocx(arrayBuffer) {
  const bytes = new Uint8Array(arrayBuffer);
  const view = new DataView(arrayBuffer);
  // Find End Of Central Directory record (scan from the end).
  let eocd = -1;
  for (let i = bytes.length - 22; i >= 0 && i > bytes.length - 66000; i -= 1) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error("not-a-zip");
  const count = view.getUint16(eocd + 10, true);
  let offset = view.getUint32(eocd + 16, true);
  const decoder = new TextDecoder();
  const files = new Map();
  for (let n = 0; n < count; n += 1) {
    if (view.getUint32(offset, true) !== 0x02014b50) break;
    const method = view.getUint16(offset + 10, true);
    const compressedSize = view.getUint32(offset + 20, true);
    const nameLength = view.getUint16(offset + 28, true);
    const extraLength = view.getUint16(offset + 30, true);
    const commentLength = view.getUint16(offset + 32, true);
    const localOffset = view.getUint32(offset + 42, true);
    const name = decoder.decode(
      bytes.subarray(offset + 46, offset + 46 + nameLength)
    );
    const localNameLength = view.getUint16(localOffset + 26, true);
    const localExtraLength = view.getUint16(localOffset + 28, true);
    const dataStart = localOffset + 30 + localNameLength + localExtraLength;
    const compressed = bytes.subarray(dataStart, dataStart + compressedSize);
    if (method === 0) files.set(name, new Uint8Array(compressed));
    else if (method === 8) files.set(name, await inflateRaw(compressed));
    offset += 46 + nameLength + extraLength + commentLength;
  }
  return files;
}

function parseXml(bytes) {
  if (!bytes) return null;
  return new DOMParser().parseFromString(
    new TextDecoder().decode(bytes),
    "application/xml"
  );
}

function childrenByLocalName(node, name) {
  return Array.from(node.childNodes).filter(
    (child) => child.nodeType === 1 && child.localName === name
  );
}
function firstByLocalName(node, name) {
  return childrenByLocalName(node, name)[0] || null;
}
function attr(node, name) {
  if (!node) return null;
  for (const a of node.attributes || []) {
    if (a.localName === name) return a.value;
  }
  return null;
}
function descendantsByLocalName(node, name) {
  return Array.from(node.getElementsByTagName("*")).filter(
    (el) => el.localName === name
  );
}

function parseStyles(xml) {
  const styles = new Map();
  if (!xml) return styles;
  for (const style of descendantsByLocalName(xml, "style")) {
    const id = attr(style, "styleId");
    if (!id) continue;
    const nameEl = firstByLocalName(style, "name");
    const basedOnEl = firstByLocalName(style, "basedOn");
    const rPr = firstByLocalName(style, "rPr");
    const pPr = firstByLocalName(style, "pPr");
    const szEl = rPr && firstByLocalName(rPr, "sz");
    const jcEl = pPr && firstByLocalName(pPr, "jc");
    styles.set(id, {
      name: (attr(nameEl, "val") || id).toLowerCase(),
      basedOn: attr(basedOnEl, "val"),
      size: szEl ? Number(attr(szEl, "val")) / 2 : null,
      bold: !!(rPr && firstByLocalName(rPr, "b")),
      italic: !!(rPr && firstByLocalName(rPr, "i")),
      align: attr(jcEl, "val"),
    });
  }
  return styles;
}

function resolveStyle(styles, id, seen = new Set()) {
  if (!id || seen.has(id)) return {};
  seen.add(id);
  const style = styles.get(id);
  if (!style) return {};
  const parent = resolveStyle(styles, style.basedOn, seen);
  return {
    name: style.name || parent.name,
    size: style.size ?? parent.size ?? null,
    bold: style.bold || parent.bold || false,
    italic: style.italic || parent.italic || false,
    align: style.align || parent.align || null,
  };
}

function parseNumbering(xml) {
  // numId -> "bullet" | "decimal" (level 0 format is enough for our layout)
  const formats = new Map();
  if (!xml) return formats;
  const abstractFormats = new Map();
  for (const abs of descendantsByLocalName(xml, "abstractNum")) {
    const id = attr(abs, "abstractNumId");
    const lvl = firstByLocalName(abs, "lvl");
    const fmt = lvl && firstByLocalName(lvl, "numFmt");
    abstractFormats.set(id, attr(fmt, "val") || "bullet");
  }
  for (const num of descendantsByLocalName(xml, "num")) {
    const id = attr(num, "numId");
    const absRef = firstByLocalName(num, "abstractNumId");
    formats.set(id, abstractFormats.get(attr(absRef, "val")) || "bullet");
  }
  return formats;
}

function parseParagraph(p, ctx) {
  const pPr = firstByLocalName(p, "pPr");
  const styleEl = pPr && firstByLocalName(pPr, "pStyle");
  const style = resolveStyle(ctx.styles, attr(styleEl, "val"));
  const jcEl = pPr && firstByLocalName(pPr, "jc");
  const align = attr(jcEl, "val") || style.align || "left";
  const numPr = pPr && firstByLocalName(pPr, "numPr");
  let list = null;
  if (numPr) {
    const numIdEl = firstByLocalName(numPr, "numId");
    const ilvlEl = firstByLocalName(numPr, "ilvl");
    const format = ctx.numbering.get(attr(numIdEl, "val")) || "bullet";
    list = {
      ordered: format !== "bullet" && format !== "none",
      level: Math.min(Number(attr(ilvlEl, "val") || 0), 3),
    };
  }
  const headingMatch = /heading\s*([1-6])/.exec(style.name || "");
  const runs = [];
  const images = [];
  const walkRuns = (node) => {
    for (const child of node.childNodes) {
      if (child.nodeType !== 1) continue;
      if (child.localName === "r") {
        const rPr = firstByLocalName(child, "rPr");
        const szEl = rPr && firstByLocalName(rPr, "sz");
        const colorEl = rPr && firstByLocalName(rPr, "color");
        const runStyle = {
          bold: style.bold || !!(rPr && firstByLocalName(rPr, "b")),
          italic: style.italic || !!(rPr && firstByLocalName(rPr, "i")),
          underline: !!(rPr && firstByLocalName(rPr, "u")),
          size: szEl ? Number(attr(szEl, "val")) / 2 : style.size,
          color: attr(colorEl, "val"),
        };
        for (const part of child.childNodes) {
          if (part.nodeType !== 1) continue;
          if (part.localName === "t") {
            runs.push({ text: part.textContent, ...runStyle });
          } else if (part.localName === "tab") {
            runs.push({ text: "    ", ...runStyle });
          } else if (part.localName === "br" || part.localName === "cr") {
            runs.push({ text: "\n", ...runStyle });
          } else if (part.localName === "drawing" || part.localName === "pict") {
            const blip = descendantsByLocalName(part, "blip")[0];
            const embed = attr(blip, "embed");
            const extent = descendantsByLocalName(part, "extent")[0];
            const target = ctx.rels.get(embed);
            if (target && ctx.files.has(target)) {
              images.push({
                bytes: ctx.files.get(target),
                name: target,
                widthPt: extent
                  ? Number(attr(extent, "cx")) / EMU_PER_POINT
                  : null,
                heightPt: extent
                  ? Number(attr(extent, "cy")) / EMU_PER_POINT
                  : null,
              });
            }
          }
        }
      } else if (child.localName === "hyperlink" || child.localName === "smartTag") {
        walkRuns(child);
      }
    }
  };
  walkRuns(p);
  return {
    type: "paragraph",
    align,
    list,
    heading: headingMatch ? Number(headingMatch[1]) : null,
    styleSize: style.size,
    runs,
    images,
  };
}

function parseTable(tbl, ctx) {
  const grid = firstByLocalName(tbl, "tblGrid");
  const colWidths = grid
    ? childrenByLocalName(grid, "gridCol").map(
        (c) => Number(attr(c, "w") || 0) / 20
      )
    : [];
  const rows = childrenByLocalName(tbl, "tr").map((tr) =>
    childrenByLocalName(tr, "tc").map((tc) => ({
      paragraphs: childrenByLocalName(tc, "p").map((p) =>
        parseParagraph(p, ctx)
      ),
    }))
  );
  return { type: "table", colWidths, rows };
}

export async function parseDocx(arrayBuffer) {
  const files = await unzipDocx(arrayBuffer);
  const documentXml = parseXml(files.get("word/document.xml"));
  if (!documentXml) throw new Error("not-a-docx");
  const rels = new Map();
  const relsXml = parseXml(files.get("word/_rels/document.xml.rels"));
  if (relsXml) {
    for (const rel of descendantsByLocalName(relsXml, "Relationship")) {
      const target = attr(rel, "Target") || "";
      rels.set(
        attr(rel, "Id"),
        target.startsWith("/") ? target.slice(1) : `word/${target}`
      );
    }
  }
  const ctx = {
    files,
    rels,
    styles: parseStyles(parseXml(files.get("word/styles.xml"))),
    numbering: parseNumbering(parseXml(files.get("word/numbering.xml"))),
  };
  const body = descendantsByLocalName(documentXml, "body")[0];
  const blocks = [];
  for (const child of body.childNodes) {
    if (child.nodeType !== 1) continue;
    if (child.localName === "p") blocks.push(parseParagraph(child, ctx));
    else if (child.localName === "tbl") blocks.push(parseTable(child, ctx));
  }
  const wordCount = blocks.reduce((sum, block) => {
    const text =
      block.type === "paragraph"
        ? block.runs.map((r) => r.text).join(" ")
        : block.rows
            .flat()
            .flatMap((cell) => cell.paragraphs)
            .flatMap((p) => p.runs.map((r) => r.text))
            .join(" ");
    return sum + (text.trim() ? text.trim().split(/\s+/).length : 0);
  }, 0);
  return { blocks, wordCount };
}

const CHAR_MAP = {
  "‘": "'", "’": "'", "“": '"', "”": '"', "–": "-", "—": "-",
  "…": "...", " ": " ", "•": "-", "✓": "v", "→": "->",
};
function sanitize(text) {
  return Array.from(text)
    .map((ch) => {
      if (CHAR_MAP[ch]) return CHAR_MAP[ch];
      const code = ch.codePointAt(0);
      // WinAnsi range supported by pdf-lib standard fonts.
      return code < 256 ? ch : "?";
    })
    .join("");
}

function hexColor(hex, rgb) {
  if (!hex || hex === "auto" || hex.length !== 6) return rgb(0.1, 0.1, 0.14);
  const n = parseInt(hex, 16);
  return rgb(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
}

export async function docxToPdf(arrayBuffer, { pageSize = "a4" } = {}) {
  const { blocks, wordCount } = await parseDocx(arrayBuffer);
  const { PDFDocument, StandardFonts, rgb } = await import("pdf-lib");
  const doc = await PDFDocument.create();
  const fonts = {
    regular: await doc.embedFont(StandardFonts.Helvetica),
    bold: await doc.embedFont(StandardFonts.HelveticaBold),
    italic: await doc.embedFont(StandardFonts.HelveticaOblique),
    boldItalic: await doc.embedFont(StandardFonts.HelveticaBoldOblique),
  };
  const fontFor = (run) =>
    run.bold && run.italic
      ? fonts.boldItalic
      : run.bold
        ? fonts.bold
        : run.italic
          ? fonts.italic
          : fonts.regular;

  const [pageWidth, pageHeight] =
    pageSize === "letter" ? [612, 792] : [595.28, 841.89];
  const margin = 56;
  const contentWidth = pageWidth - margin * 2;
  let page = doc.addPage([pageWidth, pageHeight]);
  let y = pageHeight - margin;

  const ensureSpace = (needed) => {
    if (y - needed < margin) {
      page = doc.addPage([pageWidth, pageHeight]);
      y = pageHeight - margin;
    }
  };

  const HEADING_SIZES = { 1: 22, 2: 17, 3: 14, 4: 12.5, 5: 11.5, 6: 11 };
  const listCounters = new Map();

  function layoutLines(runs, baseSize, maxWidth) {
    // Tokenize into words keeping run styles, then wrap.
    const tokens = [];
    for (const run of runs) {
      const size = run.size || baseSize;
      const parts = sanitize(run.text).split(/(\s+)/);
      for (const part of parts) {
        if (!part) continue;
        if (part.includes("\n")) {
          const segments = part.split("\n");
          segments.forEach((seg, i) => {
            if (seg) tokens.push({ ...run, text: seg, size });
            if (i < segments.length - 1) tokens.push({ newline: true });
          });
        } else {
          tokens.push({ ...run, text: part, size });
        }
      }
    }
    const lines = [];
    let line = [];
    let lineWidth = 0;
    const widthOf = (token) =>
      fontFor(token).widthOfTextAtSize(token.text, token.size);
    for (const token of tokens) {
      if (token.newline) {
        lines.push(line);
        line = [];
        lineWidth = 0;
        continue;
      }
      const w = widthOf(token);
      const isSpace = /^\s+$/.test(token.text);
      if (!isSpace && lineWidth + w > maxWidth && line.length) {
        lines.push(line);
        line = [];
        lineWidth = 0;
      }
      if (isSpace && line.length === 0) continue;
      line.push(token);
      lineWidth += w;
    }
    if (line.length) lines.push(line);
    return lines.map((tokensInLine) => {
      const trimmed = [...tokensInLine];
      while (trimmed.length && /^\s+$/.test(trimmed[trimmed.length - 1].text))
        trimmed.pop();
      return {
        tokens: trimmed,
        width: trimmed.reduce((sum, t) => sum + widthOf(t), 0),
        height:
          Math.max(baseSize, ...trimmed.map((t) => t.size)) * 1.32,
      };
    });
  }

  async function drawImage(image, indent) {
    try {
      const isPng = image.name.toLowerCase().endsWith(".png");
      const embedded = isPng
        ? await doc.embedPng(image.bytes)
        : await doc.embedJpg(image.bytes);
      let width = image.widthPt || embedded.width;
      let height = image.heightPt || embedded.height;
      const maxWidth = contentWidth - indent;
      if (width > maxWidth) {
        height *= maxWidth / width;
        width = maxWidth;
      }
      if (height > pageHeight - margin * 2) {
        width *= (pageHeight - margin * 2) / height;
        height = pageHeight - margin * 2;
      }
      ensureSpace(height + 8);
      page.drawImage(embedded, {
        x: margin + indent,
        y: y - height,
        width,
        height,
      });
      y -= height + 8;
    } catch {
      // Unsupported image format (emf/wmf/gif): skip rather than fail.
    }
  }

  async function drawParagraph(block, { indent = 0, maxWidth = contentWidth } = {}) {
    const baseSize = block.heading
      ? HEADING_SIZES[block.heading]
      : block.styleSize || 11;
    let prefix = "";
    let listIndent = 0;
    if (block.list) {
      listIndent = 18 + block.list.level * 18;
      if (block.list.ordered) {
        const key = block.list.level;
        const next = (listCounters.get(key) || 0) + 1;
        listCounters.set(key, next);
        prefix = `${next}. `;
      } else {
        prefix = "- ";
      }
    } else {
      listCounters.clear();
    }
    const runs = prefix
      ? [{ text: prefix, bold: false, italic: false, size: baseSize }, ...block.runs]
      : block.runs;
    const hasText = runs.some((r) => r.text.trim());
    if (hasText) {
      if (block.heading) y -= 6;
      const lines = layoutLines(runs, baseSize, maxWidth - listIndent);
      for (const line of lines) {
        ensureSpace(line.height);
        let x = margin + indent + listIndent;
        if (block.align === "center")
          x += (maxWidth - listIndent - line.width) / 2;
        else if (block.align === "right" || block.align === "end")
          x += maxWidth - listIndent - line.width;
        const baseline = y - line.height / 1.32;
        for (const token of line.tokens) {
          const font = fontFor(token);
          page.drawText(token.text, {
            x,
            y: baseline,
            size: token.size,
            font,
            color: hexColor(token.color, rgb),
          });
          if (token.underline) {
            const w = font.widthOfTextAtSize(token.text, token.size);
            page.drawLine({
              start: { x, y: baseline - 2 },
              end: { x: x + w, y: baseline - 2 },
              thickness: 0.6,
              color: hexColor(token.color, rgb),
            });
          }
          x += font.widthOfTextAtSize(token.text, token.size);
        }
        y -= line.height;
      }
      y -= block.heading ? 6 : 4;
    } else if (!block.images.length) {
      y -= baseSize * 0.7;
    }
    for (const image of block.images) {
      await drawImage(image, indent + listIndent);
    }
  }

  async function drawTable(block) {
    listCounters.clear();
    const colCount = Math.max(...block.rows.map((r) => r.length), 1);
    let widths = block.colWidths.slice(0, colCount);
    const total = widths.reduce((a, b) => a + b, 0);
    if (!total || widths.length < colCount) {
      widths = Array.from({ length: colCount }, () => contentWidth / colCount);
    } else {
      widths = widths.map((w) => (w / total) * contentWidth);
    }
    const cellPadding = 5;
    for (const row of block.rows) {
      // Measure row height from wrapped cell text.
      const cellLines = row.map((cell, i) =>
        cell.paragraphs.flatMap((p) =>
          layoutLines(
            p.runs.length ? p.runs : [{ text: " ", size: 10.5 }],
            p.styleSize || 10.5,
            widths[i] - cellPadding * 2
          )
        )
      );
      const rowHeight =
        Math.max(
          18,
          ...cellLines.map((lines) =>
            lines.reduce((sum, l) => sum + l.height, cellPadding * 2)
          )
        );
      ensureSpace(rowHeight);
      let x = margin;
      row.forEach((cell, i) => {
        page.drawRectangle({
          x,
          y: y - rowHeight,
          width: widths[i],
          height: rowHeight,
          borderColor: rgb(0.75, 0.77, 0.82),
          borderWidth: 0.6,
        });
        let cellY = y - cellPadding;
        for (const line of cellLines[i]) {
          let textX = x + cellPadding;
          const baseline = cellY - line.height / 1.32;
          for (const token of line.tokens) {
            const font = fontFor(token);
            page.drawText(token.text, {
              x: textX,
              y: baseline,
              size: token.size,
              font,
              color: hexColor(token.color, rgb),
            });
            textX += font.widthOfTextAtSize(token.text, token.size);
          }
          cellY -= line.height;
        }
        x += widths[i];
      });
      y -= rowHeight;
    }
    y -= 8;
  }

  for (const block of blocks) {
    if (block.type === "table") await drawTable(block);
    else await drawParagraph(block);
  }

  const bytes = await doc.save();
  return { bytes, pageCount: doc.getPageCount(), blocks, wordCount };
}

/**
 * Word sections inherit headers/footers from the previous section when they
 * do not define their own (a continuous two-column section, for example).
 * docx-preview does not implement that inheritance, so copy any missing
 * header/footer references into each section before rendering.
 */
async function inheritHeaderFooterRefs(arrayBuffer) {
  try {
    const { unzipSync, zipSync } = await import("fflate");
    const files = unzipSync(new Uint8Array(arrayBuffer));
    const documentXml = files["word/document.xml"];
    if (!documentXml) return arrayBuffer;
    const xml = new DOMParser().parseFromString(
      new TextDecoder().decode(documentXml),
      "application/xml"
    );
    const sectPrs = Array.from(xml.getElementsByTagName("*")).filter(
      (el) => el.localName === "sectPr"
    );
    if (sectPrs.length < 2) return arrayBuffer;
    const refsOf = (sectPr, name) =>
      Array.from(sectPr.childNodes).filter(
        (n) => n.nodeType === 1 && n.localName === name
      );
    let changed = false;
    for (const name of ["headerReference", "footerReference"]) {
      const source = sectPrs.find((sp) => refsOf(sp, name).length);
      if (!source) continue;
      for (const sectPr of sectPrs) {
        if (refsOf(sectPr, name).length) continue;
        for (const ref of refsOf(source, name)) {
          sectPr.insertBefore(ref.cloneNode(true), sectPr.firstChild);
        }
        changed = true;
      }
    }
    if (!changed) return arrayBuffer;
    files["word/document.xml"] = new TextEncoder().encode(
      new XMLSerializer().serializeToString(xml)
    );
    return zipSync(files, { level: 6 }).buffer;
  } catch {
    return arrayBuffer;
  }
}

/**
 * Layout-preserving conversion: render the DOCX with docx-preview (sections,
 * columns, text boxes, headers/footers, tables with shading, colours and
 * exact-ish fonts/sizes), capture each rendered page at high resolution, and
 * place it on a PDF page of the document's own size. Capture uses
 * html-to-image (browser-rendered SVG) because html2canvas misplaced table
 * cell text in testing. Falls back to the text-flow renderer above if
 * anything fails.
 */
export async function docxToPdfLayout(arrayBuffer) {
  const [{ renderAsync }, { toCanvas }, { PDFDocument }] = await Promise.all([
    import("docx-preview"),
    import("html-to-image"),
    import("pdf-lib"),
  ]);

  const host = document.createElement("div");
  host.setAttribute("aria-hidden", "true");
  host.style.cssText =
    "position:fixed;left:-10000px;top:0;background:#ffffff;color:#000000;z-index:-1;";
  document.body.appendChild(host);
  try {
    const renderBuffer = await inheritHeaderFooterRefs(arrayBuffer);
    await renderAsync(new Blob([renderBuffer]), host, host, {
      inWrapper: true,
      ignoreWidth: false,
      ignoreHeight: false,
      ignoreFonts: false,
      breakPages: true,
      renderHeaders: true,
      renderFooters: true,
      renderFootnotes: true,
      renderEndnotes: true,
      useBase64URL: true,
      experimental: true,
      // Must be false: with true, docx-preview starts a new page after every
      // section, so continuous sections (e.g. a two-column block mid-page)
      // would each land on their own page. With false, Word's saved page
      // breaks still paginate the document.
      ignoreLastRenderedPageBreak: false,
    });
    if (document.fonts?.ready) {
      await Promise.race([
        document.fonts.ready,
        new Promise((r) => setTimeout(r, 1500)),
      ]);
    }
    // Wait for embedded images to decode so they are captured, not blank.
    await Promise.all(
      Array.from(host.querySelectorAll("img")).map((img) =>
        img.complete
          ? Promise.resolve()
          : Promise.race([
              new Promise((r) => {
                img.onload = r;
                img.onerror = r;
              }),
              new Promise((r) => setTimeout(r, 2000)),
            ])
      )
    );
    // If a document font is missing on this device, fall back within the
    // same family type (serif stays serif, sans stays sans) instead of the
    // browser default.
    const SERIF = /times|georgia|cambria|garamond|book antiqua|palatino|serif/i;
    for (const el of host.querySelectorAll("[style]")) {
      const family = el.style.fontFamily;
      if (family && !family.includes(",")) {
        el.style.fontFamily = SERIF.test(family)
          ? `${family}, "Times New Roman", Georgia, serif`
          : `${family}, Calibri, Arial, Helvetica, sans-serif`;
      }
    }

    // docx-preview renders a Word text box as SVG text without the box
    // itself; draw the shape's fill/border behind the text.
    for (const svg of host.querySelectorAll("svg")) {
      const group = svg.querySelector("g");
      if (!group || !svg.querySelector("foreignObject")) continue;
      const rect = document.createElementNS(
        "http://www.w3.org/2000/svg",
        "rect"
      );
      rect.setAttribute("x", "0");
      rect.setAttribute("y", "0");
      rect.setAttribute("width", "100%");
      rect.setAttribute("height", "100%");
      rect.setAttribute("fill", group.getAttribute("fill") || "#ffffff");
      const stroke = group.getAttribute("stroke");
      if (stroke) {
        rect.setAttribute("stroke", stroke);
        rect.setAttribute(
          "stroke-width",
          group.getAttribute("stroke-width") || "1"
        );
      }
      group.insertBefore(rect, group.firstChild);
      // Float the box so body text wraps around it like Word's square wrap,
      // instead of running underneath the absolutely-positioned shape.
      const marginLeft = parseFloat(svg.style.marginLeft) || 0;
      const boxWidth = parseFloat(svg.style.width) || 0;
      svg.style.position = "relative";
      svg.style.float = marginLeft > boxWidth ? "right" : "left";
      svg.style.margin = "0 0 8pt 12pt";
      if (svg.style.float === "left") svg.style.margin = "0 12pt 8pt 0";
      svg.style.zIndex = "2";
    }

    const sections = Array.from(host.querySelectorAll("section.docx"));
    if (!sections.length) throw new Error("no-rendered-pages");

    const doc = await PDFDocument.create();
    const pageImages = [];
    const addPageImage = async (canvas, widthPt, heightPt) => {
      const dataUrl = canvas.toDataURL("image/jpeg", 0.93);
      pageImages.push(dataUrl);
      const jpegBytes = Uint8Array.from(
        atob(dataUrl.split(",")[1]),
        (c) => c.charCodeAt(0)
      );
      const image = await doc.embedJpg(jpegBytes);
      const page = doc.addPage([widthPt, heightPt]);
      page.drawImage(image, { x: 0, y: 0, width: widthPt, height: heightPt });
    };

    for (const section of sections) {
      const widthPx = section.offsetWidth;
      const heightPx = section.offsetHeight;
      if (!widthPx || !heightPx) continue;
      // The section's min-height is the document's own page height.
      const minHeightPt = parseFloat(section.style.minHeight) || 0;
      const pageHeightPx = minHeightPt ? (minHeightPt * 96) / 72 : heightPx;
      // CSS px are 1/96in; PDF points are 1/72in.
      const widthPt = (widthPx * 72) / 96;
      const pageHeightPt = (pageHeightPx * 72) / 96;
      const scale = Math.min(3, 2600 / widthPx);
      const canvas = await toCanvas(section, {
        pixelRatio: scale,
        backgroundColor: "#ffffff",
        cacheBust: false,
        skipFonts: true,
      });
      if (heightPx <= pageHeightPx * 1.03) {
        await addPageImage(canvas, widthPt, (heightPx * 72) / 96);
      } else {
        // Long document without saved page breaks renders as one tall
        // section: slice it into pages of the document's own page height.
        const chunkPx = Math.round(pageHeightPx * scale);
        for (let y = 0; y < canvas.height; y += chunkPx) {
          const slice = document.createElement("canvas");
          slice.width = canvas.width;
          slice.height = chunkPx;
          const ctx = slice.getContext("2d");
          ctx.fillStyle = "#ffffff";
          ctx.fillRect(0, 0, slice.width, slice.height);
          ctx.drawImage(canvas, 0, y, canvas.width, chunkPx, 0, 0, canvas.width, chunkPx);
          await addPageImage(slice, widthPt, pageHeightPt);
        }
      }
    }
    if (!pageImages.length) throw new Error("no-rendered-pages");

    let wordCount = 0;
    try {
      wordCount = (await parseDocx(arrayBuffer)).wordCount;
    } catch {
      wordCount = 0;
    }
    const bytes = await doc.save();
    return {
      bytes,
      pageCount: doc.getPageCount(),
      pageImages,
      blocks: [],
      wordCount,
      layoutPreserved: true,
    };
  } finally {
    host.remove();
  }
}

/** Best available conversion: layout-preserving first, text-flow fallback. */
export async function docxToPdfBest(arrayBuffer) {
  try {
    return await docxToPdfLayout(arrayBuffer);
  } catch (err) {
    console.warn("Layout-preserving Word conversion failed, falling back", err);
    const fallback = await docxToPdf(arrayBuffer, { pageSize: "a4" });
    return { ...fallback, pageImages: [], layoutPreserved: false };
  }
}
