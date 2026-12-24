"use client";

import { useEffect, useRef, useState } from "react";
import { X, Eraser, PenTool, Type, Check } from "lucide-react";
import { Great_Vibes, Dancing_Script, Allura, Sacramento, Caveat, Satisfy } from "next/font/google";

const greatVibes = Great_Vibes({ subsets: ["latin"], weight: "400", display: "swap" });
const dancingScript = Dancing_Script({ subsets: ["latin"], weight: "600", display: "swap" });
const allura = Allura({ subsets: ["latin"], weight: "400", display: "swap" });
const sacramento = Sacramento({ subsets: ["latin"], weight: "400", display: "swap" });
const caveat = Caveat({ subsets: ["latin"], weight: "600", display: "swap" });
const satisfy = Satisfy({ subsets: ["latin"], weight: "400", display: "swap" });

const SIGNATURE_STYLES = [
  { id: "plain", label: "Plain", family: 'Georgia, "Times New Roman", serif', italic: true },
  { id: "great-vibes", label: "Elegant", family: '"Great Vibes", cursive' },
  { id: "dancing-script", label: "Flowing", family: '"Dancing Script", cursive' },
  { id: "allura", label: "Classic Script", family: '"Allura", cursive' },
  { id: "sacramento", label: "Thin Script", family: '"Sacramento", cursive' },
  { id: "caveat", label: "Handwritten", family: '"Caveat", cursive' },
  { id: "satisfy", label: "Stylish", family: '"Satisfy", cursive' },
];

const INK_COLORS = [
  { label: "Midnight Ink", value: "#170d12" },
  { label: "Pearl Aqua Ink", value: "#237672" },
  { label: "Tangerine Ink", value: "#c1480b" },
];

