"use client";

import { useCallback, useRef, useState } from "react";
import BrandedLoader from "@/components/ui/BrandedLoader";
import {
  Upload,
  Download,
  Loader2,
  ShieldCheck,
  FileText,
  RotateCcw,
  FileType2,
} from "lucide-react";
import { formatFileSize } from "@/lib/pdf-helpers";
import { downloadBlob } from "@/lib/zip-store";
import {
  analyzeTextItems,
  fontInfoFromName,
  extractTextColors,
  assignTextColors,
  detectTables,
  findCropRegions,
  pagesToBlocks,
  blocksToPlainText,
  layoutPagesToDocxBlob,
  extractGraphics,
} from "@/lib/pdf-to-word";

/**
 * Crop regions of the rendered page (stamp lettering, signatures) as
 * PNG images anchored at the same place. Near-white pixels become
 * transparent when the crop border is mostly white, so the stamp
 * blends into the Word page instead of sitting in a white box.
 */
async function cropPageRegions(page, regions) {
  if (!regions.length) return [];
  const scale = 3;
  const viewport = page.getViewport({ scale });
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(viewport.width);
  canvas.height = Math.ceil(viewport.height);
  const context = canvas.getContext("2d");
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  await page.render({ canvasContext: context, viewport }).promise;
  const images = [];
  for (const region of regions) {
    const sx = Math.max(0, Math.floor(region.x * scale));
    const sy = Math.max(0, Math.floor(region.top * scale));
    const sw = Math.min(canvas.width - sx, Math.ceil(region.width * scale));
    const sh = Math.min(canvas.height - sy, Math.ceil(region.height * scale));
    if (sw < 4 || sh < 4) continue;
    const crop = document.createElement("canvas");
    crop.width = sw;
    crop.height = sh;
    const cropContext = crop.getContext("2d");
    cropContext.drawImage(canvas, sx, sy, sw, sh, 0, 0, sw, sh);
    try {
      const imageData = cropContext.getImageData(0, 0, sw, sh);
      const data = imageData.data;
      let borderWhite = 0;
      let borderTotal = 0;
      const sample = (x, y) => {
        const i = (y * sw + x) * 4;
        borderTotal += 1;
        if (data[i] > 242 && data[i + 1] > 242 && data[i + 2] > 242) borderWhite += 1;
      };
      for (let x = 0; x < sw; x += 4) { sample(x, 0); sample(x, sh - 1); }
      for (let y = 0; y < sh; y += 4) { sample(0, y); sample(sw - 1, y); }
      if (borderTotal && borderWhite / borderTotal > 0.7) {
        for (let i = 0; i < data.length; i += 4) {
          const min = Math.min(data[i], data[i + 1], data[i + 2]);
          if (min > 242) data[i + 3] = 0;
          else if (min > 215) data[i + 3] = Math.round(((242 - min) / 27) * 255);
        }
        cropContext.putImageData(imageData, 0, 0);
      }
    } catch { /* keep opaque crop */ }
    const blob = await new Promise((resolve) => crop.toBlob(resolve, "image/png"));
    if (!blob) continue;
    images.push({
      x: region.x, top: region.top, width: region.width, height: region.height,
      png: new Uint8Array(await blob.arrayBuffer()),
    });
  }
  return images;
}
import ToolFullscreenPanel from "@/components/tools/ToolFullscreenPanel";
import PdfFirstPagePreview from "@/components/tools/PdfFirstPagePreview";

