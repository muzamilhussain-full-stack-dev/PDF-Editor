import { createZipBlob } from "./zip-store.js";

/**
 * PDF -> Excel (.xlsx) conversion core.
 *
 * Bordered tables are detected by detectTables() in pdf-to-word.js
 * (shared with PDF to Word, unchanged) and become real Excel sheets
 * with editable cells. Pages without a bordered grid fall back to
 * grouping the text layer into rows/columns by position, so the user
 * still gets an editable sheet — the UI says plainly when that
 * fallback was used. The .xlsx is written directly (inline strings +
 * the shared store-only zip builder), so no spreadsheet dependency is
 * added to the bundle.
 *
 * Honest limits: merged cells come out as separate cells (text in the
 * cell it was drawn in), borderless tables are approximated from text
 * positions, and scanned/image-only PDFs have no text layer to read
 * (they need OCR first).
 */

const HEADER_FILL = [226, 239, 218]; // soft Excel green

function escapeXml(text) {
  return String(text)
    // Strip XML-illegal control characters (keep tab/newline).
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function hexColor(rgb) {
  if (!rgb) return "000000";
  return rgb
    .map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0"))
    .join("")
    .toUpperCase();
}

function lineText(line) {
  return line.runs.map((run) => run.text).join("").replace(/\s+/g, " ").trim();
}

function lineBold(line) {
  const runs = line.runs.filter((run) => run.text.trim());
  return runs.length > 0 && runs.every((run) => run.bold);
}

/**
 * Parse a cell's text as a number when it is unambiguously numeric:
 * plain numbers, thousands separators, decimals, percentages,
 * currency-prefixed amounts and accounting-style (negatives).
 * Leading-zero codes (007, 0123) and very long digit strings stay
 * text so IDs are not mangled. Returns { value, format } or null.
 */
export function parseCellNumber(text) {
  const raw = String(text || "").trim();
  if (!raw) return null;

  const finish = (value, format) => {
    if (!Number.isFinite(value)) return null;
    return { value, format };
  };
  const digits = (s) => s.replace(/,/g, "");
  const plain = /^[+-]?(\d{1,3}(,\d{3})+|\d+)(\.\d+)?$/;
  const isPlain = (s) => {
    if (!plain.test(s)) return false;
    const intPart = s.replace(/^[+-]/, "").split(".")[0].replace(/,/g, "");
    if (intPart.length > 15) return false; // would lose precision
    if (intPart.length > 1 && intPart.startsWith("0")) return false; // code/ID
    return true;
  };

  // Percentage: 12.5% -> 0.125 with a percent format.
  const pct = raw.match(/^([+-]?[\d,]+(?:\.\d+)?)%$/);
  if (pct && isPlain(pct[1])) {
    return finish(Number(digits(pct[1])) / 100, pct[1].includes(".") ? "0.00%" : "0%");
  }
  // Accounting negative: (1,234.50) -> -1234.5
  const acct = raw.match(/^\(([\d,]+(?:\.\d+)?)\)$/);
  if (acct && isPlain(acct[1])) {
    return finish(-Number(digits(acct[1])), "#,##0.00");
  }
  // Currency prefix: $1,234.50 / -$50 / €99
  const curr = raw.match(/^([+-]?)([$€£₹¥])\s?([+-]?[\d,]+(?:\.\d+)?)$/);
  if (curr && isPlain(curr[3])) {
    const sign = curr[1] === "-" || curr[3].startsWith("-") ? -1 : 1;
    const amount = Math.abs(Number(digits(curr[3])));
    return finish(sign * amount, `"${curr[2]}"#,##0.00`);
  }
  if (isPlain(raw)) {
    const value = Number(digits(raw));
    const format = raw.includes(",")
      ? raw.includes(".") ? "#,##0.00" : "#,##0"
      : raw.includes(".") ? "0.00" : null;
    return finish(value, format);
  }
  return null;
}

function makeCell(text, { bold = false, italic = false, shading = null, header = false, keepNumbers = true } = {}) {
  const clean = String(text || "").trim();
  const numeric = keepNumbers && clean ? parseCellNumber(clean) : null;
  return {
    text: clean,
    value: numeric ? numeric.value : null,
    format: numeric ? numeric.format : null,
    bold: bold || header,
    italic,
    shading: shading || (header ? HEADER_FILL : null),
    header,
  };
}

/** One detected bordered table -> sheet rows of cells. */
function tableToUnit(table, keepNumbers) {
  const firstRow = table.cells[0] || [];
  const firstRowBold = firstRow.some((cell) => cell.lines.some(lineBold));
  const firstRowShaded = firstRow.some((cell) => cell.shading);
  const headerDetected = firstRowBold || firstRowShaded;

  const rows = table.cells.map((row, r) =>
    row.map((cell) => {
      const text = cell.lines.map(lineText).filter(Boolean).join("\n");
      const bold = cell.lines.some(lineBold);
      const italic = cell.lines.some((line) =>
        line.runs.some((run) => run.italic && run.text.trim())
      );
      return makeCell(text, {
        bold,
        italic,
        shading: cell.shading,
        header: r === 0 && headerDetected,
        keepNumbers,
      });
    })
  );
  return {
    rows,
    // PDF points -> Excel column width units (approx. characters).
    colWidths: table.colWidths.map((w) => Math.max(10, Math.min(42, w / 7))),
    bordered: true,
    headerDetected,
  };
}

/**
 * Borderless fallback: group text segments into rows by baseline and
 * into columns by clustered x positions, so aligned text (invoices,
 * statements without ruled lines) still lands in separate cells.
 */
function linesToUnit(lines, keepNumbers, detectHeader = true) {
  const segments = lines
    .map((line) => ({ line, text: lineText(line), x: line.x, y: line.y, size: line.size }))
    .filter((seg) => seg.text);
  if (!segments.length) return null;

  // Rows by baseline (top to bottom).
  const rowGroups = [];
  for (const seg of [...segments].sort((a, b) => b.y - a.y || a.x - b.x)) {
    const group = rowGroups.find(
      (g) => Math.abs(g.y - seg.y) <= Math.max(2, seg.size * 0.35)
    );
    if (group) group.segs.push(seg);
    else rowGroups.push({ y: seg.y, segs: [seg] });
  }
  rowGroups.forEach((g) => g.segs.sort((a, b) => a.x - b.x));

  // Column anchors: cluster segment x starts; anchors that repeat
  // (real columns) win over one-off positions (titles, dates).
  const clusters = [];
  for (const seg of segments) {
    const hit = clusters.find((c) => Math.abs(c.mean - seg.x) <= 14);
    if (hit) {
      hit.values.push(seg.x);
      hit.mean = hit.values.reduce((s, v) => s + v, 0) / hit.values.length;
    } else {
      clusters.push({ mean: seg.x, values: [seg.x] });
    }
  }
  const repeated = clusters.filter((c) => c.values.length >= 2);
  let anchors = (repeated.length ? repeated : clusters)
    .map((c) => c.mean)
    .sort((a, b) => a - b)
    .filter((x, i, arr) => i === 0 || x - arr[i - 1] >= 24)
    .slice(0, 50);
  if (!anchors.length) anchors = [segments[0].x];

  const columnOf = (x) => {
    let best = 0;
    let bestDist = Infinity;
    anchors.forEach((anchor, i) => {
      const dist = Math.abs(anchor - x);
      if (dist < bestDist) { bestDist = dist; best = i; }
    });
    return best;
  };

  const rawRows = rowGroups.map((group) => {
    const cells = anchors.map(() => []);
    for (const seg of group.segs) cells[columnOf(seg.x)].push(seg);
    return cells;
  });

  // Header guess: a row spanning the columns that is all bold, or
  // text-only above numeric rows. A lone title line above the table
  // (one segment, one column) is not a header — scan the first two
  // rows so the real header under a title still gets styled.
  let headerRow = -1;
  if (detectHeader) {
    for (let r = 0; r < Math.min(2, rawRows.length); r += 1) {
      const segs = rawRows[r].flat();
      const occupied = rawRows[r].filter((cells) => cells.length).length;
      if (!segs.length || (anchors.length > 1 && occupied < 2)) continue;
      const nextSegs = (rawRows[r + 1] || []).flat();
      if (
        segs.every((seg) => lineBold(seg.line)) ||
        (anchors.length > 1 &&
          segs.every((seg) => !parseCellNumber(seg.text)) &&
          nextSegs.some((seg) => parseCellNumber(seg.text)))
      ) {
        headerRow = r;
        break;
      }
    }
  }
  const headerDetected = headerRow === 0;

  const rows = rawRows.map((cells, r) =>
    cells.map((segs) =>
      makeCell(segs.map((seg) => seg.text).join(" "), {
        bold: segs.some((seg) => lineBold(seg.line)),
        header: r === headerRow,
        keepNumbers,
      })
    )
  );
  const colWidths = anchors.map((_, c) => {
    const longest = Math.max(8, ...rows.map((row) => (row[c]?.text || "").length));
    return Math.max(10, Math.min(42, longest + 2));
  });
  return { rows, colWidths, bordered: false, headerDetected };
}

function sanitizeSheetName(name, used) {
  let clean = String(name).replace(/[\\/?*[\]:]/g, " ").trim().slice(0, 31) || "Sheet";
  let candidate = clean;
  let n = 2;
  while (used.has(candidate.toLowerCase())) {
    const suffix = ` (${n})`;
    candidate = clean.slice(0, 31 - suffix.length) + suffix;
    n += 1;
  }
  used.add(candidate.toLowerCase());
  return candidate;
}

/**
 * pages: [{ pageNumber, tables, lines }] where tables/lines come from
 * detectTables() (lines = text outside the tables).
 * options: { keepNumbers, includeOutsideText, sheetMode: "table"|"page" }
 * Returns { sheets, stats } — sheets: [{ name, rows, colWidths,
 * bordered, headerDetected, fallback }].
 */
export function pagesToSheets(pages, options = {}) {
  const keepNumbers = options.keepNumbers !== false;
  const includeOutsideText = options.includeOutsideText !== false;
  const sheetMode = options.sheetMode === "page" ? "page" : "table";

  const sheets = [];
  const usedNames = new Set();
  const stats = { tables: 0, fallbackPages: 0, textSheets: 0, rows: 0, numericCells: 0 };

  const pushSheet = (name, units, fallback) => {
    // Stack units with a blank row between them (page mode / mixed).
    const rows = [];
    const colWidths = [];
    units.forEach((unit, i) => {
      if (i > 0) rows.push([]);
      rows.push(...unit.rows);
      unit.colWidths.forEach((w, c) => {
        colWidths[c] = Math.max(colWidths[c] || 0, w);
      });
    });
    const sheet = {
      name: sanitizeSheetName(name, usedNames),
      rows,
      colWidths,
      bordered: units.every((u) => u.bordered),
      headerDetected: units.length === 1 && units[0].headerDetected,
      fallback,
    };
    sheets.push(sheet);
    stats.rows += rows.filter((row) => row.length).length;
    stats.numericCells += rows.flat().filter((cell) => cell.value != null).length;
    return sheet;
  };

  for (const page of pages) {
    const tableUnits = (page.tables || []).map((table) => tableToUnit(table, keepNumbers));
    stats.tables += tableUnits.length;
    const outsideUnit =
      includeOutsideText && page.lines?.length
        ? linesToUnit(page.lines, keepNumbers, tableUnits.length === 0)
        : null;

    if (sheetMode === "page") {
      const units = [...tableUnits, ...(outsideUnit ? [outsideUnit] : [])];
      if (units.length) {
        const fallback = tableUnits.length === 0;
        if (fallback) stats.fallbackPages += 1;
        pushSheet(`Page ${page.pageNumber}`, units, fallback);
      }
      continue;
    }

    if (tableUnits.length) {
      tableUnits.forEach((unit, i) => {
        const name =
          tableUnits.length === 1
            ? `Page ${page.pageNumber} Table`
            : `Page ${page.pageNumber} Table ${i + 1}`;
        pushSheet(name, [unit], false);
      });
      if (outsideUnit) {
        stats.textSheets += 1;
        pushSheet(`Page ${page.pageNumber} Text`, [outsideUnit], true);
      }
    } else if (outsideUnit) {
      stats.fallbackPages += 1;
      pushSheet(`Page ${page.pageNumber}`, [outsideUnit], true);
    }
  }

  return { sheets, stats };
}

/* ---------------- XLSX writer (no dependency) --------------------- */

function columnLetter(index) {
  let n = index + 1;
  let letters = "";
  while (n > 0) {
    const rem = (n - 1) % 26;
    letters = String.fromCharCode(65 + rem) + letters;
    n = Math.floor((n - 1) / 26);
  }
  return letters;
}

/** Build an .xlsx Blob from sheets produced by pagesToSheets. */
export function sheetsToXlsxBlob(sheets) {
  const encoder = new TextEncoder();

  // Style registries: fonts/fills/borders/numFmts/cellXfs are built
  // on demand so only combinations actually used are written.
  const fonts = ['<font><sz val="11"/><name val="Calibri"/></font>'];
  const fontIds = new Map([["0,0", 0]]);
  const fills = [
    '<fill><patternFill patternType="none"/></fill>',
    '<fill><patternFill patternType="gray125"/></fill>',
  ];
  const fillIds = new Map();
  const borders = [
    "<border><left/><right/><top/><bottom/><diagonal/></border>",
  ];
  const borderIds = new Map([["none", 0]]);
  const numFmts = [];
  const numFmtIds = new Map();
  const cellXfs = ['<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>'];
  const xfIds = new Map();

  const fontId = (bold, italic) => {
    const key = `${bold ? 1 : 0},${italic ? 1 : 0}`;
    if (!fontIds.has(key)) {
      fontIds.set(key, fonts.length);
      fonts.push(
        `<font>${bold ? "<b/>" : ""}${italic ? "<i/>" : ""}<sz val="11"/><name val="Calibri"/></font>`
      );
    }
    return fontIds.get(key);
  };
  const fillId = (shading) => {
    if (!shading) return 0;
    const hex = hexColor(shading);
    if (!fillIds.has(hex)) {
      fillIds.set(hex, fills.length);
      fills.push(
        `<fill><patternFill patternType="solid"><fgColor rgb="FF${hex}"/><bgColor rgb="FF${hex}"/></patternFill></fill>`
      );
    }
    return fillIds.get(hex);
  };
  const borderId = (bordered) => {
    if (!bordered) return 0;
    if (!borderIds.has("thin")) {
      borderIds.set("thin", borders.length);
      const side = '<left style="thin"><color rgb="FFB4C6E7"/></left><right style="thin"><color rgb="FFB4C6E7"/></right><top style="thin"><color rgb="FFB4C6E7"/></top><bottom style="thin"><color rgb="FFB4C6E7"/></bottom>';
      borders.push(`<border>${side}<diagonal/></border>`);
    }
    return borderIds.get("thin");
  };
  const numFmtId = (format) => {
    if (!format) return 0;
    if (!numFmtIds.has(format)) {
      const id = 164 + numFmts.length;
      numFmtIds.set(format, id);
      numFmts.push(`<numFmt numFmtId="${id}" formatCode="${escapeXml(format)}"/>`);
    }
    return numFmtIds.get(format);
  };
  const styleId = (cell, bordered) => {
    const wrap = cell.text.includes("\n");
    const key = [
      cell.bold ? 1 : 0, cell.italic ? 1 : 0,
      cell.shading ? hexColor(cell.shading) : "-",
      bordered ? 1 : 0, cell.format || "-", wrap ? 1 : 0,
      cell.value != null ? "r" : "l",
    ].join("|");
    if (!xfIds.has(key)) {
      xfIds.set(key, cellXfs.length);
      cellXfs.push(
        `<xf numFmtId="${numFmtId(cell.format)}" fontId="${fontId(cell.bold, cell.italic)}" fillId="${fillId(cell.shading)}" borderId="${borderId(bordered)}" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center" wrapText="${wrap ? 1 : 0}"${cell.value != null ? ' horizontal="right"' : ""}/></xf>`
      );
    }
    return xfIds.get(key);
  };

  const sheetXml = (sheet) => {
    const colCount = Math.max(
      sheet.colWidths.length,
      ...sheet.rows.map((row) => row.length),
      1
    );
    const cols = sheet.colWidths
      .map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w.toFixed(1)}" customWidth="1"/>`)
      .join("");
    const rowsXml = sheet.rows
      .map((row, r) => {
        if (!row.length) return `<row r="${r + 1}"/>`;
        const maxLines = Math.max(
          1,
          ...row.map((cell) => cell.text.split("\n").length)
        );
        const height = maxLines > 1 ? ` ht="${Math.min(90, maxLines * 15)}" customHeight="1"` : "";
        const cells = row
          .map((cell, c) => {
            const ref = `${columnLetter(c)}${r + 1}`;
            const s = styleId(cell, sheet.bordered);
            if (cell.value != null) {
              return `<c r="${ref}" s="${s}"><v>${cell.value}</v></c>`;
            }
            if (!cell.text) {
              return sheet.bordered || cell.shading
                ? `<c r="${ref}" s="${s}"/>`
                : "";
            }
            return `<c r="${ref}" s="${s}" t="inlineStr"><is><t xml:space="preserve">${escapeXml(cell.text)}</t></is></c>`;
          })
          .join("");
        return `<row r="${r + 1}"${height}>${cells}</row>`;
      })
      .join("");
    const freeze = sheet.headerDetected
      ? '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/><selection pane="bottomLeft" activeCell="A2" sqref="A2"/></sheetView></sheetViews>'
      : '<sheetViews><sheetView workbookViewId="0"/></sheetViews>';
    const filter =
      sheet.headerDetected && sheet.rows.length > 1 && colCount > 1
        ? `<autoFilter ref="A1:${columnLetter(colCount - 1)}${sheet.rows.length}"/>`
        : "";
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><dimension ref="A1:${columnLetter(colCount - 1)}${Math.max(1, sheet.rows.length)}"/>${freeze}<sheetFormatPr defaultRowHeight="15"/>${cols ? `<cols>${cols}</cols>` : ""}<sheetData>${rowsXml}</sheetData>${filter}</worksheet>`;
  };

  // Build sheet XML first so style registries are complete.
  const sheetFiles = sheets.map((sheet, i) => ({
    name: `xl/worksheets/sheet${i + 1}.xml`,
    data: encoder.encode(sheetXml(sheet)),
  }));

  const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">${numFmts.length ? `<numFmts count="${numFmts.length}">${numFmts.join("")}</numFmts>` : ""}<fonts count="${fonts.length}">${fonts.join("")}</fonts><fills count="${fills.length}">${fills.join("")}</fills><borders count="${borders.length}">${borders.join("")}</borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="${cellXfs.length}">${cellXfs.join("")}</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;

  const workbookXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${sheets
    .map((sheet, i) => `<sheet name="${escapeXml(sheet.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`)
    .join("")}</sheets></workbook>`;

  const workbookRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets
    .map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`)
    .join("")}<Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`;

  const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>${sheets
    .map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`)
    .join("")}<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`;

  const rels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`;

  const zip = createZipBlob([
    { name: "[Content_Types].xml", data: encoder.encode(contentTypes) },
    { name: "_rels/.rels", data: encoder.encode(rels) },
    { name: "xl/workbook.xml", data: encoder.encode(workbookXml) },
    { name: "xl/_rels/workbook.xml.rels", data: encoder.encode(workbookRels) },
    { name: "xl/styles.xml", data: encoder.encode(stylesXml) },
    ...sheetFiles,
  ]);
  return new Blob([zip], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
}
