import { PET_PRESETS } from "../data/companions";
import { MEDIA_ASSETS_ENABLED, PET_MEDIA_SLOTS } from "../data/mediaSlots";
import { drawQrCodeOnCanvas } from "./qrCode";
import type { Locale, PetProfile, ShelterBuddy, TierId } from "../types";

export const GUARDIAN_QR_URL =
  "https://breakneo.github.io/earn-petfinder-pawcard/#/partner";

/**
 * Shared entitlement resolver for the R11 $2 / $3 / $5 tier architecture:
 * - $2 (`seasonal_frame`): Seasonal Blossom Frame on PawCard + PNG export.
 * - $3 (`guardian_seal`): Gilded Guardian Certificate + Embossed Wax Seal Nameplate + Golden Sunbeam + Room ceremony.
 * - $5 (`dual_pet_film`): Custom 4s Dual-Pet Film Pack + Ambient Starlight Lamp Aura + ALL $3 Guardian Keepsake perks!
 */
export function resolveTierEntitlements(unlockedTiers: Set<TierId>) {
  const hasSeasonalFrame = unlockedTiers.has("seasonal_frame");
  const hasFilmPack = unlockedTiers.has("dual_pet_film");
  const hasGuardianKeepsake = unlockedTiers.has("guardian_seal") || hasFilmPack;
  return {
    hasSeasonalFrame,
    hasGuardianKeepsake,
    hasFilmPack,
  };
}

/**
 * Deterministic 4-digit keepsake certificate number (e.g. "0427") derived from pair identity.
 * Always clearly paired with "Illustrative Preview" / "公益沙盒预览" framing in sandbox mode.
 */
export function computeGuardianCertNumber(userPet: PetProfile, buddy: ShelterBuddy): string {
  const seed = `${userPet.id}::${userPet.name || "pet"}::${buddy.id}::${buddy.waitDays}`;
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const num = 100 + (Math.abs(h) % 9899);
  return String(num).padStart(4, "0");
}

export function resolveDisplayPetNames(
  userPet: PetProfile,
  buddy: ShelterBuddy,
  locale: Locale
): { userName: string; buddyName: string } {
  const matchedPreset = PET_PRESETS.find((p) => p.id === userPet.id);
  const isPresetDefaultName =
    matchedPreset &&
    (userPet.name === matchedPreset.name || userPet.name === matchedPreset.nameZh);
  const userName =
    locale === "zh"
      ? isPresetDefaultName
        ? matchedPreset.nameZh ?? matchedPreset.name
        : userPet.name || "我的毛孩"
      : isPresetDefaultName
      ? matchedPreset.name
      : userPet.name || "My Companion";
  const buddyName = locale === "zh" ? buddy.nameZh : buddy.name;
  return { userName, buddyName };
}

export function getGuardianVow(locale: Locale): { line1: string; line2: string } {
  if (locale === "zh") {
    return {
      line1: "“愿每一只久候窗前的毛孩，都被温柔看见、用心记挂，",
      line2: "早日走进一扇永远为它留灯的家门。”",
    };
  }
  return {
    line1: "“Because every long-stay companion deserves to be seen,",
    line2: "remembered with warmth, and welcomed home.”",
  };
}

export interface GuardianCertificateCopy {
  archiveKicker: string;
  mainTitle: string;
  userRoleCaption: string;
  buddyRoleCaption: string;
  nameplateKicker: string;
  nameplateSub: string;
  qrCaption: string;
  honestyFooter: string;
}

/**
 * Single source of truth shared 1:1 by both `GuardianCertificateModal.tsx` (HTML preview)
 * and `renderGuardianCertificateCanvas` (1200x1500 exported PNG) so copy can never drift.
 */
export function getGuardianCertificateCopy(locale: Locale): GuardianCertificateCopy {
  if (locale === "zh") {
    return {
      archiveKicker: "爪迹藏卡 · 鎏金守护珍藏档案",
      mainTitle: "鎏金守护证书",
      userRoleCaption: "点亮守护的家人毛孩",
      buddyRoleCaption: "定向守望的待领养伙伴",
      nameplateKicker: "鎏金双宠守护铭牌",
      nameplateSub: "本地珍藏 · 传递微光给等待更久的毛孩",
      qrCaption: "扫码查看示例救助卡",
      honestyFooter:
        "原创公益沙盒预览 · 无真实扣费 · 真实救助站档案将于机构书面授权后正式上线",
    };
  }
  return {
    archiveKicker: "PAWCARD · GILDED GUARDIAN ARCHIVE",
    mainTitle: "Guardian Certificate",
    userRoleCaption: "Guardian Family Companion",
    buddyRoleCaption: "Matched Shelter Companion",
    nameplateKicker: "GILDED GUARDIAN NAMEPLATE",
    nameplateSub: "Crafted locally · Shining light on long-stay pets",
    qrCaption: "Scan · Demo Shelter Card",
    honestyFooter:
      "Illustrative sandbox preview · No real charge · Verified shelter profiles launch upon written consent",
  };
}