export default function PdfToWordTool() {
  const inputRef = useRef(null);
  const [file, setFile] = useState(null);
  const [result, setResult] = useState(null); // { blob, preview, pages, paragraphs, words }
  const [isDragging, setIsDragging] = useState(false);
  const [isConverting, setIsConverting] = useState(false);
  const [progress, setProgress] = useState(0);
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  const convertFile = useCallback(async (pdfFile) => {
    setErrorMessage("");
    setSuccessMessage("");
    setResult(null);
    setIsConverting(true);
    setProgress(0);

    try {
      const pdfjs = await import("pdfjs-dist");
      pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
      const data = new Uint8Array(await pdfFile.arrayBuffer());
      const pdf = await pdfjs.getDocument({ data }).promise;

      const pagesLines = [];
      const layoutPages = [];
      for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
        const page = await pdf.getPage(pageNumber);
        const viewport = page.getViewport({ scale: 1 });
        const textContent = await page.getTextContent();
        // Loading the operator list resolves the page fonts, whose
        // bold/italic flags the text items alone do not carry, and
        // gives us the placed images/vector rules for the layout.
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
        // Text colour lives in the operator list, not the text items.
        assignTextColors(textContent.items, extractTextColors(operatorList, pdfjs.OPS));
        const { lines, rotated } = analyzeTextItems(
          textContent.items, fontFlags, viewport.height
        );
        pagesLines.push(lines);
        const getImage = (name) =>
          new Promise((resolve) => {
            try {
              page.objs.get(name, (img) => resolve(img || null));
            } catch {
              try {
                page.commonObjs.get(name, (img) => resolve(img || null));
              } catch {
                resolve(null);
              }
            }
          });
        const graphics = await extractGraphics(
          operatorList,
          pdfjs.OPS,
          viewport.width,
          viewport.height,
          getImage
        );
        const pageSize = { width: viewport.width, height: viewport.height };
        // Real Word tables from the border grid; stamp/signature
        // regions cropped from the rendered page as images.
        const tableResult = detectTables(lines, graphics.shapes, pageSize);
        const cropResult = findCropRegions(
          rotated, graphics.curves, tableResult.lines, pageSize
        );
        const cropImages = await cropPageRegions(page, cropResult.regions);
        layoutPages.push({
          width: viewport.width,
          height: viewport.height,
          lines: cropResult.lines,
          tables: tableResult.tables,
          images: [...graphics.images, ...cropImages],
          shapes: tableResult.shapes,
        });
        setProgress(Math.round((pageNumber / pdf.numPages) * 100));
      }

      const blocks = pagesToBlocks(pagesLines);
      const plainText = blocksToPlainText(blocks);
      const wordCount = plainText ? plainText.split(/\s+/).length : 0;

      if (wordCount === 0) {
        setSuccessMessage(
          "No selectable text was found in this PDF — it is probably a scanned document or made of images, which needs OCR before it can become editable Word text. You can still save its pages as images with PDF to PNG or PDF to JPG."
        );
        return;
      }

      setResult({
        blob: layoutPagesToDocxBlob(layoutPages),
        layoutPreview: layoutPages[0]
          ? {
              width: layoutPages[0].width,
              height: layoutPages[0].height,
              lines: layoutPages[0].lines,
              tables: layoutPages[0].tables,
              shapes: layoutPages[0].shapes,
              images: layoutPages[0].images.map((image) => ({
                ...image,
                url: URL.createObjectURL(
                  new Blob([image.png], { type: "image/png" })
                ),
              })),
            }
          : null,
        preview: plainText.slice(0, 1200),
        pages: pdf.numPages,
        paragraphs: blocks.filter((block) => block.style !== "PageBreak").length,
        words: wordCount,
      });
      setSuccessMessage(
        `Converted ${pdf.numPages} ${pdf.numPages === 1 ? "page" : "pages"} into an editable Word document that keeps the page layout — text stays editable in place with its font, bold and colour, tables stay tables, and stamps, signatures, images and lines are carried over where they were.`
      );
    } catch (error) {
      console.error(error);
      setErrorMessage(
        "That file could not be read. Please choose a valid, unprotected PDF."
      );
    } finally {
      setIsConverting(false);
    }
  }, []);

  const handleFiles = (fileList) => {
    const picked = Array.from(fileList || []).find(
      (item) =>
        item.type === "application/pdf" ||
        item.name.toLowerCase().endsWith(".pdf")
    );
    if (!picked) {
      setErrorMessage("Please choose a PDF file to convert to Word.");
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
    setResult(null);
    setErrorMessage("");
    setSuccessMessage("");
    setProgress(0);
  };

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
            <FileType2 className="h-10 w-10" aria-hidden="true" />
          </div>
          <h2 className="text-xl font-bold text-ink sm:text-2xl">
            Drop your PDF here to convert it to Word
          </h2>
          <p className="mx-auto mt-2 max-w-lg text-sm leading-relaxed text-ink-muted sm:mt-3 sm:text-base">
            Get an editable .docx with headings, paragraphs and bold text
            kept — converted in your browser, with no uploads and no
            watermark.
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
                <ToolFullscreenPanel title="PDF to Word" subtitle={file.name} onClose={reset} sidebar={(<div className="dp-workspace-head">
            <div className="flex min-w-0 items-center gap-3">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-blue-100 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300">
                <FileText className="h-5 w-5" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <h2 className="truncate text-base font-bold text-ink">
                  {file.name}
                </h2>
                <p className="text-xs text-ink-muted">
                  {formatFileSize(file.size)}
                  {result
                    ? ` • ${result.pages} ${result.pages === 1 ? "page" : "pages"} • ${result.paragraphs} paragraphs • ${result.words} words`
                    : ""}
                </p>
              </div>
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
                disabled={isConverting || !result}
                onClick={() => downloadBlob(result.blob, `${baseName}.docx`)}
                className="dp-btn-action disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                <span>Download Word (.docx)</span>
              </button>
            </div>
          </div>)}>
<div className="dp-workspace space-y-6">
          <PdfFirstPagePreview file={file} />
          

          {isConverting ? (
            <div className="py-10 text-center">
              <BrandedLoader hideLabel />
              <p className="mt-4 text-sm font-medium text-ink">
                Reading text and building your Word document… {progress}%
              </p>
              <div className="mx-auto mt-3 h-2 w-full max-w-md overflow-hidden rounded-full bg-app">
                <div
                  className="h-full rounded-full bg-pearl-aqua-500 transition-all"
                  style={{ width: `${progress}%` }}
                />
              </div>
            </div>
          ) : result?.layoutPreview ? (
            <div className="rounded-xl border border-line bg-app p-5">
              <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">
                Word layout preview — page 1
              </p>
              <div
                className="relative mx-auto mt-3 w-full max-w-xl overflow-hidden rounded-md border border-line bg-white text-black shadow-sm"
                style={{
                  aspectRatio: `${result.layoutPreview.width} / ${result.layoutPreview.height}`,
                  containerType: "inline-size",
                }}
              >
                {result.layoutPreview.images.map((image, index) => (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    key={index}
                    src={image.url}
                    alt={`Image ${index + 1} from your PDF`}
                    className="absolute"
                    style={{
                      left: `${(image.x / result.layoutPreview.width) * 100}%`,
                      top: `${(image.top / result.layoutPreview.height) * 100}%`,
                      width: `${(image.width / result.layoutPreview.width) * 100}%`,
                      height: `${(image.height / result.layoutPreview.height) * 100}%`,
                    }}
                  />
                ))}
                {(result.layoutPreview.shapes || []).map((shape, index) => (
                  <span
                    key={`shape-${index}`}
                    className="absolute"
                    style={{
                      left: `${(shape.x / result.layoutPreview.width) * 100}%`,
                      top: `${(shape.top / result.layoutPreview.height) * 100}%`,
                      width: `${(shape.width / result.layoutPreview.width) * 100}%`,
                      height: `${(shape.height / result.layoutPreview.height) * 100}%`,
                      backgroundColor: shape.kind === "rect-outline"
                        ? "transparent"
                        : `rgb(${shape.color.join(",")})`,
                      border: shape.kind === "rect-outline"
                        ? `1px solid rgb(${shape.color.join(",")})`
                        : undefined,
                      boxSizing: "border-box",
                    }}
                  />
                ))}
                {(result.layoutPreview.tables || []).map((table, tableIndex) => (
                  <span
                    key={`table-${tableIndex}`}
                    className="absolute grid"
                    style={{
                      left: `${(table.x / result.layoutPreview.width) * 100}%`,
                      top: `${(table.top / result.layoutPreview.height) * 100}%`,
                      width: `${(table.width / result.layoutPreview.width) * 100}%`,
                      height: `${(table.height / result.layoutPreview.height) * 100}%`,
                      gridTemplateColumns: table.colWidths.map((w) => `${w}fr`).join(" "),
                      gridTemplateRows: table.rowHeights.map((h) => `${h}fr`).join(" "),
                      border: `1px solid rgb(${(table.borderColor || [0, 0, 0]).join(",")})`,
                      boxSizing: "border-box",
                    }}
                  >
                    {table.cells.flatMap((row, r) =>
                      row.map((cell, c) => (
                        <span
                          key={`${r}-${c}`}
                          className="overflow-hidden"
                          style={{
                            borderRight: c < row.length - 1 ? `1px solid rgb(${(table.borderColor || [0, 0, 0]).join(",")})` : undefined,
                            borderBottom: r < table.cells.length - 1 ? `1px solid rgb(${(table.borderColor || [0, 0, 0]).join(",")})` : undefined,
                            backgroundColor: cell.shading ? `rgb(${cell.shading.join(",")})` : undefined,
                            padding: "0.4cqw 0.8cqw",
                            boxSizing: "border-box",
                          }}
                        >
                          {cell.lines.map((line, lineIndex) => (
                            <span
                              key={lineIndex}
                              className="block whitespace-nowrap leading-tight"
                              style={{ fontSize: `${(line.size / result.layoutPreview.width) * 100}cqw` }}
                            >
                              {line.runs.map((run, runIndex) => (
                                <span
                                  key={runIndex}
                                  style={{
                                    fontWeight: run.bold ? 700 : 400,
                                    fontStyle: run.italic ? "italic" : "normal",
                                    fontFamily: run.font || "Calibri",
                                    color: run.color ? `rgb(${run.color.join(",")})` : undefined,
                                  }}
                                >
                                  {run.text}
                                </span>
                              ))}
                            </span>
                          ))}
                        </span>
                      ))
                    )}
                  </span>
                ))}
                {result.layoutPreview.lines.map((line, index) => (
                  <span
                    key={index}
                    className="absolute whitespace-nowrap leading-none"
                    style={{
                      left: `${(line.x / result.layoutPreview.width) * 100}%`,
                      top: `${((result.layoutPreview.height - line.y - line.size * 0.92) / result.layoutPreview.height) * 100}%`,
                      fontSize: `${(line.size / result.layoutPreview.width) * 100}cqw`,
                    }}
                  >
                    {line.runs.map((run, runIndex) => (
                      <span
                        key={runIndex}
                        style={{
                          fontWeight: run.bold ? 700 : 400,
                          fontStyle: run.italic ? "italic" : "normal",
                          fontFamily: run.font || "Calibri",
                          color: run.color ? `rgb(${run.color.join(",")})` : undefined,
                        }}
                      >
                        {run.text}
                      </span>
                    ))}
                  </span>
                ))}
              </div>
              <p className="mt-3 text-xs text-ink-muted">
                Text is editable in Word and stays in place; stamps and
                images are carried over. Very complex tables may still
                shift slightly.
              </p>
            </div>
          ) : null}

          {successMessage && !isConverting ? (
            <p className="rounded-lg border border-tea-green-500/40 bg-tea-green-500/10 px-4 py-3 text-sm font-medium text-tea-green-700 dark:text-tea-green-300">
              {successMessage}
            </p>
          ) : null}
        </div>

      {errorMessage ? (
        <p className="mt-4 rounded-lg border border-tangerine-dream-500/40 bg-tangerine-dream-500/10 px-4 py-3 text-sm font-medium text-tangerine-dream-600 dark:text-tangerine-dream-400">
          {errorMessage}
        </p>
      ) : null}
        </ToolFullscreenPanel>
      )}

      {errorMessage ? (
        <p className="mt-4 rounded-lg border border-tangerine-dream-500/40 bg-tangerine-dream-500/10 px-4 py-3 text-sm font-medium text-tangerine-dream-600 dark:text-tangerine-dream-400">
          {errorMessage}
        </p>
      ) : null}
    </div>
  );
}
