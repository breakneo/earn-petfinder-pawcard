/**
 * Pure local ISO/IEC 18004 QR Code generator (Byte mode, ECC Level M, Versions 1–10).
 * Zero external dependencies, zero network requests, zero third-party tracking.
 */

interface RsBlockSpec {
  count: number;
  dataCodewords: number;
}

interface VersionSpec {
  version: number;
  size: number;
  ecPerBlock: number;
  blocks: RsBlockSpec[];
  alignment: number[];
}

// ISO/IEC 18004 Table 9 (Error Correction Level M) & Annex E alignment coordinates
const VERSION_SPECS_M: VersionSpec[] = [
  { version: 1, size: 21, ecPerBlock: 10, blocks: [{ count: 1, dataCodewords: 16 }], alignment: [] },
  { version: 2, size: 25, ecPerBlock: 16, blocks: [{ count: 1, dataCodewords: 28 }], alignment: [6, 18] },
  { version: 3, size: 29, ecPerBlock: 26, blocks: [{ count: 1, dataCodewords: 44 }], alignment: [6, 22] },
  { version: 4, size: 33, ecPerBlock: 18, blocks: [{ count: 2, dataCodewords: 32 }], alignment: [6, 26] },
  { version: 5, size: 37, ecPerBlock: 24, blocks: [{ count: 2, dataCodewords: 43 }], alignment: [6, 30] },
  { version: 6, size: 41, ecPerBlock: 16, blocks: [{ count: 4, dataCodewords: 27 }], alignment: [6, 34] },
  { version: 7, size: 45, ecPerBlock: 18, blocks: [{ count: 4, dataCodewords: 31 }], alignment: [6, 22, 38] },
  {
    version: 8,
    size: 49,
    ecPerBlock: 22,
    blocks: [
      { count: 2, dataCodewords: 38 },
      { count: 2, dataCodewords: 39 },
    ],
    alignment: [6, 24, 42],
  },
  {
    version: 9,
    size: 53,
    ecPerBlock: 22,
    blocks: [
      { count: 3, dataCodewords: 36 },
      { count: 2, dataCodewords: 37 },
    ],
    alignment: [6, 26, 46],
  },
  {
    version: 10,
    size: 57,
    ecPerBlock: 26,
    blocks: [
      { count: 4, dataCodewords: 43 },
      { count: 1, dataCodewords: 44 },
    ],
    alignment: [6, 28, 50],
  },
];

// GF(256) with primitive polynomial x^8 + x^4 + x^3 + x^2 + 1 (0x11d)
const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) {
    GF_EXP[i] = GF_EXP[i - 255];
  }
})();

function gfMul(a: number, b: number): number {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function rsGeneratorPoly(degree: number): Uint8Array {
  let poly = new Uint8Array([1]);
  for (let i = 0; i < degree; i++) {
    const next = new Uint8Array(poly.length + 1);
    const factor = GF_EXP[i];
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], factor);
    }
    poly = next;
  }
  return poly;
}

function rsComputeEc(data: Uint8Array, ecCount: number): Uint8Array {
  const gen = rsGeneratorPoly(ecCount);
  const rem = new Uint8Array(ecCount);
  for (let i = 0; i < data.length; i++) {
    const factor = data[i] ^ rem[0];
    for (let j = 0; j < ecCount - 1; j++) {
      rem[j] = rem[j + 1];
    }
    rem[ecCount - 1] = 0;
    if (factor !== 0) {
      for (let j = 0; j < ecCount; j++) {
        rem[j] ^= gfMul(gen[j + 1], factor);
      }
    }
  }
  return rem;
}

function selectVersion(byteLen: number): VersionSpec {
  for (const spec of VERSION_SPECS_M) {
    const totalDataCodewords = spec.blocks.reduce((sum, b) => sum + b.count * b.dataCodewords, 0);
    const countBits = spec.version <= 9 ? 8 : 16;
    const capacityBits = totalDataCodewords * 8;
    const neededBits = 4 + countBits + byteLen * 8;
    if (neededBits <= capacityBits) {
      return spec;
    }
  }
  throw new Error(`QR payload too long (${byteLen} bytes) for versions 1-10 (ECC M)`);
}