export default function SignatureModal({ isOpen, onClose, onInsert }) {
  const [activeTab, setActiveTab] = useState("draw");
  const [inkColor, setInkColor] = useState("#170d12");
  const [typedName, setTypedName] = useState("");
  const [hasDrawn, setHasDrawn] = useState(false);
  const [styleId, setStyleId] = useState("great-vibes");
  const selectedStyle = SIGNATURE_STYLES.find((s2) => s2.id === styleId) || SIGNATURE_STYLES[0];


  const drawCanvasRef = useRef(null);
  const isDrawingRef = useRef(false);

  useEffect(() => {
    if (!isOpen) return;
    const canvas = drawCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (ctx) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const getPointerPos = (e) => {
    const canvas = drawCanvasRef.current;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  };

  const handlePointerDown = (e) => {
    const canvas = drawCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    canvas.setPointerCapture(e.pointerId);
    const { x, y } = getPointerPos(e);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.strokeStyle = inkColor;
    ctx.lineWidth = 3.2;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    isDrawingRef.current = true;
    setHasDrawn(true);
  };

  const handlePointerMove = (e) => {
    if (!isDrawingRef.current) return;
    const canvas = drawCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const { x, y } = getPointerPos(e);
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const handlePointerUp = (e) => {
    if (!isDrawingRef.current) return;
    isDrawingRef.current = false;
    const canvas = drawCanvasRef.current;
    if (canvas && canvas.hasPointerCapture(e.pointerId)) {
      canvas.releasePointerCapture(e.pointerId);
    }
  };

  const handleClear = () => {
    const canvas = drawCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (ctx) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
    setHasDrawn(false);
  };

  const handleInsertSignature = async () => {
    if (activeTab === "draw") {
      const canvas = drawCanvasRef.current;
      if (!canvas || !hasDrawn) return;
      const dataUrl = canvas.toDataURL("image/png");
      onInsert(dataUrl);
      onClose();
      return;
    }

    const trimmed = typedName.trim();
    if (!trimmed) return;

    const offscreen = document.createElement("canvas");
    offscreen.width = 560;
    offscreen.height = 180;
    const ctx = offscreen.getContext("2d");
    if (!ctx) return;

    ctx.clearRect(0, 0, offscreen.width, offscreen.height);
    ctx.fillStyle = inkColor;
    let fontSize = 64;
    const fontSpec = (size) => `${selectedStyle.italic ? "italic " : ""}${size}px ${selectedStyle.family}`;
    try { await document.fonts.load(fontSpec(fontSize), trimmed); } catch {}
    ctx.font = fontSpec(fontSize);
    while (ctx.measureText(trimmed).width > offscreen.width - 40 && fontSize > 20) {
      fontSize -= 4; ctx.font = fontSpec(fontSize);
    }
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(trimmed, offscreen.width / 2, offscreen.height / 2);

    const dataUrl = offscreen.toDataURL("image/png");
    onInsert(dataUrl);
    onClose();
  };

  const canInsert =
    activeTab === "draw" ? hasDrawn : typedName.trim().length > 0;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="signature-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-midnight-violet-950/75 p-4 backdrop-blur-sm"
    >
      <div className="w-full max-w-lg rounded-2xl border border-line bg-card p-6 text-ink shadow-2xl">
        <div className="flex items-center justify-between border-b border-line pb-4">
          <h2 id="signature-modal-title" className="truncate text-lg font-extrabold tracking-tight text-ink sm:text-xl">
            Create Your Signature
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close signature modal"
            className="rounded-lg p-1.5 text-ink-muted transition-colors hover:bg-card-hover hover:text-ink"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Mode Tabs */}
        <div className="mt-4 flex gap-2">
          <button
            type="button"
            onClick={() => setActiveTab("draw")}
            className={`inline-flex flex-1 items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition-colors ${
              activeTab === "draw"
                ? "bg-tangerine-dream-600 text-white shadow-sm hover:bg-tangerine-dream-700"
                : "border border-line bg-app text-ink-muted hover:bg-card-hover hover:text-ink"
            }`}
          >
            <PenTool className="h-4 w-4" aria-hidden="true" />
            <span>Draw Signature</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("type")}
            className={`inline-flex flex-1 items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition-colors ${
              activeTab === "type"
                ? "bg-tangerine-dream-600 text-white shadow-sm hover:bg-tangerine-dream-700"
                : "border border-line bg-app text-ink-muted hover:bg-card-hover hover:text-ink"
            }`}
          >
            <Type className="h-4 w-4" aria-hidden="true" />
            <span>Type Signature</span>
          </button>
        </div>

        {/* Ink Color Selector */}
        <div className="mt-4 flex items-center justify-between">
          <span className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
            Ink Color
          </span>
          <div className="flex items-center gap-2.5">
            {INK_COLORS.map((swatch) => (
              <button
                key={swatch.value}
                type="button"
                aria-label={swatch.label}
                onClick={() => setInkColor(swatch.value)}
                style={{ backgroundColor: swatch.value }}
                className={`h-7 w-7 rounded-full border-2 transition-transform ${
                  inkColor === swatch.value
                    ? "scale-110 border-tangerine-dream-500 ring-2 ring-tangerine-dream-500/30"
                    : "border-line"
                }`}
              />
            ))}
          </div>
        </div>

        {/* Tab Body */}
        {activeTab === "draw" ? (
          <div className="mt-4">
            <div className="relative overflow-hidden rounded-xl border border-line bg-pearl-aqua-50">
              <canvas
                ref={drawCanvasRef}
                width={520}
                height={180}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerCancel={handlePointerUp}
                className="h-44 w-full touch-none cursor-crosshair"
              />
              {!hasDrawn && (
                <span className="pointer-events-none absolute inset-0 flex items-center justify-center text-xs font-medium text-midnight-violet-500">
                  Draw your signature here
                </span>
              )}
            </div>
            <div className="mt-2 flex justify-end">
              <button
                type="button"
                onClick={handleClear}
                className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold text-ink-muted transition-colors hover:bg-card-hover hover:text-ink"
              >
                <Eraser className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Clear Pad</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="mt-4 space-y-3">
            <input
              type="text"
              value={typedName}
              onChange={(e) => setTypedName(e.target.value)}
              placeholder="Type your full name"
              className="w-full rounded-xl border border-line bg-app px-4 py-2.5 text-sm text-ink placeholder:text-ink-muted/60 focus:border-tangerine-dream-500 focus:outline-none"
            />
            <div className="max-h-64 space-y-2 overflow-y-auto pr-1" role="radiogroup" aria-label="Signature style">
              {SIGNATURE_STYLES.map((style) => (
                <button key={style.id} type="button" role="radio" aria-checked={styleId === style.id}
                  onClick={() => setStyleId(style.id)}
                  className={`flex w-full items-center justify-between gap-3 rounded-xl border bg-pearl-aqua-50 px-4 py-2.5 text-left transition-colors ${
                    styleId === style.id ? "border-tangerine-dream-500 ring-2 ring-tangerine-dream-500/30" : "border-line hover:border-tangerine-dream-300"}`}>
                  <span style={{ color: inkColor, fontFamily: style.family }}
                    className={`truncate text-2xl leading-tight ${style.italic ? "italic" : ""}`}>
                    {typedName.trim() || "Your Name"}
                  </span>
                  <span className="shrink-0 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">{style.label}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Footer Actions */}
        <div className="mt-6 flex items-center justify-end gap-3 border-t border-line pt-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-line bg-app px-4 py-2 text-sm font-semibold text-ink-muted transition-colors hover:bg-card-hover hover:text-ink"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!canInsert}
            onClick={handleInsertSignature}
            className="inline-flex items-center gap-2 rounded-lg bg-cta px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-cta-hover disabled:cursor-not-allowed disabled:bg-tangerine-dream-100 disabled:text-tangerine-dream-800 disabled:shadow-none"
          >
            <Check className="h-4 w-4" aria-hidden="true" />
            <span>Insert Signature</span>
          </button>
        </div>
      </div>
    </div>
  );
}
