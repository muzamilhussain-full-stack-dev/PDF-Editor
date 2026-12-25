export const CARTOON_CHARACTERS = [
  { id: "ali", name: "Ali", skin: "#c68642", hair: "#241611", hairStyle: "short", shirt: "#f97316", pants: "#1e3a8a", accessory: "none", pitch: 0.9 },
  { id: "hamna", name: "Hamna", skin: "#e0ac69", hair: "#3b1d12", hairStyle: "long", shirt: "#ec4899", pants: "#7c3aed", accessory: "bow", pitch: 1.25 },
  { id: "zara", name: "Zara", skin: "#f1c27d", hair: "#111827", hairStyle: "bob", shirt: "#06b6d4", pants: "#0f766e", accessory: "glasses", pitch: 1.18 },
  { id: "omar", name: "Omar", skin: "#8d5524", hair: "#0f172a", hairStyle: "curly", shirt: "#22c55e", pants: "#334155", accessory: "cap", pitch: 0.82 },
  { id: "mira", name: "Mira", skin: "#ffdbac", hair: "#92400e", hairStyle: "bun", shirt: "#eab308", pants: "#be123c", accessory: "earrings", pitch: 1.32 },
  { id: "bilal", name: "Bilal", skin: "#a0662c", hair: "#1f2937", hairStyle: "fade", shirt: "#3b82f6", pants: "#111827", accessory: "headphones", pitch: 0.96 },
  { id: "sana", name: "Sana", skin: "#d99a5c", hair: "#581c87", hairStyle: "long", shirt: "#a855f7", pants: "#312e81", accessory: "star", pitch: 1.22 },
  { id: "yusuf", name: "Yusuf", skin: "#6b4423", hair: "#030712", hairStyle: "short", shirt: "#ef4444", pants: "#14532d", accessory: "glasses", pitch: 0.78 },
  { id: "aisha", name: "Aisha", skin: "#e8b07d", hair: "#451a03", hairStyle: "hijab", shirt: "#14b8a6", pants: "#155e75", accessory: "none", pitch: 1.16 },
  { id: "danish", name: "Danish", skin: "#f1c27d", hair: "#78350f", hairStyle: "spiky", shirt: "#0ea5e9", pants: "#7c2d12", accessory: "cap", pitch: 1.02 },
  { id: "noor", name: "Noor", skin: "#c68642", hair: "#7f1d1d", hairStyle: "bob", shirt: "#f43f5e", pants: "#4c1d95", accessory: "bow", pitch: 1.38 },
  { id: "robot", name: "Robo", skin: "#cbd5e1", hair: "#64748b", hairStyle: "robot", shirt: "#475569", pants: "#1e293b", accessory: "antenna", pitch: 0.72 },
];

export const CARTOON_SCENES = [
  { id: "park", name: "Park" },
  { id: "home", name: "Home" },
  { id: "school", name: "School" },
  { id: "city", name: "City" },
  { id: "beach", name: "Beach" },
  { id: "office", name: "Office" },
  { id: "space", name: "Space" },
  { id: "night", name: "Night" },
];

export const CARTOON_ACTIONS = [
  "talk", "wave", "jump", "dance", "point", "think", "laugh", "sad", "surprised", "shrug",
];

const FEMALE_NAMES = new Set(["hamna", "zara", "mira", "sana", "aisha", "noor", "fatima", "maryam", "ayesha", "hira", "iqra", "amna", "laiba", "mahnoor", "rabia", "saima", "nadia", "sadia", "asma", "bushra"]);
const MALE_NAMES = new Set(["ali", "omar", "bilal", "yusuf", "danish", "ahmed", "usman", "hassan", "hussain", "hamza", "talha", "abdullah", "muhammad", "imran", "kamran", "adnan", "shahid", "rashid", "tariq", "waseem"]);

function cleanName(value) {
  return value.replace(/\s+/g, " ").trim().replace(/^[-*]\s*/, "");
}

export function autoCharacterForSpeaker(speaker, speakerIndex = 0) {
  const key = speaker.toLowerCase();
  const exact = CARTOON_CHARACTERS.find((character) => character.name.toLowerCase() === key);
  if (exact) return exact.id;
  const female = CARTOON_CHARACTERS.filter((character) => ["hamna", "zara", "mira", "sana", "aisha", "noor"].includes(character.id));
  const male = CARTOON_CHARACTERS.filter((character) => ["ali", "omar", "bilal", "yusuf", "danish"].includes(character.id));
  if (FEMALE_NAMES.has(key)) return female[speakerIndex % female.length].id;
  if (MALE_NAMES.has(key)) return male[speakerIndex % male.length].id;
  return CARTOON_CHARACTERS[speakerIndex % CARTOON_CHARACTERS.length].id;
}

