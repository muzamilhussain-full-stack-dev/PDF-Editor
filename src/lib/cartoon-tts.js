// Neural cartoon voices that run 100% in the visitor browser, free.
// English: Kokoro 82M (Apache 2.0) via kokoro-js, q8 model about 93 MB
// first download, then browser cache. Hindi (Devanagari) is transliterated
// to Hinglish and read by a Kokoro voice, because kokoro-js ships English
// phonemizer data only and the free Hindi Piper voices are non-commercial.
// Urdu (Arabic script): Piper ur_PK fasih (male) and aegis_female voices,
// both MIT, run directly with onnxruntime-web and piper_phonemize WASM,
// about 62 MB per voice plus about 19 MB phonemizer data first download,
// then Cache Storage. The piper-tts-web package voice map has no Urdu
// voice, so the session is built here against rhasspy/piper-voices files.
// No server, no API key, no per-use cost. Script text never leaves the tab.
// Roman Urdu is read with English voices, so Urdu script gives the real
// Urdu voice. That limit is stated in the tool copy.

const KOKORO_CDN = "https://cdn.jsdelivr.net/npm/kokoro-js@1.2.1/+esm";
const KOKORO_MODEL = "onnx-community/Kokoro-82M-v1.0-ONNX";
const ORT_CDN = "https://cdn.jsdelivr.net/npm/onnxruntime-web@1.20.1/dist/ort.wasm.min.mjs";
const ORT_WASM_PATH = "https://cdn.jsdelivr.net/npm/onnxruntime-web@1.20.1/dist/";
const PHONEMIZE_JS = "https://cdn.jsdelivr.net/npm/@diffusionstudio/piper-wasm@1.0.0/build/piper_phonemize.js";
const PHONEMIZE_BASE = "https://cdn.jsdelivr.net/npm/@diffusionstudio/piper-wasm@1.0.0/build/piper_phonemize";
const PIPER_VOICE_FILES = {
  ur_fasih: "ur/ur_PK/fasih/medium/ur_PK-fasih-medium",
  ur_aegis: "ur/ur_PK/aegis_female/medium/ur_PK-aegis_female-medium",
};
const HINDI_ENGINE_VOICES = { hf_alpha: "af_heart", hf_beta: "af_bella", hm_omega: "am_michael", hm_psi: "am_puck" };

export const CARTOON_NEURAL_VOICES = [
  { id: "af_heart", label: "Heart, US female (English)", lang: "en", gender: "female" },
  { id: "af_bella", label: "Bella, US female (English)", lang: "en", gender: "female" },
  { id: "af_nicole", label: "Nicole, soft US female (English)", lang: "en", gender: "female" },
  { id: "bf_emma", label: "Emma, British female (English)", lang: "en", gender: "female" },
  { id: "am_michael", label: "Michael, US male (English)", lang: "en", gender: "male" },
  { id: "am_fenrir", label: "Fenrir, deep US male (English)", lang: "en", gender: "male" },
  { id: "am_puck", label: "Puck, young US male (English)", lang: "en", gender: "male" },
  { id: "bm_george", label: "George, British male (English)", lang: "en", gender: "male" },
  { id: "hf_alpha", label: "Hindi female style (Hinglish voice)", lang: "hi", gender: "female" },
  { id: "hf_beta", label: "Hindi female style 2 (Hinglish voice)", lang: "hi", gender: "female" },
  { id: "hm_omega", label: "Hindi male style (Hinglish voice)", lang: "hi", gender: "male" },
  { id: "hm_psi", label: "Hindi male style 2 (Hinglish voice)", lang: "hi", gender: "male" },
  { id: "ur_fasih", label: "Fasih, Urdu male (Urdu script)", lang: "ur", gender: "male" },
  { id: "ur_aegis", label: "Aegis, Urdu female (Urdu script)", lang: "ur", gender: "female" },
];

export function detectCartoonLineLanguage(text) {
  const value = String(text || "");
  if (/[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF]/.test(value)) return "ur";
  if (/[\u0900-\u097F]/.test(value)) return "hi";
  return "en";
}