export function formatGuardianCertPlaque(certNo: string, locale: Locale): string {
  return locale === "zh"
    ? `公益沙盒预览 · 守护编号 ${certNo}`
    : `Illustrative Preview · No. ${certNo}`;
}

export function formatGuardianWaitBadge(waitDays: number, locale: Locale): string {
  return locale === "zh" ? `已等待 ${waitDays} 天` : `Waiting ${waitDays} days`;
}

export function formatGuardianDedication(
  userName: string,
  buddyName: string,
  shelterRegion: string,
  locale: Locale
): string {
  return locale === "zh"
    ? `由 ${userName} 的家温柔点亮 · 守望 ${buddyName} · ${shelterRegion}`
    : `Dedicated in warmth by ${userName}'s family for ${buddyName} · ${shelterRegion}`;
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const rad = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function drawCoverCircleImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  cx: number,
  cy: number,
  radius: number,
  focusY = 0.22
) {
  const iw = img.naturalWidth || img.width;
  const ih = img.naturalHeight || img.height;
  if (!iw || !ih) return;
  const size = radius * 2;
  const srcRatio = iw / ih;
  let sx = 0;
  let sy = 0;
  let sw = iw;
  let sh = ih;
  if (srcRatio > 1) {
    sw = ih;
    sx = (iw - sw) / 2;
  } else {
    sh = iw;
    sy = (ih - sh) * focusY;
  }
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.clip();
  ctx.drawImage(img, sx, sy, sw, sh, cx - radius, cy - radius, size, size);
  ctx.restore();
}

/**
 * Draws a museum-grade 3D-feel embossed crimson-terracotta wax seal with scalloped organic rim,
 * specular highlight bevel, debossed gold foil inner ring, sculpted golden paw print crest, and twin ribbons.
 * Reusable across the Guardian Certificate PNG, PawCard PNG, and 1920x1080 Keepsake Postcard PNG.
 */