function inferMood(text, directions) {
  const all = `${directions} ${text}`.toLowerCase();
  if (/\b(sad|cry|upset|sorry|afraid|scared|worried)\b/.test(all)) return "sad";
  if (/\b(wow|surprise|surprised|really|what|oh no)\b/.test(all) || text.includes("?!")) return "surprised";
  if (/\b(think|thinking|idea|hmm|maybe)\b/.test(all)) return "think";
  if (/\b(happy|great|yes|love|funny|haha|amazing|wonderful)\b/.test(all) || text.includes("!")) return "happy";
  return "talk";
}

function inferAction(text, directions) {
  const all = `${directions} ${text}`.toLowerCase();
  for (const action of CARTOON_ACTIONS.slice(1)) {
    if (new RegExp(`\\b${action}\\b`).test(all)) return action;
  }
  if (/\b(hello|hi|bye|goodbye|assalam)\b/.test(all)) return "wave";
  if (/\b(dance|music|party)\b/.test(all)) return "dance";
  if (/\b(look|there|this|that)\b/.test(all)) return "point";
  if (/\b(haha|funny|laugh)\b/.test(all)) return "laugh";
  if (/\b(sad|cry|upset|sorry)\b/.test(all)) return "sad";
  if (/\b(wow|surprise|really|what)\b/.test(all)) return "surprised";
  if (/\b(think|idea|hmm|maybe)\b/.test(all)) return "think";
  return "talk";
}

export function parseCartoonScript(script, defaultScene = "park") {
  const lines = [];
  const speakers = [];
  let scene = defaultScene;
  let pendingDirection = "";
  for (const rawLine of String(script || "").split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    const sceneMatch = line.match(/^\[\s*scene\s*:\s*([a-z ]+)\s*\]$/i);
    if (sceneMatch) {
      const found = CARTOON_SCENES.find((item) => item.id === sceneMatch[1].trim().toLowerCase() || item.name.toLowerCase() === sceneMatch[1].trim().toLowerCase());
      if (found) scene = found.id;
      continue;
    }
    const directionOnly = line.match(/^\[([^\]]+)\]$/);
    if (directionOnly) {
      pendingDirection = directionOnly[1].trim();
      continue;
    }
    const match = line.match(/^([^:\[\]]{1,32})\s*:\s*(.+)$/);
    let speaker = "Narrator";
    let text = line;
    if (match) {
      speaker = cleanName(match[1]);
      text = match[2].trim();
    }
    let direction = pendingDirection;
    pendingDirection = "";
    const inline = text.match(/^\[([^\]]+)\]\s*(.*)$/);
    if (inline) {
      direction = `${direction} ${inline[1]}`.trim();
      text = inline[2].trim();
    }
    const lineScene = direction.match(/scene\s*:\s*([a-z]+)/i);
    if (lineScene && CARTOON_SCENES.some((item) => item.id === lineScene[1].toLowerCase())) {
      scene = lineScene[1].toLowerCase();
    }
    if (!text) continue;
    if (!speakers.includes(speaker)) speakers.push(speaker);
    const words = text.split(/\s+/).filter(Boolean).length;
    lines.push({
      id: lines.length,
      speaker,
      text,
      direction,
      scene,
      mood: inferMood(text, direction),
      action: inferAction(text, direction),
      duration: Math.min(6.5, Math.max(1.9, 0.85 + words / 2.35)),
    });
  }
  let start = 0;
  for (const line of lines) {
    line.start = start;
    start += line.duration;
    line.end = start;
  }
  return { lines, speakers, totalDuration: start };
}

function roundedRect(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function circle(ctx, x, y, r, fill) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
}