// Pick the neural voice for one speaker in one language. A manual choice
// wins when it matches the line language, otherwise a character based
// default rotates so two speakers do not sound identical.
export function resolveCartoonVoice({ setting = {}, character = null, language = "en", speakerIndex = 0 } = {}) {
  const chosen = CARTOON_NEURAL_VOICES.find((voice) => voice.id === setting.neuralVoice);
  if (chosen && chosen.lang === language) return chosen;
  const gender = (character?.pitch ?? 1) >= 1.08 ? "female" : "male";
  const pool = CARTOON_NEURAL_VOICES.filter((voice) => voice.lang === language && voice.gender === gender);
  const fallback = CARTOON_NEURAL_VOICES.filter((voice) => voice.lang === language);
  const list = pool.length ? pool : fallback;
  return list[Math.abs(speakerIndex) % list.length] || CARTOON_NEURAL_VOICES[0];
}

function splitForSpeech(text, maxChars = 220) {
  const clean = String(text || "").replace(/\s+/g, " ").trim();
  if (clean.length <= maxChars) return clean ? [clean] : [];
  const sentences = clean.match(/[^.!?؟۔]+[.!?؟۔]*/g) || [clean];
  const chunks = [];
  let current = "";
  for (const sentence of sentences) {
    const piece = sentence.trim();
    if (!piece) continue;
    if (piece.length > maxChars) {
      if (current) chunks.push(current);
      current = "";
      for (let i = 0; i < piece.length; i += maxChars) chunks.push(piece.slice(i, i + maxChars));
    } else if ((current + " " + piece).trim().length <= maxChars) {
      current = (current + " " + piece).trim();
    } else {
      if (current) chunks.push(current);
      current = piece;
    }
  }
  if (current) chunks.push(current);
  return chunks;
}

function concatSamples(parts, sampleRate, gapSeconds = 0.16) {
  const gap = Math.round(sampleRate * gapSeconds);
  const total = parts.reduce((sum, part) => sum + part.length, 0) + gap * Math.max(0, parts.length - 1);
  const out = new Float32Array(total);
  let offset = 0;
  parts.forEach((part, index) => {
    out.set(part, offset);
    offset += part.length + (index < parts.length - 1 ? gap : 0);
  });
  return out;
}

// Trim leading and trailing near silence so subtitle timing matches speech.
export function trimSilence(samples, sampleRate, threshold = 0.012) {
  let start = 0;
  let end = samples.length;
  while (start < end && Math.abs(samples[start]) < threshold) start += 1;
  while (end > start && Math.abs(samples[end - 1]) < threshold) end -= 1;
  const pad = Math.round(sampleRate * 0.04);
  start = Math.max(0, start - pad);
  end = Math.min(samples.length, end + pad);
  return end > start ? samples.slice(start, end) : samples;
}

let kokoroPromise = null;
async function loadKokoro(onStatus) {
  if (!kokoroPromise) {
    kokoroPromise = (async () => {
      onStatus?.("Downloading cartoon voice model, about 93 MB first time, then cached");
      const lib = await import(/* webpackIgnore: true */ KOKORO_CDN);
      const device = typeof navigator !== "undefined" && navigator.gpu ? "webgpu" : "wasm";
      try {
        return await lib.KokoroTTS.from_pretrained(KOKORO_MODEL, { dtype: "q8", device });
      } catch (error) {
        if (device === "wasm") throw error;
        return lib.KokoroTTS.from_pretrained(KOKORO_MODEL, { dtype: "q8", device: "wasm" });
      }
    })();
    kokoroPromise.catch(() => { kokoroPromise = null; });
  }
  return kokoroPromise;
}

