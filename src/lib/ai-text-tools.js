// Free browser AI text tools core. Open models run 100% in the visitor
// browser, no server, no API key, no per-use cost, files never uploaded:
// - Speech to Text: OpenAI Whisper (MIT) via transformers.js, tiny about
//   40 MB or base about 80 MB first download, then browser cache.
// - Ask PDF / Summarizer / CV Checker: MiniLM sentence embeddings
//   (Apache 2.0) via transformers.js, about 23 MB first download, cached.
// - PDF to Audio: Kokoro 82M voices (Apache 2.0) via kokoro-js, q8 model
//   about 93 MB first download, then browser cache.
// - Smart Redact: on-device pattern detection (email, phone, CNIC, card,
//   IBAN, account numbers) plus true flatten redaction, no model needed.

import { itemsToLines } from "@/lib/pdf-to-word";

const TRANSFORMERS_CDN =
  "https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.5.2/+esm";
const KOKORO_CDN = "https://cdn.jsdelivr.net/npm/kokoro-js@1.2.1/+esm";
const KOKORO_MODEL = "onnx-community/Kokoro-82M-v1.0-ONNX";

export const KOKORO_VOICES = [
  { id: "af_heart", label: "Heart, US female" },
  { id: "af_bella", label: "Bella, US female" },
  { id: "af_nicole", label: "Nicole, soft US female" },
  { id: "bf_emma", label: "Emma, British female" },
  { id: "am_michael", label: "Michael, US male" },
  { id: "am_fenrir", label: "Fenrir, deep US male" },
  { id: "am_puck", label: "Puck, young US male" },
  { id: "bm_george", label: "George, British male" },
];

/* ---------------- PDF text extraction ---------------- */

/**
 * Extract per-page text plus positioned text items (for Smart Redact).
 * Returns { pages: [{ page, text, items, width, height }], totalWords }
 * items: { str, x, y, w, h } in PDF points, y measured from page top.
 */
export async function extractPdfText(file, onProgress) {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
  const data = new Uint8Array(await file.arrayBuffer());
  const pdf = await pdfjs.getDocument({ data }).promise;
  const pages = [];
  let totalWords = 0;
  for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
    const page = await pdf.getPage(pageNumber);
    const viewport = page.getViewport({ scale: 1 });
    const textContent = await page.getTextContent();
    const lines = itemsToLines(textContent.items, {});
    const text = lines
      .map((line) => line.runs.map((run) => run.text).join("").trim())
      .filter(Boolean)
      .join("\n");
    const items = [];
    for (const item of textContent.items) {
      if (!item.str || !item.str.trim()) continue;
      const [, , , , tx, ty] = item.transform;
      items.push({
        str: item.str,
        x: tx,
        y: viewport.height - ty - (item.height || 10),
        w: item.width || 0,
        h: item.height || 10,
      });
    }
    totalWords += text ? text.split(/\s+/).length : 0;
    pages.push({
      page: pageNumber,
      text,
      items,
      width: viewport.width,
      height: viewport.height,
    });
    onProgress?.(Math.round((pageNumber / pdf.numPages) * 100));
  }
  return { pages, totalWords, numPages: pdf.numPages };
}

