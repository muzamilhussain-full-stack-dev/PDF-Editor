// QR Code generation in the browser, no library, no upload.
// Byte mode, error correction level M, versions 1-10 (up to about
// 213 bytes of text, plenty for links, Wi-Fi, contact and payment
// text). Implements the standard QR specification: Reed-Solomon
// error correction over GF(256), block interleaving, mask selection
// by penalty score, format and version information.

const ECC_PER_BLOCK_M = [-1, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26];
const NUM_BLOCKS_M = [-1, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5];
const MAX_VERSION = 10;

function numRawDataModules(ver) {
  let result = (16 * ver + 128) * ver + 64;
  if (ver >= 2) {
    const numAlign = Math.floor(ver / 7) + 2;
    result -= (25 * numAlign - 10) * numAlign - 55;
    if (ver >= 7) result -= 36;
  }
  return result;
}

function numDataCodewords(ver) {
  return (
    Math.floor(numRawDataModules(ver) / 8) -
    ECC_PER_BLOCK_M[ver] * NUM_BLOCKS_M[ver]
  );
}

function alignmentPositions(ver) {
  if (ver === 1) return [];
  const num = Math.floor(ver / 7) + 2;
  const step =
    ver === 32
      ? 26
      : Math.ceil((ver * 4 + 4) / (num * 2 - 2)) * 2;
  const result = [6];
  for (let pos = ver * 4 + 10, i = 0; i < num - 1; i += 1, pos -= step) {
    result.splice(1, 0, pos);
  }
  return result;
}

// Reed-Solomon over GF(256) with primitive 0x11D.
function reedSolomonDivisor(degree) {
  const result = new Array(degree).fill(0);
  result[degree - 1] = 1;
  let root = 1;
  for (let i = 0; i < degree; i += 1) {
    for (let j = 0; j < result.length; j += 1) {
      result[j] = gfMultiply(result[j], root);
      if (j + 1 < result.length) result[j] ^= result[j + 1];
    }
    root = gfMultiply(root, 0x02);
  }
  return result;
}

function reedSolomonRemainder(data, divisor) {
  const result = new Array(divisor.length).fill(0);
  for (const b of data) {
    const factor = b ^ result.shift();
    result.push(0);
    for (let i = 0; i < divisor.length; i += 1) {
      result[i] ^= gfMultiply(divisor[i], factor);
    }
  }
  return result;
}

function gfMultiply(x, y) {
  let z = 0;
  for (let i = 7; i >= 0; i -= 1) {
    z = (z << 1) ^ ((z >>> 7) * 0x11d);
    if (((y >>> i) & 1) !== 0) z ^= x;
  }
  return z & 0xff;
}

function encodeDataCodewords(bytes, ver) {
  const capacityBits = numDataCodewords(ver) * 8;
  const bits = [];
  const push = (value, length) => {
    for (let i = length - 1; i >= 0; i -= 1) bits.push((value >>> i) & 1);
  };
  push(0b0100, 4); // byte mode
  push(bytes.length, ver <= 9 ? 8 : 16);
  for (const b of bytes) push(b, 8);
  // Terminator and padding to byte boundary.
  push(0, Math.min(4, capacityBits - bits.length));
  // Pad to a byte boundary. When the terminator already lands on a
  // boundary, some decoders still expect a zero pad byte before the
  // EC/11 pad codewords, so add one when capacity allows.
  push(0, (8 - (bits.length % 8)) % 8 || (bits.length < capacityBits ? 8 : 0));
  for (let pad = 0xec; bits.length < capacityBits; pad ^= 0xec ^ 0x11) {
    push(pad, 8);
  }
  const codewords = [];
  for (let i = 0; i < bits.length; i += 8) {
    let byte = 0;
    for (let j = 0; j < 8; j += 1) byte = (byte << 1) | bits[i + j];
    codewords.push(byte);
  }
  return codewords;
}