// Minimal WAV reader for Piper output (PCM 16 bit, mono or stereo).
export function parseWavToMono(buffer) {
  const view = new DataView(buffer);
  const readTag = (offset) => String.fromCharCode(view.getUint8(offset), view.getUint8(offset + 1), view.getUint8(offset + 2), view.getUint8(offset + 3));
  if (readTag(0) !== "RIFF" || readTag(8) !== "WAVE") throw new Error("Urdu voice returned an unreadable audio file.");
  let offset = 12;
  let channels = 1;
  let sampleRate = 22050;
  let bitsPerSample = 16;
  let dataStart = -1;
  let dataLength = 0;
  while (offset + 8 <= view.byteLength) {
    const tag = readTag(offset);
    const size = view.getUint32(offset + 4, true);
    if (tag === "fmt ") {
      channels = view.getUint16(offset + 10, true);
      sampleRate = view.getUint32(offset + 12, true);
      bitsPerSample = view.getUint16(offset + 22, true);
    } else if (tag === "data") {
      dataStart = offset + 8;
      dataLength = Math.min(size, view.byteLength - dataStart);
      break;
    }
    offset += 8 + size + (size % 2);
  }
  if (dataStart < 0) throw new Error("Urdu voice returned an unreadable audio file.");
  const bytesPerSample = Math.max(1, bitsPerSample / 8);
  const frames = Math.floor(dataLength / (bytesPerSample * channels));
  const samples = new Float32Array(frames);
  for (let frame = 0; frame < frames; frame += 1) {
    let sum = 0;
    for (let channel = 0; channel < channels; channel += 1) {
      const at = dataStart + (frame * channels + channel) * bytesPerSample;
      if (bitsPerSample === 16) sum += view.getInt16(at, true) / 32768;
      else if (bitsPerSample === 8) sum += (view.getUint8(at) - 128) / 128;
      else if (bitsPerSample === 32) sum += view.getFloat32(at, true);
      else sum += 0;
    }
    samples[frame] = sum / channels;
  }
  return { samples, sampleRate };
}

const clipCache = new Map();

async function generateKokoroClip(text, voice, onStatus) {
  const tts = await loadKokoro(onStatus);
  const engineVoice = HINDI_ENGINE_VOICES[voice.id] || voice.id;
  const spokenText = voice.lang === "hi" ? devanagariToLatin(text) : text;
  const parts = [];
  let sampleRate = 24000;
  for (const chunk of splitForSpeech(spokenText)) {
    const audio = await tts.generate(chunk, { voice: engineVoice });
    const samples = audio?.audio instanceof Float32Array ? audio.audio : Float32Array.from(audio?.audio || []);
    sampleRate = audio?.sampling_rate || 24000;
    if (samples.length) parts.push(samples);
  }
  if (!parts.length) throw new Error("Voice model returned no audio for a line.");
  return { samples: trimSilence(concatSamples(parts, sampleRate), sampleRate), sampleRate };
}

// Devanagari to Hinglish transliteration, so Hindi dialogue can be read
// by a Kokoro English voice with close pronunciation. Handles inherent
// vowel, halant, matras, anusvara, visarga and common nukta letters.
export function devanagariToLatin(text) {
  const consonants = {
    "क": "k", "ख": "kh", "ग": "g", "घ": "gh", "ङ": "ng", "च": "ch", "छ": "chh", "ज": "j", "झ": "jh", "ञ": "ny",
    "ट": "t", "ठ": "th", "ड": "d", "ढ": "dh", "ण": "n", "त": "t", "थ": "th", "द": "d", "ध": "dh", "न": "n",
    "प": "p", "फ": "ph", "ब": "b", "भ": "bh", "म": "m", "य": "y", "र": "r", "ल": "l", "व": "v",
    "श": "sh", "ष": "sh", "स": "s", "ह": "h", "ळ": "l",
  };
  const nukta = { "क": "q", "ख": "kh", "ग": "gh", "ज": "z", "ड": "r", "ढ": "rh", "फ": "f" };
  const vowels = {
    "अ": "a", "आ": "aa", "इ": "i", "ई": "ee", "उ": "u", "ऊ": "oo", "ऋ": "ri",
    "ए": "e", "ऐ": "ai", "ओ": "o", "औ": "au", "ऑ": "o", "ऍ": "e",
  };
  const matras = {
    "ा": "aa", "ि": "i", "ी": "ee", "ु": "u", "ू": "oo", "ृ": "ri",
    "े": "e", "ै": "ai", "ो": "o", "ौ": "au", "ॉ": "o", "ॅ": "e",
  };
  const chars = Array.from(String(text || ""));
  let out = "";
  for (let i = 0; i < chars.length; i += 1) {
    const ch = chars[i];
    if (consonants[ch]) {
      let base = consonants[ch];
      if (chars[i + 1] === "़" && nukta[ch]) { base = nukta[ch]; i += 1; }
      const next = chars[i + 1];
      if (next === "्") { out += base; i += 1; }
      else if (matras[next]) { out += base + matras[next]; i += 1; }
      else out += base + "a";
    } else if (vowels[ch]) {
      out += vowels[ch];
    } else if (ch === "ं" || ch === "ँ") {
      out += "n";
    } else if (ch === "ः") {
      out += "h";
    } else if (ch === "।") {
      out += ".";
    } else if (/[\u0900-\u097F]/.test(ch)) {
      // Other Devanagari marks are dropped rather than spoken as noise.
    } else {
      out += ch;
    }
  }
  // Drop the final inherent a of longer words: raama -> raam, kamala -> kamal.
  return out.replace(/\b([a-z]{3,})a\b/g, "$1").replace(/\s+/g, " ").trim();
}