export function splitSentences(text) {
  const clean = String(text || "").replace(/\s+/g, " ").trim();
  if (!clean) return [];
  const parts = clean.match(/[^.!?؟۔]+[.!?؟۔]+["')\]]*|[^.!?؟۔]+$/g) || [clean];
  return parts.map((part) => part.trim()).filter((part) => part.length > 2);
}

/** Chunk page text into overlapping passages with page citations. */
export function chunkPages(pages, maxChars = 700) {
  const chunks = [];
  for (const { page, text } of pages) {
    const sentences = splitSentences(text.replace(/\n/g, " "));
    let current = "";
    for (const sentence of sentences) {
      if ((current + " " + sentence).trim().length > maxChars && current) {
        chunks.push({ text: current.trim(), page });
        // Keep the last sentence as overlap so answers do not split.
        current = sentence;
      } else {
        current = (current + " " + sentence).trim();
      }
    }
    if (current.trim().length > 30) chunks.push({ text: current.trim(), page });
  }
  return chunks;
}

/* ---------------- Embeddings (MiniLM) ---------------- */

let embedderPromise = null;
async function loadEmbedder(onStatus) {
  if (!embedderPromise) {
    embedderPromise = (async () => {
      onStatus?.("Downloading AI model, about 23 MB first time, then cached");
      const lib = await import(/* webpackIgnore: true */ TRANSFORMERS_CDN);
      lib.env.allowLocalModels = false;
      const device =
        typeof navigator !== "undefined" && navigator.gpu ? "webgpu" : "wasm";
      try {
        return await lib.pipeline(
          "feature-extraction",
          "Xenova/all-MiniLM-L6-v2",
          { dtype: "q8", device }
        );
      } catch (error) {
        if (device === "wasm") throw error;
        return lib.pipeline("feature-extraction", "Xenova/all-MiniLM-L6-v2", {
          dtype: "q8",
          device: "wasm",
        });
      }
    })();
    embedderPromise.catch(() => {
      embedderPromise = null;
    });
  }
  return embedderPromise;
}

/** Embed texts in small batches. Returns array of Float32Array (384). */
export async function embedTexts(texts, onStatus, onProgress) {
  const embedder = await loadEmbedder(onStatus);
  onStatus?.("Reading with AI on your device");
  const vectors = [];
  const batchSize = 16;
  for (let i = 0; i < texts.length; i += batchSize) {
    const batch = texts.slice(i, i + batchSize);
    const output = await embedder(batch, { pooling: "mean", normalize: true });
    const dims = output.dims[output.dims.length - 1];
    for (let row = 0; row < batch.length; row += 1) {
      vectors.push(
        Float32Array.from(output.data.slice(row * dims, (row + 1) * dims))
      );
    }
    onProgress?.(Math.round(((i + batch.length) / texts.length) * 100));
  }
  return vectors;
}

export function cosine(a, b) {
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < a.length; i += 1) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  return dot / (Math.sqrt(na) * Math.sqrt(nb) || 1);
}

/* ---------------- Speech to Text (Whisper) ---------------- */

const whisperCache = {};
async function loadWhisper(model, onStatus) {
  if (!whisperCache[model]) {
    whisperCache[model] = (async () => {
      const size = model.includes("base") ? "80 MB" : "40 MB";
      onStatus?.(`Downloading Whisper AI model, about ${size} first time, then cached`);
      const lib = await import(/* webpackIgnore: true */ TRANSFORMERS_CDN);
      lib.env.allowLocalModels = false;
      const device =
        typeof navigator !== "undefined" && navigator.gpu ? "webgpu" : "wasm";
      try {
        return await lib.pipeline("automatic-speech-recognition", model, {
          dtype: "q8",
          device,
        });
      } catch (error) {
        if (device === "wasm") throw error;
        return lib.pipeline("automatic-speech-recognition", model, {
          dtype: "q8",
          device: "wasm",
        });
      }
    })();
    whisperCache[model].catch(() => {
      delete whisperCache[model];
    });
  }
  return whisperCache[model];
}

/** Decode any audio/video file the browser can play to 16 kHz mono. */
export async function decodeAudioTo16k(file) {
  const arrayBuffer = await file.arrayBuffer();
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  const context = new AudioCtx();
  try {
    const decoded = await context.decodeAudioData(arrayBuffer.slice(0));
    const duration = decoded.duration;
    const targetRate = 16000;
    const offline = new OfflineAudioContext(
      1,
      Math.max(1, Math.ceil(duration * targetRate)),
      targetRate
    );
    const source = offline.createBufferSource();
    source.buffer = decoded;
    source.connect(offline.destination);
    source.start();
    const rendered = await offline.startRendering();
    return { samples: rendered.getChannelData(0), duration };
  } finally {
    context.close().catch(() => {});
  }
}

/**
 * Transcribe with Whisper. options: { language: "english"|"urdu"|"hindi"|null,
 * quality: "fast"|"better", onStatus }
 * Returns { text, chunks: [{ text, start, end }], duration }
 */
export async function transcribeAudio(file, options = {}) {
  const { language = null, quality = "fast", onStatus } = options;
  onStatus?.("Reading your audio file");
  const { samples, duration } = await decodeAudioTo16k(file);
  const model =
    quality === "better" ? "Xenova/whisper-base" : "Xenova/whisper-tiny";
  const transcriber = await loadWhisper(model, onStatus);
  onStatus?.("Transcribing on your device, longer audio takes longer");
  const result = await transcriber(samples, {
    language: language || undefined,
    task: "transcribe",
    return_timestamps: true,
    chunk_length_s: 30,
    stride_length_s: 5,
  });
  const chunks = (result.chunks || []).map((chunk) => ({
    text: (chunk.text || "").trim(),
    start: chunk.timestamp?.[0] ?? 0,
    end: chunk.timestamp?.[1] ?? duration,
  }));
  return { text: (result.text || "").trim(), chunks, duration };
}

export function chunksToSrt(chunks) {
  const stamp = (seconds) => {
    const total = Math.max(0, seconds || 0);
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    const s = Math.floor(total % 60);
    const ms = Math.round((total - Math.floor(total)) * 1000);
    const pad = (n, l = 2) => String(n).padStart(l, "0");
    return `${pad(h)}:${pad(m)}:${pad(s)},${pad(ms, 3)}`;
  };
  return chunks
    .filter((chunk) => chunk.text)
    .map(
      (chunk, index) =>
        `${index + 1}\n${stamp(chunk.start)} --> ${stamp(chunk.end)}\n${chunk.text}\n`
    )
    .join("\n");
}

/* ---------------- PDF to Audio (Kokoro) ---------------- */

let kokoroPromise = null;
async function loadKokoro(onStatus) {
  if (!kokoroPromise) {
    kokoroPromise = (async () => {
      onStatus?.("Downloading voice model, about 93 MB first time, then cached");
      const lib = await import(/* webpackIgnore: true */ KOKORO_CDN);
      const device =
        typeof navigator !== "undefined" && navigator.gpu ? "webgpu" : "wasm";
      try {
        return await lib.KokoroTTS.from_pretrained(KOKORO_MODEL, {
          dtype: "q8",
          device,
        });
      } catch (error) {
        if (device === "wasm") throw error;
        return lib.KokoroTTS.from_pretrained(KOKORO_MODEL, {
          dtype: "q8",
          device: "wasm",
        });
      }
    })();
    kokoroPromise.catch(() => {
      kokoroPromise = null;
    });
  }
  return kokoroPromise;
}

function splitForSpeech(text, maxChars = 300) {
  const sentences = splitSentences(text);
  const chunks = [];
  let current = "";
  for (const sentence of sentences) {
    const piece = sentence.slice(0, maxChars * 2);
    if ((current + " " + piece).trim().length > maxChars && current) {
      chunks.push(current.trim());
      current = piece;
    } else {
      current = (current + " " + piece).trim();
    }
  }
  if (current.trim()) chunks.push(current.trim());
  return chunks;
}

export function samplesToWavBlob(samples, sampleRate) {
  const buffer = new ArrayBuffer(44 + samples.length * 2);
  const view = new DataView(buffer);
  const writeTag = (offset, tag) => {
    for (let i = 0; i < tag.length; i += 1) view.setUint8(offset + i, tag.charCodeAt(i));
  };
  writeTag(0, "RIFF");
  view.setUint32(4, 36 + samples.length * 2, true);
  writeTag(8, "WAVE");
  writeTag(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeTag(36, "data");
  view.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i += 1) {
    const clamped = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(44 + i * 2, clamped * 32767, true);
  }
  return new Blob([buffer], { type: "audio/wav" });
}

/**
 * Speak text with a Kokoro neural voice. Returns { blob, duration, url }.
 * English voices: Urdu or Hindi script text will not read correctly, the
 * tool copy states this plainly.
 */
export async function synthesizeSpeech(text, options = {}) {
  const { voice = "af_heart", onStatus, onProgress } = options;
  const chunks = splitForSpeech(text);
  if (!chunks.length) throw new Error("No readable text was found.");
  const tts = await loadKokoro(onStatus);
  onStatus?.("Generating voice on your device");
  const parts = [];
  let sampleRate = 24000;
  for (let i = 0; i < chunks.length; i += 1) {
    const audio = await tts.generate(chunks[i], { voice });
    const samples =
      audio?.audio instanceof Float32Array
        ? audio.audio
        : Float32Array.from(audio?.audio || []);
    sampleRate = audio?.sampling_rate || 24000;
    if (samples.length) parts.push(samples);
    onProgress?.(Math.round(((i + 1) / chunks.length) * 100));
  }
  if (!parts.length) throw new Error("The voice model returned no audio.");
  const gap = Math.round(sampleRate * 0.18);
  const total =
    parts.reduce((sum, part) => sum + part.length, 0) +
    gap * Math.max(0, parts.length - 1);
  const joined = new Float32Array(total);
  let offset = 0;
  parts.forEach((part, index) => {
    joined.set(part, offset);
    offset += part.length + (index < parts.length - 1 ? gap : 0);
  });
  const blob = samplesToWavBlob(joined, sampleRate);
  return { blob, duration: joined.length / sampleRate, url: URL.createObjectURL(blob) };
}

/* ---------------- Smart Redact detection ---------------- */

function luhnValid(digits) {
  let sum = 0;
  let double = false;
  for (let i = digits.length - 1; i >= 0; i -= 1) {
    let d = Number(digits[i]);
    if (double) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
    double = !double;
  }
  return digits.length >= 13 && sum % 10 === 0;
}

const DETECTORS = [
  {
    type: "email",
    label: "Email address",
    regex: /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g,
  },
  {
    type: "cnic",
    label: "CNIC number",
    regex: /\b\d{5}-\d{7}-\d\b/g,
  },
  {
    type: "iban",
    label: "IBAN",
    regex: /\b[A-Z]{2}\d{2}(?:[ ]?[A-Z0-9]{4}){3,7}(?:[ ]?[A-Z0-9]{1,3})?\b/g,
  },
  {
    type: "card",
    label: "Card number",
    regex: /\b(?:\d[ -]?){13,19}\b/g,
    validate: (value) => luhnValid(value.replace(/\D/g, "")),
  },
  {
    type: "phone",
    label: "Phone number",
    regex:
      /(?:\+\d{1,3}[ -]?)?(?:\(?\d{3,4}\)?[ -]?)\d{3,4}[ -]?\d{4}\b|\b03\d{2}[ -]?\d{7}\b/g,
    validate: (value) => {
      const digits = value.replace(/\D/g, "");
      return digits.length >= 10 && digits.length <= 15;
    },
  },
  {
    type: "account",
    label: "Long account number",
    regex: /\b\d{10,18}\b/g,
    validate: (value) => !luhnValid(value),
  },
];

/**
 * Find sensitive values with their on-page boxes.
 * pages from extractPdfText(). Returns findings:
 * [{ id, type, label, value, page, context, boxes: [{page,x,y,w,h}] }]
 * Boxes are PDF points, y from page top. Matching runs over each line of
 * positioned items so split text items still match where possible.
 */
export function detectSensitive(pages) {
  const findings = [];
  const seen = new Set();
  let counter = 0;
  for (const pageData of pages) {
    // Group items into visual lines (same y within 3pt), sorted by x.
    const sorted = [...pageData.items].sort((a, b) => a.y - b.y || a.x - b.x);
    const lines = [];
    for (const item of sorted) {
      const line = lines.find((entry) => Math.abs(entry.y - item.y) < 3);
      if (line) line.items.push(item);
      else lines.push({ y: item.y, items: [item] });
    }
    for (const line of lines) {
      line.items.sort((a, b) => a.x - b.x);
      let joined = "";
      const spans = [];
      for (const item of line.items) {
        const start = joined.length;
        joined += item.str;
        spans.push({ item, start, end: joined.length });
        joined += " ";
      }
      for (const detector of DETECTORS) {
        detector.regex.lastIndex = 0;
        let match;
        while ((match = detector.regex.exec(joined)) !== null) {
          const value = match[0].trim();
          if (!value || (detector.validate && !detector.validate(value))) continue;
          const key = `${pageData.page}|${detector.type}|${value}|${match.index}`;
          if (seen.has(key)) continue;
          // Skip a shorter match already covered by a stronger one.
          const covered = findings.some(
            (finding) =>
              finding.page === pageData.page &&
              finding.value.includes(value) &&
              finding.value !== value
          );
          if (covered) continue;
          seen.add(key);
          const matchStart = match.index;
          const matchEnd = match.index + match[0].length;
          const boxes = [];
          for (const span of spans) {
            if (span.end <= matchStart || span.start >= matchEnd) continue;
            const itemLength = Math.max(1, span.item.str.length);
            const from = Math.max(0, matchStart - span.start) / itemLength;
            const to =
              Math.min(itemLength, matchEnd - span.start) / itemLength;
            boxes.push({
              page: pageData.page,
              x: span.item.x + span.item.w * from - 1,
              y: span.item.y - 1,
              w: Math.max(6, span.item.w * (to - from)) + 2,
              h: span.item.h + 2,
            });
          }
          if (!boxes.length) continue;
          counter += 1;
          findings.push({
            id: `finding-${counter}`,
            type: detector.type,
            label: detector.label,
            value,
            page: pageData.page,
            context: joined.trim().slice(0, 140),
            boxes,
          });
        }
      }
    }
  }
  return findings;
}

/**
 * True flatten redaction: render every page to an image, paint black
 * boxes over the selected findings, rebuild a PDF from images only, so
 * the hidden text is deleted, not covered. Returns a Blob.
 */
export async function redactPdfFlattened(file, findings, onProgress) {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
  const data = new Uint8Array(await file.arrayBuffer());
  const pdf = await pdfjs.getDocument({ data }).promise;
  const { PDFDocument } = await import("pdf-lib");
  const outDoc = await PDFDocument.create();
  const scale = 2;
  for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
    const page = await pdf.getPage(pageNumber);
    const viewport = page.getViewport({ scale });
    const canvas = document.createElement("canvas");
    canvas.width = Math.floor(viewport.width);
    canvas.height = Math.floor(viewport.height);
    const context = canvas.getContext("2d");
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: context, viewport }).promise;
    context.fillStyle = "#000000";
    for (const finding of findings) {
      for (const box of finding.boxes) {
        if (box.page !== pageNumber) continue;
        context.fillRect(box.x * scale, box.y * scale, box.w * scale, box.h * scale);
      }
    }
    const blob = await new Promise((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", 0.92)
    );
    const image = await outDoc.embedJpg(await blob.arrayBuffer());
    const baseViewport = page.getViewport({ scale: 1 });
    const outPage = outDoc.addPage([baseViewport.width, baseViewport.height]);
    outPage.drawImage(image, {
      x: 0,
      y: 0,
      width: baseViewport.width,
      height: baseViewport.height,
    });
    onProgress?.(Math.round((pageNumber / pdf.numPages) * 100));
  }
  const bytes = await outDoc.save();
  return new Blob([bytes], { type: "application/pdf" });
}