function drawBackground(ctx, w, h, scene, time, customBackground = null) {
  if (customBackground?.width && customBackground?.height) {
    const scale = Math.max(w / customBackground.width, h / customBackground.height);
    const dw = customBackground.width * scale;
    const dh = customBackground.height * scale;
    ctx.drawImage(customBackground, (w - dw) / 2, (h - dh) / 2, dw, dh);
    ctx.fillStyle = "rgba(15,23,42,0.10)";
    ctx.fillRect(0, 0, w, h);
    return;
  }
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  const palettes = {
    park: ["#7dd3fc", "#dcfce7"], home: ["#fde68a", "#fff7ed"], school: ["#bae6fd", "#fef3c7"],
    city: ["#93c5fd", "#e0e7ff"], beach: ["#38bdf8", "#fef9c3"], office: ["#dbeafe", "#f8fafc"],
    space: ["#020617", "#312e81"], night: ["#111827", "#334155"],
  };
  const [top, bottom] = palettes[scene] || palettes.park;
  sky.addColorStop(0, top);
  sky.addColorStop(1, bottom);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  if (scene === "space" || scene === "night") {
    for (let i = 0; i < 90; i += 1) {
      const x = ((i * 173) % 997) / 997 * w;
      const y = ((i * 97) % 613) / 613 * h * 0.72;
      circle(ctx, x, y, 1.5 + (i % 3), `rgba(255,255,255,${0.45 + 0.35 * Math.sin(time * 2 + i)})`);
    }
    circle(ctx, w * 0.84, h * 0.16, Math.min(w, h) * 0.055, "#fde68a");
    circle(ctx, w * 0.815, h * 0.145, Math.min(w, h) * 0.05, top);
  } else {
    circle(ctx, w * 0.88, h * 0.14, Math.min(w, h) * 0.055, "#facc15");
    ctx.fillStyle = "rgba(255,255,255,0.9)";
    for (const [cx, cy, s] of [[0.16, 0.15, 1], [0.58, 0.1, 0.75]]) {
      const drift = Math.sin(time * 0.25 + cx * 10) * w * 0.008;
      for (const [dx, dy, r] of [[0, 0, 34], [34, 5, 26], [-34, 7, 24]]) {
        circle(ctx, w * cx + drift + dx * s * w / 900, h * cy + dy * s, r * s * Math.min(w, h) / 650, "rgba(255,255,255,0.92)");
      }
    }
  }

  const groundY = h * 0.78;
  if (scene === "home" || scene === "school" || scene === "office") {
    ctx.fillStyle = scene === "home" ? "#fed7aa" : scene === "school" ? "#fde68a" : "#e2e8f0";
    ctx.fillRect(0, h * 0.18, w, groundY - h * 0.18);
    ctx.fillStyle = "#b45309";
    ctx.fillRect(0, groundY, w, h - groundY);
    ctx.strokeStyle = "rgba(120,53,15,0.35)";
    ctx.lineWidth = 3;
    for (let x = -h; x < w; x += w / 9) {
      ctx.beginPath(); ctx.moveTo(x, h); ctx.lineTo(x + h * 0.25, groundY); ctx.stroke();
    }
    ctx.fillStyle = "#ffffff";
    roundedRect(ctx, w * 0.06, h * 0.25, w * 0.2, h * 0.28, 14); ctx.fill();
    ctx.fillStyle = "#7dd3fc";
    roundedRect(ctx, w * 0.075, h * 0.27, w * 0.17, h * 0.24, 10); ctx.fill();
    ctx.fillStyle = scene === "school" ? "#166534" : "#9a3412";
    roundedRect(ctx, w * 0.72, h * 0.24, w * 0.21, h * 0.3, 12); ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.9)";
    ctx.font = `700 ${Math.max(18, h * 0.035)}px Arial`;
    ctx.textAlign = "center";
    ctx.fillText(scene === "school" ? "ABC 123" : scene === "office" ? "TEAM" : "HOME", w * 0.825, h * 0.4);
  } else if (scene === "city") {
    const colors = ["#64748b", "#475569", "#7c3aed", "#0f766e", "#b45309", "#334155"];
    for (let i = 0; i < 7; i += 1) {
      const bw = w / 6.2;
      const bh = h * (0.34 + ((i * 37) % 25) / 100);
      ctx.fillStyle = colors[i % colors.length];
      ctx.fillRect(i * bw - 8, groundY - bh, bw - 12, bh);
      ctx.fillStyle = "#fef08a";
      for (let r = 0; r < 5; r += 1) for (let c = 0; c < 3; c += 1) {
        if ((i + r + c) % 3) ctx.fillRect(i * bw + 12 + c * bw * 0.24, groundY - bh + 22 + r * bh / 6, bw * 0.13, bh * 0.08);
      }
    }
    ctx.fillStyle = "#475569"; ctx.fillRect(0, groundY, w, h - groundY);
    ctx.fillStyle = "#f8fafc";
    for (let x = 0; x < w; x += w / 8) ctx.fillRect(x, h * 0.89, w / 16, 7);
  } else if (scene === "beach") {
    ctx.fillStyle = "#0ea5e9"; ctx.fillRect(0, h * 0.48, w, h * 0.3);
    ctx.strokeStyle = "rgba(255,255,255,0.75)"; ctx.lineWidth = 5;
    for (let i = 0; i < 4; i += 1) {
      ctx.beginPath();
      for (let x = 0; x <= w; x += 18) ctx.lineTo(x, h * (0.55 + i * 0.055) + Math.sin(x / 55 + time * 2 + i) * 5);
      ctx.stroke();
    }
    ctx.fillStyle = "#fde68a"; ctx.fillRect(0, groundY, w, h - groundY);
  } else if (scene === "space") {
    circle(ctx, w * 0.16, h * 0.68, Math.min(w, h) * 0.13, "#7c3aed");
    circle(ctx, w * 0.12, h * 0.64, Math.min(w, h) * 0.035, "#a78bfa");
    ctx.strokeStyle = "#f59e0b"; ctx.lineWidth = Math.min(w, h) * 0.018;
    ctx.beginPath(); ctx.ellipse(w * 0.16, h * 0.69, Math.min(w, h) * 0.2, Math.min(w, h) * 0.045, -0.25, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = "#334155"; ctx.fillRect(0, groundY, w, h - groundY);
    ctx.fillStyle = "#475569";
    for (let i = 0; i < 8; i += 1) { ctx.beginPath(); ctx.ellipse((i + 0.5) * w / 8, groundY + h * 0.09 + (i % 2) * 18, w * 0.045, h * 0.018, 0, 0, Math.PI * 2); ctx.fill(); }
  } else {
    ctx.fillStyle = scene === "night" ? "#14532d" : "#22c55e";
    ctx.fillRect(0, groundY, w, h - groundY);
    ctx.fillStyle = scene === "night" ? "#166534" : "#4ade80";
    ctx.beginPath(); ctx.ellipse(w * 0.5, groundY + 8, w * 0.62, h * 0.11, 0, 0, Math.PI * 2); ctx.fill();
    for (const tx of [0.08, 0.9]) {
      ctx.fillStyle = "#92400e"; ctx.fillRect(w * tx - 10, h * 0.48, 20, groundY - h * 0.48);
      circle(ctx, w * tx, h * 0.42, Math.min(w, h) * 0.11, scene === "night" ? "#166534" : "#16a34a");
      circle(ctx, w * tx - Math.min(w, h) * 0.07, h * 0.48, Math.min(w, h) * 0.075, scene === "night" ? "#14532d" : "#22c55e");
      circle(ctx, w * tx + Math.min(w, h) * 0.07, h * 0.48, Math.min(w, h) * 0.075, scene === "night" ? "#15803d" : "#15803d");
    }
    for (let i = 0; i < 28; i += 1) {
      circle(ctx, ((i * 211) % 1000) / 1000 * w, groundY + 18 + ((i * 53) % 90), 3.5, ["#f472b6", "#facc15", "#ffffff", "#fb923c"][i % 4]);
    }
  }
}