function encodeDataCodewords(bytes: Uint8Array, spec: VersionSpec): Uint8Array {
  const totalDataCodewords = spec.blocks.reduce((sum, b) => sum + b.count * b.dataCodewords, 0);
  const totalDataBits = totalDataCodewords * 8;
  const bits: number[] = [];

  const pushBits = (val: number, len: number) => {
    for (let i = len - 1; i >= 0; i--) {
      bits.push((val >>> i) & 1);
    }
  };

  // Byte mode indicator = 0100
  pushBits(0b0100, 4);
  pushBits(bytes.length, spec.version <= 9 ? 8 : 16);
  for (let i = 0; i < bytes.length; i++) {
    pushBits(bytes[i], 8);
  }

  // Terminator (up to 4 zero bits)
  const termLen = Math.min(4, totalDataBits - bits.length);
  pushBits(0, termLen);

  // Pad to byte boundary
  while (bits.length % 8 !== 0) {
    bits.push(0);
  }

  const out = new Uint8Array(totalDataCodewords);
  let byteIdx = 0;
  for (let i = 0; i < bits.length; i += 8) {
    let b = 0;
    for (let k = 0; k < 8; k++) {
      b = (b << 1) | bits[i + k];
    }
    out[byteIdx++] = b;
  }

  // Pad codewords alternating 0xEC, 0x11
  let toggle = true;
  while (byteIdx < totalDataCodewords) {
    out[byteIdx++] = toggle ? 0xec : 0x11;
    toggle = !toggle;
  }
  return out;
}

function buildFinalCodewords(dataCodewords: Uint8Array, spec: VersionSpec): Uint8Array {
  const dataBlocks: Uint8Array[] = [];
  const ecBlocks: Uint8Array[] = [];
  let offset = 0;

  for (const group of spec.blocks) {
    for (let i = 0; i < group.count; i++) {
      const slice = dataCodewords.slice(offset, offset + group.dataCodewords);
      offset += group.dataCodewords;
      dataBlocks.push(slice);
      ecBlocks.push(rsComputeEc(slice, spec.ecPerBlock));
    }
  }

  const maxDataLen = Math.max(...dataBlocks.map((b) => b.length));
  const totalLen = dataCodewords.length + ecBlocks.length * spec.ecPerBlock;
  const interleaved = new Uint8Array(totalLen);
  let pos = 0;

  for (let col = 0; col < maxDataLen; col++) {
    for (const block of dataBlocks) {
      if (col < block.length) {
        interleaved[pos++] = block[col];
      }
    }
  }
  for (let col = 0; col < spec.ecPerBlock; col++) {
    for (const block of ecBlocks) {
      interleaved[pos++] = block[col];
    }
  }
  return interleaved;
}

function computeFormatBitsM(mask: number): number {
  // ECC Level M = 00
  const data = mask & 0x7;
  let rem = data << 10;
  for (let i = 14; i >= 10; i--) {
    if ((rem >>> i) & 1) {
      rem ^= 0x537 << (i - 10);
    }
  }
  return ((data << 10) | rem) ^ 0x5412;
}

function computeVersionBits(version: number): number {
  let rem = version << 12;
  for (let i = 17; i >= 12; i--) {
    if ((rem >>> i) & 1) {
      rem ^= 0x1f25 << (i - 12);
    }
  }
  return (version << 12) | rem;
}

function createBaseMatrix(spec: VersionSpec): { modules: Uint8Array; isFunction: Uint8Array } {
  const n = spec.size;
  const modules = new Uint8Array(n * n);
  const isFunction = new Uint8Array(n * n);

  const setFunc = (r: number, c: number, dark: boolean) => {
    if (r < 0 || r >= n || c < 0 || c >= n) return;
    modules[r * n + c] = dark ? 1 : 0;
    isFunction[r * n + c] = 1;
  };

  // Finder patterns + 1-module white separators
  const drawFinder = (topR: number, leftC: number) => {
    for (let dr = -1; dr <= 7; dr++) {
      for (let dc = -1; dc <= 7; dc++) {
        const r = topR + dr;
        const c = leftC + dc;
        if (r < 0 || r >= n || c < 0 || c >= n) continue;
        const inOuter = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
        const isBorder = dr === 0 || dr === 6 || dc === 0 || dc === 6;
        const isInner = dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4;
        setFunc(r, c, inOuter && (isBorder || isInner));
      }
    }
  };

  drawFinder(0, 0);
  drawFinder(0, n - 7);
  drawFinder(n - 7, 0);

  // Alignment patterns
  const coords = spec.alignment;
  for (const rCenter of coords) {
    for (const cCenter of coords) {
      const overlapsTopLeft = rCenter <= 8 && cCenter <= 8;
      const overlapsTopRight = rCenter <= 8 && cCenter >= n - 9;
      const overlapsBottomLeft = rCenter >= n - 9 && cCenter <= 8;
      if (overlapsTopLeft || overlapsTopRight || overlapsBottomLeft) continue;
      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          const dist = Math.max(Math.abs(dr), Math.abs(dc));
          setFunc(rCenter + dr, cCenter + dc, dist !== 1);
        }
      }
    }
  }

  // Timing patterns
  for (let i = 8; i < n - 8; i++) {
    if (!isFunction[6 * n + i]) setFunc(6, i, i % 2 === 0);
    if (!isFunction[i * n + 6]) setFunc(i, 6, i % 2 === 0);
  }

  // Reserve format info strips + fixed dark module
  for (let i = 0; i <= 8; i++) {
    if (!isFunction[8 * n + i]) setFunc(8, i, false);
    if (!isFunction[i * n + 8]) setFunc(i, 8, false);
  }
  for (let i = n - 8; i < n; i++) {
    if (!isFunction[8 * n + i]) setFunc(8, i, false);
    if (!isFunction[i * n + 8]) setFunc(i, 8, false);
  }
  setFunc(n - 8, 8, true);

  // Version info blocks for V >= 7
  if (spec.version >= 7) {
    const vBits = computeVersionBits(spec.version);
    for (let i = 0; i < 18; i++) {
      const dark = Boolean((vBits >>> i) & 1);
      const a = Math.floor(i / 3);
      const b = n - 11 + (i % 3);
      setFunc(b, a, dark);
      setFunc(a, b, dark);
    }
  }

  return { modules, isFunction };
}