/* ---------------- CV analysis helpers ---------------- */

const STOPWORDS = new Set(
  "the and for with you your our are will this that from have has who can all any per job work team role years year experience skills ability strong good excellent required requirements including etc using use used day days".split(
    " "
  )
);

export function extractKeywords(text, limit = 40) {
  const counts = new Map();
  const words = String(text || "")
    .toLowerCase()
    .match(/[a-z][a-z0-9+#.-]{2,}/g) || [];
  for (const word of words) {
    const clean = word.replace(/^[.-]+|[.-]+$/g, "");
    if (clean.length < 3 || STOPWORDS.has(clean)) continue;
    counts.set(clean, (counts.get(clean) || 0) + 1);
  }
  // Two-word phrases matter for skills like "project management".
  const phrases = new Map();
  for (let i = 0; i < words.length - 1; i += 1) {
    const a = words[i].replace(/^[.-]+|[.-]+$/g, "");
    const b = words[i + 1].replace(/^[.-]+|[.-]+$/g, "");
    if (a.length < 3 || b.length < 3 || STOPWORDS.has(a) || STOPWORDS.has(b)) continue;
    const phrase = `${a} ${b}`;
    phrases.set(phrase, (phrases.get(phrase) || 0) + 1);
  }
  const singles = [...counts.entries()].sort((a, b) => b[1] - a[1]);
  const doubles = [...phrases.entries()]
    .filter(([, count]) => count >= 2)
    .sort((a, b) => b[1] - a[1]);
  const merged = [
    ...doubles.slice(0, 12).map(([word]) => word),
    ...singles.map(([word]) => word),
  ];
  return [...new Set(merged)].slice(0, limit);
}

export function checkCvSections(text) {
  const lower = String(text || "").toLowerCase();
  const checks = [
    { id: "contact", label: "Contact details", ok: /@|\+?\d[\d -]{8,}\d/.test(text) },
    { id: "summary", label: "Summary or objective", ok: /summary|objective|profile/.test(lower) },
    { id: "experience", label: "Work experience", ok: /experience|employment|work history/.test(lower) },
    { id: "education", label: "Education", ok: /education|degree|university|college|bachelor|master/.test(lower) },
    { id: "skills", label: "Skills section", ok: /skills|technologies|tools/.test(lower) },
    { id: "numbers", label: "Measurable results (numbers)", ok: /\d+\s?%|\$\s?\d|\d+\s?(users|clients|projects|sales|revenue)/i.test(text) },
  ];
  return checks;
}