function addEccAndInterleave(data, ver) {
  const numBlocks = NUM_BLOCKS_M[ver];
  const eccLen = ECC_PER_BLOCK_M[ver];
  const rawCodewords = Math.floor(numRawDataModules(ver) / 8);
  const numShortBlocks = numBlocks - (rawCodewords % numBlocks);
  const shortBlockLen = Math.floor(rawCodewords / numBlocks);
  const divisor = reedSolomonDivisor(eccLen);
  const blocks = [];
  let k = 0;
  for (let i = 0; i < numBlocks; i += 1) {
    const datLen = shortBlockLen - eccLen + (i >= numShortBlocks ? 1 : 0);
    const block = data.slice(k, k + datLen);
    k += datLen;
    const ecc = reedSolomonRemainder(block, divisor);
    if (i < numShortBlocks) block.push(0); // padding marker, skipped below
    blocks.push(block.concat(ecc));
  }
  const result = [];
  for (let i = 0; i < blocks[0].length; i += 1) {
    for (let j = 0; j < blocks.length; j += 1) {
      if (i !== shortBlockLen - eccLen || j >= numShortBlocks) {
        result.push(blocks[j][i]);
      }
    }
  }
  return result;
}

class QrMatrix {
  constructor(ver) {
    this.ver = ver;
    this.size = ver * 4 + 17;
    this.modules = Array.from({ length: this.size }, () =>
      new Array(this.size).fill(false)
    );
    this.isFunction = Array.from({ length: this.size }, () =>
      new Array(this.size).fill(false)
    );
    this.drawFunctionPatterns();
  }

  setFunction(x, y, isDark) {
    if (0 <= x && x < this.size && 0 <= y && y < this.size) {
      this.modules[y][x] = isDark;
      this.isFunction[y][x] = true;
    }
  }

  drawFunctionPatterns() {
    const { size } = this;
    // Timing patterns.
    for (let i = 0; i < size; i += 1) {
      this.setFunction(6, i, i % 2 === 0);
      this.setFunction(i, 6, i % 2 === 0);
    }
    // Finder patterns with separators.
    this.drawFinder(3, 3);
    this.drawFinder(size - 4, 3);
    this.drawFinder(3, size - 4);
    // Alignment patterns.
    const align = alignmentPositions(this.ver);
    for (let i = 0; i < align.length; i += 1) {
      for (let j = 0; j < align.length; j += 1) {
        if (
          !(
            (i === 0 && j === 0) ||
            (i === 0 && j === align.length - 1) ||
            (i === align.length - 1 && j === 0)
          )
        ) {
          this.drawAlignment(align[j], align[i]);
        }
      }
    }
    // Reserve format bits, draw version info.
    this.drawFormatBits(0);
    this.drawVersion();
  }

  drawFinder(x, y) {
    for (let dy = -4; dy <= 4; dy += 1) {
      for (let dx = -4; dx <= 4; dx += 1) {
        const dist = Math.max(Math.abs(dx), Math.abs(dy));
        this.setFunction(x + dx, y + dy, dist !== 2 && dist !== 4);
      }
    }
  }

  drawAlignment(x, y) {
    for (let dy = -2; dy <= 2; dy += 1) {
      for (let dx = -2; dx <= 2; dx += 1) {
        this.setFunction(x + dx, y + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
      }
    }
  }

  drawFormatBits(mask) {
    const data = (0b00 << 3) | mask; // error correction level M = 00
    let rem = data;
    for (let i = 0; i < 10; i += 1) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
    const bits = ((data << 10) | rem) ^ 0x5412;
    const get = (i) => ((bits >>> i) & 1) !== 0;
    for (let i = 0; i <= 5; i += 1) this.setFunction(8, i, get(i));
    this.setFunction(8, 7, get(6));
    this.setFunction(8, 8, get(7));
    this.setFunction(7, 8, get(8));
    for (let i = 9; i < 15; i += 1) this.setFunction(14 - i, 8, get(i));
    for (let i = 0; i < 8; i += 1) {
      this.setFunction(this.size - 1 - i, 8, get(i));
    }
    for (let i = 8; i < 15; i += 1) {
      this.setFunction(8, this.size - 15 + i, get(i));
    }
    this.setFunction(8, this.size - 8, true); // dark module
  }

  drawVersion() {
    if (this.ver < 7) return;
    let rem = this.ver;
    for (let i = 0; i < 12; i += 1) rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25);
    const bits = (this.ver << 12) | rem;
    for (let i = 0; i < 18; i += 1) {
      const bit = ((bits >>> i) & 1) !== 0;
      this.setFunction(this.size - 11 + (i % 3), Math.floor(i / 3), bit);
      this.setFunction(Math.floor(i / 3), this.size - 11 + (i % 3), bit);
    }
  }

