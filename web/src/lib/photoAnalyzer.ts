import weightsData from "../data/pawcard_weights.json";
import type { CoatPalette, Locale, PhotoMetrics } from "../types";

export interface AnalyzedPhoto {
  photoDataUrl: string;
  palette: CoatPalette;
  metrics: PhotoMetrics;
  tips: string[];
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function rgbToHex(r: number, g: number, b: number): string {
  const toHex = (n: number) => clamp(Math.round(n), 0, 255).toString(16).padStart(2, "0");
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

function mixRgb(a: [number, number, number], b: [number, number, number], t: number): [number, number, number] {
  return [a[0] * (1 - t) + b[0] * t, a[1] * (1 - t) + b[1] * t, a[2] * (1 - t) + b[2] * t];
}

export function hammingDistanceHex64(hexA: string, hexB: string): number {
  if (hexA.length !== 16 || hexB.length !== 16) return 64;
  const a = BigInt(`0x${hexA}`);
  const b = BigInt(`0x${hexB}`);
  let diff = a ^ b;
  let count = 0;
  while (diff > 0n) {
    count += Number(diff & 1n);
    diff >>= 1n;
  }
  return count;
}

const WARM_PAPER_BG = "#FBFBF7";
const WARM_PAPER_RGB: [number, number, number] = [251, 251, 247];

function computeDHashFromCanvas(img: HTMLImageElement): string {
  const c = document.createElement("canvas");
  c.width = 9;
  c.height = 8;
  const ctx = c.getContext("2d");
  if (!ctx) return "0000000000000000";
  // Composite onto warm paper backdrop so transparent PNG cutouts never turn black
  ctx.fillStyle = WARM_PAPER_BG;
  ctx.fillRect(0, 0, 9, 8);
  ctx.drawImage(img, 0, 0, 9, 8);
  const data = ctx.getImageData(0, 0, 9, 8).data;

  const gray: number[][] = [];
  for (let r = 0; r < 8; r++) {
    const row: number[] = [];
    for (let col = 0; col < 9; col++) {
      const idx = (r * 9 + col) * 4;
      const lum = 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
      row.push(lum);
    }
    gray.push(row);
  }

  let bits = 0n;
  for (let r = 0; r < 8; r++) {
    for (let col = 0; col < 8; col++) {
      bits = (bits << 1n) | (gray[r][col] > gray[r][col + 1] ? 1n : 0n);
    }
  }
  return bits.toString(16).padStart(16, "0");
}

export function generatePhotoTips(metrics: PhotoMetrics, locale: Locale): string[] {
  const compWeights = weightsData.composition_12flag.flag_weights;
  const tips: string[] = [];

  if (metrics.brightness < 0.36) {
    tips.push(
      locale === "zh"
        ? "光线偏暗：让毛孩靠近窗边或浅色毛毯，眼睛会更有神采。"
        : "Try sitting near a bright window or light blanket so their eyes catch warm natural sparkle."
    );
  } else if (metrics.brightness > 0.82) {
    tips.push(
      locale === "zh"
        ? "画面略偏亮：稍微避开直射强光，毛发层次会更柔和耐看。"
        : "Soften direct overhead glare a touch so delicate coat textures stay crisp and cozy."
    );
  }

  if (metrics.sharpness < 0.42 && compWeights.Blur < 0) {
    tips.push(
      locale === "zh"
        ? "微微手抖啦：举着小零食吸引注意力停住一秒，五官会更清晰。"
        : "Hold a tiny treat right above the lens for a calm two-second pause to keep whiskers crisp."
    );
  }

  if (metrics.centerBalance < 0.62) {
    tips.push(
      locale === "zh"
        ? "构图稍微偏边：把毛孩小脸放进画面中央上方一点，留出耳朵呼吸感。"
        : "Nudge your buddy closer to the center with a little breathing room above both ears."
    );
  }

  if (metrics.contrast < 0.32) {
    tips.push(
      locale === "zh"
        ? "背景和毛色太接近：换一面对比色抱枕或绿植当背景，立刻更出片。"
        : "A contrasting cushion or leafy plant behind your buddy makes their coat silhouette pop."
    );
  }

  if (tips.length < 2) {
    tips.push(
      locale === "zh"
        ? "光线与构图很舒服！蹲到与毛孩齐平的视线角度拍，亲近感翻倍。"
        : "Lovely lighting and balance, and shooting right at eye level makes every portrait feel extra warm."
    );
  }
  if (tips.length < 2) {
    tips.push(
      locale === "zh"
        ? "可以多留一点胡须与耳朵的留白，做成藏卡更有手账仪式感。"
        : "Give ears and whiskers gentle margin so your keepsake card frames cleanly when shared."
    );
  }
  return tips.slice(0, 3);
}

export interface AnalyzedVideo extends AnalyzedPhoto {
  durationSec: number;
}

/**
 * Decodes a local video file (MP4/WebM) purely in the browser via a temporary Object URL,
 * captures a center-cropped poster frame onto canvas for coat palette + PNG keepsake export,
 * and returns its duration with 0 bytes ever uploaded.
 */
export async function analyzeLocalPetVideo(
  file: File,
  seenHashes: string[],
  locale: Locale
): Promise<AnalyzedVideo> {
  const probeUrl = URL.createObjectURL(file);
  try {
    const video = document.createElement("video");
    video.muted = true;
    video.playsInline = true;
    video.preload = "auto";
    video.src = probeUrl;

    await new Promise<void>((resolve, reject) => {
      const timeout = window.setTimeout(() => reject(new Error("Video decode timeout")), 8000);
      const onReady = () => {
        window.clearTimeout(timeout);
        resolve();
      };
      const onError = () => {
        window.clearTimeout(timeout);
        reject(new Error("Could not decode local video file."));
      };
      video.addEventListener("loadeddata", onReady, { once: true });
      video.addEventListener("error", onError, { once: true });
    });

    const vw = video.videoWidth || 420;
    const vh = video.videoHeight || 420;
    const side = Math.min(vw, vh);
    const sx = (vw - side) / 2;
    const sy = (vh - side) / 2;

    const previewSize = 420;
    const c = document.createElement("canvas");
    c.width = previewSize;
    c.height = previewSize;
    const ctx = c.getContext("2d");
    if (!ctx) throw new Error("Canvas unavailable.");
    ctx.fillStyle = WARM_PAPER_BG;
    ctx.fillRect(0, 0, previewSize, previewSize);
    ctx.drawImage(video, sx, sy, side, side, 0, 0, previewSize, previewSize);

    const blob = await new Promise<Blob | null>((resolve) =>
      c.toBlob((b) => resolve(b), "image/jpeg", 0.88)
    );
    if (!blob) throw new Error("Could not extract poster frame.");
    const frameFile = new File([blob], "frame.jpg", { type: "image/jpeg" });
    const analyzed = await analyzeLocalPetPhoto(frameFile, seenHashes, locale);
    const durationSec = Number.isFinite(video.duration) ? Number(video.duration.toFixed(1)) : 4;
    return {
      ...analyzed,
      durationSec,
    };
  } finally {
    URL.revokeObjectURL(probeUrl);
  }
}

export async function analyzeLocalPetPhoto(
  file: File,
  seenHashes: string[],
  locale: Locale
): Promise<AnalyzedPhoto> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Could not read image file locally."));
      el.src = objectUrl;
    });

    // Resize into clean square preview DataURL (kept purely in browser memory)
    const previewSize = 420;
    const previewCanvas = document.createElement("canvas");
    previewCanvas.width = previewSize;
    previewCanvas.height = previewSize;
    const pctx = previewCanvas.getContext("2d");
    if (!pctx) throw new Error("Canvas context unavailable.");

    const side = Math.min(img.naturalWidth || img.width, img.naturalHeight || img.height);
    const sx = ((img.naturalWidth || img.width) - side) / 2;
    const sy = ((img.naturalHeight || img.height) - side) / 2;
    // Composite transparent PNGs onto warm stationery paper (#FBFBF7) before JPEG preview export
    pctx.fillStyle = WARM_PAPER_BG;
    pctx.fillRect(0, 0, previewSize, previewSize);
    pctx.drawImage(img, sx, sy, side, side, 0, 0, previewSize, previewSize);
    const photoDataUrl = previewCanvas.toDataURL("image/jpeg", 0.86);

    // Downsample raw center-cropped image to 48x48 to read true alpha channel alongside warm-paper composite
    const sampleSize = 48;
    const sCanvas = document.createElement("canvas");
    sCanvas.width = sampleSize;
    sCanvas.height = sampleSize;
    const sctx = sCanvas.getContext("2d");
    if (!sctx) throw new Error("Sample canvas unavailable.");
    sctx.drawImage(img, sx, sy, side, side, 0, 0, sampleSize, sampleSize);
    const rawPixels = sctx.getImageData(0, 0, sampleSize, sampleSize).data;

    // Pre-composite every sampled pixel onto warm paper (#FBFBF7) so transparent backgrounds never pull luminance dark
    const compPixels = new Float32Array(sampleSize * sampleSize * 3);
    for (let i = 0; i < sampleSize * sampleSize; i++) {
      const idx = i * 4;
      const alpha = rawPixels[idx + 3] / 255;
      compPixels[i * 3] = rawPixels[idx] * alpha + WARM_PAPER_RGB[0] * (1 - alpha);
      compPixels[i * 3 + 1] = rawPixels[idx + 1] * alpha + WARM_PAPER_RGB[1] * (1 - alpha);
      compPixels[i * 3 + 2] = rawPixels[idx + 2] * alpha + WARM_PAPER_RGB[2] * (1 - alpha);
    }

    // Estimate outer border background color so light walls/curtains don't wash out dark-coated pets.
    // Only engage background suppression when the perimeter is predominantly opaque (preserving transparent cutouts).
    let borderR = 0;
    let borderG = 0;
    let borderB = 0;
    let borderOpaqueCount = 0;
    let borderTotalCount = 0;
    const borderMargin = 5;

    for (let y = 0; y < sampleSize; y++) {
      for (let x = 0; x < sampleSize; x++) {
        const isBorder =
          x < borderMargin ||
          x >= sampleSize - borderMargin ||
          y < borderMargin ||
          y >= sampleSize - borderMargin;
        if (!isBorder) continue;
        borderTotalCount += 1;
        const rawIdx = (y * sampleSize + x) * 4;
        const alpha = rawPixels[rawIdx + 3] / 255;
        if (alpha >= 0.5) {
          borderR += rawPixels[rawIdx];
          borderG += rawPixels[rawIdx + 1];
          borderB += rawPixels[rawIdx + 2];
          borderOpaqueCount += 1;
        }
      }
    }

    const useBgSuppression = borderOpaqueCount >= borderTotalCount * 0.25;
    const bgR = borderOpaqueCount > 0 ? borderR / borderOpaqueCount : 240;
    const bgG = borderOpaqueCount > 0 ? borderG / borderOpaqueCount : 235;
    const bgB = borderOpaqueCount > 0 ? borderB / borderOpaqueCount : 225;

    interface ColorSample {
      r: number;
      g: number;
      b: number;
      lum: number;
      w: number;
      isForeground: boolean;
    }

    const colorSamples: ColorSample[] = [];
    let fgTotalWeight = 0;
    let allTotalWeight = 0;
    const lums: number[] = [];

    let edgeTotal = 0;
    let centerEdge = 0;
    let edgeXSum = 0;
    let edgeYSum = 0;

    for (let y = 0; y < sampleSize; y++) {
      for (let x = 0; x < sampleSize; x++) {
        const pIdx = y * sampleSize + x;
        const rawIdx = pIdx * 4;
        const alpha = rawPixels[rawIdx + 3] / 255;
        const r = compPixels[pIdx * 3];
        const g = compPixels[pIdx * 3 + 1];
        const b = compPixels[pIdx * 3 + 2];
        const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
        lums.push(lum);

        // Weight pet body center (slightly below vertical midpoint) and suppress background wall bleed
        const dx = (x - sampleSize * 0.5) / (sampleSize * 0.5);
        const dy = (y - sampleSize * 0.54) / (sampleSize * 0.5);
        const dist = Math.sqrt(dx * dx + dy * dy);
        const spatialW = dist < 0.58 ? 2.6 : dist < 0.78 ? 1.05 : 0.22;

        if (alpha >= 0.15) {
          const rawR = rawPixels[rawIdx];
          const rawG = rawPixels[rawIdx + 1];
          const rawB = rawPixels[rawIdx + 2];
          const rawLum = (0.299 * rawR + 0.587 * rawG + 0.114 * rawB) / 255;
          const bgDist = Math.hypot(rawR - bgR, rawG - bgG, rawB - bgB);
          const isForeground = !useBgSuppression || bgDist > 42;
          let fgMultiplier = 1;
          if (useBgSuppression) {
            if (bgDist > 42) {
              fgMultiplier = 1 + clamp((bgDist - 36) / 55, 0, 4.5);
            } else if (bgDist > 26) {
              fgMultiplier = 0.65;
            } else {
              fgMultiplier = 0.08;
            }
          }
          const w = spatialW * alpha * fgMultiplier;
          colorSamples.push({ r: rawR, g: rawG, b: rawB, lum: rawLum, w, isForeground });
          allTotalWeight += w;
          if (isForeground) fgTotalWeight += w;
        }

        if (x > 0 && y > 0) {
          const leftP = (y * sampleSize + (x - 1)) * 3;
          const upP = ((y - 1) * sampleSize + x) * 3;
          const gx =
            Math.abs(r - compPixels[leftP]) +
            Math.abs(g - compPixels[leftP + 1]) +
            Math.abs(b - compPixels[leftP + 2]);
          const gy =
            Math.abs(r - compPixels[upP]) +
            Math.abs(g - compPixels[upP + 1]) +
            Math.abs(b - compPixels[upP + 2]);
          const mag = (gx + gy) / (6 * 255);
          edgeTotal += mag;
          edgeXSum += x * mag;
          edgeYSum += y * mag;
          if (dist < 0.6) centerEdge += mag;
        }
      }
    }

    // Prefer isolated foreground samples when clearly separated from the border background
    const activeSamples =
      useBgSuppression && fgTotalWeight >= allTotalWeight * 0.18
        ? colorSamples.filter((s) => s.isForeground)
        : colorSamples;

    let darkWeight = 0;
    let activeWeight = 0;
    for (const s of activeSamples) {
      activeWeight += s.w;
      if (s.lum < 0.28) darkWeight += s.w;
    }
    const isDarkCoatDominant = activeWeight > 1e-3 && darkWeight / activeWeight >= 0.42;

    let sumR = 0;
    let sumG = 0;
    let sumB = 0;
    let weightCenter = 0;
    for (const s of activeSamples) {
      const coatW = isDarkCoatDominant ? (s.lum < 0.36 ? s.w * 2.4 : s.w * 0.25) : s.w;
      sumR += s.r * coatW;
      sumG += s.g * coatW;
      sumB += s.b * coatW;
      weightCenter += coatW;
    }

    const avgLum = lums.reduce((a, b) => a + b, 0) / Math.max(1, lums.length);
    const variance = lums.reduce((a, l) => a + (l - avgLum) ** 2, 0) / Math.max(1, lums.length);
    const rmsContrast = clamp(Math.sqrt(variance) * 2.6, 0, 1);

    const avgEdge = edgeTotal / Math.max(1, (sampleSize - 1) * (sampleSize - 1));
    const sharpness = clamp(avgEdge * 6.5, 0.15, 0.98);

    const cx = edgeTotal > 1e-4 ? edgeXSum / edgeTotal / sampleSize : 0.5;
    const cy = edgeTotal > 1e-4 ? edgeYSum / edgeTotal / sampleSize : 0.5;
    const offset = Math.sqrt((cx - 0.5) ** 2 + (cy - 0.5) ** 2);
    const centerBalance = clamp(1 - offset * 2.1 + (centerEdge > edgeTotal * 0.35 ? 0.08 : 0), 0.25, 0.98);

    const baseRgb: [number, number, number] =
      weightCenter > 1e-3
        ? [
            clamp(sumR / weightCenter, 22, 236),
            clamp(sumG / weightCenter, 22, 228),
            clamp(sumB / weightCenter, 22, 222),
          ]
        : [232, 224, 218];
    const lightRgb = mixRgb(baseRgb, [249, 241, 228], 0.55);
    const darkRgb = mixRgb(baseRgb, [36, 30, 26], 0.52);

    const dhashHex = computeDHashFromCanvas(img);
    let minDist: number | null = null;
    for (const prev of seenHashes) {
      const d = hammingDistanceHex64(dhashHex, prev);
      if (minDist === null || d < minDist) minDist = d;
    }
    const isDuplicate = minDist !== null && minDist <= 6;

    const metrics: PhotoMetrics = {
      brightness: Number(avgLum.toFixed(3)),
      contrast: Number(rmsContrast.toFixed(3)),
      centerBalance: Number(centerBalance.toFixed(3)),
      sharpness: Number(sharpness.toFixed(3)),
      dhashHex,
      isDuplicate,
      duplicateDistance: minDist,
    };

    const palette: CoatPalette = {
      primary: rgbToHex(baseRgb[0], baseRgb[1], baseRgb[2]),
      secondary: rgbToHex(lightRgb[0], lightRgb[1], lightRgb[2]),
      accent: rgbToHex(darkRgb[0], darkRgb[1], darkRgb[2]),
      rgbNormalized: [
        Number((baseRgb[0] / 255).toFixed(3)),
        Number((baseRgb[1] / 255).toFixed(3)),
        Number((baseRgb[2] / 255).toFixed(3)),
      ],
    };

    return {
      photoDataUrl,
      palette,
      metrics,
      tips: generatePhotoTips(metrics, locale),
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
