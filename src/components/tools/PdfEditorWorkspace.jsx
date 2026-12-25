"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import BrandedLoader from "@/components/ui/BrandedLoader";
import { createPortal } from "react-dom";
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
  X,
  SlidersHorizontal,
  TextCursorInput,
} from "lucide-react";
import SignatureModal from "@/components/tools/SignatureModal";
import GuidedTour from "@/components/tools/GuidedTour";
import {
  SidebarResizeHandle,
  useSidebarWidth,
} from "@/components/tools/SidebarResize";
import {
  fontInfoFromName,
  extractTextColors,
  assignTextColors,
} from "@/lib/pdf-to-word";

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

const FONT_OPTIONS = [
  { label: "Sans (Arial)", value: "Helvetica, Arial, sans-serif" },
  { label: "Serif (Georgia)", value: "Georgia, 'Times New Roman', serif" },
  { label: "Times", value: "'Times New Roman', Times, serif" },
  { label: "Mono (Courier)", value: "'Courier New', Courier, monospace" },
  { label: "Verdana", value: "Verdana, Geneva, sans-serif" },
  { label: "Comic Sans", value: "'Comic Sans MS', 'Comic Sans', cursive" },
  { label: "Impact", value: "Impact, 'Arial Black', sans-serif" },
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
  const textSegmentsRef = useRef({}); // pageIdx -> editable text segments
  const editedSegmentsRef = useRef(new Map()); // segKey -> fabric IText
  const isDirtyRef = useRef(false);
  const markDirty = useCallback(() => { isDirtyRef.current = true; setIsDirty(true); }, []);
  const clearDirty = useCallback(() => { isDirtyRef.current = false; setIsDirty(false); }, []);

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
  const canvasWrapRef = useRef(null);
  const [canvasWrapWidth, setCanvasWrapWidth] = useState(0);
  // Fit-to-width: shrink pages to the visible canvas area on small screens
  // (zoom multiplies this, so zooming in still enlarges beyond fit).
  const maxPageWidth = pageSizes.reduce((m, s2) => Math.max(m, s2.width), 0);
  const fitScale = maxPageWidth && canvasWrapWidth
    ? Math.min(1, Math.max(0.2, (canvasWrapWidth - 24) / maxPageWidth))
    : 1;
  const scale = zoom * fitScale;
  useEffect(() => {
    const el = canvasWrapRef.current;
    if (!el || pageCount === 0) return;
    const update = () => setCanvasWrapWidth(el.clientWidth);
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [pageCount]);
  const [isSignatureModalOpen, setIsSignatureModalOpen] = useState(false);
  const [showProps, setShowProps] = useState(false);
  const { width: sidebarWidth, setWidth: setSidebarWidth, resetWidth: resetSidebarWidth } =
    useSidebarWidth();
  const [isDirty, setIsDirty] = useState(false);
  const [fabricReady, setFabricReady] = useState(false);
  const [fontSize, setFontSize] = useState(22);
  const [fontFamily, setFontFamily] = useState(FONT_OPTIONS[0].value);
  const [isBold, setIsBold] = useState(false);
  const [isItalic, setIsItalic] = useState(false);
  const [hasSelection, setHasSelection] = useState(false);
  const [showLeavePopup, setShowLeavePopup] = useState(false);
  const [editHint, setEditHint] = useState("");

  const currentSize = SIZE_OPTIONS[sizeIndex] || SIZE_OPTIONS[1];

  // Full-screen editor: lock page scroll behind the overlay
  useEffect(() => {
    if (pageCount === 0) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = prev; };
  }, [pageCount]);

  // Warn before leaving with unsaved edits (tab close / reload / back)
  useEffect(() => {
    if (pageCount === 0) return;
    const onBeforeUnload = (e) => {
      if (!isDirtyRef.current) return;
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    window.history.pushState({ dpEditor: true }, "");
    const onPopState = () => {
      if (isDirtyRef.current) {
        window.history.pushState({ dpEditor: true }, "");
        setShowLeavePopup(true);
      }
    };
    window.addEventListener("popstate", onPopState);
    return () => {
      window.removeEventListener("beforeunload", onBeforeUnload);
      window.removeEventListener("popstate", onPopState);
    };
  }, [pageCount]);

  const requestClose = () => {
    if (isDirtyRef.current) setShowLeavePopup(true);
    else handleResetFile();
  };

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
    textSegmentsRef.current = {};
    editedSegmentsRef.current = new Map();
    setEditHint("");
    clearDirty();
    setShowLeavePopup(false);
  }, [disposeFabricInstances, clearDirty]);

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
          width: size.width * scale,
          height: size.height * scale,
          selection: true,
          preserveObjectStacking: true,
        });
        fc.setZoom(scale);
        fc.freeDrawingBrush = new PencilBrush(fc);

        fc.on("mouse:down", () => {
          activePageRef.current = idx;
        });
        fc.on("object:added", markDirty);
        fc.on("object:modified", markDirty);
        fc.on("object:removed", markDirty);
        const syncSelection = () => {
          const obj = fc.getActiveObject();
          setHasSelection(!!obj);
          if (!obj) return;
          if (obj.type === "i-text" || obj.type === "text" || obj.type === "textbox") {
            if (obj.fontSize) setFontSize(Math.round(obj.fontSize));
            if (obj.fontFamily) setFontFamily(obj.fontFamily);
            setIsBold(obj.fontWeight === "bold" || Number(obj.fontWeight) >= 600);
            setIsItalic(obj.fontStyle === "italic");
            if (typeof obj.fill === "string") setActiveColor(obj.fill);
          } else if (obj.type === "path" && typeof obj.stroke === "string") {
            setActiveColor(obj.stroke);
          } else if (typeof obj.fill === "string") {
            setActiveColor(obj.fill);
          }
        };
        fc.on("selection:created", syncSelection);
        fc.on("selection:updated", syncSelection);
        fc.on("selection:cleared", () => setHasSelection(false));

        return fc;
      });

      fabricInstancesRef.current = instances;
      setFabricReady(true);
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
        const viewport = page.getViewport({ scale });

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
        width: base.width * scale,
        height: base.height * scale,
      });
      fc.setZoom(scale);
      fc.renderAll();
    });

    return () => {
      cancelled = true;
    };
  }, [pageCount, pageSizes, scale]);

  // ---- Edit existing PDF text -------------------------------------------
  // Click a word/line with the Edit Text tool: the original glyphs are
  // covered with a background-matched rectangle and an editable text
  // box in the same position/font/size/colour sits on top. Export
  // already rasterises the Fabric overlay over the original page, so
  // the cover hides the old text and the new text prints in its place.
  // Rotated/vertical/complex text is left untouched rather than broken.
  const loadTextSegments = useCallback(async (pageIdx) => {
    if (textSegmentsRef.current[pageIdx]) return textSegmentsRef.current[pageIdx];
    const pdf = pdfDocRef.current;
    const base = pageSizes[pageIdx];
    if (!pdf || !base) return [];
    const page = await pdf.getPage(pageIdx + 1);
    const textContent = await page.getTextContent();
    const items = textContent.items.filter((it) => it.str && it.str.trim());
    try {
      const pdfjs = await import("pdfjs-dist");
      const opList = await page.getOperatorList();
      assignTextColors(items, extractTextColors(opList, pdfjs.OPS));
    } catch { /* colour stays default black */ }
    const norm = [];
    for (const it of items) {
      const t = it.transform;
      const fontSize = Math.hypot(t[2], t[3]) || it.height || 12;
      // Skip rotated / vertical text: editing it would break structure.
      if (Math.abs(t[1]) > 0.01 || Math.abs(t[2]) > fontSize * 0.35) continue;
      if (!it.width || it.width < 4) continue;
      const style = textContent.styles?.[it.fontName] || {};
      const info = fontInfoFromName(it.fontName, style.fontFamily);
      norm.push({
        str: it.str,
        x: t[4],
        baseline: base.height - t[5],
        width: it.width,
        fontSize,
        family: info.family,
        bold: info.bold,
        italic: info.italic,
        color: it.color || [0, 0, 0],
      });
    }
    // Merge same-line fragments (same baseline/font, small gap) into
    // one editable segment so a whole line edits as one piece.
    norm.sort((a, b) => a.baseline - b.baseline || a.x - b.x);
    const segments = [];
    for (const it of norm) {
      const prev = segments[segments.length - 1];
      const gap = prev ? it.x - (prev.x + prev.width) : Infinity;
      if (
        prev &&
        Math.abs(prev.baseline - it.baseline) < 2 &&
        Math.abs(prev.fontSize - it.fontSize) < 1 &&
        prev.family === it.family && prev.bold === it.bold &&
        gap > -2 && gap < it.fontSize * 1.2
      ) {
        prev.str += (gap > it.fontSize * 0.25 && !prev.str.endsWith(" ") && !it.str.startsWith(" ") ? " " : "") + it.str;
        prev.width = it.x + it.width - prev.x;
      } else {
        segments.push({ ...it });
      }
    }
    segments.forEach((seg, i) => { seg.key = `${pageIdx}:${i}`; });
    textSegmentsRef.current[pageIdx] = segments;
    return segments;
  }, [pageSizes]);

  const sampleBackground = useCallback((pageIdx, seg) => {
    try {
      const canvas = pdfCanvasRefs.current[pageIdx];
      const base = pageSizes[pageIdx];
      if (!canvas || !base) return "#ffffff";
      const sx = canvas.width / base.width;
      const sy = canvas.height / base.height;
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      const pts = [];
      const x0 = Math.max(0, (seg.x - 3) * sx), x1 = Math.min(canvas.width - 1, (seg.x + seg.width + 3) * sx);
      const y0 = Math.max(0, (seg.baseline - seg.fontSize - 3) * sy), y1 = Math.min(canvas.height - 1, (seg.baseline + 3) * sy);
      for (let i = 0; i <= 8; i += 1) {
        pts.push([x0 + ((x1 - x0) * i) / 8, y0], [x0 + ((x1 - x0) * i) / 8, y1]);
      }
      pts.push([x0, (y0 + y1) / 2], [x1, (y0 + y1) / 2]);
      const cols = pts.map(([x, y]) => {
        const d = ctx.getImageData(Math.round(x), Math.round(y), 1, 1).data;
        return [d[0], d[1], d[2]];
      });
      const med = [0, 1, 2].map((c) => cols.map((col) => col[c]).sort((a, b) => a - b)[Math.floor(cols.length / 2)]);
      return `#${med.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("")}`;
    } catch { return "#ffffff"; }
  }, [pageSizes]);

  const editExistingTextAt = useCallback(async (pageIdx, pointer) => {
    const fc = fabricInstancesRef.current[pageIdx];
    const fabricMod = fabricModuleRef.current;
    if (!fc || !fabricMod) return;
    const segments = await loadTextSegments(pageIdx);
    const seg = segments.find(
      (sg) =>
        pointer.x >= sg.x - 4 && pointer.x <= sg.x + sg.width + 4 &&
        pointer.y >= sg.baseline - sg.fontSize - 4 && pointer.y <= sg.baseline + sg.fontSize * 0.35
    );
    if (!seg) {
      setEditHint("No editable text there, click directly on a word or line. Scanned/image text cannot be edited.");
      return;
    }
    setEditHint("");
    const existing = editedSegmentsRef.current.get(seg.key);
    if (existing && fc.getObjects().includes(existing)) {
      fc.setActiveObject(existing);
      existing.enterEditing();
      fc.renderAll();
      return;
    }
    const { IText, Rect } = fabricMod;
    const cover = new Rect({
      left: seg.x - 2,
      top: seg.baseline - seg.fontSize - 2,
      width: seg.width + 4,
      height: seg.fontSize * 1.35,
      fill: sampleBackground(pageIdx, seg),
      originX: "left",
      originY: "top",
      selectable: false,
      evented: false,
    });
    cover.dpEditCoverFor = seg.key;
    const familyMap = {
      Arial: "Helvetica, Arial, sans-serif",
      Calibri: "Calibri, Arial, sans-serif",
      "Times New Roman": "'Times New Roman', Times, serif",
      "Courier New": "'Courier New', Courier, monospace",
    };
    const textBox = new IText(seg.str, {
      left: seg.x,
      top: seg.baseline - seg.fontSize,
      fill: `#${seg.color.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, "0")).join("")}`,
      fontSize: seg.fontSize,
      fontFamily: familyMap[seg.family] || "Helvetica, Arial, sans-serif",
      fontWeight: seg.bold ? "bold" : "normal",
      fontStyle: seg.italic ? "italic" : "normal",
      originX: "left",
      originY: "top",
      lockMovementX: true,
      lockMovementY: true,
      lockRotation: true,
      hasControls: false,
    });
    textBox.dpEditKey = seg.key;
    textBox.dpOriginalText = seg.str;
    fc.add(cover);
    fc.add(textBox);
    // Match original line width so layout does not shift.
    if (textBox.width > 0) {
      const ratio = seg.width / textBox.width;
      if (ratio > 0.65 && ratio < 1.4) textBox.set("scaleX", ratio);
    }
    editedSegmentsRef.current.set(seg.key, textBox);
    fc.setActiveObject(textBox);
    textBox.enterEditing();
    textBox.selectAll();
    fc.renderAll();
    markDirty();
  }, [loadTextSegments, sampleBackground, markDirty]);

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
        if (activeTool === "editText") {
          if (opt.target?.dpEditKey) return; // already-editable text handles itself
          const pointer = fc.getScenePoint ? fc.getScenePoint(opt.e) : fc.getPointer(opt.e);
          editExistingTextAt(pageIdx, pointer);
          return;
        }
        if (opt.target) return;

        const pointer = fc.getScenePoint
          ? fc.getScenePoint(opt.e)
          : fc.getPointer(opt.e);

        if (activeTool === "text") {
          const textBox = new IText("Type here", {
            left: pointer.x,
            top: pointer.y,
            fill: activeColor,
            fontSize,
            fontFamily,
            fontWeight: isBold ? "bold" : "normal",
            fontStyle: isItalic ? "italic" : "normal",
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

      const handleDblClick = (opt) => {
        if (opt.target) return;
        const pointer = fc.getScenePoint ? fc.getScenePoint(opt.e) : fc.getPointer(opt.e);
        editExistingTextAt(pageIdx, pointer);
      };
      fc.on("mouse:down", handleMouseDown);
      fc.on("mouse:dblclick", handleDblClick);
      return () => {
        fc.off("mouse:down", handleMouseDown);
        fc.off("mouse:dblclick", handleDblClick);
      };
    });

    return () => {
      cleanups.forEach((fn) => fn());
    };
  }, [activeTool, activeColor, currentSize, pageCount, fabricReady, fontSize, fontFamily, isBold, isItalic, editExistingTextAt]);


  const applyToSelected = useCallback((apply) => {
    let changed = false;
    fabricInstancesRef.current.forEach((fc) => {
      if (!fc) return;
      fc.getActiveObjects().forEach((obj) => { apply(obj); obj.setCoords?.(); changed = true; });
      if (changed) fc.renderAll();
    });
    if (changed) markDirty();
    return changed;
  }, [markDirty]);

  const handleColorChange = (value) => {
    setActiveColor(value);
    applyToSelected((obj) => {
      if (obj.type === "path") obj.set("stroke", value);
      else obj.set("fill", value);
    });
  };
  const handleFontSizeChange = (value) => {
    const size = Math.min(72, Math.max(8, Number(value) || 8));
    setFontSize(size);
    applyToSelected((obj) => {
      if (obj.type === "i-text" || obj.type === "text" || obj.type === "textbox") obj.set("fontSize", size);
      else if (obj.type === "path") obj.set("strokeWidth", Math.max(1, Math.round(size / 6)));
    });
  };
  const handleFontFamilyChange = (value) => {
    setFontFamily(value);
    applyToSelected((obj) => { if ("fontFamily" in obj) obj.set("fontFamily", value); });
  };
  const handleBoldToggle = () => {
    const next = !isBold; setIsBold(next);
    applyToSelected((obj) => { if ("fontWeight" in obj) obj.set("fontWeight", next ? "bold" : "normal"); });
  };
  const handleItalicToggle = () => {
    const next = !isItalic; setIsItalic(next);
    applyToSelected((obj) => { if ("fontStyle" in obj) obj.set("fontStyle", next ? "italic" : "normal"); });
  };

  const handleDeleteSelected = useCallback(() => {
    fabricInstancesRef.current.forEach((fc) => {
      if (!fc) return;
      const activeObjects = fc.getActiveObjects();
      if (activeObjects.length === 0) return;

      const isEditingText = activeObjects.some((obj) => obj.isEditing);
      if (isEditingText) return;

      activeObjects.forEach((obj) => {
        fc.remove(obj);
        if (obj.dpEditKey) {
          editedSegmentsRef.current.delete(obj.dpEditKey);
          fc.getObjects()
            .filter((o) => o.dpEditCoverFor === obj.dpEditKey)
            .forEach((cover) => fc.remove(cover));
        }
      });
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

        fc.getObjects().forEach((obj) => {
          if (obj.isEditing) obj.exitEditing();
          obj.set({ borderColor: "transparent", editingBorderColor: "transparent" });
        });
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
          width: base.width * scale,
          height: base.height * scale,
        });
        fc.setZoom(scale);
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
      clearDirty();
      setShowLeavePopup(false);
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
        className={`dp-dropzone ${
          isDragging
            ? "border-tangerine-dream-400 bg-tangerine-dream-500/10"
            : "dp-dropzone-idle"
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

        <div className="dp-dropzone-icon">
          {isLoadingPdf ? (
            <BrandedLoader compact />
          ) : (
            <Upload className="h-8 w-8" aria-hidden="true" />
          )}
        </div>

        <h2 className="text-2xl font-extrabold tracking-tight text-ink sm:text-4xl">
          {isLoadingPdf
            ? "Loading PDF into Browser Memory..."
            : "Drop your PDF file here"}
        </h2>
        <p className="mx-auto mt-2 max-w-lg text-sm leading-relaxed text-ink-muted sm:mt-3 sm:text-base">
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
            className="dp-btn-primary disabled:opacity-60"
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
    { id: "editText", label: "Edit Text", icon: TextCursorInput },
    { id: "text", label: "Add Text", icon: Type },
    { id: "draw", label: "Freehand Draw", icon: PenLine },
    { id: "highlight", label: "Highlight", icon: Highlighter },
  ];

  // Active Editor State, full-screen Photoshop-style panel overlay.
  // Page (intro/guide/SEO) stays in the DOM behind it.
  const hint =
    activeTool === "editText" ? (editHint || "Click an existing word or line to edit it in place, font, size and colour are kept. Complex/rotated text is left untouched.")
    : activeTool === "text" ? "Click anywhere on a page to place text"
    : activeTool === "draw" ? "Drag to draw freehand annotations"
    : activeTool === "highlight" ? "Click on a page to place a highlight"
    : "Click objects to move or press Delete. Double-click existing text to edit it.";

  // Portal to <body> so no transformed ancestor can shrink the fixed overlay
  return createPortal(
    <div className="dp-fs-editor" role="dialog" aria-label="PDF Editor">
      {/* Slim top bar */}
      <div className="dp-fs-topbar">
        <div className="flex min-w-0 items-center gap-1">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo.svg" alt="DocuPulce logo" className="h-8 w-8 shrink-0 rounded-lg" />
          <span className="hidden font-extrabold tracking-tight text-ink sm:inline">
            Docu<span className="text-tangerine-dream-600 dark:text-tangerine-dream-400">Pulce</span>
          </span>
          <span className="ml-1.5 truncate text-xs font-medium text-ink-muted">
            {fileName} · {pageCount} {pageCount === 1 ? "page" : "pages"}
          </span>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <GuidedTour
            tourId="edit-pdf"
            steps={[
              {
                selector: ".dp-fs-rail",
                title: "Tools are here",
                text: "Pick a tool from this bar: Edit Text changes existing words, Add Text places new text, Draw and Highlight mark the page, Sign adds your signature.",
              },
              {
                selector: ".dp-fs-canvas",
                title: "Your PDF is in the middle",
                text: "Click on the page to use the selected tool. With Edit Text, click any existing word or line and type to change it in place.",
              },
              {
                selector: ".dp-fs-props, [aria-label='Toggle properties panel']",
                title: "Colour, size and font",
                text: "Change colour, text size, font style and zoom in the side panel. On a phone, tap the sliders button at the top to open it.",
              },
              {
                selector: ".dp-fs-props .dp-btn-action, .dp-fs-topbar .dp-btn-action",
                title: "Download when ready",
                text: "When you are happy, download your edited PDF with this button. Your file never leaves your browser.",
              },
            ]}
          />
          <button type="button" onClick={() => setShowProps((v) => !v)}
            className="dp-fs-iconbtn md:hidden" aria-label="Toggle properties panel">
            <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
          </button>
          <button type="button" disabled={isExporting} onClick={handleDownloadPdf}
            className="dp-btn-action !px-4 !py-2 !text-xs md:hidden">
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{isExporting ? "..." : "Download"}</span>
          </button>
          <button type="button" onClick={requestClose}
            className="dp-fs-iconbtn" aria-label="Close editor" title="Close editor">
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {errorMessage && (
        <div className="bg-tangerine-dream-500/10 px-4 py-2 text-xs font-medium text-tangerine-dream-500">
          {errorMessage}
        </div>
      )}

      <div className="dp-fs-body">
        {/* Left tools rail */}
        <div className="dp-fs-rail" aria-label="Editor tools">
          {TOOL_BUTTONS.map((btn) => {
            const Icon = btn.icon;
            const isActive = activeTool === btn.id;
            return (
              <button key={btn.id} type="button" onClick={() => setActiveTool(btn.id)}
                aria-pressed={isActive}
                className={`dp-fs-tool ${isActive ? "dp-fs-tool-active" : ""}`}>
                <Icon className="h-5 w-5" aria-hidden="true" />
                <span>{btn.label.replace(" / Move", "").replace("Freehand ", "")}</span>
              </button>
            );
          })}
          <button type="button" onClick={() => setIsSignatureModalOpen(true)} className="dp-fs-tool">
            <Signature className="h-5 w-5" aria-hidden="true" /><span>Sign</span>
          </button>
          <div className="dp-fs-rail-sep" />
          <button type="button" onClick={handleDeleteSelected} className="dp-fs-tool"
            title="Delete Selected (Delete / Backspace)">
            <Trash2 className="h-5 w-5" aria-hidden="true" /><span>Delete</span>
          </button>
          <button type="button" onClick={requestClose} className="dp-fs-tool">
            <RotateCcw className="h-5 w-5" aria-hidden="true" /><span>Reset</span>
          </button>
        </div>

        {/* Center canvas */}
        <div className="dp-canvas dp-fs-canvas" ref={canvasWrapRef}>
          <div className="mx-auto flex w-max max-w-none flex-col items-center gap-6 px-3 py-5 sm:px-8">
            {pageSizes.map((size, idx) => (
              <div key={idx} className="space-y-1.5">
                <div className="text-center text-[11px] font-medium text-ink-muted">
                  Page {idx + 1} of {pageCount}
                </div>
                <div style={{ width: `${size.width * scale}px`, height: `${size.height * scale}px` }}
                  className="relative overflow-hidden rounded-lg border border-line bg-pearl-aqua-50 shadow-lg">
                  <canvas ref={(el) => { pdfCanvasRefs.current[idx] = el; }} className="block" />
                  <div className="absolute inset-0">
                    <canvas ref={(el) => { fabricCanvasRefs.current[idx] = el; }} />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        <SidebarResizeHandle
          width={sidebarWidth}
          setWidth={setSidebarWidth}
          resetWidth={resetSidebarWidth}
        />
        {/* Right properties panel */}
        <div className={`dp-fs-props ${showProps ? "dp-fs-props-open" : ""}`} style={{ "--dp-props-w": `${sidebarWidth}px` }}>
          <div className="dp-fs-prop">
            <span className="dp-fs-prop-label">Color</span>
            <div className="flex flex-wrap items-center gap-2" aria-label="Annotation color">
              {COLOR_SWATCHES.map((swatch) => (
                <button key={swatch.value} type="button" aria-label={swatch.label}
                  onClick={() => handleColorChange(swatch.value)}
                  style={{ backgroundColor: swatch.value }}
                  className={`h-8 w-8 rounded-full border-2 transition-transform ${
                    activeColor === swatch.value
                      ? "scale-110 border-pearl-aqua-400 ring-2 ring-pearl-aqua-400/40"
                      : "border-line"}`} />
              ))}
            </div>
          </div>
          <div className="dp-fs-prop">
            <span className="dp-fs-prop-label">Size</span>
            <select aria-label="Font and stroke size" value={sizeIndex}
              onChange={(e) => { const i = Number(e.target.value); setSizeIndex(i); handleFontSizeChange(SIZE_OPTIONS[i].font); applyToSelected((obj) => { if (obj.type === "path") obj.set("strokeWidth", SIZE_OPTIONS[i].stroke); }); }} className="dp-fs-select">
              {SIZE_OPTIONS.map((opt, idx) => (
                <option key={opt.label} value={idx}>{opt.label}</option>
              ))}
            </select>
          </div>
          <div className="dp-fs-prop">
            <span className="dp-fs-prop-label">Text size</span>
            <div className="flex items-center gap-2">
              <input type="range" min="8" max="72" value={fontSize} aria-label="Text size slider"
                onChange={(e) => handleFontSizeChange(e.target.value)} className="min-w-0 flex-1" />
              <input type="number" min="8" max="72" value={fontSize} aria-label="Text size number"
                onChange={(e) => handleFontSizeChange(e.target.value)}
                className="dp-fs-select !w-16 shrink-0" />
            </div>
          </div>
          <div className="dp-fs-prop">
            <span className="dp-fs-prop-label">Font style</span>
            <select aria-label="Font style" value={fontFamily}
              onChange={(e) => handleFontFamilyChange(e.target.value)} className="dp-fs-select">
              {FONT_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>{opt.label}</option>
              ))}
            </select>
            <div className="mt-2 flex gap-2">
              <button type="button" onClick={handleBoldToggle} aria-pressed={isBold}
                className={`dp-fs-select flex-1 font-extrabold ${isBold ? "!border-pearl-aqua-400 ring-2 ring-pearl-aqua-400/40" : ""}`}>B</button>
              <button type="button" onClick={handleItalicToggle} aria-pressed={isItalic}
                className={`dp-fs-select flex-1 italic ${isItalic ? "!border-pearl-aqua-400 ring-2 ring-pearl-aqua-400/40" : ""}`}>I</button>
            </div>
          </div>
          <div className="dp-fs-prop">
            <span className="dp-fs-prop-label"><ZoomIn className="mr-1 inline h-3.5 w-3.5" aria-hidden="true" />Zoom</span>
            <select aria-label="Zoom level" value={zoom}
              onChange={(e) => setZoom(Number(e.target.value))} className="dp-fs-select">
              {ZOOM_OPTIONS.map((opt) => (
                <option key={opt.label} value={opt.value}>{opt.label}</option>
              ))}
            </select>
          </div>
          <p className="text-xs leading-relaxed text-ink-muted">{hasSelection ? "Selected item: color, size and font changes apply to it." : hint}</p>
          <button type="button" disabled={isExporting} onClick={handleDownloadPdf}
            className="dp-btn-action w-full justify-center disabled:opacity-60">
            {isExporting
              ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              : <Download className="h-4 w-4" aria-hidden="true" />}
            <span>{isExporting ? "Exporting..." : "Download Edited PDF"}</span>
          </button>
        </div>
      </div>

      {showLeavePopup && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-midnight-violet-950/70 p-4 backdrop-blur-sm"
          role="alertdialog" aria-label="Unsaved edits">
          <div className="w-full max-w-sm rounded-3xl border border-line bg-card p-6 text-center shadow-2xl">
            <h2 className="text-lg font-extrabold text-ink">Are you sure?</h2>
            <p className="mt-2 text-sm leading-relaxed text-ink-muted">
              Your edits will be lost. Download first?
            </p>
            <div className="mt-5 flex flex-col gap-2">
              <button type="button" disabled={isExporting} onClick={handleDownloadPdf}
                className="dp-btn-action w-full justify-center disabled:opacity-60">
                <Download className="h-4 w-4" aria-hidden="true" />
                <span>{isExporting ? "Exporting..." : "Download"}</span>
              </button>
              <button type="button" onClick={handleResetFile}
                className="rounded-full border border-line bg-app px-4 py-2.5 text-sm font-bold text-ink">
                Leave anyway
              </button>
              <button type="button" onClick={() => setShowLeavePopup(false)}
                className="rounded-full px-4 py-2.5 text-sm font-bold text-ink-muted">
                Stay
              </button>
            </div>
          </div>
        </div>
      )}

      {isSignatureModalOpen && (
        <SignatureModal
          isOpen={isSignatureModalOpen}
          onClose={() => setIsSignatureModalOpen(false)}
          onInsert={handleInsertSignature}
        />
      )}
    </div>,
    document.body
  );
}
