"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Clapperboard,
  Download,
  Loader2,
  Pause,
  Play,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Volume2,
  WandSparkles,
} from "lucide-react";
import ToolFullscreenPanel from "@/components/tools/ToolFullscreenPanel";
import StatusToast from "@/components/ui/StatusToast";
import { downloadBlob } from "@/lib/zip-store";
import {
  CARTOON_CHARACTERS,
  CARTOON_SCENES,
  autoCharacterForSpeaker,
  drawCartoonFrame,
  parseCartoonScript,
} from "@/lib/cartoon-animation";
import {
  CARTOON_NEURAL_VOICES,
  cartoonScriptHash,
  detectCartoonLineLanguage,
  generateCartoonVoices,
  resolveCartoonVoice,
  retimeCartoonWithVoices,
} from "@/lib/cartoon-tts";

const SAMPLE_SCRIPT = `[scene: park]
Ali: [wave] Assalamualaikum Hamna, look at this beautiful park!
Hamna: [happy] Wow Ali, it is amazing. I love the flowers here.
Ali: [think] I have an idea. Let us make a cartoon story together.
Hamna: [jump] Yes! That will be so much fun.
[scene: school]
Ali: [point] We can learn, laugh and tell a new story every day.
Hamna: [dance] Then let the cartoon begin!`;

const SCRIPT_TEMPLATES = {
  sample: SAMPLE_SCRIPT,
  moral: `[scene: park]
Ali: [sad] Hamna, I found this wallet near the bench.
Hamna: [think] Then we should find its owner, Ali.
Ali: [point] Look, there is a name card inside.
Hamna: [happy] Great. Honesty always makes the heart light.
Ali: [wave] Let us return it together!`,
  comedy: `[scene: home]
Ali: [surprised] Hamna, my homework has disappeared!
Hamna: [laugh] Ali, you are sitting on it.
Ali: [jump] Oh no, the chair ate my homework!
Hamna: [dance] Mystery solved, detective Ali!`,
  classroom: `[scene: school]
Teacher: [wave] Good morning class. Today we learn about kindness.
Ali: [think] Teacher, can one small help change a day?
Hamna: [happy] Yes Ali, even a smile can help someone.
Teacher: [point] Exactly. Let us practise kindness today.`,
};

const ASPECTS = {
  landscape: { label: "16:9 YouTube", width: 1280, height: 720 },
  portrait: { label: "9:16 Shorts", width: 720, height: 1280 },
  square: { label: "1:1 Square", width: 960, height: 960 },
};

function CharacterPreview({ character, className = "h-12 w-12" }) {
  return (
    <svg viewBox="0 0 80 80" className={className} role="img" aria-label={`${character.name} cartoon character`}>
      {character.hairStyle === "long" || character.hairStyle === "hijab" ? (
        <rect x="17" y="7" width="46" height="58" rx="20" fill={character.hairStyle === "hijab" ? character.shirt : character.hair} />
      ) : null}
      <path d="M18 80c2-18 10-27 22-27s20 9 22 27z" fill={character.shirt} />
      <circle cx="40" cy="32" r="19" fill={character.skin} />
      {character.hairStyle === "robot" ? (
        <>
          <rect x="20" y="12" width="40" height="40" rx="9" fill="#e2e8f0" stroke="#64748b" strokeWidth="3" />
          <path d="M40 12V3" stroke="#64748b" strokeWidth="4" strokeLinecap="round" />
          <circle cx="40" cy="4" r="4" fill="#f97316" />
        </>
      ) : character.hairStyle !== "hijab" ? (
        <path d="M20 31c0-14 9-22 20-22s20 8 20 22c-7-8-13-11-20-7-7-4-13-1-20 7z" fill={character.hair} />
      ) : null}
      {character.hairStyle === "bun" ? <circle cx="40" cy="8" r="8" fill={character.hair} /> : null}
      <circle cx="33" cy="33" r="2.4" fill="#111827" />
      <circle cx="47" cy="33" r="2.4" fill="#111827" />
      <path d="M33 43c4 4 10 4 14 0" fill="none" stroke="#7f1d1d" strokeWidth="3" strokeLinecap="round" />
      {character.accessory === "glasses" ? (
        <g fill="none" stroke="#111827" strokeWidth="2.5">
          <circle cx="33" cy="33" r="7" /><circle cx="47" cy="33" r="7" /><path d="M40 33h0" />
        </g>
      ) : null}
      {character.accessory === "cap" ? <path d="M20 25c3-11 10-16 20-16s17 5 20 16l14 3c-12 4-56 4-68 0z" fill="#dc2626" /> : null}
      {character.accessory === "bow" ? (
        <g fill="#facc15"><ellipse cx="53" cy="14" rx="8" ry="5" transform="rotate(-25 53 14)" /><ellipse cx="66" cy="14" rx="8" ry="5" transform="rotate(25 66 14)" /><circle cx="59" cy="14" r="4" fill="#f97316" /></g>
      ) : null}
    </svg>
  );
}

function formatTime(seconds) {
  const safe = Math.max(0, Math.floor(seconds || 0));
  return `${Math.floor(safe / 60)}:${String(safe % 60).padStart(2, "0")}`;
}

function supportedMimeType(format = "auto", music = true) {
  if (typeof MediaRecorder === "undefined") return "";
  const mp4 = [
    "video/mp4;codecs=avc1.640028,mp4a.40.2",
    "video/mp4;codecs=avc1.42E01E,mp4a.40.2",
    "video/mp4;codecs=avc1",
    "video/mp4",
  ];
  const webm = [
    // VP8 first: realtime encode is far lighter than VP9 on phones, which
    // keeps voice and picture in sync during recording.
    "video/webm;codecs=vp8,opus",
    "video/webm;codecs=vp9,opus",
    "video/webm",
  ];
  // Chrome records MP4 video only, while WebM carries the music track.
  // Auto therefore prefers WebM when music is on, MP4 when it is off.
  const candidates = format === "mp4" ? mp4 : format === "webm" ? webm : music ? [...webm, ...mp4] : [...mp4, ...webm];
  return candidates.find((type) => MediaRecorder.isTypeSupported(type)) || "";
}

