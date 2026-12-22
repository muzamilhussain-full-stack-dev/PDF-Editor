// Video compression helpers for the Compress Video tool.
//
// Uses ffmpeg.wasm (@ffmpeg/ffmpeg) with the single-threaded core, loaded
// lazily from a CDN only when a user actually compresses on this tool page,
// so other pages download nothing extra and no COOP/COEP headers are
// needed (the multi-threaded core would require cross-origin isolation).
// The video itself is processed entirely in the browser — the only network
// fetch is the ffmpeg engine, never the user's file.
//
// Honest limits: single-threaded wasm encoding is slower than a server,
// and very large files (hundreds of MB) may run out of browser memory,
// especially on phones. Output is always MP4 (H.264 + AAC) for
// compatibility with WhatsApp, email and every player.

export const LARGE_VIDEO_WARNING_BYTES = 250 * 1024 * 1024;

export const COMPRESSION_PRESETS = [
  {
    id: "whatsapp",
    label: "WhatsApp / Smallest",
    detail: "480p, smallest size — ideal for WhatsApp, email and slow connections.",
    maxHeight: 480,
    crf: 30,
    audioKbps: 96,
    preset: "veryfast",
  },
  {
    id: "balanced",
    label: "Balanced",
    detail: "720p with good quality — the best size-versus-quality trade-off for most videos.",
    maxHeight: 720,
    crf: 26,
    audioKbps: 128,
    preset: "veryfast",
  },
  {
    id: "high",
    label: "High Quality",
    detail: "Keeps the original resolution, lowers the bitrate — smallest quality loss.",
    maxHeight: null,
    crf: 23,
    audioKbps: 160,
    preset: "veryfast",
  },
];

let ffmpegPromise = null;
let progressCallback = null;

async function loadFfmpeg(onProgress) {
  progressCallback = onProgress || null;
  if (!ffmpegPromise) {
    ffmpegPromise = (async () => {
      // The @ffmpeg/ffmpeg 0.12.15 + @ffmpeg/util 0.12.2 wrapper files are
      // self-hosted under public/ffmpeg* and imported at runtime:
      // Turbopack cannot bundle ffmpeg.wasm's worker, a cross-origin CDN
      // worker is blocked by browsers, and keeping it out of the bundle
      // means only this tool page downloads it, only when compressing.
      const [{ FFmpeg }, { toBlobURL }] = await Promise.all([
        import(/* webpackIgnore: true */ "/ffmpeg/index.js"),
        import(/* webpackIgnore: true */ "/ffmpeg-util/index.js"),
      ]);
      const ffmpeg = new FFmpeg();
      ffmpeg.on("progress", ({ progress }) => {
        if (Number.isFinite(progress) && progressCallback) {
          progressCallback(Math.min(1, Math.max(0, progress)));
        }
      });
      // Single-threaded core from CDN, converted to blob URLs so the
      // worker/wasm load same-origin without COOP/COEP headers.
      const base = "https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.10/dist/esm";
      await ffmpeg.load({
        coreURL: await toBlobURL(`${base}/ffmpeg-core.js`, "text/javascript"),
        wasmURL: await toBlobURL(`${base}/ffmpeg-core.wasm`, "application/wasm"),
      });
      return ffmpeg;
    })().catch((error) => {
      ffmpegPromise = null;
      throw error;
    });
  }
  return ffmpegPromise;
}

/**
 * Rough expected output size for a preset, from duration and a typical
 * bitrate for that resolution/CRF. Only an estimate — the exact size is
 * shown after compression. Returns null when duration is unknown.
 */
export function estimateOutputBytes(preset, durationSeconds, width, height) {
  if (!durationSeconds || !Number.isFinite(durationSeconds)) return null;
  const outHeight = preset.maxHeight
    ? Math.min(preset.maxHeight, height || preset.maxHeight)
    : height || 720;
  // Typical H.264 average bitrates (kbps) at these CRF levels.
  const videoKbps =
    outHeight <= 480 ? 700 : outHeight <= 720 ? 1600 : outHeight <= 1080 ? 3200 : 6000;
  const crfFactor = preset.crf >= 30 ? 0.75 : preset.crf >= 26 ? 1 : 1.35;
  const totalKbps = videoKbps * crfFactor + preset.audioKbps;
  return Math.round(((totalKbps * 1000) / 8) * durationSeconds);
}

/**
 * Compress a video File with the given preset.
 * Returns { blob, size } — an MP4 (H.264/AAC) Blob.
 * onProgress receives 0..1. onStage receives "loading" | "compressing".
 */
export async function compressVideo(file, preset, { onProgress, onStage } = {}) {
  onStage?.("loading");
  const ffmpeg = await loadFfmpeg(onProgress);
  const { fetchFile } = await import(/* webpackIgnore: true */ "/ffmpeg-util/index.js");

  const extMatch = file.name.toLowerCase().match(/\.([a-z0-9]+)$/);
  const inputName = `input.${extMatch ? extMatch[1] : "mp4"}`;
  const outputName = "output.mp4";

  onStage?.("compressing");
  onProgress?.(0);
  await ffmpeg.writeFile(inputName, await fetchFile(file));
  try {
    const args = ["-i", inputName];
    if (preset.maxHeight) {
      // Scale down only (never upscale), keep aspect, even dimensions.
      args.push(
        "-vf",
        `scale='if(gt(ih,${preset.maxHeight}),-2,iw)':'if(gt(ih,${preset.maxHeight}),${preset.maxHeight},ih)'`
      );
    }
    args.push(
      "-c:v", "libx264",
      "-preset", preset.preset,
      "-crf", String(preset.crf),
      "-pix_fmt", "yuv420p",
      "-c:a", "aac",
      "-b:a", `${preset.audioKbps}k`,
      "-movflags", "+faststart",
      outputName
    );
    const code = await ffmpeg.exec(args);
    if (code !== 0) {
      throw new Error("ffmpeg failed to compress this video.");
    }
    const data = await ffmpeg.readFile(outputName);
    const blob = new Blob([data.buffer ?? data], { type: "video/mp4" });
    onProgress?.(1);
    return { blob, size: blob.size };
  } finally {
    await ffmpeg.deleteFile(inputName).catch(() => {});
    await ffmpeg.deleteFile(outputName).catch(() => {});
  }
}