  drawCodewords(data) {
    const { size } = this;
    let i = 0; // bit index
    for (let right = size - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (let vert = 0; vert < size; vert += 1) {
        for (let j = 0; j < 2; j += 1) {
          const x = right - j;
          const upward = ((right + 1) & 2) === 0;
          const y = upward ? size - 1 - vert : vert;
          if (!this.isFunction[y][x] && i < data.length * 8) {
            this.modules[y][x] =
              ((data[Math.floor(i / 8)] >>> (7 - (i % 8))) & 1) !== 0;
            i += 1;
          }
        }
      }
    }
  }

  applyMask(mask) {
    const { size } = this;
    for (let y = 0; y < size; y += 1) {
      for (let x = 0; x < size; x += 1) {
        if (this.isFunction[y][x]) continue;
        let invert = false;
        switch (mask) {
          case 0: invert = (x + y) % 2 === 0; break;
          case 1: invert = y % 2 === 0; break;
          case 2: invert = x % 3 === 0; break;
          case 3: invert = (x + y) % 3 === 0; break;
          case 4: invert = (Math.floor(y / 2) + Math.floor(x / 3)) % 2 === 0; break;
          case 5: invert = ((x * y) % 2) + ((x * y) % 3) === 0; break;
          case 6: invert = (((x * y) % 2) + ((x * y) % 3)) % 2 === 0; break;
          case 7: invert = (((x + y) % 2) + ((x * y) % 3)) % 2 === 0; break;
          default: break;
        }
        if (invert) this.modules[y][x] = !this.modules[y][x];
      }
    }
  }

  penaltyScore() {
    const { size, modules } = this;
    let result = 0;
    const runHistory = new Array(7).fill(0);
    const addRun = (runLength) => {
      if (runHistory[0] === 0) runLength += size; // pad with light border
      runHistory.pop();
      runHistory.unshift(runLength);
    };
    const countFinderPatterns = () => {
      const n = runHistory[1];
      const core =
        n > 0 &&
        runHistory[2] === n &&
        runHistory[3] === n * 3 &&
        runHistory[4] === n &&
        runHistory[5] === n;
      return (
        (core && runHistory[0] >= n * 4 && runHistory[6] >= n ? 1 : 0) +
        (core && runHistory[6] >= n * 4 && runHistory[0] >= n ? 1 : 0)
      );
    };
    const terminateAndCount = (runColor, runLength) => {
      if (runColor) {
        addRun(runLength);
        runLength = 0;
      }
      runLength += size; // pad with light border
      addRun(runLength);
      return countFinderPatterns();
    };
    // Adjacent modules in row/column with same colour, plus finder-like patterns.
    for (let y = 0; y < size; y += 1) {
      let runColor = false;
      let runLen = 0;
      runHistory.fill(0);
      for (let x = 0; x < size; x += 1) {
        if (modules[y][x] === runColor) {
          runLen += 1;
          if (runLen === 5) result += 3;
          else if (runLen > 5) result += 1;
        } else {
          addRun(runLen);
          if (!runColor) result += countFinderPatterns() * 40;
          runColor = modules[y][x];
          runLen = 1;
        }
      }
      result += terminateAndCount(runColor, runLen) * 40;
    }
    for (let x = 0; x < size; x += 1) {
      let runColor = false;
      let runLen = 0;
      runHistory.fill(0);
      for (let y = 0; y < size; y += 1) {
        if (modules[y][x] === runColor) {
          runLen += 1;
          if (runLen === 5) result += 3;
          else if (runLen > 5) result += 1;
        } else {
          addRun(runLen);
          if (!runColor) result += countFinderPatterns() * 40;
          runColor = modules[y][x];
          runLen = 1;
        }
      }
      result += terminateAndCount(runColor, runLen) * 40;
    }
    // 2x2 blocks of same colour.
    for (let y = 0; y < size - 1; y += 1) {
      for (let x = 0; x < size - 1; x += 1) {
        const c = modules[y][x];
        if (c === modules[y][x + 1] && c === modules[y + 1][x] && c === modules[y + 1][x + 1]) {
          result += 3;
        }
      }
    }
    // Balance of dark and light modules.
    let dark = 0;
    for (const row of modules) for (const cell of row) if (cell) dark += 1;
    const total = size * size;
    const k = Math.ceil(Math.abs(dark * 20 - total * 10) / total) - 1;
    result += k * 10;
    return result;
  }
}