function writeFormatInfo(modules: Uint8Array, n: number, mask: number) {
  const fBits = computeFormatBitsM(mask);
  const bit = (idx: number) => (fBits >>> idx) & 1;

  // Copy 1 around top-left finder
  const tlCols = [0, 1, 2, 3, 4, 5, 7, 8];
  for (let i = 0; i < 8; i++) {
    modules[8 * n + tlCols[i]] = bit(14 - i);
  }
  const tlRows = [7, 5, 4, 3, 2, 1, 0];
  for (let i = 0; i < 7; i++) {
    modules[tlRows[i] * n + 8] = bit(6 - i);
  }

  // Copy 2 along bottom-left and top-right
  for (let i = 0; i < 7; i++) {
    modules[(n - 1 - i) * n + 8] = bit(14 - i);
  }
  modules[(n - 8) * n + 8] = 1;
  for (let i = 0; i < 8; i++) {
    modules[8 * n + (n - 8 + i)] = bit(7 - i);
  }
}

function placeDataBits(
  modules: Uint8Array,
  isFunction: Uint8Array,
  n: number,
  codewords: Uint8Array
) {
  let bitIdx = 0;
  const totalBits = codewords.length * 8;
  let upward = true;

  for (let rightCol = n - 1; rightCol >= 1; rightCol -= 2) {
    if (rightCol === 6) rightCol = 5;
    for (let step = 0; step < n; step++) {
      const r = upward ? n - 1 - step : step;
      for (let dx = 0; dx < 2; dx++) {
        const c = rightCol - dx;
        const pos = r * n + c;
        if (isFunction[pos]) continue;
        let dark = 0;
        if (bitIdx < totalBits) {
          const byteVal = codewords[bitIdx >>> 3];
          dark = (byteVal >>> (7 - (bitIdx & 7))) & 1;
          bitIdx++;
        }
        modules[pos] = dark;
      }
    }
    upward = !upward;
  }
}

function maskMatches(mask: number, r: number, c: number): boolean {
  switch (mask) {
    case 0:
      return (r + c) % 2 === 0;
    case 1:
      return r % 2 === 0;
    case 2:
      return c % 3 === 0;
    case 3:
      return (r + c) % 3 === 0;
    case 4:
      return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
    case 5:
      return ((r * c) % 2) + ((r * c) % 3) === 0;
    case 6:
      return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
    default:
      return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
  }
}