let ortPromise = null;
let phonemizeFactoryPromise = null;
const piperVoicePromises = new Map();

async function cachedFetch(url) {
  let cache = null;
  try { cache = await caches.open("docupulce-cartoon-voices-v1"); } catch { cache = null; }
  if (cache) {
    const hit = await cache.match(url);
    if (hit) return hit.arrayBuffer();
  }
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Voice download failed (${response.status}). Check connection and try again.`);
  const buffer = await response.arrayBuffer();
  if (cache) {
    try { await cache.put(url, new Response(buffer.slice(0))); } catch { /* cache full, voice still works */ }
  }
  return buffer;
}

async function loadPiperVoice(voiceId, onStatus) {
  if (!piperVoicePromises.has(voiceId)) {
    const promise = (async () => {
      onStatus?.("Downloading Urdu voice model, about 82 MB first time, then cached");
      if (!ortPromise) {
        ortPromise = import(/* webpackIgnore: true */ ORT_CDN).then((ort) => {
          ort.env.wasm.wasmPaths = ORT_WASM_PATH;
          ort.env.wasm.numThreads = 1;
          return ort;
        });
      }
      if (!phonemizeFactoryPromise) {
        phonemizeFactoryPromise = import(/* webpackIgnore: true */ PHONEMIZE_JS)
          .then((lib) => lib.default || lib.createPiperPhonemize || lib);
      }
      const [ort, createPhonemize] = await Promise.all([ortPromise, phonemizeFactoryPromise]);
      const file = PIPER_VOICE_FILES[voiceId] || PIPER_VOICE_FILES.ur_fasih;
      const base = `https://huggingface.co/rhasspy/piper-voices/resolve/main/${file}`;
      const [modelBuffer, configBuffer] = await Promise.all([
        cachedFetch(`${base}.onnx`),
        cachedFetch(`${base}.onnx.json`),
      ]);
      const config = JSON.parse(new TextDecoder().decode(configBuffer));
      const session = await ort.InferenceSession.create(modelBuffer, { executionProviders: ["wasm"] });
      return { ort, createPhonemize, config, session };
    })();
    promise.catch(() => piperVoicePromises.delete(voiceId));
    piperVoicePromises.set(voiceId, promise);
  }
  return piperVoicePromises.get(voiceId);
}