/**
 * Encode text as a QR code. Returns { version, size, modules }
 * where modules[y][x] is true for a dark module. Throws when the
 * text is longer than version 10-M byte capacity (213 bytes).
 */
export function encodeQr(text) {
  const bytes = Array.from(new TextEncoder().encode(text));
  let version = 0;
  for (let ver = 1; ver <= MAX_VERSION; ver += 1) {
    const capacityBits = numDataCodewords(ver) * 8;
    const headerBits = 4 + (ver <= 9 ? 8 : 16);
    if (headerBits + bytes.length * 8 <= capacityBits) {
      version = ver;
      break;
    }
  }
  if (!version) {
    throw new Error(
      "That text is too long for one QR code. Keep it under about 210 characters, or shorten the link first."
    );
  }
  const data = encodeDataCodewords(bytes, version);
  const allCodewords = addEccAndInterleave(data, version);

  let best = null;
  let bestPenalty = Infinity;
  for (let mask = 0; mask < 8; mask += 1) {
    const qr = new QrMatrix(version);
    qr.drawCodewords(allCodewords);
    qr.applyMask(mask);
    qr.drawFormatBits(mask);
    const penalty = qr.penaltyScore();
    if (penalty < bestPenalty) {
      bestPenalty = penalty;
      best = qr;
    }
  }
  return { version, size: best.size, modules: best.modules };
}

// ---- Styled rendering -------------------------------------------------
// Module designs and finder-eye styles. Every shape keeps close to the
// full module area so scanners still read the code easily; the three
// finder eyes are drawn as one piece each, like styled QR generators do.

export const QR_DESIGNS = [
  { id: "square", label: "Classic" },
  { id: "rounded", label: "Rounded" },
  { id: "dots", label: "Dots" },
  { id: "heart", label: "Heart" },
  { id: "diamond", label: "Diamond" },
  { id: "fluid", label: "Fluid" },
];

export const QR_EYE_STYLES = [
  { id: "square", label: "Square" },
  { id: "rounded", label: "Rounded" },
  { id: "circle", label: "Circle" },
  { id: "leaf", label: "Leaf" },
];

const n = (v) => Math.round(v * 1000) / 1000;

function isFinderModule(qr, x, y) {
  const s = qr.size;
  return (
    (x < 7 && y < 7) || (x >= s - 7 && y < 7) || (x < 7 && y >= s - 7)
  );
}

