"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  MousePointer2,
  Type,
  PenLine,
  Highlighter,
  Signature,
  Trash2,
  RotateCcw,
  Download,
  Upload,
  ShieldCheck,
  Loader2,
  ZoomIn,
} from "lucide-react";
import SignatureModal from "@/components/tools/SignatureModal";

const COLOR_SWATCHES = [
  { label: "Midnight Violet", value: "#170d12" },
  { label: "Tangerine Dream", value: "#f15a0e" },
  { label: "Pearl Aqua", value: "#2f9d98" },
  { label: "Vintage Berry", value: "#b94672" },
  { label: "Tea Green", value: "#87cf30" },
];

const SIZE_OPTIONS = [
  { label: "Small", stroke: 2, font: 16 },
  { label: "Medium", stroke: 4, font: 22 },
  { label: "Large", stroke: 7, font: 30 },
  { label: "XL", stroke: 11, font: 40 },
];

const ZOOM_OPTIONS = [
  { label: "75%", value: 0.75 },
  { label: "100%", value: 1 },
  { label: "125%", value: 1.25 },
  { label: "150%", value: 1.5 },
];

export default function PdfEditorWorkspace({ initialTool = "select" }) {
  const fileInputRef = useRef(null);
  const originalBytesRef = useRef(null);
  const pdfDocRef = useRef(null);
  const pdfCanvasRefs = useRef([]);
  const fabricCanvasRefs = useRef([]);
  const fabricInstancesRef = useRef([]);
  const fabricModuleRef = useRef(null);
  const activePageRef = useRef(0);

  const [isDragging, setIsDragging] = useState(false);
  const [fileName, setFileName] = useState("");
  const [pageCount, setPageCount] = useState(0);
  const [pageSizes, setPageSizes] = useState([]);
  const [isLoadingPdf, setIsLoadingPdf] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  const [activeTool, setActiveTool] = useState(
    initialTool === "signature" ? "select" : initialTool
  );
  const [activeColor, setActiveColor] = useState("#170d12");
  const [sizeIndex, setSizeIndex] = useState(1);
  const [zoom, setZoom] = useState(1);
  const [isSignatureModalOpen, setIsSignatureModalOpen] = useState(false);

  const currentSize = SIZE_OPTIONS[sizeIndex] || SIZE_OPTIONS[1];

  const disposeFabricInstances = useCallback(() => {
    fabricInstancesRef.current.forEach((fc) => {
      if (fc) {
        fc.dispose();
      }
    });
    fabricInstancesRef.current = [];
  }, []);

  const handleResetFile = useCallback(() => {
    disposeFabricInstances();
    if (pdfDocRef.current) {
      pdfDocRef.current.destroy?.();
      pdfDocRef.current = null;
    }
    originalBytesRef.current = null;
    pdfCanvasRefs.current = [];
    fabricCanvasRefs.current = [];
    setFileName("");
    setPageCount(0);
    setPageSizes([]);
    setErrorMessage("");
    setZoom(1);
  }, [disposeFabricInstances]);

  useEffect(() => {
    return () => {
      disposeFabricInstances();
      if (pdfDocRef.current) {
        pdfDocRef.current.destroy?.();
      }
    };
  }, [disposeFabricInstances]);

  const loadPdfFile = async (file) => {
    if (!file) return;
    if (
      file.type !== "application/pdf" &&
      !file.name.toLowerCase().endsWith(".pdf")
    ) {
      setErrorMessage("Please select a valid PDF file (.pdf).");
      return;
    }

    setErrorMessage("");
    setIsLoadingPdf(true);
    disposeFabricInstances();

    try {
      const arrayBuffer = await file.arrayBuffer();
      originalBytesRef.current = new Uint8Array(arrayBuffer);

      const pdfjs = await import("pdfjs-dist");
      pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";

      const loadingTask = pdfjs.getDocument({
        data: arrayBuffer.slice(0),
      });
      const pdf = await loadingTask.promise;
      pdfDocRef.current = pdf;

      const sizes = [];
      for (let i = 1; i <= pdf.numPages; i += 1) {
        const page = await pdf.getPage(i);
        const vp = page.getViewport({ scale: 1 });
        sizes.push({ width: vp.width, height: vp.height });
      }

      setFileName(file.name);
      setPageSizes(sizes);
      setPageCount(pdf.numPages);
      activePageRef.current = 0;

      if (initialTool === "signature") {
        setIsSignatureModalOpen(true);
      }
    } catch (err) {
      console.error("Failed to load PDF:", err);
      setErrorMessage(
        "Could not read this PDF. It may be password-protected or corrupted."
      );
      handleResetFile();
    } finally {
      setIsLoadingPdf(false);
    }
  };

  // Initialize Fabric canvases once pageCount and pageSizes are ready
  useEffect(() => {
    if (pageCount === 0 || pageSizes.length === 0) return;

    let cancelled = false;

    const setupFabricCanvases = async () => {
      const fabricMod = await import("fabric");
      if (cancelled) return;
      fabricModuleRef.current = fabricMod;
      const { Canvas, PencilBrush } = fabricMod;

      disposeFabricInstances();

      const instances = pageSizes.map((size, idx) => {
        const el = fabricCanvasRefs.current[idx];
        if (!el) return null;

        const fc = new Canvas(el, {
          width: size.width * zoom,
          height: size.height * zoom,
          selection: true,
          preserveObjectStacking: true,
        });
        fc.setZoom(zoom);
        fc.freeDrawingBrush = new PencilBrush(fc);

        fc.on("mouse:down", () => {
          activePageRef.current = idx;
        });

        return fc;
      });

      fabricInstancesRef.current = instances;
    };

    setupFabricCanvases();

    return () => {
      cancelled = true;
    };
    // Only run when a new PDF document is mounted (pageCount/pageSizes change)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pageCount, pageSizes]);

  // Render PDF pages to base <canvas> whenever pdfDoc or zoom changes
  useEffect(() => {
    const pdf = pdfDocRef.current;
    if (!pdf || pageCount === 0) return;

    let cancelled = false;

    const renderAllPages = async () => {
      for (let i = 1; i <= pdf.numPages; i += 1) {
        if (cancelled) return;
        const page = await pdf.getPage(i);
        if (cancelled) return;

        const canvas = pdfCanvasRefs.current[i - 1];
        if (!canvas) continue;

        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const viewport = page.getViewport({ scale: zoom });

        canvas.width = Math.floor(viewport.width * dpr);
        canvas.height = Math.floor(viewport.height * dpr);
        canvas.style.width = `${viewport.width}px`;
        canvas.style.height = `${viewport.height}px`;

        const ctx = canvas.getContext("2d");
        if (!ctx) continue;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

        await page.render({
          canvasContext: ctx,
          viewport,
        }).promise;
      }
    };

    renderAllPages();

    // Also update existing Fabric canvases' zoom & dimensions
    fabricInstancesRef.current.forEach((fc, idx) => {
      const base = pageSizes[idx];
      if (!fc || !base) return;
      fc.setDimensions({
        width: base.width * zoom,
        height: base.height * zoom,
      });
      fc.setZoom(zoom);
      fc.renderAll();
    });

    return () => {
      cancelled = true;
    };
  }, [pageCount, pageSizes, zoom]);

  // Sync activeTool, activeColor, and size to all Fabric canvases
  useEffect(() => {
    const fabricMod = fabricModuleRef.current;
    if (!fabricMod || fabricInstancesRef.current.length === 0) return;

    const { IText, PencilBrush, Rect } = fabricMod;

    const cleanups = fabricInstancesRef.current.map((fc, pageIdx) => {
      if (!fc) return () => {};

      fc.isDrawingMode = activeTool === "draw";
      fc.selection = activeTool === "select";

      if (activeTool === "draw") {
        if (!fc.freeDrawingBrush) {
          fc.freeDrawingBrush = new PencilBrush(fc);
        }
        fc.freeDrawingBrush.color = activeColor;
        fc.freeDrawingBrush.width = currentSize.stroke;
      }

      const handleMouseDown = (opt) => {
        activePageRef.current = pageIdx;
        if (opt.target) return;

        const pointer = fc.getScenePoint
          ? fc.getScenePoint(opt.e)
          : fc.getPointer(opt.e);

        if (activeTool === "text") {
          const textBox = new IText("Type here", {
            left: pointer.x,
            top: pointer.y,
            fill: activeColor,
            fontSize: currentSize.font,
            fontFamily: "Helvetica, Arial, sans-serif",
          });
          fc.add(textBox);
          fc.setActiveObject(textBox);
          textBox.enterEditing();
          textBox.selectAll();
          fc.renderAll();
          setActiveTool("select");
        } else if (activeTool === "highlight") {
          const rect = new Rect({
            left: pointer.x,
            top: pointer.y,
            width: 180,
            height: 28,
            fill: activeColor,
            opacity: 0.35,
            rx: 4,
            ry: 4,
          });
          fc.add(rect);
          fc.setActiveObject(rect);
          fc.renderAll();
          setActiveTool("select");
        }
      };

      fc.on("mouse:down", handleMouseDown);
      return () => {
        fc.off("mouse:down", handleMouseDown);
      };
    });

    return () => {
      cleanups.forEach((fn) => fn());
    };
  }, [activeTool, activeColor, currentSize, pageCount]);

  const handleDeleteSelected = useCallback(() => {
    fabricInstancesRef.current.forEach((fc) => {
      if (!fc) return;
      const activeObjects = fc.getActiveObjects();
      if (activeObjects.length === 0) return;

      const isEditingText = activeObjects.some((obj) => obj.isEditing);
      if (isEditingText) return;

      activeObjects.forEach((obj) => fc.remove(obj));
      fc.discardActiveObject();
      fc.renderAll();
    });
  }, []);

  // Keyboard Delete / Backspace support
  useEffect(() => {
    if (pageCount === 0) return;

    const handleKeyDown = (e) => {
      if (e.key !== "Delete" && e.key !== "Backspace") return;
      const tag = document.activeElement?.tagName?.toLowerCase();
      if (tag === "input" || tag === "textarea" || tag === "select") return;

      const isAnyEditing = fabricInstancesRef.current.some((fc) => {
        const obj = fc?.getActiveObject();
        return obj && obj.isEditing;
      });
      if (isAnyEditing) return;

      e.preventDefault();
      handleDeleteSelected();
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [pageCount, handleDeleteSelected]);

  const handleInsertSignature = async (dataUrl) => {
    const fabricMod = fabricModuleRef.current;
    if (!fabricMod) return;
    const { FabricImage } = fabricMod;

    const targetIndex = activePageRef.current || 0;
    const fc = fabricInstancesRef.current[targetIndex];
    const base = pageSizes[targetIndex];
    if (!fc || !base) return;

    const img = await FabricImage.fromURL(dataUrl);
    const maxW = Math.min(220, base.width * 0.45);
    const scale = img.width > maxW ? maxW / img.width : 0.6;

    img.set({
      left: Math.max(24, (base.width - img.width * scale) / 2),
      top: Math.max(24, base.height * 0.35),
      scaleX: scale,
      scaleY: scale,
    });

    fc.add(img);
    fc.setActiveObject(img);
    fc.renderAll();
    setActiveTool("select");
  };

  const handleDownloadPdf = async () => {
    if (!originalBytesRef.current || pageCount === 0) return;
    setIsExporting(true);
    setErrorMessage("");

    try {
      const { PDFDocument } = await import("pdf-lib");
      const pdfDoc = await PDFDocument.load(originalBytesRef.current);
      const pages = pdfDoc.getPages();

      for (let i = 0; i < pages.length; i += 1) {
        const fc = fabricInstancesRef.current[i];
        const base = pageSizes[i];
        if (!fc || !base) continue;

        if (fc.getObjects().length === 0) continue;

        fc.discardActiveObject();
        fc.setDimensions({ width: base.width, height: base.height });
        fc.setZoom(1);
        fc.renderAll();

        const pngDataUrl = fc.toDataURL({
          format: "png",
          multiplier: 2,
        });

        // Restore user's zoom level immediately
        fc.setDimensions({
          width: base.width * zoom,
          height: base.height * zoom,
        });
        fc.setZoom(zoom);
        fc.renderAll();

        const pngBytes = await fetch(pngDataUrl).then((res) =>
          res.arrayBuffer()
        );
        const embeddedPng = await pdfDoc.embedPng(pngBytes);
        const pdfPage = pages[i];
        pdfPage.drawImage(embeddedPng, {
          x: 0,
          y: 0,
          width: pdfPage.getWidth(),
          height: pdfPage.getHeight(),
        });
      }

      const exportedBytes = await pdfDoc.save();
      const blob = new Blob([exportedBytes], { type: "application/pdf" });
      const url = URL.createObjectURL(blob);

      const link = document.createElement("a");
      link.href = url;
      link.download = `edited-${fileName || "document.pdf"}`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    } catch (err) {
      console.error("PDF export failed:", err);
      setErrorMessage("Failed to export PDF. Please try again.");
    } finally {
      setIsExporting(false);
    }
  };

  // Upload State
  if (pageCount === 0) {
    return (
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragging(false);
          const droppedFile = e.dataTransfer.files?.[0];
          if (droppedFile) loadPdfFile(droppedFile);
        }}
        className={`flex min-h-[420px] flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-14 text-center transition-colors sm:min-h-[480px] sm:px-12 ${
          isDragging
            ? "border-tangerine-dream-400 bg-tangerine-dream-500/10"
            : "border-line bg-card hover:border-ink-muted"
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept="application/pdf"
          className="sr-only"
          onChange={(e) => {
            const picked = e.target.files?.[0];
            if (picked) loadPdfFile(picked);
          }}
        />

        <div className="mx-auto mb-6 flex h-20 w-20 items-center justify-center rounded-xl bg-pearl-aqua-100 text-pearl-aqua-700 dark:bg-pearl-aqua-500/15 dark:text-pearl-aqua-300">
          {isLoadingPdf ? (
            <Loader2 className="h-8 w-8 animate-spin" aria-hidden="true" />
          ) : (
            <Upload className="h-8 w-8" aria-hidden="true" />
          )}
        </div>

        <h2 className="text-xl font-bold text-ink">
          {isLoadingPdf
            ? "Loading PDF into Browser Memory..."
            : "Drop your PDF file here"}
        </h2>
        <p className="mx-auto mt-2 max-w-md text-sm text-ink-muted">
          Recommended under 50 MB for smooth multi-page canvas rendering. Your
          document stays strictly on your device.
        </p>

        {errorMessage && (
          <p className="mt-3 text-sm font-medium text-tangerine-dream-500">
            {errorMessage}
          </p>
        )}

        <div className="mt-6">
          <button
            type="button"
            disabled={isLoadingPdf}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-2 rounded-lg bg-cta px-8 py-4 text-base font-semibold text-white shadow-sm transition-colors hover:bg-cta-hover disabled:opacity-60"
          >
            <Upload className="h-4 w-4" aria-hidden="true" />
            <span>Select PDF File</span>
          </button>
        </div>

        <div className="mt-5 inline-flex items-center gap-1.5 rounded-full border border-tea-green-500/35 bg-tea-green-500/10 px-3.5 py-1 text-xs font-semibold text-tea-green-700 dark:border-tea-green-400/30 dark:bg-tea-green-400/10 dark:text-tea-green-300">
          <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
          <span>100% Local Browser Processing</span>
        </div>
      </div>
    );
  }

  const TOOL_BUTTONS = [
    { id: "select", label: "Select / Move", icon: MousePointer2 },
    { id: "text", label: "Add Text", icon: Type },
    { id: "draw", label: "Freehand Draw", icon: PenLine },
    { id: "highlight", label: "Highlight", icon: Highlighter },
  ];

  // Active Editor State
  return (
    <div className="overflow-hidden rounded-xl border border-line bg-card shadow-sm">
      {/* Top Sticky Toolbar */}
      <div className="sticky top-[61px] z-30 flex flex-wrap items-center justify-between gap-3 border-b border-line bg-card px-4 py-3">
        {/* Tool Modes */}
        <div className="flex flex-wrap items-center gap-1.5">
          {TOOL_BUTTONS.map((btn) => {
            const Icon = btn.icon;
            const isActive = activeTool === btn.id;
            return (
              <button
                key={btn.id}
                type="button"
                onClick={() => setActiveTool(btn.id)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                  isActive
                    ? "bg-brand text-midnight-violet-950"
                    : "border border-line bg-app text-ink-muted hover:bg-card-hover hover:text-ink"
                }`}
              >
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{btn.label}</span>
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => setIsSignatureModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-pearl-aqua-500/40 bg-pearl-aqua-500/10 px-3 py-1.5 text-xs font-semibold text-pearl-aqua-700 transition-colors hover:bg-pearl-aqua-500/20 dark:text-pearl-aqua-300"
          >
            <Signature className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Sign PDF</span>
          </button>
        </div>

        {/* Swatches & Size */}
        <div className="flex flex-wrap items-center gap-3">
          <div
            className="flex items-center gap-1.5"
            aria-label="Annotation color"
          >
            {COLOR_SWATCHES.map((swatch) => (
              <button
                key={swatch.value}
                type="button"
                aria-label={swatch.label}
                onClick={() => setActiveColor(swatch.value)}
                style={{ backgroundColor: swatch.value }}
                className={`h-6 w-6 rounded-full border-2 transition-transform ${
                  activeColor === swatch.value
                    ? "scale-110 border-pearl-aqua-400 ring-2 ring-pearl-aqua-400/40"
                    : "border-line"
                }`}
              />
            ))}
          </div>

          <select
            aria-label="Font and stroke size"
            value={sizeIndex}
            onChange={(e) => setSizeIndex(Number(e.target.value))}
            className="rounded-lg border border-line bg-app px-2.5 py-1.5 text-xs font-medium text-ink focus:border-brand focus:outline-none"
          >
            {SIZE_OPTIONS.map((opt, idx) => (
              <option key={opt.label} value={idx}>
                Size: {opt.label}
              </option>
            ))}
          </select>

          <div className="flex items-center gap-1">
            <ZoomIn className="h-3.5 w-3.5 text-ink-muted" aria-hidden="true" />
            <select
              aria-label="Zoom level"
              value={zoom}
              onChange={(e) => setZoom(Number(e.target.value))}
              className="rounded-lg border border-line bg-app px-2 py-1.5 text-xs font-medium text-ink focus:border-brand focus:outline-none"
            >
              {ZOOM_OPTIONS.map((opt) => (
                <option key={opt.label} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Actions & Export */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleDeleteSelected}
            title="Delete Selected (Delete / Backspace)"
            className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-app px-2.5 py-1.5 text-xs font-semibold text-ink-muted transition-colors hover:bg-card-hover hover:text-ink"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Delete Selected</span>
          </button>

          <button
            type="button"
            onClick={handleResetFile}
            className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-app px-2.5 py-1.5 text-xs font-semibold text-ink-muted transition-colors hover:bg-card-hover hover:text-ink"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Reset File</span>
          </button>

          <button
            type="button"
            disabled={isExporting}
            onClick={handleDownloadPdf}
            className="inline-flex items-center gap-2 rounded-lg bg-cta px-4 py-1.5 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-cta-hover disabled:opacity-60"
          >
            {isExporting ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>{isExporting ? "Exporting..." : "Download Edited PDF"}</span>
          </button>
        </div>
      </div>

      {/* Status Bar */}
      <div className="flex items-center justify-between border-b border-line bg-app/60 px-4 py-2 text-xs text-ink-muted">
        <span className="truncate font-medium text-ink">
          {fileName} ({pageCount} {pageCount === 1 ? "page" : "pages"})
        </span>
        <span>
          {activeTool === "text" && "Click anywhere on a page to place text"}
          {activeTool === "draw" && "Drag to draw freehand annotations"}
          {activeTool === "highlight" && "Click on a page to place a highlight"}
          {activeTool === "select" &&
            "Click objects to move, resize, or press Delete"}
        </span>
      </div>

      {errorMessage && (
        <div className="border-b border-line bg-tangerine-dream-500/10 px-4 py-2 text-xs font-medium text-tangerine-dream-500">
          {errorMessage}
        </div>
      )}

      {/* Multi-Page PDF + Fabric Canvas Stack */}
      <div className="max-h-[75vh] overflow-auto bg-app/80 p-4 sm:p-8">
        <div className="flex flex-col items-center gap-6">
          {pageSizes.map((size, idx) => (
            <div key={idx} className="space-y-1.5">
              <div className="text-center text-[11px] font-medium text-ink-muted">
                Page {idx + 1} of {pageCount}
              </div>
              <div
                style={{
                  width: `${size.width * zoom}px`,
                  height: `${size.height * zoom}px`,
                }}
                className="relative overflow-hidden rounded-lg border border-line bg-pearl-aqua-50 shadow-lg"
              >
                <canvas
                  ref={(el) => {
                    pdfCanvasRefs.current[idx] = el;
                  }}
                  className="block"
                />
                <div className="absolute inset-0">
                  <canvas
                    ref={(el) => {
                      fabricCanvasRefs.current[idx] = el;
                    }}
                  />
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {isSignatureModalOpen && (
        <SignatureModal
          isOpen={isSignatureModalOpen}
          onClose={() => setIsSignatureModalOpen(false)}
          onInsert={handleInsertSignature}
        />
      )}
    </div>
  );
}