function evaluatePenalty(modules: Uint8Array, n: number): number {
  let penalty = 0;

  // Rule 1: 5+ consecutive same-color modules in rows and columns
  for (let r = 0; r < n; r++) {
    let runColor = modules[r * n];
    let runLen = 1;
    for (let c = 1; c < n; c++) {
      const v = modules[r * n + c];
      if (v === runColor) {
        runLen++;
      } else {
        if (runLen >= 5) penalty += 3 + (runLen - 5);
        runColor = v;
        runLen = 1;
      }
    }
    if (runLen >= 5) penalty += 3 + (runLen - 5);
  }
  for (let c = 0; c < n; c++) {
    let runColor = modules[c];
    let runLen = 1;
    for (let r = 1; r < n; r++) {
      const v = modules[r * n + c];
      if (v === runColor) {
        runLen++;
      } else {
        if (runLen >= 5) penalty += 3 + (runLen - 5);
        runColor = v;
        runLen = 1;
      }
    }
    if (runLen >= 5) penalty += 3 + (runLen - 5);
  }

  // Rule 2: 2x2 solid blocks
  for (let r = 0; r < n - 1; r++) {
    for (let c = 0; c < n - 1; c++) {
      const v = modules[r * n + c];
      if (
        v === modules[r * n + c + 1] &&
        v === modules[(r + 1) * n + c] &&
        v === modules[(r + 1) * n + c + 1]
      ) {
        penalty += 3;
      }
    }
  }

  // Rule 3: Finder-like 1:1:3:1:1 patterns with 4 light modules on either side
  const checkLine = (getVal: (i: number) => number) => {
    for (let i = 0; i <= n - 11; i++) {
      const p1 =
        getVal(i) === 1 &&
        getVal(i + 1) === 0 &&
        getVal(i + 2) === 1 &&
        getVal(i + 3) === 1 &&
        getVal(i + 4) === 1 &&
        getVal(i + 5) === 0 &&
        getVal(i + 6) === 1 &&
        getVal(i + 7) === 0 &&
        getVal(i + 8) === 0 &&
        getVal(i + 9) === 0 &&
        getVal(i + 10) === 0;
      const p2 =
        getVal(i) === 0 &&
        getVal(i + 1) === 0 &&
        getVal(i + 2) === 0 &&
        getVal(i + 3) === 0 &&
        getVal(i + 4) === 1 &&
        getVal(i + 5) === 0 &&
        getVal(i + 6) === 1 &&
        getVal(i + 7) === 1 &&
        getVal(i + 8) === 1 &&
        getVal(i + 9) === 0 &&
        getVal(i + 10) === 1;
      if (p1 || p2) penalty += 40;
    }
  };
  for (let r = 0; r < n; r++) checkLine((c) => modules[r * n + c]);
  for (let c = 0; c < n; c++) checkLine((r) => modules[r * n + c]);

  // Rule 4: Dark/light balance
  let darkCount = 0;
  for (let i = 0; i < modules.length; i++) darkCount += modules[i];
  const pct = (darkCount * 100) / (n * n);
  const steps = Math.floor(Math.abs(pct - 50) / 5);
  penalty += steps * 10;

  return penalty;
}

export interface QrMatrix {
  size: number;
  version: number;
  modules: Uint8Array; // 1 = dark, 0 = light, row-major
}

export function generateQrMatrix(text: string): QrMatrix {
  const bytes = new TextEncoder().encode(text);
  const spec = selectVersion(bytes.length);
  const dataCodewords = encodeDataCodewords(bytes, spec);
  const finalCodewords = buildFinalCodewords(dataCodewords, spec);
  const { modules: baseModules, isFunction } = createBaseMatrix(spec);
  placeDataBits(baseModules, isFunction, spec.size, finalCodewords);

  let bestMask = 0;
  let bestPenalty = Number.POSITIVE_INFINITY;
  let bestModules = new Uint8Array(baseModules.length);

  for (let mask = 0; mask < 8; mask++) {
    const candidate = new Uint8Array(baseModules);
    for (let r = 0; r < spec.size; r++) {
      for (let c = 0; c < spec.size; c++) {
        const pos = r * spec.size + c;
        if (!isFunction[pos] && maskMatches(mask, r, c)) {
          candidate[pos] ^= 1;
        }
      }
    }
    writeFormatInfo(candidate, spec.size, mask);
    const penalty = evaluatePenalty(candidate, spec.size);
    if (penalty < bestPenalty) {
      bestPenalty = penalty;
      bestMask = mask;
      bestModules = candidate;
    }
  }

  void bestMask;
  return {
    size: spec.size,
    version: spec.version,
    modules: bestModules,
  };
}

/**
 * Draws a crisp, pixel-snapped QR code with a generous quiet zone onto a Canvas 2D context.
 */
export function drawQrCodeOnCanvas(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  targetSize: number,
  opts: { quietModules?: number; darkColor?: string; lightColor?: string } = {}
): QrMatrix {
  const { quietModules = 4, darkColor = "#111111", lightColor = "#FFFFFF" } = opts;
  const qr = generateQrMatrix(text);
  const totalModules = qr.size + quietModules * 2;
  const modulePx = Math.max(2, Math.floor(targetSize / totalModules));
  const renderedSize = modulePx * totalModules;
  const offsetX = Math.round(x + (targetSize - renderedSize) / 2);
  const offsetY = Math.round(y + (targetSize - renderedSize) / 2);

  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = lightColor;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(targetSize), Math.round(targetSize));

  ctx.fillStyle = darkColor;
  for (let r = 0; r < qr.size; r++) {
    for (let c = 0; c < qr.size; c++) {
      if (qr.modules[r * qr.size + c]) {
        ctx.fillRect(
          offsetX + (c + quietModules) * modulePx,
          offsetY + (r + quietModules) * modulePx,
          modulePx,
          modulePx
        );
      }
    }
  }
  ctx.restore();
  return qr;
}