export function drawEmbossedWaxSealOnCanvas(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  _locale: Locale,
  opts: { withRibbons?: boolean; compact?: boolean } = {}
) {
  const { withRibbons = true } = opts;
  ctx.save();
  ctx.translate(cx, cy);

  // 1. Twin woven champagne-gold satin ribbons behind the seal
  if (withRibbons) {
    ctx.save();
    ctx.shadowColor = "rgba(24, 42, 34, 0.22)";
    ctx.shadowBlur = radius * 0.22;
    ctx.shadowOffsetY = radius * 0.08;

    const drawTail = (angleRad: number) => {
      ctx.save();
      ctx.rotate(angleRad);
      const rw = radius * 0.44;
      const rh = radius * 1.48;
      const grad = ctx.createLinearGradient(-rw / 2, 0, rw / 2, rh);
      grad.addColorStop(0, "#EBD09B");
      grad.addColorStop(0.5, "#C9953B");
      grad.addColorStop(1, "#9B6D22");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(-rw / 2, radius * 0.35);
      ctx.lineTo(rw / 2, radius * 0.35);
      ctx.lineTo(rw / 2, rh);
      ctx.lineTo(0, rh - rw * 0.42);
      ctx.lineTo(-rw / 2, rh);
      ctx.closePath();
      ctx.fill();

      // Fine gold stitched edge lines inside ribbon
      ctx.strokeStyle = "rgba(255, 246, 224, 0.55)";
      ctx.lineWidth = Math.max(1, radius * 0.025);
      ctx.beginPath();
      ctx.moveTo(-rw * 0.34, radius * 0.45);
      ctx.lineTo(-rw * 0.34, rh - rw * 0.16);
      ctx.moveTo(rw * 0.34, radius * 0.45);
      ctx.lineTo(rw * 0.34, rh - rw * 0.16);
      ctx.stroke();
      ctx.restore();
    };

    drawTail(-0.24);
    drawTail(0.24);
    ctx.restore();
  }

  // 2. Organic scalloped wax outer rim with soft drop shadow
  const buildWaxPath = (baseR: number, wobbleAmp: number) => {
    const lobes = 16;
    const steps = 96;
    ctx.beginPath();
    for (let i = 0; i <= steps; i++) {
      const t = (i / steps) * Math.PI * 2;
      const organic =
        1 +
        wobbleAmp * Math.sin(t * lobes) +
        wobbleAmp * 0.45 * Math.cos(t * 5 + 0.8);
      const rr = baseR * organic;
      const px = Math.cos(t) * rr;
      const py = Math.sin(t) * rr;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  };

  ctx.save();
  ctx.shadowColor = "rgba(56, 18, 12, 0.36)";
  ctx.shadowBlur = radius * 0.34;
  ctx.shadowOffsetX = radius * 0.04;
  ctx.shadowOffsetY = radius * 0.14;
  buildWaxPath(radius, 0.055);
  const outerGrad = ctx.createRadialGradient(
    -radius * 0.34,
    -radius * 0.36,
    radius * 0.1,
    0,
    0,
    radius * 1.12
  );
  outerGrad.addColorStop(0, "#E25B45");
  outerGrad.addColorStop(0.42, "#B93226");
  outerGrad.addColorStop(0.82, "#871E17");
  outerGrad.addColorStop(1, "#5F110D");
  ctx.fillStyle = outerGrad;
  ctx.fill();
  ctx.restore();

  // Outer specular rim highlight (top-left bevel)
  ctx.save();
  buildWaxPath(radius * 0.96, 0.048);
  const bevelStroke = ctx.createLinearGradient(-radius, -radius, radius, radius);
  bevelStroke.addColorStop(0, "rgba(255, 224, 196, 0.62)");
  bevelStroke.addColorStop(0.45, "rgba(255, 200, 165, 0.12)");
  bevelStroke.addColorStop(1, "rgba(48, 8, 6, 0.55)");
  ctx.strokeStyle = bevelStroke;
  ctx.lineWidth = Math.max(1.5, radius * 0.055);
  ctx.stroke();
  ctx.restore();

  // 3. Debossed inner dish
  const innerR = radius * 0.74;
  ctx.save();
  ctx.beginPath();
  ctx.arc(0, 0, innerR, 0, Math.PI * 2);
  const dishGrad = ctx.createRadialGradient(
    radius * 0.2,
    radius * 0.24,
    radius * 0.05,
    0,
    0,
    innerR * 1.1
  );
  dishGrad.addColorStop(0, "#CE4433");
  dishGrad.addColorStop(0.65, "#9A231B");
  dishGrad.addColorStop(1, "#6C1410");
  ctx.fillStyle = dishGrad;
  ctx.fill();

  // Gold foil inner ring
  const goldRing = ctx.createLinearGradient(-innerR, -innerR, innerR, innerR);
  goldRing.addColorStop(0, "#FFF1C7");
  goldRing.addColorStop(0.45, "#E0B25A");
  goldRing.addColorStop(1, "#A87424");
  ctx.strokeStyle = goldRing;
  ctx.lineWidth = Math.max(1.5, radius * 0.048);
  ctx.stroke();

  // Fine dotted inner filigree ring
  ctx.beginPath();
  ctx.arc(0, 0, innerR * 0.86, 0, Math.PI * 2);
  ctx.setLineDash([Math.max(1.5, radius * 0.03), Math.max(2.5, radius * 0.06)]);
  ctx.strokeStyle = "rgba(255, 236, 188, 0.55)";
  ctx.lineWidth = Math.max(1, radius * 0.022);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();

  // 4. Center sculpted 3D-feel embossed golden-yellow paw print (1 main pad + 4 plump angled toe beans)
  const u = innerR / 34;
  const pawToes: Array<[number, number, number, number, number]> = [
    [-15.8, -2.8, 4.0, 5.6, (-30 * Math.PI) / 180],
    [-6.2, -11.2, 4.4, 6.0, (-12 * Math.PI) / 180],
    [6.2, -11.2, 4.4, 6.0, (12 * Math.PI) / 180],
    [15.8, -2.8, 4.0, 5.6, (30 * Math.PI) / 180],
  ];

  const drawMainPawPadPath = () => {
    ctx.beginPath();
    ctx.moveTo(0, -2.2 * u);
    ctx.bezierCurveTo(6.8 * u, -2.2 * u, 14.0 * u, 4.4 * u, 14.0 * u, 10.6 * u);
    ctx.bezierCurveTo(14.0 * u, 16.0 * u, 9.2 * u, 18.2 * u, 4.8 * u, 16.4 * u);
    ctx.bezierCurveTo(2.5 * u, 15.4 * u, 1.3 * u, 14.9 * u, 0, 14.9 * u);
    ctx.bezierCurveTo(-1.3 * u, 14.9 * u, -2.5 * u, 15.4 * u, -4.8 * u, 16.4 * u);
    ctx.bezierCurveTo(-9.2 * u, 18.2 * u, -14.0 * u, 16.0 * u, -14.0 * u, 10.6 * u);
    ctx.bezierCurveTo(-14.0 * u, 4.4 * u, -6.8 * u, -2.2 * u, 0, -2.2 * u);
    ctx.closePath();
  };

  const paintPawShapes = (doStroke: boolean) => {
    for (const [tx, ty, rx, ry, rot] of pawToes) {
      ctx.beginPath();
      ctx.ellipse(tx * u, ty * u, rx * u, ry * u, rot, 0, Math.PI * 2);
      ctx.fill();
      if (doStroke) ctx.stroke();
    }
    drawMainPawPadPath();
    ctx.fill();
    if (doStroke) ctx.stroke();
  };

  // Subtle dark deboss offset shadow underneath
  ctx.save();
  ctx.translate(0.7 * u, 1.45 * u);
  ctx.fillStyle = "rgba(54, 9, 6, 0.54)";
  paintPawShapes(false);
  ctx.restore();

  // Warm gold-foil linear gradient fill + specular edge bevel
  ctx.save();
  const foilGrad = ctx.createLinearGradient(-19 * u, -19 * u, 19 * u, 19 * u);
  foilGrad.addColorStop(0, "#FFF5D6");
  foilGrad.addColorStop(0.46, "#E6BA63");
  foilGrad.addColorStop(1, "#A67122");

  const rimGrad = ctx.createLinearGradient(-19 * u, -19 * u, 19 * u, 19 * u);
  rimGrad.addColorStop(0, "rgba(255, 250, 232, 0.78)");
  rimGrad.addColorStop(0.5, "rgba(255, 236, 184, 0.18)");
  rimGrad.addColorStop(1, "rgba(110, 68, 12, 0.52)");

  ctx.fillStyle = foilGrad;
  ctx.strokeStyle = rimGrad;
  ctx.lineWidth = Math.max(0.75, 0.75 * u);
  ctx.lineJoin = "round";
  ctx.shadowColor = "rgba(59, 8, 5, 0.58)";
  ctx.shadowBlur = Math.max(1.2, 1.6 * u);
  ctx.shadowOffsetX = 0.45 * u;
  ctx.shadowOffsetY = 1.15 * u;
  paintPawShapes(true);
  ctx.restore();

  ctx.restore();
}

function drawCornerBotanicalFiligree(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  flipX: number,
  flipY: number
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(flipX, flipY);

  // Corner brass L-bracket + inner diamond
  ctx.strokeStyle = "#C6953B";
  ctx.lineWidth = 2.4;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(0, 74);
  ctx.lineTo(0, 0);
  ctx.lineTo(74, 0);
  ctx.stroke();

  ctx.strokeStyle = "rgba(198, 149, 59, 0.7)";
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(12, 56);
  ctx.quadraticCurveTo(14, 14, 56, 12);
  ctx.stroke();

  // Delicate laurel leaves along the corner curve
  ctx.fillStyle = "rgba(198, 149, 59, 0.58)";
  const leaves: Array<[number, number, number, number, number]> = [
    [22, 22, 9, 4, -Math.PI / 4],
    [39, 14, 8, 3.6, -0.22],
    [14, 39, 8, 3.6, -1.35],
    [57, 10, 6.5, 3, -0.1],
    [10, 57, 6.5, 3, -1.48],
  ];
  for (const [lx, ly, rx, ry, rot] of leaves) {
    ctx.beginPath();
    ctx.ellipse(lx, ly, rx, ry, rot, 0, Math.PI * 2);
    ctx.fill();
  }

  // Tiny warm gold corner stud
  ctx.fillStyle = "#B68228";
  ctx.beginPath();
  ctx.arc(7, 7, 3.2, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

/**
 * Renders the museum-grade 1200x1500 Gilded Guardian Certificate onto a Canvas 2D context.
 */
export async function renderGuardianCertificateCanvas(
  userPet: PetProfile,
  buddy: ShelterBuddy,
  locale: Locale
): Promise<HTMLCanvasElement | null> {
  const W = 1200;
  const H = 1500;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  const { userName, buddyName } = resolveDisplayPetNames(userPet, buddy, locale);
  const certNo = computeGuardianCertNumber(userPet, buddy);
  const vow = getGuardianVow(locale);
  const copy = getGuardianCertificateCopy(locale);
  const shelterRegion = locale === "zh" ? buddy.shelterRegionZh : buddy.shelterRegion;

  const userPhotoUrl =
    userPet.photoDataUrl ?? (MEDIA_ASSETS_ENABLED ? PET_MEDIA_SLOTS[userPet.id]?.portraitUrl : null) ?? null;
  const buddyPhotoUrl =
    (MEDIA_ASSETS_ENABLED ? PET_MEDIA_SLOTS[buddy.id]?.portraitUrl : null) ?? null;

  const [userImg, buddyImg] = await Promise.all([
    userPhotoUrl ? loadImage(userPhotoUrl) : Promise.resolve(null),
    buddyPhotoUrl ? loadImage(buddyPhotoUrl) : Promise.resolve(null),
  ]);

  // 1. Rich cream cotton-paper stationery background + gentle archival vignette
  const paperGrad = ctx.createRadialGradient(W * 0.5, H * 0.36, 120, W * 0.5, H * 0.5, H * 0.72);
  paperGrad.addColorStop(0, "#FFFDF7");
  paperGrad.addColorStop(0.62, "#F9F3E6");
  paperGrad.addColorStop(1, "#EFE4CE");
  ctx.fillStyle = paperGrad;
  ctx.fillRect(0, 0, W, H);

  // Deterministic subtle cotton-paper linen speckles (reproducible, soft tactile warmth)
  let rng = 133742;
  const nextRand = () => {
    rng = (Math.imul(rng, 1664525) + 1013904223) >>> 0;
    return rng / 0xffffffff;
  };
  ctx.save();
  for (let i = 0; i < 650; i++) {
    const sx = nextRand() * W;
    const sy = nextRand() * H;
    const sr = 0.6 + nextRand() * 1.4;
    ctx.fillStyle = i % 2 === 0 ? "rgba(164, 134, 86, 0.06)" : "rgba(255, 255, 255, 0.24)";
    ctx.beginPath();
    ctx.arc(sx, sy, sr, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Subtle sunlit radial halo behind top emblem
  const topGlow = ctx.createRadialGradient(W / 2, 230, 20, W / 2, 230, 390);
  topGlow.addColorStop(0, "rgba(244, 210, 132, 0.26)");
  topGlow.addColorStop(1, "rgba(244, 210, 132, 0)");
  ctx.fillStyle = topGlow;
  ctx.fillRect(0, 0, W, 620);

  // 2. Layered warm gold hairline double border + botanical corner flourishes
  const outerGrad = ctx.createLinearGradient(44, 44, W - 44, H - 44);
  outerGrad.addColorStop(0, "#D8AC52");
  outerGrad.addColorStop(0.35, "#A87928");
  outerGrad.addColorStop(0.65, "#E0BC6D");
  outerGrad.addColorStop(1, "#9B6D21");

  drawRoundedRect(ctx, 44, 44, W - 88, H - 88, 22);
  ctx.strokeStyle = outerGrad;
  ctx.lineWidth = 3.5;
  ctx.stroke();

  drawRoundedRect(ctx, 62, 62, W - 124, H - 124, 14);
  ctx.strokeStyle = "rgba(198, 149, 59, 0.55)";
  ctx.lineWidth = 1.5;
  ctx.stroke();

  drawCornerBotanicalFiligree(ctx, 76, 76, 1, 1);
  drawCornerBotanicalFiligree(ctx, W - 76, 76, -1, 1);
  drawCornerBotanicalFiligree(ctx, 76, H - 76, 1, -1);
  drawCornerBotanicalFiligree(ctx, W - 76, H - 76, -1, -1);

  // 3. Top editorial crest & certificate title
  ctx.save();
  ctx.fillStyle = "#C6953B";
  // Four-point starlight crest centered at top
  ctx.beginPath();
  ctx.moveTo(W / 2, 114);
  ctx.quadraticCurveTo(W / 2, 132, W / 2 + 18, 132);
  ctx.quadraticCurveTo(W / 2, 132, W / 2, 150);
  ctx.quadraticCurveTo(W / 2, 132, W / 2 - 18, 132);
  ctx.quadraticCurveTo(W / 2, 132, W / 2, 114);
  ctx.closePath();
  ctx.fill();

  // Flanking gold hairlines
  ctx.strokeStyle = "rgba(198, 149, 59, 0.58)";
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(W / 2 - 150, 132);
  ctx.lineTo(W / 2 - 34, 132);
  ctx.moveTo(W / 2 + 34, 132);
  ctx.lineTo(W / 2 + 150, 132);
  ctx.stroke();

  ctx.textAlign = "center";
  ctx.fillStyle = "#6F5422";
  ctx.font = "700 21px 'Plus Jakarta Sans', sans-serif";
  ctx.fillText(copy.archiveKicker, W / 2, 186);

  ctx.fillStyle = "#182A22";
  ctx.font = "700 66px 'Fraunces', Georgia, serif";
  ctx.fillText(copy.mainTitle, W / 2, 264, W - 220);

  // Deterministic preview certificate plaque (honest preview disclosure)
  const plaqueText = formatGuardianCertPlaque(certNo, locale);
  ctx.font = "700 20px 'Plus Jakarta Sans', sans-serif";
  const plaqueW = Math.min(540, ctx.measureText(plaqueText).width + 54);
  const plaqueH = 42;
  drawRoundedRect(ctx, W / 2 - plaqueW / 2, 290, plaqueW, plaqueH, 21);
  ctx.fillStyle = "rgba(237, 223, 192, 0.72)";
  ctx.fill();
  ctx.strokeStyle = "rgba(186, 138, 48, 0.7)";
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = "#6C4A12";
  ctx.fillText(plaqueText, W / 2, 318);
  ctx.restore();

  // 4. Dual Brass-Rimmed Portrait Medallions + Center Crimson Heart (#D11A3B)
  const medY = 556;
  const medR = 158;
  const leftCx = W / 2 - 210;
  const rightCx = W / 2 + 210;

  const drawBrassMedallion = (opts: {
    cx: number;
    img: HTMLImageElement | null;
    fallbackColor: string;
    name: string;
    caption: string;
    swatches: [string, string, string];
    pill?: string;
  }) => {
    ctx.save();
    // Soft ambient shadow
    ctx.shadowColor = "rgba(24, 42, 34, 0.18)";
    ctx.shadowBlur = 32;
    ctx.shadowOffsetY = 14;
    ctx.beginPath();
    ctx.arc(opts.cx, medY, medR + 14, 0, Math.PI * 2);
    const brassGrad = ctx.createLinearGradient(
      opts.cx - medR,
      medY - medR,
      opts.cx + medR,
      medY + medR
    );
    brassGrad.addColorStop(0, "#F2D798");
    brassGrad.addColorStop(0.32, "#C9953B");
    brassGrad.addColorStop(0.68, "#EBD09B");
    brassGrad.addColorStop(1, "#996B20");
    ctx.fillStyle = brassGrad;
    ctx.fill();
    ctx.restore();

    // Inner cream mat ring
    ctx.beginPath();
    ctx.arc(opts.cx, medY, medR + 6, 0, Math.PI * 2);
    ctx.fillStyle = "#FFFDF8";
    ctx.fill();

    // Portrait image or fallback color fill
    if (opts.img) {
      drawCoverCircleImage(ctx, opts.img, opts.cx, medY, medR, 0.2);
    } else {
      ctx.beginPath();
      ctx.arc(opts.cx, medY, medR, 0, Math.PI * 2);
      ctx.fillStyle = opts.fallbackColor;
      ctx.fill();
    }

    // Crisp hairline inner rim
    ctx.beginPath();
    ctx.arc(opts.cx, medY, medR, 0, Math.PI * 2);
    ctx.strokeStyle = "rgba(24, 42, 34, 0.12)";
    ctx.lineWidth = 2;
    ctx.stroke();

    // Optional wait-days terracotta pill anchored cleanly at bottom edge of shelter medallion
    if (opts.pill) {
      ctx.save();
      ctx.font = "700 20px 'Plus Jakarta Sans', sans-serif";
      const pw = Math.min(250, ctx.measureText(opts.pill).width + 34);
      const ph = 36;
      const px = opts.cx - pw / 2;
      const py = medY + medR - 18;
      ctx.shadowColor = "rgba(24, 42, 34, 0.24)";
      ctx.shadowBlur = 12;
      ctx.shadowOffsetY = 4;
      drawRoundedRect(ctx, px, py, pw, ph, 18);
      ctx.fillStyle = "#B63D1E";
      ctx.fill();
      ctx.shadowColor = "transparent";
      ctx.strokeStyle = "#FFFDF7";
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.fillStyle = "#FFFDF7";
      ctx.textAlign = "center";
      ctx.fillText(opts.pill, opts.cx, py + 25, pw - 16);
      ctx.restore();
    }

    // Name + swatches + role below medallion
    ctx.save();
    ctx.textAlign = "center";
    ctx.fillStyle = "#182A22";
    ctx.font = "700 38px 'Fraunces', Georgia, serif";
    ctx.fillText(opts.name, opts.cx, medY + medR + 68, 340);

    // Three coat dots centered under name
    const dotY = medY + medR + 96;
    opts.swatches.forEach((col, i) => {
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(opts.cx - 22 + i * 22, dotY, 6.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#FFFDF8";
      ctx.lineWidth = 1.8;
      ctx.stroke();
    });

    ctx.fillStyle = "#52635A";
    ctx.font = "600 20px 'Plus Jakarta Sans', sans-serif";
    ctx.fillText(opts.caption, opts.cx, medY + medR + 132, 360);
    ctx.restore();
  };

  drawBrassMedallion({
    cx: leftCx,
    img: userImg,
    fallbackColor: userPet.palette.secondary,
    name: userName,
    caption: copy.userRoleCaption,
    swatches: [userPet.palette.primary, userPet.palette.secondary, userPet.palette.accent],
  });

  drawBrassMedallion({
    cx: rightCx,
    img: buddyImg,
    fallbackColor: buddy.palette.secondary,
    name: buddyName,
    caption: copy.buddyRoleCaption,
    swatches: [buddy.palette.primary, buddy.palette.secondary, buddy.palette.accent],
    pill: formatGuardianWaitBadge(buddy.waitDays, locale),
  });

  // Center Crimson Heart (#D11A3B) Connector Ring
  ctx.save();
  ctx.shadowColor = "rgba(24, 42, 34, 0.2)";
  ctx.shadowBlur = 18;
  ctx.shadowOffsetY = 6;
  ctx.beginPath();
  ctx.arc(W / 2, medY, 44, 0, Math.PI * 2);
  ctx.fillStyle = "#FFFDF7";
  ctx.fill();
  ctx.shadowColor = "transparent";
  ctx.lineWidth = 3.5;
  ctx.strokeStyle = "#C9953B";
  ctx.stroke();

  ctx.fillStyle = "#D11A3B";
  ctx.font = "700 44px 'Plus Jakarta Sans', sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("♥", W / 2, medY + 3);
  ctx.restore();

  // 5. Ornamental Divider + Warm 2-Line Vow & Pairing Dedication
  const divY = 892;
  ctx.save();
  ctx.strokeStyle = "rgba(198, 149, 59, 0.5)";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(130, divY);
  ctx.lineTo(W / 2 - 28, divY);
  ctx.moveTo(W / 2 + 28, divY);
  ctx.lineTo(W - 130, divY);
  ctx.stroke();

  ctx.fillStyle = "#C6953B";
  ctx.beginPath();
  ctx.moveTo(W / 2, divY - 8);
  ctx.lineTo(W / 2 + 8, divY);
  ctx.lineTo(W / 2, divY + 8);
  ctx.lineTo(W / 2 - 8, divY);
  ctx.closePath();
  ctx.fill();

  ctx.textAlign = "center";
  ctx.fillStyle = "#20332A";
  ctx.font = "italic 600 29px 'Fraunces', Georgia, serif";
  ctx.fillText(vow.line1, W / 2, 954, W - 200);
  ctx.fillText(vow.line2, W / 2, 998, W - 200);

  ctx.fillStyle = "#5B6A61";
  ctx.font = "600 21px 'Plus Jakarta Sans', sans-serif";
  const dedicationLine = formatGuardianDedication(userName, buddyName, shelterRegion, locale);
  ctx.fillText(dedicationLine, W / 2, 1052, W - 180);
  ctx.restore();

  // 6. Bottom Keepsake Band: 3D Embossed Wax Seal + Brushed Brass Metallic Nameplate + Crisp Scannable QR Card
  const bandTop = 1106;

  // 6a. Brushed Brass Metallic Nameplate (center-left)
  const plateX = 276;
  const plateY = bandTop + 56;
  const plateW = 540;
  const plateH = 148;
  ctx.save();
  ctx.shadowColor = "rgba(56, 38, 12, 0.22)";
  ctx.shadowBlur = 24;
  ctx.shadowOffsetY = 10;
  drawRoundedRect(ctx, plateX, plateY, plateW, plateH, 18);
  const plateGrad = ctx.createLinearGradient(plateX, plateY, plateX + plateW, plateY + plateH);
  plateGrad.addColorStop(0, "#FBF2D8");
  plateGrad.addColorStop(0.28, "#EAD093");
  plateGrad.addColorStop(0.55, "#F6E4B8");
  plateGrad.addColorStop(0.84, "#D4A753");
  plateGrad.addColorStop(1, "#BA8832");
  ctx.fillStyle = plateGrad;
  ctx.fill();
  ctx.shadowColor = "transparent";

  // Top specular brass edge + engraved inner frame
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = "#9E6E20";
  ctx.stroke();

  drawRoundedRect(ctx, plateX + 9, plateY + 9, plateW - 18, plateH - 18, 11);
  ctx.lineWidth = 1.25;
  ctx.strokeStyle = "rgba(122, 82, 18, 0.45)";
  ctx.stroke();

  // Corner brass rivets
  const rivets: Array<[number, number]> = [
    [plateX + 20, plateY + 20],
    [plateX + plateW - 20, plateY + 20],
    [plateX + 20, plateY + plateH - 20],
    [plateX + plateW - 20, plateY + plateH - 20],
  ];
  for (const [rx, ry] of rivets) {
    ctx.beginPath();
    ctx.arc(rx, ry, 4, 0, Math.PI * 2);
    ctx.fillStyle = "#8C5D16";
    ctx.fill();
    ctx.beginPath();
    ctx.arc(rx - 1, ry - 1, 1.4, 0, Math.PI * 2);
    ctx.fillStyle = "#FFF7DF";
    ctx.fill();
  }

  // Engraved dual-pet nameplate title with crisp #D11A3B heart
  ctx.textAlign = "center";
  ctx.fillStyle = "#5F3E0A";
  ctx.font = "700 17px 'Plus Jakarta Sans', sans-serif";
  ctx.fillText(copy.nameplateKicker, plateX + plateW / 2 + 16, plateY + 42);

  // UX-R11-04: Proportional font sizing + dedicated horizontal breathing room around the crimson heart
  const maxNameW = plateW - 88;
  const heartStr = "♥";
  let fontSize = 34;
  let heartGap = 14;
  let wl = 0;
  let wh = 0;
  let wr = 0;
  let totalNameW = 0;

  while (fontSize >= 22) {
    ctx.font = `700 ${fontSize}px 'Fraunces', Georgia, serif`;
    heartGap = Math.max(10, Math.round(fontSize * 0.42));
    wl = ctx.measureText(userName).width;
    wh = ctx.measureText(heartStr).width;
    wr = ctx.measureText(buddyName).width;
    totalNameW = wl + heartGap + wh + heartGap + wr;
    if (totalNameW <= maxNameW) break;
    fontSize -= 2;
  }
  const nameScale = totalNameW > maxNameW ? maxNameW / totalNameW : 1;

  ctx.save();
  ctx.translate(plateX + plateW / 2 + 16, plateY + 90);
  if (nameScale < 1) ctx.scale(nameScale, 1);
  ctx.textAlign = "left";
  const startX = -totalNameW / 2;
  ctx.fillStyle = "#182A22";
  ctx.fillText(userName, startX, 0);
  ctx.fillStyle = "#D11A3B";
  ctx.fillText(heartStr, startX + wl + heartGap, 0);
  ctx.fillStyle = "#182A22";
  ctx.fillText(buddyName, startX + wl + heartGap + wh + heartGap, 0);
  ctx.restore();

  ctx.textAlign = "center";
  ctx.fillStyle = "#5A3D0E";
  ctx.font = "600 17px 'Plus Jakarta Sans', sans-serif";
  ctx.fillText(copy.nameplateSub, plateX + plateW / 2 + 16, plateY + 124, plateW - 84);
  ctx.restore();

  // 6b. 3D Embossed Wax Seal overlapping left edge of metallic nameplate (museum document aesthetic)
  drawEmbossedWaxSealOnCanvas(ctx, 214, plateY + plateH / 2 - 4, 86, locale, {
    withRibbons: true,
    compact: false,
  });

  // 6c. Crisp Bottom-Right Scannable QR Card (258x286, pixel-snapped 6px/module QR -> CoreImage & Vision 100%)
  const qrCardW = 258;
  const qrCardH = 286;
  const qrCardX = W - 92 - qrCardW;
  const qrCardY = bandTop - 10;

  ctx.save();
  ctx.shadowColor = "rgba(24, 42, 34, 0.16)";
  ctx.shadowBlur = 20;
  ctx.shadowOffsetY = 8;
  drawRoundedRect(ctx, qrCardX, qrCardY, qrCardW, qrCardH, 18);
  ctx.fillStyle = "#FFFFFF";
  ctx.fill();
  ctx.shadowColor = "transparent";
  ctx.lineWidth = 2;
  ctx.strokeStyle = "rgba(198, 149, 59, 0.72)";
  ctx.stroke();

  const qrSize = 236;
  const qrX = qrCardX + Math.round((qrCardW - qrSize) / 2);
  const qrY = qrCardY + 10;
  drawQrCodeOnCanvas(ctx, GUARDIAN_QR_URL, qrX, qrY, qrSize, {
    quietModules: 2,
    darkColor: "#111111",
    lightColor: "#FFFFFF",
  });

  ctx.fillStyle = "#182A22";
  ctx.font = "700 18px 'Plus Jakarta Sans', sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(copy.qrCaption, qrCardX + qrCardW / 2, qrCardY + qrCardH - 16, qrCardW - 20);
  ctx.restore();

  // 7. Bottom Honesty & Verification Footer
  ctx.save();
  ctx.textAlign = "center";
  ctx.fillStyle = "#5A6B62";
  ctx.font = "600 17px 'Plus Jakarta Sans', sans-serif";
  ctx.fillText(copy.honestyFooter, W / 2, H - 82, W - 180);
  ctx.restore();

  return canvas;
}

export async function exportGuardianCertificatePng(
  userPet: PetProfile,
  buddy: ShelterBuddy,
  locale: Locale
): Promise<boolean> {
  const canvas = await renderGuardianCertificateCanvas(userPet, buddy, locale);
  if (!canvas) return false;
  const slug =
    (userPet.name || "pet")
      .toLowerCase()
      .replace(/[^a-z0-9\u4e00-\u9fa5]+/g, "-")
      .replace(/^-+|-+$/g, "") || "pet";
  const link = document.createElement("a");
  link.download = `pawcard-guardian-certificate-${slug}.png`;
  link.href = canvas.toDataURL("image/png");
  link.click();
  return true;
}
