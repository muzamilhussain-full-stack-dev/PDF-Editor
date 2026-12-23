"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import Link from "next/link";
import BrandedLoader from "@/components/ui/BrandedLoader";
import StatusToast from "@/components/ui/StatusToast";
import ToolFullscreenPanel from "@/components/tools/ToolFullscreenPanel";
import PdfFirstPagePreview from "@/components/tools/PdfFirstPagePreview";
import {
  Upload,
  Download,
  ShieldCheck,
  FileSpreadsheet,
  RotateCcw,
  Table2,
} from "lucide-react";
import { formatFileSize } from "@/lib/pdf-helpers";
import { downloadBlob } from "@/lib/zip-store";
import {
  analyzeTextItems,
  fontInfoFromName,
  detectTables,
  extractGraphics,
} from "@/lib/pdf-to-word";
import { pagesToSheets, sheetsToXlsxBlob } from "@/lib/pdf-to-excel";

export default function PdfToExcelTool() {
  const inputRef = useRef(null);
  const [file, setFile] = useState(null);
  const [extracted, setExtracted] = useState(null); // { pages, pageCount, hasText }
  const [isDragging, setIsDragging] = useState(false);
  const [isConverting, setIsConverting] = useState(false);
  const [progress, setProgress] = useState(0);
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [sheetMode, setSheetMode] = useState("table");
  const [keepNumbers, setKeepNumbers] = useState(true);
  const [includeOutsideText, setIncludeOutsideText] = useState(true);
  const [previewSheet, setPreviewSheet] = useState(0);

  const convertFile = useCallback(async (pdfFile) => {
    setErrorMessage("");
    setSuccessMessage("");
    setExtracted(null);
    setPreviewSheet(0);
    setIsConverting(true);
    setProgress(0);

    try {
      const pdfjs = await import("pdfjs-dist");
      pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
      const data = new Uint8Array(await pdfFile.arrayBuffer());
      const pdf = await pdfjs.getDocument({ data }).promise;

      const pages = [];
      let hasText = false;
      for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
        const page = await pdf.getPage(pageNumber);
        const viewport = page.getViewport({ scale: 1 });
        const textContent = await page.getTextContent();
        // Operator list resolves fonts (bold flags) and gives the
        // border lines/shading the table detector needs. Images are
        // not needed for a spreadsheet, so getImage returns null.
        const operatorList = await page.getOperatorList();
        const fontFlags = {};
        for (const item of textContent.items) {
          if (!item.fontName || fontFlags[item.fontName]) continue;
          let font = null;
          try {
            font = page.commonObjs.get(item.fontName);
          } catch { /* fall through to name/style parsing */ }
          fontFlags[item.fontName] = fontInfoFromName(
            font?.name || "",
            textContent.styles?.[item.fontName]?.fontFamily || "",
            font
          );
        }
        const { lines } = analyzeTextItems(
          textContent.items, fontFlags, viewport.height
        );
        if (lines.length) hasText = true;
        const graphics = await extractGraphics(
          operatorList,
          pdfjs.OPS,
          viewport.width,
          viewport.height,
          async () => null
        );
        const { tables, lines: outsideLines } = detectTables(
          lines,
          graphics.shapes,
          { width: viewport.width, height: viewport.height }
        );
        pages.push({ pageNumber, tables, lines: outsideLines });
        setProgress(Math.round((pageNumber / pdf.numPages) * 100));
      }

      setExtracted({ pages, pageCount: pdf.numPages, hasText });
      if (!hasText) {
        setSuccessMessage(
          "No selectable text was found in this PDF — it is probably a scanned document or made of images, which needs OCR before its tables can become Excel cells. You can still save its pages as images with PDF to PNG or PDF to JPG."
        );
      }
    } catch (error) {
      console.error(error);
      if (error?.name === "PasswordException" || /password/i.test(error?.message || "")) {
        setErrorMessage(
          "This PDF is password protected, so its tables cannot be read here. Remove the password first with Unlock PDF, then bring the unlocked copy back."
        );
      } else {
        setErrorMessage(
          "That file could not be read. Please choose a valid, unprotected PDF."
        );
      }
    } finally {
      setIsConverting(false);
    }
  }, []);

  const { sheets, stats } = useMemo(() => {
    if (!extracted?.hasText) return { sheets: [], stats: null };
    return pagesToSheets(extracted.pages, {
      keepNumbers,
      includeOutsideText,
      sheetMode,
    });
  }, [extracted, keepNumbers, includeOutsideText, sheetMode]);

  const blob = useMemo(
    () => (sheets.length ? sheetsToXlsxBlob(sheets) : null),
    [sheets]
  );

  const summary = useMemo(() => {
    if (!extracted?.hasText || !stats) return "";
    const parts = [];
    if (stats.tables) {
      parts.push(
        `${stats.tables} bordered ${stats.tables === 1 ? "table" : "tables"} extracted into editable cells`
      );
    }
    if (stats.fallbackPages) {
      parts.push(
        `${stats.fallbackPages} ${stats.fallbackPages === 1 ? "page" : "pages"} had no bordered table, so its text was arranged into rows and columns by position — check those sheets before relying on them`
      );
    }
    if (stats.textSheets) {
      parts.push("text outside the tables is on its own sheet");
    }
    return parts.length
      ? `${parts.join("; ")}. Numbers are kept as real Excel numbers where they are clearly numeric.`
      : "";
  }, [extracted, stats]);

  const handleFiles = (fileList) => {
    const picked = Array.from(fileList || []).find(
      (item) =>
        item.type === "application/pdf" ||
        item.name.toLowerCase().endsWith(".pdf")
    );
    if (!picked) {
      setErrorMessage("Please choose a PDF file to convert to Excel.");
      return;
    }
    setFile(picked);
    convertFile(picked);
  };

  const baseName = file
    ? file.name.replace(/\.pdf$/i, "").replace(/[^\w-]+/g, "-")
    : "document";

  const reset = () => {
    setFile(null);
    setExtracted(null);
    setErrorMessage("");
    setSuccessMessage("");
    setProgress(0);
    setPreviewSheet(0);
  };

  const activeSheet = sheets[Math.min(previewSheet, Math.max(0, sheets.length - 1))];

  return (
    <div>
      <input
        ref={inputRef}
        type="file"
        accept="application/pdf,.pdf"
        className="sr-only"
        onChange={(e) => {
          handleFiles(e.target.files);
          e.target.value = "";
        }}
      />

      {!file ? (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            handleFiles(e.dataTransfer.files);
          }}
          className={`dp-dropzone ${
            isDragging
              ? "border-tangerine-dream-400 bg-tangerine-dream-500/10"
              : "dp-dropzone-idle"
          }`}
        >
          <div className="dp-dropzone-icon">
            <FileSpreadsheet className="h-10 w-10" aria-hidden="true" />
          </div>
          <h2 className="text-xl font-bold text-ink sm:text-2xl">
            Drop your PDF here to convert it to Excel
          </h2>
          <p className="mx-auto mt-2 max-w-lg text-sm leading-relaxed text-ink-muted sm:mt-3 sm:text-base">
            Extract tables into an editable .xlsx spreadsheet — converted
            in your browser, with no uploads and no watermark.
          </p>
          <div className="mt-7">
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              className="dp-btn-primary"
            >
              <Upload className="h-5 w-5" aria-hidden="true" />
              <span>Select PDF File</span>
            </button>
          </div>
          <p className="mt-5 inline-flex items-center gap-1.5 text-xs text-ink-muted">
            <ShieldCheck className="h-3.5 w-3.5 text-safe" aria-hidden="true" />
            <span>Zero uploads — conversion happens in your browser</span>
          </p>
        </div>
      ) : (
        <ToolFullscreenPanel
          title="PDF to Excel"
          subtitle={file.name}
          onClose={reset}
          sidebar={(
            <div className="dp-workspace-head">
              <div className="flex min-w-0 items-center gap-3">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
                  <FileSpreadsheet className="h-5 w-5" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <h2 className="truncate text-base font-bold text-ink">
                    {file.name}
                  </h2>
                  <p className="text-xs text-ink-muted">
                    {formatFileSize(file.size)}
                    {extracted
                      ? ` • ${extracted.pageCount} ${extracted.pageCount === 1 ? "page" : "pages"}`
                      : ""}
                    {stats && sheets.length
                      ? ` • ${sheets.length} ${sheets.length === 1 ? "sheet" : "sheets"} • ${stats.rows} rows`
                      : ""}
                  </p>
                </div>
              </div>

              <div className="space-y-4">
                <div>
                  <label
                    htmlFor="pdf-excel-sheet-mode"
                    className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-ink-muted"
                  >
                    Sheets
                  </label>
                  <select
                    id="pdf-excel-sheet-mode"
                    value={sheetMode}
                    onChange={(e) => { setSheetMode(e.target.value); setPreviewSheet(0); }}
                    className="w-full rounded-lg border border-line bg-app px-3 py-2.5 text-sm font-medium text-ink"
                  >
                    <option value="table">One sheet per table</option>
                    <option value="page">One sheet per page</option>
                  </select>
                </div>
                <label className="flex cursor-pointer items-start gap-2.5 text-sm text-ink">
                  <input
                    type="checkbox"
                    checked={keepNumbers}
                    onChange={(e) => setKeepNumbers(e.target.checked)}
                    className="mt-0.5 h-4 w-4 shrink-0 accent-emerald-600"
                  />
                  <span>
                    Keep numbers as numbers
                    <span className="block text-xs leading-relaxed text-ink-muted">
                      Amounts, percentages and totals become real Excel
                      numbers you can sum — not text.
                    </span>
                  </span>
                </label>
                <label className="flex cursor-pointer items-start gap-2.5 text-sm text-ink">
                  <input
                    type="checkbox"
                    checked={includeOutsideText}
                    onChange={(e) => { setIncludeOutsideText(e.target.checked); setPreviewSheet(0); }}
                    className="mt-0.5 h-4 w-4 shrink-0 accent-emerald-600"
                  />
                  <span>
                    Include text outside tables
                    <span className="block text-xs leading-relaxed text-ink-muted">
                      Titles and paragraphs go on their own sheet instead
                      of being dropped.
                    </span>
                  </span>
                </label>
                {summary ? (
                  <p className="rounded-lg border border-line bg-app px-3 py-2.5 text-xs leading-relaxed text-ink-muted">
                    {summary}
                  </p>
                ) : null}
                <p className="flex items-start gap-1.5 text-xs leading-relaxed text-ink-muted">
                  <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-safe" aria-hidden="true" />
                  100% private — your PDF is converted in your browser and
                  never uploaded.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={reset}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-app px-4 py-2.5 text-sm font-semibold text-ink transition-colors hover:bg-card-hover"
                >
                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                  <span>New file</span>
                </button>
                <button
                  type="button"
                  disabled={isConverting || !blob}
                  onClick={() => {
                    downloadBlob(blob, `${baseName}.xlsx`);
                    setSuccessMessage(
                      `Downloaded ${baseName}.xlsx — open it in Microsoft Excel, Google Sheets or LibreOffice.`
                    );
                  }}
                  className="dp-btn-action disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Download className="h-4 w-4" aria-hidden="true" />
                  <span>Download Excel (.xlsx)</span>
                </button>
              </div>
            </div>
          )}
        >
          <div className="dp-workspace space-y-6">
            {isConverting ? (
              <div className="py-10 text-center">
                <BrandedLoader hideLabel />
                <p className="mt-4 text-sm font-medium text-ink">
                  Reading tables and building your spreadsheet… {progress}%
                </p>
                <div className="mx-auto mt-3 h-2 w-full max-w-md overflow-hidden rounded-full bg-app">
                  <div
                    className="h-full rounded-full bg-emerald-500 transition-all"
                    style={{ width: `${progress}%` }}
                  />
                </div>
              </div>
            ) : activeSheet ? (
              <div className="mx-auto w-full max-w-3xl rounded-xl border border-line bg-card p-4 shadow-sm sm:p-5">
                <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-ink-muted">
                  <Table2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Excel preview
                  {activeSheet.fallback ? " — arranged by text position" : ""}
                </p>
                {sheets.length > 1 ? (
                  <div className="mt-3 flex flex-wrap gap-1.5" role="tablist" aria-label="Spreadsheet sheets">
                    {sheets.map((sheet, i) => (
                      <button
                        key={sheet.name}
                        type="button"
                        role="tab"
                        aria-selected={i === previewSheet}
                        onClick={() => setPreviewSheet(i)}
                        className={`rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${
                          i === previewSheet
                            ? "bg-emerald-600 text-white"
                            : "border border-line bg-app text-ink-muted hover:text-ink"
                        }`}
                      >
                        {sheet.name}
                      </button>
                    ))}
                  </div>
                ) : null}
                <div className="mt-3 overflow-x-auto rounded-lg border border-line">
                  <table className="w-full border-collapse text-left text-[13px] text-ink">
                    <tbody>
                      {activeSheet.rows.slice(0, 15).map((row, r) => (
                        <tr key={r} className={r % 2 ? "bg-app/60" : ""}>
                          {(row.length ? row : [{ text: "", header: false, bold: false, shading: null, value: null }]).map((cell, c) => (
                            <td
                              key={c}
                              className={`whitespace-pre-line border-b border-r border-line px-2.5 py-1.5 align-top last:border-r-0 ${
                                cell.bold ? "font-bold" : ""
                              } ${cell.value != null ? "text-right tabular-nums" : ""}`}
                              style={
                                cell.shading
                                  ? { backgroundColor: `rgb(${cell.shading.join(",")})`, color: "#1a2b1a" }
                                  : undefined
                              }
                            >
                              {cell.text}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <p className="mt-3 text-xs leading-relaxed text-ink-muted">
                  {activeSheet.rows.length > 15
                    ? `Showing the first 15 of ${activeSheet.rows.length} rows. `
                    : ""}
                  Every cell is editable in Excel. Merged cells in the PDF
                  become separate cells, and borderless tables are
                  approximated from text positions — give the sheet a quick
                  check after downloading.
                </p>
              </div>
            ) : extracted && !extracted.hasText ? (
              <p className="mx-auto max-w-xl rounded-lg border border-line bg-card px-4 py-3 text-center text-sm leading-relaxed text-ink-muted">
                No selectable text was found, so there is nothing to put in
                a spreadsheet yet. Scanned PDFs need OCR first — or save
                the pages as images with{" "}
                <Link href="/tools/pdf-to-png" className="font-bold text-ink underline underline-offset-2">
                  PDF to PNG
                </Link>
                .
              </p>
            ) : null}

            <PdfFirstPagePreview file={file} />
          </div>

          <StatusToast
            message={successMessage}
            type="success"
            onClose={() => setSuccessMessage("")}
          />
          <StatusToast
            message={errorMessage}
            type="error"
            onClose={() => setErrorMessage("")}
          />
        </ToolFullscreenPanel>
      )}

      {!file ? (
        <>
          <StatusToast
            message={errorMessage}
            type="error"
            onClose={() => setErrorMessage("")}
          />
        </>
      ) : null}
    </div>
  );
}