function mouthShapeFor(line, time) {
  if (!line) return "closed";
  const progress = Math.min(0.999, Math.max(0, (time - line.start) / Math.max(0.1, line.duration)));
  const index = Math.floor(progress * line.text.length);
  const nearby = line.text.slice(Math.max(0, index - 1), index + 2).toLowerCase();
  if (/[mbp]/.test(nearby)) return "closed";
  if (/[ouw]/.test(nearby)) return "round";
  if (/[ei]/.test(nearby)) return "wide";
  if (/[a]/.test(nearby)) return "open";
  return Math.sin(time * 13) > 0 ? "open" : "wide";
}

function drawCharacter(ctx, character, x, groundY, height, options) {
  const { active, mood, action, time, flip = 1, shirtColor, mouthShape = "open" } = options;
  const bounce = action === "jump" && active ? Math.abs(Math.sin(time * 7)) * height * 0.09
    : action === "dance" && active ? Math.abs(Math.sin(time * 8)) * height * 0.035
    : Math.sin(time * 2.2 + x) * height * 0.008;
  const sway = action === "dance" && active ? Math.sin(time * 8) * height * 0.025 : 0;
  const cx = x + sway;
  const feet = groundY - bounce;
  const headR = height * 0.145;
  const headY = feet - height + headR;
  const shoulderY = headY + headR * 1.25;
  const hipY = feet - height * 0.34;
  const bodyW = height * 0.34;

  ctx.save();
  ctx.translate(cx, 0);
  ctx.scale(flip, 1);
  ctx.translate(-cx, 0);
  ctx.fillStyle = "rgba(15,23,42,0.2)";
  ctx.beginPath(); ctx.ellipse(cx, groundY + 8, bodyW * 0.62, height * 0.025, 0, 0, Math.PI * 2); ctx.fill();

  ctx.strokeStyle = character.pants;
  ctx.lineCap = "round";
  ctx.lineWidth = height * 0.075;
  const step = action === "dance" && active ? Math.sin(time * 8) * height * 0.055 : 0;
  ctx.beginPath(); ctx.moveTo(cx - bodyW * 0.18, hipY); ctx.lineTo(cx - bodyW * 0.24 + step, feet - height * 0.035); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(cx + bodyW * 0.18, hipY); ctx.lineTo(cx + bodyW * 0.24 - step, feet - height * 0.035); ctx.stroke();
  ctx.fillStyle = "#111827";
  ctx.beginPath(); ctx.ellipse(cx - bodyW * 0.24 + step, feet - 4, height * 0.055, height * 0.022, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(cx + bodyW * 0.24 - step, feet - 4, height * 0.055, height * 0.022, 0, 0, Math.PI * 2); ctx.fill();

  const shirtGradient = ctx.createLinearGradient(cx, shoulderY, cx, hipY);
  shirtGradient.addColorStop(0, shirtColor || character.shirt);
  shirtGradient.addColorStop(1, character.pants);
  ctx.fillStyle = shirtGradient;
  roundedRect(ctx, cx - bodyW / 2, shoulderY, bodyW, hipY - shoulderY + height * 0.05, height * 0.07);
  ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.88)";
  circle(ctx, cx, shoulderY + height * 0.16, height * 0.045, "rgba(255,255,255,0.88)");

  const wave = action === "wave" && active ? Math.sin(time * 10) * 0.55 : 0;
  const talkMove = active ? Math.sin(time * 6) * height * 0.025 : 0;
  let leftHand = [cx - bodyW * 0.72, hipY - height * 0.02 + talkMove];
  let rightHand = [cx + bodyW * 0.72, hipY - height * 0.02 - talkMove];
  if (action === "wave" && active) rightHand = [cx + bodyW * 0.78, shoulderY - height * 0.2 + wave * height * 0.06];
  if (action === "point" && active) rightHand = [cx + bodyW * 1.05, shoulderY + height * 0.08];
  if (action === "think" && active) rightHand = [cx + headR * 0.55, headY + headR * 0.82];
  if (action === "shrug" && active) { leftHand = [cx - bodyW * 0.9, shoulderY + height * 0.05]; rightHand = [cx + bodyW * 0.9, shoulderY + height * 0.05]; }
  if (action === "dance" && active) { leftHand = [cx - bodyW * 0.85, shoulderY - height * 0.12 + Math.sin(time * 8) * 18]; rightHand = [cx + bodyW * 0.85, shoulderY - height * 0.12 - Math.sin(time * 8) * 18]; }
  if (action === "laugh" && active) { leftHand = [cx - bodyW * 0.35, hipY]; rightHand = [cx + bodyW * 0.35, hipY]; }
  ctx.strokeStyle = shirtColor || character.shirt;
  ctx.lineWidth = height * 0.065;
  ctx.beginPath(); ctx.moveTo(cx - bodyW * 0.42, shoulderY + height * 0.06); ctx.lineTo(leftHand[0], leftHand[1]); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(cx + bodyW * 0.42, shoulderY + height * 0.06); ctx.lineTo(rightHand[0], rightHand[1]); ctx.stroke();
  circle(ctx, leftHand[0], leftHand[1], height * 0.038, character.skin);
  circle(ctx, rightHand[0], rightHand[1], height * 0.038, character.skin);

  if (character.hairStyle === "long" || character.hairStyle === "hijab") {
    ctx.fillStyle = character.hairStyle === "hijab" ? character.shirt : character.hair;
    roundedRect(ctx, cx - headR * 1.12, headY - headR * 1.05, headR * 2.24, headR * 2.9, headR * 0.9);
    ctx.fill();
  }
  circle(ctx, cx, headY, headR, character.skin);
  if (character.hairStyle === "robot") {
    ctx.fillStyle = "#e2e8f0";
    roundedRect(ctx, cx - headR, headY - headR, headR * 2, headR * 2, headR * 0.35); ctx.fill();
    ctx.strokeStyle = "#64748b"; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(cx, headY - headR); ctx.lineTo(cx, headY - headR * 1.45); ctx.stroke();
    circle(ctx, cx, headY - headR * 1.52, headR * 0.16, "#f97316");
  } else if (character.hairStyle !== "hijab") {
    ctx.fillStyle = character.hair;
    ctx.beginPath();
    ctx.arc(cx, headY - headR * 0.18, headR * 1.02, Math.PI, Math.PI * 2);
    ctx.quadraticCurveTo(cx + headR * 0.45, headY - headR * 0.72, cx, headY - headR * 0.48);
    ctx.quadraticCurveTo(cx - headR * 0.55, headY - headR * 0.78, cx - headR * 1.02, headY - headR * 0.18);
    ctx.fill();
    if (character.hairStyle === "bun") circle(ctx, cx, headY - headR * 1.12, headR * 0.42, character.hair);
    if (character.hairStyle === "curly") for (let i = -2; i <= 2; i += 1) circle(ctx, cx + i * headR * 0.38, headY - headR * (0.82 - Math.abs(i) * 0.08), headR * 0.34, character.hair);
    if (character.hairStyle === "spiky") for (let i = -2; i <= 2; i += 1) {
      ctx.beginPath(); ctx.moveTo(cx + i * headR * 0.36 - 12, headY - headR * 0.78); ctx.lineTo(cx + i * headR * 0.36, headY - headR * 1.35); ctx.lineTo(cx + i * headR * 0.36 + 12, headY - headR * 0.78); ctx.fill();
    }
    if (character.hairStyle === "bob") {
      roundedRect(ctx, cx - headR * 1.08, headY - headR * 0.75, headR * 0.38, headR * 1.55, headR * 0.18); ctx.fill();
      roundedRect(ctx, cx + headR * 0.7, headY - headR * 0.75, headR * 0.38, headR * 1.55, headR * 0.18); ctx.fill();
    }
  }

  const blink = Math.sin(time * 1.7 + x * 0.01) > 0.985;
  const eyeY = headY - headR * 0.05;
  ctx.fillStyle = "#111827";
  if (blink || mood === "happy" || action === "laugh") {
    ctx.strokeStyle = "#111827"; ctx.lineWidth = Math.max(3, height * 0.008);
    for (const dx of [-0.38, 0.38]) { ctx.beginPath(); ctx.arc(cx + dx * headR, eyeY, headR * 0.16, Math.PI * 1.08, Math.PI * 1.92); ctx.stroke(); }
  } else {
    const look = active ? Math.sin(time * 2) * headR * 0.04 : 0;
    circle(ctx, cx - headR * 0.38 + look, eyeY, headR * (mood === "surprised" ? 0.13 : 0.09), "#111827");
    circle(ctx, cx + headR * 0.38 + look, eyeY, headR * (mood === "surprised" ? 0.13 : 0.09), "#111827");
  }
  ctx.strokeStyle = "#111827"; ctx.lineWidth = Math.max(3, height * 0.009); ctx.lineCap = "round";
  const browY = eyeY - headR * 0.34;
  ctx.beginPath(); ctx.moveTo(cx - headR * 0.55, browY + (mood === "sad" ? headR * 0.12 : 0)); ctx.lineTo(cx - headR * 0.2, browY - (mood === "sad" ? headR * 0.08 : 0)); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(cx + headR * 0.2, browY - (mood === "sad" ? headR * 0.08 : 0)); ctx.lineTo(cx + headR * 0.55, browY + (mood === "sad" ? headR * 0.12 : 0)); ctx.stroke();
  circle(ctx, cx - headR * 0.62, headY + headR * 0.34, headR * 0.16, "rgba(244,114,182,0.45)");
  circle(ctx, cx + headR * 0.62, headY + headR * 0.34, headR * 0.16, "rgba(244,114,182,0.45)");

  const mouthY = headY + headR * 0.43;
  const talking = active && Math.sin(time * 13) > -0.25;
  ctx.fillStyle = "#7f1d1d";
  ctx.strokeStyle = "#7f1d1d";
  if (mood === "sad" || action === "sad") {
    ctx.beginPath(); ctx.arc(cx, mouthY + headR * 0.28, headR * 0.28, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke();
  } else if (mood === "surprised" || action === "surprised") {
    ctx.beginPath(); ctx.ellipse(cx, mouthY, headR * 0.16, headR * 0.23, 0, 0, Math.PI * 2); ctx.fill();
  } else if (active && mouthShape === "closed") {
    ctx.beginPath(); ctx.moveTo(cx - headR * 0.24, mouthY); ctx.quadraticCurveTo(cx, mouthY + headR * 0.08, cx + headR * 0.24, mouthY); ctx.stroke();
  } else if (active && mouthShape === "round") {
    ctx.beginPath(); ctx.ellipse(cx, mouthY, headR * 0.15, headR * 0.2, 0, 0, Math.PI * 2); ctx.fill();
  } else if (active && mouthShape === "wide") {
    ctx.beginPath(); ctx.ellipse(cx, mouthY, headR * 0.34, headR * 0.12, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#ffffff"; ctx.fillRect(cx - headR * 0.28, mouthY - headR * 0.09, headR * 0.56, headR * 0.09);
  } else if (talking || action === "laugh") {
    ctx.beginPath(); ctx.ellipse(cx, mouthY, headR * 0.27, headR * (action === "laugh" ? 0.24 : 0.15 + Math.abs(Math.sin(time * 13)) * 0.12), 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#ffffff"; ctx.fillRect(cx - headR * 0.2, mouthY - headR * 0.13, headR * 0.4, headR * 0.1);
  } else {
    ctx.beginPath(); ctx.arc(cx, mouthY - headR * 0.08, headR * 0.3, Math.PI * 0.12, Math.PI * 0.88); ctx.stroke();
  }

  if (character.accessory === "glasses") {
    ctx.strokeStyle = "#111827"; ctx.lineWidth = Math.max(3, height * 0.008);
    for (const dx of [-0.38, 0.38]) { ctx.beginPath(); ctx.arc(cx + dx * headR, eyeY, headR * 0.27, 0, Math.PI * 2); ctx.stroke(); }
    ctx.beginPath(); ctx.moveTo(cx - headR * 0.11, eyeY); ctx.lineTo(cx + headR * 0.11, eyeY); ctx.stroke();
  }
  if (character.accessory === "cap") {
    ctx.fillStyle = "#dc2626";
    ctx.beginPath(); ctx.arc(cx, headY - headR * 0.48, headR * 1.02, Math.PI, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(cx + headR * 0.75, headY - headR * 0.48, headR * 0.72, headR * 0.16, 0, 0, Math.PI * 2); ctx.fill();
  }
  if (character.accessory === "bow") {
    ctx.fillStyle = "#facc15";
    for (const side of [-1, 1]) { ctx.beginPath(); ctx.ellipse(cx + headR * 0.62 + side * headR * 0.24, headY - headR * 0.88, headR * 0.28, headR * 0.16, side * 0.55, 0, Math.PI * 2); ctx.fill(); }
    circle(ctx, cx + headR * 0.62, headY - headR * 0.88, headR * 0.13, "#f97316");
  }
  if (character.accessory === "headphones") {
    ctx.strokeStyle = "#111827"; ctx.lineWidth = height * 0.025;
    ctx.beginPath(); ctx.arc(cx, headY - headR * 0.05, headR * 1.08, Math.PI, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = "#f97316";
    roundedRect(ctx, cx - headR * 1.18, headY - headR * 0.25, headR * 0.3, headR * 0.62, 8); ctx.fill();
    roundedRect(ctx, cx + headR * 0.88, headY - headR * 0.25, headR * 0.3, headR * 0.62, 8); ctx.fill();
  }
  ctx.restore();
}

function wrapText(ctx, text, maxWidth) {
  const words = String(text).split(/\s+/);
  const lines = [];
  let current = "";
  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (ctx.measureText(next).width > maxWidth && current) {
      lines.push(current);
      current = word;
    } else current = next;
  }
  if (current) lines.push(current);
  return lines.slice(0, 3);
}

export function drawCartoonFrame(canvas, state) {
  const ctx = canvas.getContext("2d");
  const w = canvas.width;
  const h = canvas.height;
  const { parsed, assignments, colorOverrides = {}, time, scene, subtitles = true, title = "", customBackground = null } = state;
  const titleDuration = title ? 1.2 : 0;
  const dialogueTime = Math.max(0, time - titleDuration);
  const current = parsed.lines.find((line) => dialogueTime >= line.start && dialogueTime < line.end) || parsed.lines[parsed.lines.length - 1];
  const activeScene = current?.scene || scene;
  drawBackground(ctx, w, h, activeScene, time, customBackground);

  if (title && time < titleDuration) {
    ctx.fillStyle = "rgba(15,23,42,0.72)";
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#ffffff";
    ctx.textAlign = "center";
    ctx.font = `900 ${Math.min(w, h) * 0.075}px Arial`;
    const titleLines = wrapText(ctx, title, w * 0.82);
    titleLines.forEach((line, index) => ctx.fillText(line, w / 2, h * 0.44 + index * Math.min(w, h) * 0.09));
    ctx.font = `700 ${Math.min(w, h) * 0.032}px Arial`;
    ctx.fillStyle = "#fdba74";
    ctx.fillText("Made with DocuPulce", w / 2, h * 0.44 + titleLines.length * Math.min(w, h) * 0.09 + 18);
    return current;
  }

  const speakers = parsed.speakers.slice(0, 4);
  const positions = speakers.length === 1 ? [0.5] : speakers.length === 2 ? [0.31, 0.69] : speakers.length === 3 ? [0.22, 0.5, 0.78] : [0.16, 0.39, 0.61, 0.84];
  const portrait = h > w;
  const characterHeight = Math.min(h * (portrait ? 0.42 : 0.58), w * (speakers.length > 2 ? 0.34 : 0.42));
  const groundY = h * (portrait ? 0.68 : 0.76);
  speakers.forEach((speaker, index) => {
    const character = CARTOON_CHARACTERS.find((item) => item.id === assignments[speaker]) || CARTOON_CHARACTERS[index % CARTOON_CHARACTERS.length];
    const active = current?.speaker === speaker;
    drawCharacter(ctx, character, w * positions[index], groundY, characterHeight * (active ? 1.04 : 0.96), {
      active,
      mood: active ? current.mood : "talk",
      action: active ? current.action : "talk",
      time: time + index * 0.7,
      flip: index > speakers.length / 2 ? -1 : 1,
      shirtColor: colorOverrides[speaker],
      mouthShape: active ? mouthShapeFor(current, dialogueTime) : "closed",
    });
    ctx.font = `800 ${Math.max(15, Math.min(w, h) * 0.026)}px Arial`;
    ctx.textAlign = "center";
    const labelW = ctx.measureText(speaker).width + 24;
    ctx.fillStyle = active ? "#f97316" : "rgba(15,23,42,0.72)";
    roundedRect(ctx, w * positions[index] - labelW / 2, groundY + 12, labelW, Math.max(28, Math.min(w, h) * 0.045), 999);
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.fillText(speaker, w * positions[index], groundY + 12 + Math.max(28, Math.min(w, h) * 0.045) * 0.68);
  });

  if (current && subtitles) {
    const fontSize = Math.max(24, Math.min(w, h) * (portrait ? 0.042 : 0.047));
    ctx.font = `800 ${fontSize}px Arial`;
    const lines = wrapText(ctx, current.text, w * 0.82);
    const boxH = lines.length * fontSize * 1.28 + fontSize * 1.35;
    const boxY = h - boxH - Math.max(18, h * 0.025);
    ctx.fillStyle = "rgba(15,23,42,0.82)";
    roundedRect(ctx, w * 0.06, boxY, w * 0.88, boxH, 22);
    ctx.fill();
    ctx.fillStyle = "#fdba74";
    ctx.font = `900 ${fontSize * 0.72}px Arial`;
    ctx.textAlign = "left";
    ctx.fillText(current.speaker.toUpperCase(), w * 0.09, boxY + fontSize * 0.82);
    ctx.fillStyle = "#ffffff";
    ctx.font = `800 ${fontSize}px Arial`;
    lines.forEach((line, index) => ctx.fillText(line, w * 0.09, boxY + fontSize * (1.72 + index * 1.28)));
  }
  const previous = parsed.lines[current?.id - 1];
  if (current && previous && previous.scene !== current.scene && dialogueTime - current.start < 0.35) {
    ctx.fillStyle = `rgba(255,255,255,${0.75 * (1 - (dialogueTime - current.start) / 0.35)})`;
    ctx.fillRect(0, 0, w, h);
  }
  if (parsed.totalDuration + titleDuration > 0) {
    ctx.fillStyle = "rgba(15,23,42,0.35)";
    ctx.fillRect(0, 0, w, Math.max(5, h * 0.008));
    ctx.fillStyle = "#f97316";
    ctx.fillRect(0, 0, w * Math.min(1, time / (parsed.totalDuration + titleDuration)), Math.max(5, h * 0.008));
  }
  return current;
}
