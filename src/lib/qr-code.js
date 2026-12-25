// QR Code generation in the browser, no library, no upload.
// Byte mode, error correction level M by default and H when a centre
// emoji or logo covers the middle (H recovers about 30% of the code,
// so a much bigger centre badge still scans), versions 1-10 (up to
// about 213 bytes of text at M, 119 at H, plenty for links, Wi-Fi,
// contact and payment text). Implements the standard QR
// specification: Reed-Solomon error correction over GF(256), block
// interleaving, mask selection by penalty score, format and version
// information.

const ECC_TABLES = {
  M: {
    formatBits: 0b00,
    perBlock: [-1, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26],
    numBlocks: [-1, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5],
  },
  H: {
    formatBits: 0b10,
    perBlock: [-1, 17, 28, 22, 16, 22, 28, 26, 26, 24, 28],
    numBlocks: [-1, 1, 1, 2, 4, 4, 4, 5, 6, 8, 8],
  },
};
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

function numDataCodewords(ver, ecc = "M") {
  const table = ECC_TABLES[ecc] || ECC_TABLES.M;
  return (
    Math.floor(numRawDataModules(ver) / 8) -
    table.perBlock[ver] * table.numBlocks[ver]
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

function encodeDataCodewords(bytes, ver, ecc = "M") {
  const capacityBits = numDataCodewords(ver, ecc) * 8;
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

function addEccAndInterleave(data, ver, ecc = "M") {
  const table = ECC_TABLES[ecc] || ECC_TABLES.M;
  const numBlocks = table.numBlocks[ver];
  const eccLen = table.perBlock[ver];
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
  constructor(ver, ecc = "M") {
    this.ver = ver;
    this.ecc = ecc;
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
    const levelBits = (ECC_TABLES[this.ecc] || ECC_TABLES.M).formatBits;
    const data = (levelBits << 3) | mask;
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
 * where modules[y][x] is true for a dark module. Options: ecc "M"
 * (default) or "H" for a big centre logo. Throws when the text is
 * longer than version 10 byte capacity (213 bytes at M, 119 at H).
 */
export function encodeQr(text, { ecc = "M" } = {}) {
  const level = ECC_TABLES[ecc] ? ecc : "M";
  const bytes = Array.from(new TextEncoder().encode(text));
  let version = 0;
  for (let ver = 1; ver <= MAX_VERSION; ver += 1) {
    const capacityBits = numDataCodewords(ver, level) * 8;
    const headerBits = 4 + (ver <= 9 ? 8 : 16);
    if (headerBits + bytes.length * 8 <= capacityBits) {
      version = ver;
      break;
    }
  }
  if (!version) {
    throw new Error(
      level === "H"
        ? "That text is too long for a QR code with a big centre logo. Shorten it to about 115 characters, or remove the centre logo."
        : "That text is too long for one QR code. Keep it under about 210 characters, or shorten the link first."
    );
  }
  const data = encodeDataCodewords(bytes, version, level);
  const allCodewords = addEccAndInterleave(data, version, level);

  let best = null;
  let bestPenalty = Infinity;
  for (let mask = 0; mask < 8; mask += 1) {
    const qr = new QrMatrix(version, level);
    qr.drawCodewords(allCodewords);
    qr.applyMask(mask);
    qr.drawFormatBits(mask);
    const penalty = qr.penaltyScore();
    if (penalty < bestPenalty) {
      bestPenalty = penalty;
      best = qr;
    }
  }
  return { version, size: best.size, modules: best.modules, ecc: level };
}

// ---- Styled rendering -------------------------------------------------
// Module designs and finder-eye styles. Every shape keeps close to the
// full module area so scanners still read the code easily; the three
// finder eyes are drawn as one piece each, like styled QR generators do.

// Two combinable choices: the whole QR shape, and the pixel (module)
// style inside it. A heart shaped QR can have heart pixels, dots,
// diamonds and so on, in any colour, with a centre emoji or logo.
export const QR_SHAPE_DESIGNS = [
  { id: "none", label: "Square" },
  { id: "heart", label: "Heart" },
  { id: "circle", label: "Circle" },
  { id: "star", label: "Star" },
  { id: "flower", label: "Flower" },
  { id: "shield", label: "Shield" },
  { id: "leaf", label: "Leaf" },
];

export const QR_MODULE_STYLES = [
  { id: "square", label: "Classic" },
  { id: "rounded", label: "Rounded" },
  { id: "dots", label: "Dots" },
  { id: "heart", label: "Heart" },
  { id: "diamond", label: "Diamond" },
  { id: "fluid", label: "Fluid" },
];

// Backwards compatible combined list.
export const QR_DESIGNS = [...QR_MODULE_STYLES, ...QR_SHAPE_DESIGNS.slice(1)];

const n = (v) => Math.round(v * 1000) / 1000;

// Whole-shape designs: the QR code itself is the silhouette. The real,
// scannable QR core sits inside the shape on its normal square grid
// (scanners need the finder patterns where they expect them, warping
// or clipping the grid into the silhouette would not scan), and the
// rest of the silhouette, heart lobes and tip, star points, leaf top,
// is filled edge to edge with decorative modules on the exact same
// grid pitch and colours, so there is no frame and no empty gap: the
// whole heart, circle, star, flower, shield or leaf is made of QR
// modules. The inside of the silhouette is filled with a soft tint of
// the QR colour instead of plain background, so the one-module quiet
// ring scanners need around the core blends into the shape instead of
// showing as a white band, and the decorative modules meet the core
// seamlessly. Changing the QR colour retints the whole shape.
// `module` is where the core module square sits in the 100x100 canvas
// (x, y, width), sized so the shape stays obvious around it.
const QR_SHAPES = {
  heart: { module: [26, 19, 48] },
  circle: { module: [20, 20, 60] },
  star: { module: [29, 29, 42] },
  flower: { module: [27, 27, 46] },
  shield: { module: [25, 17, 50] },
  leaf: { module: [27, 24, 46] },
};

// Soft tint of the QR colour over the background, for the inside of a
// whole-shape QR. Light enough to keep strong module contrast.
function tintColor(foreground, background, amount = 0.16) {
  const parse = (hex) => {
    const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(String(hex).trim());
    if (!m) return null;
    let h = m[1];
    if (h.length === 3) h = h.split("").map((c) => c + c).join("");
    return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
  };
  const fg = parse(foreground);
  const bg = parse(background);
  if (!fg || !bg) return background;
  const mix = bg.map((v, i) => Math.round(v + (fg[i] - v) * amount));
  return `#${mix.map((v) => v.toString(16).padStart(2, "0")).join("")}`;
}

function cubicPoints(p0, p1, p2, p3, steps = 28) {
  const points = [];
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    const u = 1 - t;
    points.push([
      u ** 3 * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t ** 3 * p3[0],
      u ** 3 * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t ** 3 * p3[1],
    ]);
  }
  return points;
}

function shapePolygon(design) {
  switch (design) {
    case "heart":
      return [
        ...cubicPoints([50, 92], [22, 70], [5, 52], [5, 31]),
        ...cubicPoints([5, 31], [5, 14], [18, 4], [31, 4]),
        ...cubicPoints([31, 4], [41, 4], [48, 10], [50, 18]),
        ...cubicPoints([50, 18], [52, 10], [59, 4], [69, 4]),
        ...cubicPoints([69, 4], [82, 4], [95, 14], [95, 31]),
        ...cubicPoints([95, 31], [95, 52], [78, 70], [50, 92]),
      ];
    case "circle":
      return Array.from({ length: 128 }, (_, i) => {
        const a = (i * 2 * Math.PI) / 128;
        return [50 + 47 * Math.cos(a), 50 + 47 * Math.sin(a)];
      });
    case "star":
      return Array.from({ length: 10 }, (_, i) => {
        const r = i % 2 === 0 ? 48 : 27;
        const a = (Math.PI / 5) * i - Math.PI / 2;
        return [50 + r * Math.cos(a), 50 + r * Math.sin(a)];
      });
    case "flower":
      return Array.from({ length: 160 }, (_, i) => {
        const a = (2 * Math.PI * i) / 160;
        const r = 41 + 6 * Math.cos(8 * a);
        return [50 + r * Math.cos(a), 50 + r * Math.sin(a)];
      });
    case "shield":
      return [
        [50, 3],
        [89, 13],
        [89, 47],
        ...cubicPoints([89, 47], [89, 72], [72, 89], [50, 97]),
        ...cubicPoints([50, 97], [28, 89], [11, 72], [11, 47]),
        [11, 13],
      ];
    case "leaf":
      return [
        ...cubicPoints([50, 2], [79, 21], [91, 48], [83, 72]),
        ...cubicPoints([83, 72], [75, 91], [60, 98], [50, 98]),
        ...cubicPoints([50, 98], [40, 98], [25, 91], [17, 72]),
        ...cubicPoints([17, 72], [9, 48], [21, 21], [50, 2]),
      ];
    default:
      return [];
  }
}

function pointInPolygon(polygon, x, y) {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i, i += 1) {
    const [xi, yi] = polygon[i];
    const [xj, yj] = polygon[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) {
      inside = !inside;
    }
  }
  return inside;
}

// Decorative fill modules: deterministic QR-like texture, same density
// as a real code, so the silhouette reads as one QR code throughout.
function decorDark(gx, gy) {
  let h = Math.imul(gx, 374761393) + Math.imul(gy, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) % 100 < 44;
}

let shapeClipCounter = 0;

export const QR_EYE_STYLES = [
  { id: "square", label: "Square" },
  { id: "rounded", label: "Rounded" },
  { id: "circle", label: "Circle" },
  { id: "leaf", label: "Leaf" },
];


function isFinderModule(qr, x, y) {
  const s = qr.size;
  return (
    (x < 7 && y < 7) || (x >= s - 7 && y < 7) || (x < 7 && y >= s - 7)
  );
}

// One dark module as a path. (x, y) is its top-left corner, `unit`
// its size, `darkAt(dx, dy)` tells the fluid style about neighbours.
function cellPath(x, y, unit, style, darkAt) {
  const cx = x + unit / 2;
  const cy = y + unit / 2;
  switch (style) {
    case "dots": {
      const r = unit * 0.47;
      return `M${n(cx - r)},${n(cy)}a${n(r)},${n(r)} 0 1,0 ${n(2 * r)},0a${n(r)},${n(r)} 0 1,0 ${n(-2 * r)},0z`;
    }
    case "heart": {
      // A small heart filling the module, point down.
      const u = unit;
      return (
        `M${n(cx)},${n(cy + 0.44 * u)}` +
        `C${n(cx - 0.56 * u)},${n(cy + 0.06 * u)} ${n(cx - 0.5 * u)},${n(cy - 0.44 * u)} ${n(cx - 0.25 * u)},${n(cy - 0.44 * u)}` +
        `C${n(cx - 0.1 * u)},${n(cy - 0.44 * u)} ${n(cx)},${n(cy - 0.33 * u)} ${n(cx)},${n(cy - 0.22 * u)}` +
        `C${n(cx)},${n(cy - 0.33 * u)} ${n(cx + 0.1 * u)},${n(cy - 0.44 * u)} ${n(cx + 0.25 * u)},${n(cy - 0.44 * u)}` +
        `C${n(cx + 0.5 * u)},${n(cy - 0.44 * u)} ${n(cx + 0.56 * u)},${n(cy + 0.06 * u)} ${n(cx)},${n(cy + 0.44 * u)}z`
      );
    }
    case "diamond": {
      const r = unit * 0.57;
      return `M${n(cx)},${n(cy - r)}L${n(cx + r)},${n(cy)}L${n(cx)},${n(cy + r)}L${n(cx - r)},${n(cy)}z`;
    }
    case "rounded": {
      const i = unit * 0.05;
      const r = unit * 0.3;
      const x0 = x + i;
      const y0 = y + i;
      const w = unit - 2 * i;
      return (
        `M${n(x0 + r)},${n(y0)}h${n(w - 2 * r)}a${n(r)},${n(r)} 0 0,1 ${n(r)},${n(r)}` +
        `v${n(w - 2 * r)}a${n(r)},${n(r)} 0 0,1 ${n(-r)},${n(r)}h${n(-(w - 2 * r))}` +
        `a${n(r)},${n(r)} 0 0,1 ${n(-r)},${n(-r)}v${n(-(w - 2 * r))}a${n(r)},${n(r)} 0 0,1 ${n(r)},${n(-r)}z`
      );
    }
    case "fluid": {
      // Connected blob: a corner is rounded only when both neighbours
      // touching that corner are light, so runs of modules flow together.
      const r = unit * 0.5;
      const tl = !darkAt(-1, 0) && !darkAt(0, -1) ? r : 0;
      const tr = !darkAt(1, 0) && !darkAt(0, -1) ? r : 0;
      const br = !darkAt(1, 0) && !darkAt(0, 1) ? r : 0;
      const bl = !darkAt(-1, 0) && !darkAt(0, 1) ? r : 0;
      return (
        `M${n(x + tl)},${n(y)}h${n(unit - tl - tr)}` +
        (tr ? `a${n(tr)},${n(tr)} 0 0,1 ${n(tr)},${n(tr)}` : "") +
        `v${n(unit - tr - br)}` +
        (br ? `a${n(br)},${n(br)} 0 0,1 ${n(-br)},${n(br)}` : "") +
        `h${n(-(unit - br - bl))}` +
        (bl ? `a${n(bl)},${n(bl)} 0 0,1 ${n(-bl)},${n(-bl)}` : "") +
        `v${n(-(unit - bl - tl))}` +
        (tl ? `a${n(tl)},${n(tl)} 0 0,1 ${n(tl)},${n(-tl)}` : "") +
        "z"
      );
    }
    default:
      return `M${n(x)},${n(y)}h${n(unit)}v${n(unit)}h${n(-unit)}z`;
  }
}

function modulePath(qr, x, y, style, ox, oy) {
  const darkAt = (dx, dy) => {
    const nx = x + dx;
    const ny = y + dy;
    return (
      nx >= 0 && ny >= 0 && nx < qr.size && ny < qr.size &&
      qr.modules[ny][nx] && !isFinderModule(qr, nx, ny)
    );
  };
  return cellPath(ox + x, oy + y, 1, style, darkAt);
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
    shape = null,
    moduleStyle = null,
    eyeStyle = "square",
    center = null,
  } = {}
) {
  const s = qr.size;
  // `shape` is the whole QR silhouette, `moduleStyle` the pixel style
  // inside it; they combine freely. The older single `design` value
  // still works: a shape name means that shape, anything else is a
  // pixel style on a square QR.
  const shapeId = shape || (QR_SHAPES[design] ? design : "none");
  const style = moduleStyle || (QR_SHAPES[design] ? "square" : design);
  const shapeDef = QR_SHAPES[shapeId] || null;

  // Centre emoji/logo badge, centred on (cx, cy). Kept small enough
  // that scanners still read the code easily.
  const centerBadge = (cx, cy, badge, fill) => {
    if (!center || !(center.emoji || center.image)) return "";
    const bx = cx - badge / 2;
    const by = cy - badge / 2;
    let markup =
      `<rect x="${n(bx)}" y="${n(by)}" width="${n(badge)}" height="${n(badge)}" ` +
      `rx="${n(badge * 0.24)}" fill="${fill}"/>`;
    if (center.image) {
      const pad = badge * 0.1;
      markup +=
        `<image href="${center.image}" x="${n(bx + pad)}" y="${n(by + pad)}" ` +
        `width="${n(badge - pad * 2)}" height="${n(badge - pad * 2)}" ` +
        `preserveAspectRatio="xMidYMid meet"/>`;
    } else {
      markup +=
        `<text x="${n(cx)}" y="${n(cy)}" font-size="${n(badge * 0.66)}" ` +
        `text-anchor="middle" dominant-baseline="central">${center.emoji}</text>`;
    }
    return markup;
  };

  if (shapeDef) {
    // The silhouette itself is the QR code: real core modules plus
    // decorative modules filling the shape edge to edge on the same
    // grid, in the chosen pixel style, clipped to the outline. The
    // inside is a soft tint of the QR colour, so there is no frame,
    // no white band and no empty gap: the whole shape is one QR code.
    const [mx, my, mw] = shapeDef.module;
    const pitch = mw / s;
    const quiet = 1; // quiet modules around the core, tinted, inside the shape
    const cx = mx - quiet * pitch;
    const cy = my - quiet * pitch;
    const coreCells = s + quiet * 2;
    const polygon = shapePolygon(shapeId);
    const tint = tintColor(foreground, background);
    const gxMin = Math.floor((0 - cx) / pitch);
    const gxMax = Math.ceil((100 - cx) / pitch);
    const gyMin = Math.floor((0 - cy) / pitch);
    const gyMax = Math.ceil((100 - cy) / pitch);
    // One unified dark-module grid: real core, tinted quiet ring,
    // decorative fill meeting the core seamlessly on the same pitch.
    const darkGrid = new Map();
    for (let gy = gyMin; gy < gyMax; gy += 1) {
      for (let gx = gxMin; gx < gxMax; gx += 1) {
        let dark = false;
        if (gx >= quiet && gy >= quiet && gx < quiet + s && gy < quiet + s) {
          const qx = gx - quiet;
          const qy = gy - quiet;
          dark = qr.modules[qy][qx] && !isFinderModule(qr, qx, qy);
        } else if (gx >= 0 && gy >= 0 && gx < coreCells && gy < coreCells) {
          dark = false; // quiet ring, tint shows through, no white band
        } else {
          const x = cx + gx * pitch;
          const y = cy + gy * pitch;
          const touchesShape = [0.25, 0.75].some((a) =>
            [0.25, 0.75].some((b) =>
              pointInPolygon(polygon, x + pitch * a, y + pitch * b)
            )
          );
          dark = touchesShape && decorDark(gx, gy);
        }
        if (dark) darkGrid.set(`${gx},${gy}`, true);
      }
    }
    let cells = "";
    for (const key of darkGrid.keys()) {
      const [gx, gy] = key.split(",").map(Number);
      cells += cellPath(
        cx + gx * pitch,
        cy + gy * pitch,
        pitch,
        style,
        (dx, dy) => darkGrid.has(`${gx + dx},${gy + dy}`)
      );
    }
    const eyes =
      `<g transform="translate(${mx},${my}) scale(${n(pitch)})">` +
      eyeShapes(0, 0, eyeStyle, foreground, tint) +
      eyeShapes(s - 7, 0, eyeStyle, foreground, tint) +
      eyeShapes(0, s - 7, eyeStyle, foreground, tint) +
      "</g>";
    const outline = `M${polygon.map(([x, y]) => `${n(x)},${n(y)}`).join("L")}z`;
    shapeClipCounter += 1;
    const clipId = `qr-shape-${shapeId}-${shapeClipCounter}`;
    const badge = mw * Math.min(center?.size || 0.2, 0.34);
    return (
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">` +
      `<rect width="100" height="100" fill="${background}"/>` +
      `<clipPath id="${clipId}"><path d="${outline}"/></clipPath>` +
      `<g clip-path="url(#${clipId})">` +
      `<path d="${outline}" fill="${tint}"/>` +
      `<path d="${cells}" fill="${foreground}"/>${eyes}</g>` +
      centerBadge(mx + mw / 2, my + mw / 2, badge, tint) +
      "</svg>"
    );
  }

  const total = s + margin * 2;
  let path = "";
  for (let y = 0; y < s; y += 1) {
    for (let x = 0; x < s; x += 1) {
      if (qr.modules[y][x] && !isFinderModule(qr, x, y)) {
        path += modulePath(qr, x, y, style, margin, margin);
      }
    }
  }
  const eyes =
    eyeShapes(margin, margin, eyeStyle, foreground, background) +
    eyeShapes(margin + s - 7, margin, eyeStyle, foreground, background) +
    eyeShapes(margin, margin + s - 7, eyeStyle, foreground, background);
  const crisp = style === "square" && eyeStyle === "square" && !center;
  const badge = total * Math.min(center?.size || 0.2, 0.34);
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}"` +
    `${crisp ? ' shape-rendering="crispEdges"' : ""}>` +
    `<rect width="${total}" height="${total}" fill="${background}"/>` +
    `<path d="${path}" fill="${foreground}"/>${eyes}` +
    centerBadge(total / 2, total / 2, badge, background) +
    "</svg>"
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
    shape = null,
    moduleStyle = null,
    eyeStyle = "square",
    center = null,
  } = {}
) {
  // Rasterise the exact SVG so the PNG matches the preview design.
  const total = (qr.size + margin * 2) * scale;
  const svg = qrToSvg(qr, { foreground, background, margin, design, shape, moduleStyle, eyeStyle, center });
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