function modulePath(qr, x, y, design, ox, oy) {
  const cx = ox + x + 0.5;
  const cy = oy + y + 0.5;
  switch (design) {
    case "dots": {
      const r = 0.47;
      return `M${n(cx - r)},${n(cy)}a${r},${r} 0 1,0 ${2 * r},0a${r},${r} 0 1,0 ${-2 * r},0z`;
    }
    case "heart": {
      // Heart filling the module, point down.
      const w = 0.55;
      const top = cy - 0.48;
      return (
        `M${n(cx)},${n(cy + 0.54)}` +
        `C${n(cx - w)},${n(cy + 0.14)} ${n(cx - w)},${n(top + 0.08)} ${n(cx - 0.28)},${n(top)}` +
        `C${n(cx - 0.1)},${n(top - 0.04)} ${n(cx)},${n(top + 0.1)} ${n(cx)},${n(top + 0.2)}` +
        `C${n(cx)},${n(top + 0.1)} ${n(cx + 0.1)},${n(top - 0.04)} ${n(cx + 0.26)},${n(top)}` +
        `C${n(cx + w)},${n(top + 0.08)} ${n(cx + w)},${n(cy + 0.12)} ${n(cx)},${n(cy + 0.54)}z`
      );
    }
    case "diamond": {
      const r = 0.57;
      return `M${n(cx)},${n(cy - r)}L${n(cx + r)},${n(cy)}L${n(cx)},${n(cy + r)}L${n(cx - r)},${n(cy)}z`;
    }
    case "rounded": {
      const i = 0.05;
      const r = 0.3;
      const x0 = ox + x + i;
      const y0 = oy + y + i;
      const w = 1 - 2 * i;
      return (
        `M${n(x0 + r)},${n(y0)}h${n(w - 2 * r)}a${r},${r} 0 0,1 ${r},${r}` +
        `v${n(w - 2 * r)}a${r},${r} 0 0,1 ${-r},${r}h${n(-(w - 2 * r))}` +
        `a${r},${r} 0 0,1 ${-r},${-r}v${n(-(w - 2 * r))}a${r},${r} 0 0,1 ${r},${-r}z`
      );
    }
    case "fluid": {
      // Connected blob: a corner is rounded only when both neighbours
      // touching that corner are light, so runs of modules flow together.
      const dark = (dx, dy) => {
        const nx = x + dx;
        const ny = y + dy;
        return (
          nx >= 0 && ny >= 0 && nx < qr.size && ny < qr.size &&
          qr.modules[ny][nx] && !isFinderModule(qr, nx, ny)
        );
      };
      const r = 0.5;
      const tl = !dark(-1, 0) && !dark(0, -1) ? r : 0;
      const tr = !dark(1, 0) && !dark(0, -1) ? r : 0;
      const br = !dark(1, 0) && !dark(0, 1) ? r : 0;
      const bl = !dark(-1, 0) && !dark(0, 1) ? r : 0;
      const x0 = ox + x;
      const y0 = oy + y;
      return (
        `M${n(x0 + tl)},${n(y0)}h${n(1 - tl - tr)}` +
        (tr ? `a${tr},${tr} 0 0,1 ${tr},${tr}` : "") +
        `v${n(1 - tr - br)}` +
        (br ? `a${br},${br} 0 0,1 ${-br},${br}` : "") +
        `h${n(-(1 - br - bl))}` +
        (bl ? `a${bl},${bl} 0 0,1 ${-bl},${-bl}` : "") +
        `v${n(-(1 - bl - tl))}` +
        (tl ? `a${tl},${tl} 0 0,1 ${tl},${-tl}` : "") +
        "z"
      );
    }
    default:
      return `M${ox + x},${oy + y}h1v1h-1z`;
  }
}

// One finder eye: outer ring, light gap, centre, in the chosen style.
// (ex, ey) is the top-left of the 7x7 finder area, margin included.
function eyeShapes(ex, ey, style, foreground, background) {
  const cx = ex + 3.5;
  const cy = ey + 3.5;
  if (style === "circle") {
    return (
      `<circle cx="${cx}" cy="${cy}" r="3.5" fill="${foreground}"/>` +
      `<circle cx="${cx}" cy="${cy}" r="2.5" fill="${background}"/>` +
      `<circle cx="${cx}" cy="${cy}" r="1.55" fill="${foreground}"/>`
    );
  }
  if (style === "leaf") {
    // Two opposite corners sharp, two fully rounded (leaf / petal eye).
    const leaf = (x, y, w) => {
      const r = n(w * 0.34);
      return (
        `M${x},${y}h${n(w - r)}a${r},${r} 0 0,1 ${r},${r}` +
        `v${n(w - r)}h${n(-(w - r))}a${r},${r} 0 0,1 ${-r},${-r}z`
      );
    };
    return (
      `<path d="${leaf(ex, ey, 7)}" fill="${foreground}"/>` +
      `<path d="${leaf(ex + 1, ey + 1, 5)}" fill="${background}"/>` +
      `<path d="${leaf(ex + 2, ey + 2, 3)}" fill="${foreground}"/>`
    );
  }
  const r = style === "rounded" ? [2.1, 1.5, 0.95] : [0, 0, 0];
  return (
    `<rect x="${ex}" y="${ey}" width="7" height="7" rx="${r[0]}" fill="${foreground}"/>` +
    `<rect x="${ex + 1}" y="${ey + 1}" width="5" height="5" rx="${r[1]}" fill="${background}"/>` +
    `<rect x="${ex + 2}" y="${ey + 2}" width="3" height="3" rx="${r[2]}" fill="${foreground}"/>`
  );
}