async function piperPhonemeIds(engine, text) {
  const lines = [];
  const phonemize = await engine.createPhonemize({
    print: (line) => lines.push(line),
    printErr: () => {},
    locateFile: (file) => (file.endsWith(".wasm") ? `${PHONEMIZE_BASE}.wasm` : file.endsWith(".data") ? `${PHONEMIZE_BASE}.data` : file),
  });
  phonemize.callMain([
    "-l", engine.config.espeak?.voice || "ur",
    "--input", JSON.stringify([{ text: text.trim() }]),
    "--espeak_data", "/espeak-ng-data",
  ]);
  for (const line of lines.reverse()) {
    try {
      const parsed = JSON.parse(line);
      if (Array.isArray(parsed.phoneme_ids) && parsed.phoneme_ids.length) return parsed.phoneme_ids;
    } catch { /* not the JSON line */ }
  }
  throw new Error("Urdu phonemizer returned no sounds for a line. Check the Urdu text and try again.");
}

async function generatePiperClip(text, voice, onStatus) {
  const engine = await loadPiperVoice(voice.id, onStatus);
  const sampleRate = engine.config.audio?.sample_rate || 22050;
  const inference = engine.config.inference || {};
  const parts = [];
  for (const chunk of splitForSpeech(text, 180)) {
    const ids = await piperPhonemeIds(engine, chunk);
    const feeds = {
      input: new engine.ort.Tensor("int64", BigInt64Array.from(ids.map((id) => BigInt(id))), [1, ids.length]),
      input_lengths: new engine.ort.Tensor("int64", BigInt64Array.from([BigInt(ids.length)]), [1]),
      scales: new engine.ort.Tensor("float32", Float32Array.from([
        inference.noise_scale ?? 0.667,
        inference.length_scale ?? 1.0,
        inference.noise_w ?? 0.8,
      ]), [3]),
    };
    if (engine.config.num_speakers > 1) {
      feeds.sid = new engine.ort.Tensor("int64", BigInt64Array.from([0n]), [1]);
    }
    const result = await engine.session.run(feeds);
    const output = result.output || Object.values(result)[0];
    const samples = output?.data instanceof Float32Array ? output.data : Float32Array.from(output?.data || []);
    if (samples.length) parts.push(samples);
  }
  if (!parts.length) throw new Error("Urdu voice returned no audio for a line.");
  return { samples: trimSilence(concatSamples(parts, sampleRate), sampleRate), sampleRate };
}

// Generate one clip per dialogue line. resolveVoice(line) returns a voice
// object from CARTOON_NEURAL_VOICES. Returns clips aligned with lines:
// { samples, sampleRate, duration, voiceId, language, detuneCents }.
export async function generateCartoonVoices(lines, resolveVoice, { onProgress, onStatus, isCancelled } = {}) {
  const clips = [];
  for (let index = 0; index < lines.length; index += 1) {
    if (isCancelled?.()) throw new Error("Voice generation cancelled.");
    const line = lines[index];
    const language = detectCartoonLineLanguage(line.text);
    const voice = resolveVoice(line, language);
    const key = `${language}|${voice.id}|${line.text}`;
    onProgress?.({ done: index, total: lines.length, speaker: line.speaker, language });
    let clip = clipCache.get(key);
    if (!clip) {
      clip = language === "ur"
        ? await generatePiperClip(line.text, voice, onStatus)
        : await generateKokoroClip(line.text, voice, onStatus);
      clipCache.set(key, clip);
    }
    clips.push({
      ...clip,
      duration: clip.samples.length / clip.sampleRate,
      voiceId: voice.id,
      language,
      detuneCents: 0,
    });
    onProgress?.({ done: index + 1, total: lines.length, speaker: line.speaker, language });
  }
  return clips;
}

// Rebuild line timing from real voice durations so subtitles, mouth
// movement and scene changes stay in sync with the spoken audio.
export function retimeCartoonWithVoices(parsed, clips, { pauseSeconds = 0.45, minLineSeconds = 1.5 } = {}) {
  let start = 0;
  const lines = parsed.lines.map((line, index) => {
    const voiceDuration = clips[index]?.duration || line.duration;
    const duration = Math.max(minLineSeconds, voiceDuration + pauseSeconds);
    const next = { ...line, start, duration, end: start + duration, voiceDuration };
    start += duration;
    return next;
  });
  return { ...parsed, lines, totalDuration: start };
}

export function cartoonScriptHash(lines) {
  return lines.map((line) => `${line.speaker}:${line.text}`).join("\n");
}