export default function CartoonAnimationMakerTool() {
  const canvasRef = useRef(null);
  const rafRef = useRef(null);
  const lastTickRef = useRef(0);
  const spokenLineRef = useRef(-1);
  const exportCancelRef = useRef(false);
  const previewAudioRef = useRef(null);
  const [open, setOpen] = useState(false);
  const [script, setScript] = useState(() => {
    if (typeof window === "undefined") return SAMPLE_SCRIPT;
    try { return window.localStorage.getItem("docupulce-cartoon-script") || SAMPLE_SCRIPT; } catch { return SAMPLE_SCRIPT; }
  });
  const [title, setTitle] = useState("Ali and Hamna Cartoon");
  const [scene, setScene] = useState("park");
  const [customBackground, setCustomBackground] = useState(null);
  const [aspect, setAspect] = useState("landscape");
  const [assignments, setAssignments] = useState({});
  const [colorOverrides, setColorOverrides] = useState({});
  const [quality, setQuality] = useState("hd");
  const [exportFormat, setExportFormat] = useState("auto");
  const [voiceSettings, setVoiceSettings] = useState({});
  const [time, setTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [voicePreview, setVoicePreview] = useState(true);
  const [voiceInExport, setVoiceInExport] = useState(true);
  const [subtitles, setSubtitles] = useState(true);
  const [music, setMusic] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState(0);
  const [voiceClips, setVoiceClips] = useState(null);
  const [generatingVoices, setGeneratingVoices] = useState(false);
  const [voiceStatus, setVoiceStatus] = useState("");
  const [result, setResult] = useState(null);
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  const parsed = useMemo(() => parseCartoonScript(script, scene), [script, scene]);
  const effectiveAssignments = useMemo(() => {
    const next = {};
    parsed.speakers.forEach((speaker, index) => {
      next[speaker] = assignments[speaker] || autoCharacterForSpeaker(speaker, index);
    });
    return next;
  }, [assignments, parsed.speakers]);
  const scriptHash = cartoonScriptHash(parsed.lines);
  const voicesReady = Boolean(voiceClips && voiceClips.hash === scriptHash && voiceClips.clips.length === parsed.lines.length);
  const timedParsed = useMemo(
    () => (voicesReady ? retimeCartoonWithVoices(parsed, voiceClips.clips) : parsed),
    [parsed, voicesReady, voiceClips],
  );
  const titleSeconds = title.trim() ? 1.2 : 0;
  const totalDuration = timedParsed.totalDuration + titleSeconds;
  const dialogueTime = Math.max(0, time - titleSeconds);
  const currentLine = timedParsed.lines.find((line) => dialogueTime >= line.start && dialogueTime < line.end) || timedParsed.lines[timedParsed.lines.length - 1];
  const qualityScale = quality === "draft" ? 2 / 3 : quality === "fullhd" ? 1.5 : 1;
  const dimensions = {
    ...ASPECTS[aspect],
    width: Math.round(ASPECTS[aspect].width * qualityScale / 2) * 2,
    height: Math.round(ASPECTS[aspect].height * qualityScale / 2) * 2,
  };

  useEffect(() => {
    const timer = window.setTimeout(() => {
      try { window.localStorage.setItem("docupulce-cartoon-script", script); } catch { /* private mode */ }
    }, 500);
    return () => window.clearTimeout(timer);
  }, [script]);

  useEffect(() => {
    if (!open || !canvasRef.current) return;
    drawCartoonFrame(canvasRef.current, {
      parsed: timedParsed,
      assignments: effectiveAssignments,
      colorOverrides,
      time,
      scene,
      subtitles,
      title,
      customBackground: customBackground?.image || null,
    });
  }, [open, timedParsed, effectiveAssignments, colorOverrides, time, scene, subtitles, title, aspect, quality, customBackground]);

  useEffect(() => {
    if (!playing) return undefined;
    lastTickRef.current = performance.now();
    const tick = (now) => {
      const delta = Math.min(0.05, (now - lastTickRef.current) / 1000);
      lastTickRef.current = now;
      setTime((previous) => {
        const next = previous + delta;
        if (next >= totalDuration) {
          setPlaying(false);
          return totalDuration;
        }
        return next;
      });
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafRef.current);
  }, [playing, totalDuration]);

  useEffect(() => {
    // Generated neural voices are scheduled as one track on Play. Browser
    // speech is only the quick preview before voices are generated.
    if (!playing || !voicePreview || exporting || voicesReady || !currentLine || time < titleSeconds) return;
    if (spokenLineRef.current === currentLine.id) return;
    spokenLineRef.current = currentLine.id;
    speakLine(currentLine);
    // speakLine reads the latest settings through state at call time.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentLine?.id, playing, voicePreview, exporting, voicesReady, time, titleSeconds]);

  useEffect(() => () => {
    cancelAnimationFrame(rafRef.current);
    window.speechSynthesis?.cancel?.();
  }, []);

  const neuralVoiceForLine = (line, language = detectCartoonLineLanguage(line.text)) => {
    const character = CARTOON_CHARACTERS.find((item) => item.id === effectiveAssignments[line.speaker]);
    return resolveCartoonVoice({
      setting: voiceSettings[line.speaker] || {},
      character,
      language,
      speakerIndex: Math.max(0, parsed.speakers.indexOf(line.speaker)),
    });
  };

  function speakLine(line) {
    if (!window.speechSynthesis || !line) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(line.text);
    const character = CARTOON_CHARACTERS.find((item) => item.id === effectiveAssignments[line.speaker]);
    const setting = voiceSettings[line.speaker] || {};
    utterance.pitch = setting.pitch ?? character?.pitch ?? 1;
    utterance.rate = setting.rate ?? 0.96;
    window.speechSynthesis.speak(utterance);
  }

  const stopPreviewAudio = () => {
    const preview = previewAudioRef.current;
    if (!preview) return;
    preview.sources.forEach((source) => { try { source.stop(); } catch { /* already stopped */ } });
    preview.context.close?.().catch(() => {});
    previewAudioRef.current = null;
  };

  const playClip = async (clip, pitch = 1) => {
    stopPreviewAudio();
    const context = new AudioContext();
    await context.resume?.().catch(() => {});
    const buffer = context.createBuffer(1, clip.samples.length, clip.sampleRate);
    buffer.copyToChannel(clip.samples, 0);
    const source = context.createBufferSource();
    source.buffer = buffer;
    if (source.detune) source.detune.value = (clip.detuneCents || 0) + (pitch - 1) * 500;
    source.connect(context.destination);
    source.start();
    previewAudioRef.current = { context, sources: [source] };
  };

  // Generate neural voices for every line. Export calls this too, so the
  // downloaded video carries the same voices the preview plays.
  const generateVoices = async () => {
    if (!parsed.lines.length || generatingVoices) return null;
    if (voicesReady) return voiceClips.clips;
    setGeneratingVoices(true);
    setErrorMessage("");
    setVoiceStatus("Generating cartoon voices in your browser");
    try {
      const clips = await generateCartoonVoices(parsed.lines, (line, language) => neuralVoiceForLine(line, language), {
        onStatus: (status) => setVoiceStatus(status),
        onProgress: ({ done, total, speaker }) => setVoiceStatus(`Generating voices ${done}/${total}, ${speaker}`),
        isCancelled: () => exportCancelRef.current,
      });
      setVoiceClips({ hash: scriptHash, clips });
      setVoiceStatus(`Voices ready, ${clips.length} lines. Export will include voice, subtitles and music.`);
      return clips;
    } catch (error) {
      setVoiceStatus("");
      throw error;
    } finally {
      setGeneratingVoices(false);
    }
  };

  const previewNeuralVoice = async (line) => {
    if (!line || generatingVoices) return;
    try {
      const clips = await generateVoices();
      const clip = clips?.[line.id];
      if (clip) {
        const character = CARTOON_CHARACTERS.find((item) => item.id === effectiveAssignments[line.speaker]);
        await playClip(clip, voiceSettings[line.speaker]?.pitch ?? character?.pitch ?? 1);
      }
    } catch (error) {
      setErrorMessage(error?.message || "Neural voice could not be generated in this browser. Browser voice preview is still available on Play.");
      speakLine(line);
    }
  };

  const scheduleGeneratedVoices = (fromTime) => {
    if (!voicesReady || !voicePreview) return;
    stopPreviewAudio();
    const context = new AudioContext();
    context.resume?.().catch(() => {});
    const sources = [];
    const startAt = context.currentTime + 0.08;
    timedParsed.lines.forEach((line, index) => {
      const clip = voiceClips.clips[index];
      const lineAt = titleSeconds + line.start;
      if (!clip || lineAt + clip.duration < fromTime) return;
      const buffer = context.createBuffer(1, clip.samples.length, clip.sampleRate);
      buffer.copyToChannel(clip.samples, 0);
      const source = context.createBufferSource();
      source.buffer = buffer;
      const character = CARTOON_CHARACTERS.find((item) => item.id === effectiveAssignments[line.speaker]);
      const pitch = voiceSettings[line.speaker]?.pitch ?? character?.pitch ?? 1;
      if (source.detune) source.detune.value = (clip.detuneCents || 0) + (pitch - 1) * 500;
      source.connect(context.destination);
      const offset = Math.max(0, fromTime - lineAt);
      source.start(startAt + Math.max(0, lineAt - fromTime), offset);
      sources.push(source);
    });
    previewAudioRef.current = { context, sources };
  };

  const togglePlay = () => {
    if (!parsed.lines.length) {
      setErrorMessage("Write at least one dialogue line, for example Ali: Hello Hamna!");
      return;
    }
    if (playing) {
      setPlaying(false);
      window.speechSynthesis?.cancel?.();
      stopPreviewAudio();
      return;
    }
    const fromTime = time >= totalDuration - 0.05 ? 0 : time;
    if (fromTime === 0) {
      setTime(0);
      spokenLineRef.current = -1;
    }
    scheduleGeneratedVoices(fromTime);
    setPlaying(true);
  };

  const restart = () => {
    setPlaying(false);
    window.speechSynthesis?.cancel?.();
    stopPreviewAudio();
    spokenLineRef.current = -1;
    setTime(0);
  };

  const autoAssign = () => {
    const next = {};
    parsed.speakers.forEach((speaker, index) => {
      next[speaker] = autoCharacterForSpeaker(speaker, index);
    });
    setAssignments(next);
    setSuccessMessage("Characters auto assigned from the script names. You can change any character below.");
  };

  const startMusic = (audioContext, destination, duration, { gainValue = 0.055, startAt = audioContext.currentTime + 0.05 } = {}) => {
    const gain = audioContext.createGain();
    gain.gain.value = gainValue;
    gain.connect(destination);
    const notes = [261.63, 329.63, 392, 523.25, 392, 329.63, 293.66, 349.23, 440, 587.33, 440, 349.23];
    const oscillators = [];
    for (let t = 0, index = 0; t < duration; t += 0.42, index += 1) {
      const oscillator = audioContext.createOscillator();
      const noteGain = audioContext.createGain();
      oscillator.type = "sine";
      oscillator.frequency.value = notes[index % notes.length];
      noteGain.gain.setValueAtTime(0.0001, startAt + t);
      noteGain.gain.exponentialRampToValueAtTime(0.8, startAt + t + 0.04);
      noteGain.gain.exponentialRampToValueAtTime(0.0001, startAt + t + 0.38);
      oscillator.connect(noteGain).connect(gain);
      oscillator.start(startAt + t);
      oscillator.stop(startAt + t + 0.42);
      oscillators.push(oscillator);
    }
    return () => oscillators.forEach((oscillator) => { try { oscillator.stop(); } catch { /* already stopped */ } });
  };

  const exportVideo = async () => {
    const canvas = canvasRef.current;
    if (!canvas || !parsed.lines.length || exporting || generatingVoices) return;
    if (!canvas.captureStream || typeof MediaRecorder === "undefined") {
      setErrorMessage("This browser cannot record canvas video. Try current Chrome or Edge for MP4 or WebM export.");
      return;
    }
    if (parsed.lines.length > 120) {
      setErrorMessage("Export is limited to 120 dialogue lines so phones do not run out of memory. Split a longer story into parts.");
      return;
    }
    setErrorMessage("");
    setSuccessMessage("");
    setResult(null);
    setPlaying(false);
    window.speechSynthesis?.cancel?.();
    stopPreviewAudio();
    setExporting(true);
    setExportProgress(0);
    exportCancelRef.current = false;

    let audioContext = null;
    let stopMusic = null;
    let voiceSources = [];
    let audioIncluded = false;
    let voiceIncluded = false;
    try {
      // 1. Neural voices first, so line timing matches real speech.
      let clips = null;
      let exportParsed = timedParsed;
      if (voiceInExport) {
        clips = await generateVoices();
        if (!clips) throw new Error("Voices could not be generated. Turn off Voice in exported video to export with subtitles and music only.");
        exportParsed = retimeCartoonWithVoices(parsed, clips);
      }
      const exportDuration = exportParsed.totalDuration + titleSeconds;
      if (exportDuration > 180) {
        throw new Error("This cartoon is over 3 minutes with voices. Split a longer story into parts so phones do not run out of memory.");
      }
      if (exportCancelRef.current) {
        setSuccessMessage("Export cancelled. Your script and characters are still here.");
        return;
      }

      // 2. One audio graph: voice track plus ducked background music.
      const stream = canvas.captureStream(30);
      if (music || clips) {
        audioContext = new AudioContext();
        await Promise.race([
          audioContext.resume?.().catch(() => {}),
          new Promise((resolve) => window.setTimeout(resolve, 700)),
        ]);
        if (audioContext.state !== "running") {
          await audioContext.close?.().catch(() => {});
          audioContext = null;
          if (clips) throw new Error("This browser did not start audio recording, so voice cannot be added. Try current Chrome or Edge, or turn off Voice in exported video.");
        }
      }
      const mimeType = supportedMimeType(exportFormat, Boolean(audioContext));
      if (!mimeType) {
        throw new Error("No supported MP4 or WebM recorder was found in this browser. Try current Chrome or Edge.");
      }
      if (exportFormat === "mp4" && clips && !mimeType.includes("mp4a")) {
        throw new Error("This browser records MP4 without audio, so voice would be lost. Choose Auto or WebM format for voice, or turn off Voice in exported video.");
      }

      let audioStartAt = 0;
      if (audioContext) {
        const destination = audioContext.createMediaStreamDestination();
        destination.stream.getAudioTracks().forEach((track) => stream.addTrack(track));
        const compressor = audioContext.createDynamicsCompressor();
        compressor.threshold.value = -18;
        compressor.ratio.value = 4;
        compressor.connect(destination);
        audioStartAt = audioContext.currentTime + 0.12;
        if (music) {
          stopMusic = startMusic(audioContext, compressor, exportDuration + 0.4, {
            gainValue: clips ? 0.026 : 0.055,
            startAt: audioStartAt,
          });
        }
        if (clips) {
          const voiceGain = audioContext.createGain();
          voiceGain.gain.value = 0.95;
          voiceGain.connect(compressor);
          exportParsed.lines.forEach((line, index) => {
            const clip = clips[index];
            if (!clip) return;
            const buffer = audioContext.createBuffer(1, clip.samples.length, clip.sampleRate);
            buffer.copyToChannel(clip.samples, 0);
            const source = audioContext.createBufferSource();
            source.buffer = buffer;
            const character = CARTOON_CHARACTERS.find((item) => item.id === effectiveAssignments[line.speaker]);
            const pitch = voiceSettings[line.speaker]?.pitch ?? character?.pitch ?? 1;
            if (source.detune) source.detune.value = (clip.detuneCents || 0) + (pitch - 1) * 500;
            source.connect(voiceGain);
            source.start(audioStartAt + titleSeconds + line.start);
            voiceSources.push(source);
          });
          voiceIncluded = voiceSources.length > 0;
        }
        audioIncluded = true;
      }

      // 3. Record canvas in realtime, aligned to the audio start.
      const chunks = [];
      const recorder = new MediaRecorder(stream, {
        mimeType,
        videoBitsPerSecond: Math.round(dimensions.width * dimensions.height * (quality === "draft" ? 3.2 : 6.5)),
        audioBitsPerSecond: 160_000,
      });
      recorder.ondataavailable = (event) => { if (event.data.size) chunks.push(event.data); };
      const stopped = new Promise((resolve) => { recorder.onstop = resolve; });
      recorder.start(250);
      const onVisibility = () => {
        if (document.hidden) {
          exportCancelRef.current = true;
          setErrorMessage("Export stopped because the tab was hidden. Keep this tab visible while the cartoon records, then export again.");
        }
      };
      document.addEventListener("visibilitychange", onVisibility);
      const startedAt = performance.now();
      await new Promise((resolve) => {
        let finished = false;
        const frame = () => {
          if (finished) return;
          const elapsed = Math.max(0, (performance.now() - startedAt) / 1000 - 0.12);
          const nextTime = Math.min(exportDuration, elapsed);
          setTime(nextTime);
          setExportProgress(Math.round((nextTime / exportDuration) * 100));
          drawCartoonFrame(canvas, {
            parsed: exportParsed,
            assignments: effectiveAssignments,
            colorOverrides,
            time: nextTime,
            scene,
            subtitles,
            title,
            customBackground: customBackground?.image || null,
          });
          if (exportCancelRef.current || elapsed >= exportDuration + 0.2) {
            finished = true;
            resolve();
            return;
          }
          let advanced = false;
          const advance = () => { if (!advanced) { advanced = true; frame(); } };
          requestAnimationFrame(advance);
          window.setTimeout(advance, 50);
        };
        frame();
      });
      document.removeEventListener("visibilitychange", onVisibility);
      recorder.stop();
      await stopped;
      voiceSources.forEach((source) => { try { source.stop(); } catch { /* already stopped */ } });
      stopMusic?.();
      await audioContext?.close?.();
      if (exportCancelRef.current) {
        setSuccessMessage("Export cancelled. Your script and characters are still here.");
        return;
      }
      const extension = mimeType.includes("mp4") ? "mp4" : "webm";
      const blob = new Blob(chunks, { type: mimeType.split(";")[0] });
      if (!blob.size) throw new Error("The browser returned an empty video file.");
      const nextResult = {
        blob,
        url: URL.createObjectURL(blob),
        extension,
        mimeType,
        size: blob.size,
        voiceIncluded,
      };
      setResult((previous) => {
        if (previous?.url) URL.revokeObjectURL(previous.url);
        return nextResult;
      });
      setSuccessMessage(voiceIncluded
        ? `Cartoon video ready as ${extension.toUpperCase()} with character voices, subtitles${music && audioIncluded ? " and background music" : ""}. Download it below.`
        : music && !audioIncluded
          ? `Cartoon video ready as ${extension.toUpperCase()}, but this browser did not start the music track, so this export is silent. Download it below.`
          : `Cartoon video ready as ${extension.toUpperCase()}. Download it below.`);
    } catch (error) {
      voiceSources.forEach((source) => { try { source.stop(); } catch { /* already stopped */ } });
      stopMusic?.();
      await audioContext?.close?.().catch(() => {});
      if (exportCancelRef.current) {
        setSuccessMessage("Export cancelled. Your script and characters are still here.");
      } else {
        setErrorMessage(error?.message || "Video export failed in this browser. Try a shorter script or current Chrome.");
      }
    } finally {
      setExporting(false);
      setExportProgress(0);
    }
  };

  const sidebar = (
    <>
      <div className="dp-fs-prop">
        <span className="dp-fs-prop-label">Video Size</span>
        <div className="grid grid-cols-3 gap-1.5">
          {Object.entries(ASPECTS).map(([id, item]) => (
            <button key={id} type="button" onClick={() => setAspect(id)} className={`rounded-lg border px-2 py-2 text-[11px] font-bold ${aspect === id ? "border-tangerine-dream-500 bg-tangerine-dream-500/10 text-tangerine-dream-600 dark:text-tangerine-dream-400" : "border-line bg-app text-ink hover:bg-card-hover"}`}>
              {item.label}
            </button>
          ))}
        </div>
      </div>

      <div className="dp-fs-prop">
        <span className="dp-fs-prop-label">Export Quality</span>
        <div className="grid grid-cols-3 gap-1.5">
          {[["draft", "Draft"], ["hd", "HD 720p"], ["fullhd", "Full HD"]].map(([id, label]) => (
            <button key={id} type="button" onClick={() => setQuality(id)} className={`rounded-lg border px-2 py-2 text-[11px] font-bold ${quality === id ? "border-tangerine-dream-500 bg-tangerine-dream-500/10 text-tangerine-dream-600 dark:text-tangerine-dream-400" : "border-line bg-app text-ink hover:bg-card-hover"}`}>{label}</button>
          ))}
        </div>
        <p className="mt-1.5 text-[11px] leading-relaxed text-ink-muted">{dimensions.width} x {dimensions.height}. Export realtime record hota hai, tab visible rakhein.</p>
      </div>

      <div className="dp-fs-prop">
        <span className="dp-fs-prop-label">Export Format</span>
        <div className="grid grid-cols-3 gap-1.5">
          {[["auto", "Auto"], ["mp4", "MP4"], ["webm", "WebM"]].map(([id, label]) => (
            <button key={id} type="button" onClick={() => setExportFormat(id)} className={`rounded-lg border px-2 py-2 text-[11px] font-bold ${exportFormat === id ? "border-tangerine-dream-500 bg-tangerine-dream-500/10 text-tangerine-dream-600 dark:text-tangerine-dream-400" : "border-line bg-app text-ink hover:bg-card-hover"}`}>{label}</button>
          ))}
        </div>
        <p className="mt-1.5 text-[11px] leading-relaxed text-ink-muted">Auto voice aur music ke saath audio wala format chunta hai. Chrome mein MP4 aksar silent hota hai, is liye voice ke saath Auto WebM de sakta hai.</p>
      </div>

      <div className="dp-fs-prop">
        <label className="dp-fs-prop-label" htmlFor="cartoon-title">Opening Title</label>
        <input id="cartoon-title" value={title} onChange={(event) => setTitle(event.target.value)} className="w-full rounded-xl border border-line bg-app px-3 py-2 text-sm font-semibold text-ink outline-none focus:border-tangerine-dream-500" maxLength={70} />
      </div>

      <div className="dp-fs-prop">
        <span className="dp-fs-prop-label">Background Scene</span>
        <div className="grid grid-cols-4 gap-1.5">
          {CARTOON_SCENES.map((item) => (
            <button key={item.id} type="button" onClick={() => { setScene(item.id); setCustomBackground(null); }} className={`rounded-lg border px-1 py-1.5 text-[11px] font-bold ${scene === item.id && !customBackground ? "border-tangerine-dream-500 bg-tangerine-dream-500/10 text-tangerine-dream-600 dark:text-tangerine-dream-400" : "border-line bg-app text-ink hover:bg-card-hover"}`}>
              {item.name}
            </button>
          ))}
        </div>
        <label className={`mt-2 flex cursor-pointer items-center justify-center rounded-lg border px-2 py-2 text-[11px] font-extrabold ${customBackground ? "border-tangerine-dream-500 bg-tangerine-dream-500/10 text-tangerine-dream-600 dark:text-tangerine-dream-400" : "border-line bg-app text-ink hover:bg-card-hover"}`}>
          {customBackground ? "Change my background image" : "Upload my background image"}
          <input type="file" accept="image/*" className="sr-only" onChange={(event) => { const file = event.target.files?.[0]; event.target.value = ""; if (!file) return; const url = URL.createObjectURL(file); const image = new Image(); image.onload = () => { setCustomBackground({ image, name: file.name, url }); setSuccessMessage("Your background image is set. It stays in your browser and will be in the exported video."); }; image.onerror = () => { URL.revokeObjectURL(url); setErrorMessage("That background image could not be opened. Try a JPG or PNG image."); }; image.src = url; }} />
        </label>
        {customBackground ? (
          <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px] font-semibold text-ink-muted">
            <span className="min-w-0 truncate">{customBackground.name}</span>
            <button type="button" onClick={() => { URL.revokeObjectURL(customBackground.url); setCustomBackground(null); }} className="shrink-0 font-extrabold text-tangerine-dream-600 dark:text-tangerine-dream-400">Remove</button>
          </div>
        ) : null}
        <p className="mt-1.5 text-[11px] leading-relaxed text-ink-muted">Ready scene choose karein ya apni background image upload karein. Script mein [scene: school] likh kar ready scene badal bhi sakte hain. Uploaded image browser mein rehti hai, upload nahi hoti.</p>
      </div>

      <div className="dp-fs-prop">
        <div className="mb-2 flex items-center justify-between gap-2">
          <span className="dp-fs-prop-label !mb-0">Characters and Voices</span>
          <button type="button" onClick={autoAssign} className="inline-flex items-center gap-1 rounded-full bg-tangerine-dream-500/12 px-2.5 py-1 text-[11px] font-extrabold text-tangerine-dream-600 dark:text-tangerine-dream-400">
            <WandSparkles className="h-3.5 w-3.5" aria-hidden="true" /> Auto
          </button>
        </div>
        <div className="space-y-3">
          {parsed.speakers.map((speaker) => {
            const character = CARTOON_CHARACTERS.find((item) => item.id === effectiveAssignments[speaker]);
            const setting = voiceSettings[speaker] || {};
            const firstLine = parsed.lines.find((line) => line.speaker === speaker);
            return (
              <div key={speaker} className="rounded-2xl border border-line bg-app p-2.5">
                <div className="mb-2 flex items-center gap-2">
                  {character ? <CharacterPreview character={character} className="h-10 w-10 shrink-0" /> : null}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-extrabold text-ink">{speaker}</p>
                    <p className="text-[11px] text-ink-muted">{character?.name} character</p>
                  </div>
                  <button type="button" onClick={() => previewNeuralVoice(firstLine)} disabled={generatingVoices} className="inline-flex items-center gap-1 rounded-full border border-line bg-card px-2.5 py-1.5 text-[11px] font-bold text-ink hover:bg-card-hover disabled:opacity-60" aria-label={`Preview ${speaker} neural voice`}>
                    <Volume2 className="h-3.5 w-3.5" aria-hidden="true" /> Voice
                  </button>
                </div>
                <select
                  value={effectiveAssignments[speaker]}
                  onChange={(event) => setAssignments((previous) => ({ ...previous, [speaker]: event.target.value }))}
                  className="mb-2 w-full rounded-lg border border-line bg-card px-2 py-2 text-xs font-bold text-ink"
                  aria-label={`Choose character for ${speaker}`}
                >
                  {CARTOON_CHARACTERS.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
                </select>
                <label className="mb-2 flex items-center justify-between gap-2 rounded-lg border border-line bg-card px-2 py-1.5 text-[11px] font-bold text-ink-muted">
                  Outfit colour
                  <input type="color" value={colorOverrides[speaker] || character?.shirt || "#f97316"} onChange={(event) => setColorOverrides((previous) => ({ ...previous, [speaker]: event.target.value }))} className="h-7 w-12 cursor-pointer rounded border border-line bg-transparent" aria-label={`Choose outfit colour for ${speaker}`} />
                </label>
                <select
                  value={setting.neuralVoice || ""}
                  onChange={(event) => { setVoiceSettings((previous) => ({ ...previous, [speaker]: { ...previous[speaker], neuralVoice: event.target.value } })); setVoiceClips(null); }}
                  className="mb-2 w-full rounded-lg border border-line bg-card px-2 py-2 text-xs font-semibold text-ink"
                  aria-label={`Choose cartoon voice for ${speaker}`}
                >
                  <option value="">Auto voice for {speaker}</option>
                  {CARTOON_NEURAL_VOICES.map((voice) => <option key={voice.id} value={voice.id}>{voice.label}</option>)}
                </select>
                <label className="flex items-center gap-2 text-[11px] font-bold text-ink-muted">
                  Pitch
                  <input type="range" min="0.55" max="1.65" step="0.05" value={setting.pitch ?? character?.pitch ?? 1} onChange={(event) => setVoiceSettings((previous) => ({ ...previous, [speaker]: { ...previous[speaker], pitch: Number(event.target.value) } }))} className="min-w-0 flex-1 accent-orange-500" />
                  <span>{(setting.pitch ?? character?.pitch ?? 1).toFixed(2)}</span>
                </label>
              </div>
            );
          })}
        </div>
      </div>

      <div className="dp-fs-prop">
        <span className="dp-fs-prop-label">Playback and Export</span>
        <div className="space-y-2 text-sm font-semibold text-ink">
          <label className="flex items-center justify-between gap-3">Voice in exported video <input type="checkbox" checked={voiceInExport} onChange={(event) => setVoiceInExport(event.target.checked)} className="h-4 w-4 accent-orange-500" /></label>
          <label className="flex items-center justify-between gap-3">Voice preview <input type="checkbox" checked={voicePreview} onChange={(event) => setVoicePreview(event.target.checked)} className="h-4 w-4 accent-orange-500" /></label>
          <label className="flex items-center justify-between gap-3">Subtitles <input type="checkbox" checked={subtitles} onChange={(event) => setSubtitles(event.target.checked)} className="h-4 w-4 accent-orange-500" /></label>
          <label className="flex items-center justify-between gap-3">Background music <input type="checkbox" checked={music} onChange={(event) => setMusic(event.target.checked)} className="h-4 w-4 accent-orange-500" /></label>
        </div>
        <button type="button" onClick={() => generateVoices().catch((error) => setErrorMessage(error?.message || "Voices could not be generated in this browser."))} disabled={generatingVoices || exporting || !parsed.lines.length} className="mt-3 w-full rounded-xl border border-tangerine-dream-500/50 bg-tangerine-dream-500/10 px-4 py-2.5 text-sm font-extrabold text-tangerine-dream-600 hover:bg-tangerine-dream-500/20 disabled:cursor-not-allowed disabled:opacity-60 dark:text-tangerine-dream-400">
          {generatingVoices ? "Generating voices" : voicesReady ? "Voices ready" : "Generate Voices"}
        </button>
        {voiceStatus ? <p className="mt-2 text-[11px] font-semibold leading-relaxed text-ink-muted" role="status">{voiceStatus}</p> : null}
        <p className="mt-2 text-[11px] leading-relaxed text-ink-muted">
          Character voices video ke andar record hongi. English voice model pehli dafa about 93 MB download hoga, Urdu script ke liye Piper Urdu voice about 82 MB, phir browser cache se chalega. Script upload nahi hoti. Roman Urdu English voice mein parhi jayegi, asli Urdu voice ke liye dialogue Urdu script mein likhein. Hindi Devanagari Hinglish style voice mein parhi jayegi.
        </p>
      </div>

      <div className="mt-auto space-y-2">
        {exporting ? (
          <button type="button" onClick={() => { exportCancelRef.current = true; }} className="w-full rounded-xl border border-red-300 bg-red-50 px-4 py-2.5 text-sm font-extrabold text-red-700 dark:border-red-500/40 dark:bg-red-500/10 dark:text-red-300">
            Cancel export {exportProgress}%
          </button>
        ) : (
          <button type="button" onClick={exportVideo} disabled={!parsed.lines.length} className="dp-btn-action w-full justify-center disabled:cursor-not-allowed disabled:opacity-60">
            <Download className="h-4 w-4" aria-hidden="true" /> Export MP4 / WebM
          </button>
        )}
        {result ? (
          <button type="button" onClick={() => downloadBlob(result.blob, `docupulce-cartoon.${result.extension}`)} className="w-full rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-extrabold text-white hover:bg-emerald-700">
            Download {result.extension.toUpperCase()} ({(result.size / 1024 / 1024).toFixed(2)} MB)
          </button>
        ) : null}
      </div>
    </>
  );

  if (!open) {
    return (
      <div className="dp-workspace">
        <StatusToast message={errorMessage} tone="error" onDismiss={() => setErrorMessage("")} />
        <div className="mx-auto max-w-3xl rounded-[2rem] border border-line bg-card p-5 shadow-[0_24px_60px_-32px_rgba(15,23,42,0.55)] sm:p-8">
          <div className="mb-5 flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="mb-2 inline-flex items-center gap-1.5 rounded-full bg-tangerine-dream-500/12 px-3 py-1 text-xs font-extrabold uppercase tracking-wider text-tangerine-dream-600 dark:text-tangerine-dream-400">
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" /> Script to cartoon
              </p>
              <h2 className="text-2xl font-extrabold tracking-tight text-ink">Write dialogue. Pick characters. Export video.</h2>
              <p className="mt-2 max-w-2xl text-sm leading-relaxed text-ink-muted">
                Ali aur Hamna jaisi script likhein, 12 ready cartoon characters mein se choose karein ya auto assign karein, scene aur har speaker ki cartoon voice set karein, phir voice, subtitles aur music ke saath MP4 ya WebM download karein.
              </p>
            </div>
            <span className="inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-violet-600 text-white shadow-lg shadow-violet-600/40">
              <Clapperboard className="h-7 w-7" aria-hidden="true" />
            </span>
          </div>
          <div className="mb-5 grid grid-cols-6 gap-2 sm:grid-cols-12">
            {CARTOON_CHARACTERS.map((character) => (
              <div key={character.id} className="rounded-2xl bg-app p-1 text-center" title={character.name}>
                <CharacterPreview character={character} />
                <p className="truncate text-[10px] font-bold text-ink-muted">{character.name}</p>
              </div>
            ))}
          </div>
          <div className="rounded-2xl bg-midnight-violet-950 p-4 font-mono text-[13px] leading-relaxed text-white">
            <p><span className="text-orange-300">Ali:</span> Assalamualaikum Hamna!</p>
            <p><span className="text-pink-300">Hamna:</span> [happy] Wow, let us make a cartoon!</p>
            <p className="text-slate-300">[scene: school]</p>
          </div>
          <button type="button" onClick={() => setOpen(true)} className="dp-btn-action mt-5 w-full justify-center sm:w-auto">
            <Clapperboard className="h-4 w-4" aria-hidden="true" /> Open Cartoon Studio
          </button>
          <p className="mt-4 flex items-start gap-1.5 text-xs leading-relaxed text-ink-muted">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-safe" aria-hidden="true" />
            Honest baat: yeh generative AI video nahi hai. Yeh ready SVG characters, scenes, expressions aur actions se script ko animated cartoon mein badalta hai, sab aap ke browser mein, script upload nahi hoti. Voices free neural models se banti hain, pehli dafa model download hota hai phir cache se chalta hai.
          </p>
        </div>
      </div>
    );
  }

  return (
    <>
      <StatusToast message={errorMessage} tone="error" onDismiss={() => setErrorMessage("")} />
      <StatusToast message={successMessage} tone="success" onDismiss={() => setSuccessMessage("")} />
      <ToolFullscreenPanel
        title="Cartoon Animation Maker"
        subtitle={`${parsed.lines.length} dialogue lines, ${formatTime(totalDuration)} video`}
        onClose={() => { setPlaying(false); window.speechSynthesis?.cancel?.(); setOpen(false); }}
        sidebar={sidebar}
        tourSteps={[
          { selector: ".dp-fs-main", title: "Cartoon preview", text: "Yahan animated scene chalega. Play dabayein, characters dialogue ke saath expressions aur actions karenge." },
          { selector: ".dp-fs-props, [aria-label='Toggle options panel']", title: "Characters, scene and voices", text: "Side panel se har speaker ka character aur cartoon voice choose karein. Generate Voices dabayein, phir export mein wahi voices record hongi." },
          { selector: ".dp-fs-props .dp-btn-action", title: "Export video", text: "Pehle voices generate hongi, phir video realtime record hoga voice, subtitles aur music ke saath. Tab visible rakhein." },
        ]}
      >
        <div className="mx-auto flex min-h-full w-full max-w-5xl flex-col gap-4 p-3 sm:p-5">
          <div className={`mx-auto w-full overflow-hidden rounded-[1.5rem] bg-slate-950 shadow-2xl ${aspect === "portrait" ? "max-w-[420px]" : aspect === "square" ? "max-w-[620px]" : "max-w-4xl"}`}>
            <canvas ref={canvasRef} width={dimensions.width} height={dimensions.height} className="block h-auto w-full" aria-label="Cartoon animation preview" />
          </div>

          <div className="rounded-3xl border border-line bg-card p-4 shadow-sm">
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <button type="button" onClick={togglePlay} disabled={exporting} className="dp-btn-action !px-4 !py-2 disabled:opacity-60">
                {playing ? <Pause className="h-4 w-4" aria-hidden="true" /> : <Play className="h-4 w-4" aria-hidden="true" />}
                {playing ? "Pause" : "Play Preview"}
              </button>
              <button type="button" onClick={restart} disabled={exporting} className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-app px-3 py-2 text-sm font-bold text-ink hover:bg-card-hover disabled:opacity-60">
                <RotateCcw className="h-4 w-4" aria-hidden="true" /> Restart
              </button>
              <span className="ml-auto text-sm font-extrabold tabular-nums text-ink">{formatTime(time)} / {formatTime(totalDuration)}</span>
            </div>
            <input
              type="range"
              min="0"
              max={Math.max(0.1, totalDuration)}
              step="0.05"
              value={Math.min(time, totalDuration)}
              onChange={(event) => { setPlaying(false); window.speechSynthesis?.cancel?.(); spokenLineRef.current = -1; setTime(Number(event.target.value)); }}
              className="w-full accent-orange-500"
              aria-label="Cartoon timeline"
            />
            {currentLine ? (
              <p className="mt-2 truncate text-sm text-ink-muted"><strong className="text-ink">{currentLine.speaker}:</strong> {currentLine.text}</p>
            ) : null}
            {exporting ? (
              <p className="mt-3 inline-flex items-center gap-2 rounded-full bg-tangerine-dream-500/12 px-3 py-1.5 text-xs font-extrabold text-tangerine-dream-600 dark:text-tangerine-dream-400">
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> Recording cartoon in your browser, {exportProgress}%
              </p>
            ) : null}
            {result ? (
              <div className="mt-4 rounded-2xl border border-emerald-200 bg-emerald-50 p-3 dark:border-emerald-500/30 dark:bg-emerald-500/10">
                <p className="mb-2 text-sm font-extrabold text-emerald-800 dark:text-emerald-200">Export ready: {result.extension.toUpperCase()}{result.voiceIncluded ? " with voices" : ""}, {(result.size / 1024 / 1024).toFixed(2)} MB</p>
                <video src={result.url} controls className="max-h-64 w-full rounded-xl bg-black" />
              </div>
            ) : null}
          </div>

          <div className="rounded-3xl border border-line bg-card p-4 shadow-sm">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <label htmlFor="cartoon-script" className="text-sm font-extrabold text-ink">Your Script</label>
              <div className="flex flex-wrap gap-2">
                <select defaultValue="sample" onChange={(event) => { setScript(SCRIPT_TEMPLATES[event.target.value]); restart(); }} className="rounded-full border border-line bg-card-hover px-3 py-1.5 text-xs font-bold text-ink" aria-label="Choose script template">
                  <option value="sample">Ali and Hamna sample</option>
                  <option value="moral">Moral story</option>
                  <option value="comedy">Comedy scene</option>
                  <option value="classroom">Classroom lesson</option>
                </select>
                <label className="cursor-pointer rounded-full bg-card-hover px-3 py-1.5 text-xs font-bold text-ink hover:bg-tangerine-dream-500/12">
                  Import .txt
                  <input type="file" accept=".txt,text/plain" className="sr-only" onChange={async (event) => { const file = event.target.files?.[0]; if (file) { setScript(await file.text()); restart(); } event.target.value = ""; }} />
                </label>
                <button type="button" onClick={() => downloadBlob(new Blob([script], { type: "text/plain" }), "cartoon-script.txt")} className="rounded-full bg-card-hover px-3 py-1.5 text-xs font-bold text-ink hover:bg-tangerine-dream-500/12">Save script</button>
                <button type="button" onClick={() => { setScript("Ali: Hello!\nHamna: Hello Ali!"); restart(); }} className="rounded-full bg-card-hover px-3 py-1.5 text-xs font-bold text-ink hover:bg-tangerine-dream-500/12">Start blank</button>
              </div>
            </div>
            <textarea
              id="cartoon-script"
              value={script}
              onChange={(event) => { setScript(event.target.value); setResult(null); }}
              rows={9}
              spellCheck={false}
              className="w-full resize-y rounded-2xl border border-line bg-app p-3 font-mono text-[13px] leading-relaxed text-ink outline-none focus:border-tangerine-dream-500"
              aria-describedby="cartoon-script-help"
            />
            <p id="cartoon-script-help" className="mt-2 text-xs leading-relaxed text-ink-muted">
              Har line is tarah likhein: <strong>Ali: dialogue</strong>. Actions ke liye [wave], [happy], [jump], [dance], [point], [think], [laugh], [sad], [surprised] ya [shrug] dialogue se pehle likhein. Scene badalne ke liye alag line mein [scene: park], [scene: school], [scene: beach] waghera likhein.
            </p>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {timedParsed.lines.map((line) => (
                <button key={line.id} type="button" onClick={() => { setPlaying(false); setTime(line.start + titleSeconds + 0.01); spokenLineRef.current = -1; }} className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${currentLine?.id === line.id ? "bg-tangerine-dream-500 text-white" : "bg-card-hover text-ink-muted hover:text-ink"}`}>
                  {line.id + 1}. {line.speaker} · {line.action}
                </button>
              ))}
            </div>
          </div>
        </div>
      </ToolFullscreenPanel>
    </>
  );
}