export function qrToSvg(
  qr,
  {
    foreground = "#111111",
    background = "#ffffff",
    margin = 4,
    design = "square",
    eyeStyle = "square",
    center = null,
  } = {}
) {
  const total = qr.size + margin * 2;
  let path = "";
  for (let y = 0; y < qr.size; y += 1) {
    for (let x = 0; x < qr.size; x += 1) {
      if (qr.modules[y][x] && !isFinderModule(qr, x, y)) {
        path += modulePath(qr, x, y, design, margin, margin);
      }
    }
  }
  const s = qr.size;
  const eyes =
    eyeShapes(margin, margin, eyeStyle, foreground, background) +
    eyeShapes(margin + s - 7, margin, eyeStyle, foreground, background) +
    eyeShapes(margin, margin + s - 7, eyeStyle, foreground, background);
  const crisp = design === "square" && eyeStyle === "square" && !center;
  let centerMarkup = "";
  if (center && (center.emoji || center.image)) {
    // White rounded badge in the middle, emoji or logo on top. Kept to
    // about a fifth of the code width so scanners still read it easily.
    const badge = total * (center.size || 0.2);
    const bx = (total - badge) / 2;
    const by = (total - badge) / 2;
    centerMarkup =
      `<rect x="${n(bx)}" y="${n(by)}" width="${n(badge)}" height="${n(badge)}" ` +
      `rx="${n(badge * 0.24)}" fill="${background}"/>`;
    if (center.image) {
      const pad = badge * 0.1;
      centerMarkup +=
        `<image href="${center.image}" x="${n(bx + pad)}" y="${n(by + pad)}" ` +
        `width="${n(badge - pad * 2)}" height="${n(badge - pad * 2)}" ` +
        `preserveAspectRatio="xMidYMid meet"/>`;
    } else {
      centerMarkup +=
        `<text x="${n(total / 2)}" y="${n(total / 2)}" font-size="${n(badge * 0.66)}" ` +
        `text-anchor="middle" dominant-baseline="central">${center.emoji}</text>`;
    }
  }
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}"` +
    `${crisp ? ' shape-rendering="crispEdges"' : ""}>` +
    `<rect width="${total}" height="${total}" fill="${background}"/>` +
    `<path d="${path}" fill="${foreground}"/>${eyes}${centerMarkup}</svg>`
  );
}

export async function qrToPngBlob(
  qr,
  {
    foreground = "#111111",
    background = "#ffffff",
    margin = 4,
    scale = 20,
    design = "square",
    eyeStyle = "square",
    center = null,
  } = {}
) {
  // Rasterise the exact SVG so the PNG matches the preview design.
  const total = (qr.size + margin * 2) * scale;
  const svg = qrToSvg(qr, { foreground, background, margin, design, eyeStyle, center });
  const url = URL.createObjectURL(
    new Blob([svg], { type: "image/svg+xml;charset=utf-8" })
  );
  try {
    const img = new Image();
    await new Promise((resolve, reject) => {
      img.onload = resolve;
      img.onerror = () => reject(new Error("Could not create the PNG."));
      img.src = url;
    });
    const canvas = document.createElement("canvas");
    canvas.width = total;
    canvas.height = total;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, total, total);
    ctx.drawImage(img, 0, 0, total, total);
    return await new Promise((resolve, reject) =>
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error("Could not create the PNG."))),
        "image/png"
      )
    );
  } finally {
    URL.revokeObjectURL(url);
  }
}
