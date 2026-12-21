import { MEDIA_ASSETS_ENABLED, PET_MEDIA_SLOTS, ROOM_PROP_SLOTS } from "../data/mediaSlots";
import type { Locale, MatchedShelterBuddy, PetProfile, PhotoFrameStyle, TierId } from "../types";

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => resolve(null);
    el.src = src;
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
  if (w <= 0 || h <= 0) return;
  const rad = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function drawIllustratedPet(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  pet: PetProfile,
  scale = 1
) {
  const { primary, secondary, accent } = pet.palette;
  const earTiltRad = ((pet.traits.shy - 50) / 50) * 0.14;
  const headDropY = pet.traits.shy > 70 ? 6 : 0;
  const eyeRadius = pet.traits.goofy > 70 ? 11.2 : 10;

  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);

  // Two-layer sunlit botanical halo behind pet
  ctx.fillStyle = secondary;
  ctx.globalAlpha = 0.65;
  ctx.beginPath();
  ctx.arc(0, 14, 140, 0, Math.PI * 2);
  ctx.fill();

  ctx.globalAlpha = 0.5;
  ctx.beginPath();
  ctx.arc(0, 14, 114, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;

  // Tail behind body (matching PetIllustrationSvg silhouettes)
  ctx.save();
  ctx.strokeStyle = primary;
  ctx.lineCap = "round";
  if (pet.species === "cat") {
    ctx.lineWidth = 19;
    ctx.beginPath();
    ctx.moveTo(64, 82);
    ctx.bezierCurveTo(116, 74, 134, 22, 111, -10);
    ctx.bezierCurveTo(100, -23, 87, -15, 94, 0);
    ctx.stroke();
  } else {
    ctx.lineWidth = 22;
    ctx.beginPath();
    ctx.moveTo(68, 76);
    ctx.bezierCurveTo(108, 60, 126, 26, 116, 2);
    ctx.stroke();
  }
  ctx.restore();

  // Body
  ctx.fillStyle = primary;
  ctx.beginPath();
  ctx.ellipse(0, 86, 86, 68, 0, 0, Math.PI * 2);
  ctx.fill();

  // Chest patch
  ctx.fillStyle = secondary;
  ctx.beginPath();
  ctx.ellipse(0, 96, 46, 42, 0, 0, Math.PI * 2);
  ctx.fill();

  // Cute front paws with subtle outline & toe lines
  for (const pawX of [-38, 38]) {
    ctx.fillStyle = secondary;
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.ellipse(pawX, 134, 21, 14, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = accent;
    ctx.lineWidth = 1.8;
    ctx.lineCap = "round";
    ctx.globalAlpha = 0.55;
    ctx.beginPath();
    ctx.moveTo(pawX - 6, 132);
    ctx.lineTo(pawX - 6, 141);
    ctx.moveTo(pawX + 6, 132);
    ctx.lineTo(pawX + 6, 141);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  // Head + Ears group
  ctx.save();
  ctx.translate(0, headDropY);

  // Ears
  if (pet.species === "cat") {
    // Left cat ear (outer + inner detail)
    ctx.save();
    ctx.translate(-58, -68);
    ctx.rotate(-earTiltRad);
    ctx.fillStyle = primary;
    ctx.beginPath();
    ctx.moveTo(-20, 34);
    ctx.lineTo(-6, -50);
    ctx.lineTo(48, -2);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = secondary;
    ctx.globalAlpha = 0.82;
    ctx.beginPath();
    ctx.moveTo(-8, 22);
    ctx.lineTo(0, -30);
    ctx.lineTo(34, 0);
    ctx.closePath();
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.restore();

    // Right cat ear (outer + inner detail)
    ctx.save();
    ctx.translate(58, -68);
    ctx.rotate(earTiltRad);
    ctx.fillStyle = primary;
    ctx.beginPath();
    ctx.moveTo(20, 34);
    ctx.lineTo(6, -50);
    ctx.lineTo(-48, -2);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = secondary;
    ctx.globalAlpha = 0.82;
    ctx.beginPath();
    ctx.moveTo(8, 22);
    ctx.lineTo(0, -30);
    ctx.lineTo(-34, 0);
    ctx.closePath();
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.restore();
  } else {
    // Dog floppy ears in accent shade
    ctx.save();
    ctx.fillStyle = accent;
    ctx.globalAlpha = 0.94;
    ctx.translate(-74, -28);
    ctx.rotate(0.24 + earTiltRad);
    ctx.beginPath();
    ctx.ellipse(-6, 12, 28, 58, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.fillStyle = accent;
    ctx.globalAlpha = 0.94;
    ctx.translate(74, -28);
    ctx.rotate(-(0.24 + earTiltRad));
    ctx.beginPath();
    ctx.ellipse(6, 12, 28, 58, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Head oval
  ctx.fillStyle = primary;
  ctx.beginPath();
  ctx.ellipse(0, -18, 84, 72, 0, 0, Math.PI * 2);
  ctx.fill();

  // Gentle forehead marking curve
  ctx.strokeStyle = accent;
  ctx.lineWidth = 4.5;
  ctx.lineCap = "round";
  ctx.globalAlpha = 0.45;
  ctx.beginPath();
  ctx.moveTo(-16, -82);
  ctx.quadraticCurveTo(0, -58, 16, -82);
  ctx.stroke();
  ctx.globalAlpha = 1;

  // Muzzle
  ctx.fillStyle = secondary;
  ctx.beginPath();
  ctx.ellipse(0, 6, 40, 29, 0, 0, Math.PI * 2);
  ctx.fill();

  // Rosy cheeks driven by cuddly trait
  ctx.fillStyle = `rgba(217, 91, 56, ${(0.16 + (pet.traits.cuddly / 100) * 0.32).toFixed(2)})`;
  ctx.beginPath();
  ctx.ellipse(-52, -4, 16, 10, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(52, -4, 16, 10, 0, 0, Math.PI * 2);
  ctx.fill();

  // Eyes
  ctx.fillStyle = "#182A22";
  ctx.beginPath();
  ctx.arc(-32, -26, eyeRadius, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(32, -26, eyeRadius, 0, Math.PI * 2);
  ctx.fill();

  // Eye sparkles
  ctx.fillStyle = "#FFFFFF";
  ctx.beginPath();
  ctx.arc(-28.5, -29.5, 3.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(35.5, -29.5, 3.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(-34, -22, 1.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(30, -22, 1.5, 0, Math.PI * 2);
  ctx.fill();

  // Whiskers for cats
  if (pet.species === "cat") {
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2.6;
    ctx.lineCap = "round";
    ctx.globalAlpha = 0.55;
    ctx.beginPath();
    ctx.moveTo(-92, -8);
    ctx.lineTo(-60, -2);
    ctx.moveTo(-95, 6);
    ctx.lineTo(-61, 6);
    ctx.moveTo(92, -8);
    ctx.lineTo(60, -2);
    ctx.moveTo(95, 6);
    ctx.lineTo(61, 6);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  // Nose
  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.ellipse(0, -2, 10, 7.2, 0, 0, Math.PI * 2);
  ctx.fill();

  // Smile + playful tongue peek when goofy > 75
  ctx.strokeStyle = accent;
  ctx.lineWidth = 3.6;
  ctx.lineCap = "round";
  if (pet.traits.goofy > 72) {
    ctx.beginPath();
    ctx.moveTo(-13, 9);
    ctx.quadraticCurveTo(0, 24, 13, 9);
    ctx.stroke();
    if (pet.traits.goofy > 75) {
      ctx.fillStyle = "#E6776B";
      ctx.beginPath();
      ctx.ellipse(0, 20, 7.2, 8.5, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    ctx.beginPath();
    ctx.moveTo(-12, 9);
    ctx.quadraticCurveTo(-6, 16, 0, 9);
    ctx.quadraticCurveTo(6, 16, 12, 9);
    ctx.stroke();
  }

  ctx.restore();
  ctx.restore();
}

function drawCoverImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  dx: number,
  dy: number,
  dw: number,
  dh: number,
  focusY = 0.5
) {
  const iw = img.naturalWidth || img.width;
  const ih = img.naturalHeight || img.height;
  if (!iw || !ih) return;
  const srcRatio = iw / ih;
  const dstRatio = dw / dh;
  let sx = 0;
  let sy = 0;
  let sw = iw;
  let sh = ih;
  if (srcRatio > dstRatio) {
    sw = ih * dstRatio;
    sx = (iw - sw) / 2;
  } else {
    sh = iw / dstRatio;
    sy = (ih - sh) * focusY;
  }
  ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
}

export interface ExportPawCardOptions {
  photoFrameStyle?: PhotoFrameStyle;
  locale?: Locale;
}

export async function renderPawCardCanvas(
  pet: PetProfile,
  match: MatchedShelterBuddy | null,
  unlockedTiers: Set<TierId>,
  options: ExportPawCardOptions = {}
): Promise<HTMLCanvasElement | null> {
  const { photoFrameStyle = "rounded", locale = "en" } = options;
  const width = 900;
  const height = 1125;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  const hasSeasonal = unlockedTiers.has("seasonal_frame");
  const hasDecor = unlockedTiers.has("cozy_decor");
  const hasGuardian = unlockedTiers.has("guardian_seal");

  // Outer card paper background
  ctx.fillStyle = "#FBFBF7";
  ctx.fillRect(0, 0, width, height);

  // Subtle decorative botanical border
  drawRoundedRect(ctx, 28, 28, width - 56, height - 56, 36);
  ctx.fillStyle = "#FFFFFF";
  ctx.fill();
  ctx.lineWidth = hasSeasonal ? 6 : 2;
  ctx.strokeStyle = hasSeasonal ? "#D99326" : "#DCE5DD";
  ctx.stroke();

  if (hasSeasonal) {
    drawRoundedRect(ctx, 44, 44, width - 88, height - 88, 26);
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = "rgba(217, 147, 38, 0.5)";
    ctx.stroke();

    // Soft decorative blossom accents strictly in outer bottom corners (zero overlap with header/swatches)
    const outerCornerPetals: Array<[number, number, number]> = [
      [68, 1068, 0.45],
      [832, 1068, -0.45],
    ];
    for (const [px, py, rot] of outerCornerPetals) {
      ctx.fillStyle = "rgba(240, 166, 135, 0.55)";
      ctx.beginPath();
      ctx.ellipse(px, py, 11, 6.5, rot, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Header brand + pet name
  ctx.fillStyle = "#4A5D53";
  ctx.font = "600 24px 'Plus Jakarta Sans', sans-serif";
  ctx.fillText(
    locale === "zh" ? "爪迹藏卡 · 纪念珍藏版" : "PawCard · Keepsake Edition",
    76,
    102
  );

  ctx.fillStyle = "#182A22";
  ctx.font = "700 56px 'Fraunces', Georgia, serif";
  ctx.fillText(pet.name || (locale === "zh" ? "麻薯" : "Mochi"), 76, 170, 580);

  // Palette swatches top-right
  const swatches = [pet.palette.primary, pet.palette.secondary, pet.palette.accent];
  swatches.forEach((hex, idx) => {
    ctx.fillStyle = hex;
    ctx.beginPath();
    ctx.arc(width - 170 + idx * 42, 138, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#FFFFFF";
    ctx.lineWidth = 3;
    ctx.stroke();
  });

  // Main portrait stage
  drawRoundedRect(ctx, 76, 206, width - 152, 460, 28);
  ctx.fillStyle = "#F1F5F0";
  ctx.fill();
  if (hasSeasonal) {
    ctx.strokeStyle = "rgba(217, 147, 38, 0.4)";
    ctx.lineWidth = 3;
    ctx.stroke();

    // Soft floating blossoms strictly inside safe stage corners (away from title, swatches & guardian seal)
    const stageCornerPetals: Array<[number, number, number]> = [
      [104, 234, 0.5],
      [130, 224, -0.35],
      [794, 234, -0.5],
      [768, 224, 0.35],
      [104, 638, -0.45],
      [132, 646, 0.35],
    ];
    for (const [px, py, rot] of stageCornerPetals) {
      ctx.fillStyle = "rgba(240, 166, 135, 0.58)";
      ctx.beginPath();
      ctx.ellipse(px, py, 12, 7, rot, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  if (pet.photoDataUrl) {
    const img = await loadImage(pet.photoDataUrl);
    if (img) {
      if (photoFrameStyle === "circle") {
        // Soft sunlit backdrop behind centered circular cameo portrait
        const cx = width / 2;
        const cy = 436;
        const radius = 192;

        ctx.save();
        ctx.fillStyle = pet.palette.secondary;
        ctx.globalAlpha = 0.42;
        ctx.beginPath();
        ctx.arc(cx, cy, radius + 24, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;

        // Crisp circular clipped photo (center-cropped)
        ctx.save();
        ctx.beginPath();
        ctx.arc(cx, cy, radius, 0, Math.PI * 2);
        ctx.clip();
        drawCoverImage(ctx, img, cx - radius, cy - radius, radius * 2, radius * 2);
        ctx.restore();

        // Warm stationery double ring
        ctx.strokeStyle = "#FFFFFF";
        ctx.lineWidth = 10;
        ctx.beginPath();
        ctx.arc(cx, cy, radius, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = hasSeasonal ? "#D99326" : "#DCE5DD";
        ctx.lineWidth = hasSeasonal ? 4 : 2.5;
        ctx.beginPath();
        ctx.arc(cx, cy, radius + 7, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      } else {
        // Full-bleed rounded stationery photo frame cleanly centered inside stage
        const fx = 104;
        const fy = 228;
        const fw = width - 208;
        const fh = 416;

        ctx.save();
        drawRoundedRect(ctx, fx - 8, fy - 8, fw + 16, fh + 16, 30);
        ctx.fillStyle = "#FFFFFF";
        ctx.fill();
        ctx.strokeStyle = hasSeasonal ? "#D99326" : "#DCE5DD";
        ctx.lineWidth = hasSeasonal ? 4 : 2.5;
        ctx.stroke();

        drawRoundedRect(ctx, fx, fy, fw, fh, 24);
        ctx.clip();
        drawCoverImage(ctx, img, fx, fy, fw, fh);
        ctx.restore();
      }
    } else {
      drawIllustratedPet(ctx, width / 2, 428, pet, 1);
    }
  } else {
    const presetSlot = MEDIA_ASSETS_ENABLED ? PET_MEDIA_SLOTS[pet.id] : undefined;
    const presetImg = presetSlot ? await loadImage(presetSlot.portraitUrl) : null;
    if (presetImg) {
      ctx.save();
      drawRoundedRect(ctx, 76, 206, width - 152, 460, 28);
      ctx.clip();
      drawCoverImage(ctx, presetImg, 76, 206, width - 152, 460, 0.12);
      ctx.restore();
    } else {
      drawIllustratedPet(ctx, width / 2, 428, pet, 1);
    }
  }

  // Real pressed sakura & matte-gold frame overlay when $2 Seasonal Blossom Frame is unlocked
  if (hasSeasonal && MEDIA_ASSETS_ENABLED && ROOM_PROP_SLOTS["prop-blossom-frame"]) {
    const blossomImg = await loadImage(ROOM_PROP_SLOTS["prop-blossom-frame"].imageUrl);
    if (blossomImg) {
      ctx.save();
      drawRoundedRect(ctx, 76, 206, width - 152, 460, 28);
      ctx.clip();
      ctx.drawImage(blossomImg, -36, 138, width + 72, 596);
      ctx.restore();
    }
  }

  // $3 Paired Keepsake Ribbon inside the portrait stage bottom-left when unlocked
  if (hasDecor && match) {
    const petLabel = pet.name || (locale === "zh" ? "麻薯" : "Mochi");
    const buddyLabel = locale === "zh" ? match.buddy.nameZh : match.buddy.name;
    const badgeLabel =
      locale === "zh"
        ? `♥ 专属双宠印记 · ${petLabel} & ${buddyLabel}`
        : `♥ Paired Keepsake · ${petLabel} & ${buddyLabel}`;
    ctx.save();
    drawRoundedRect(ctx, 98, 600, 470, 46, 23);
    ctx.fillStyle = "rgba(251, 247, 236, 0.94)";
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = "#D99326";
    ctx.stroke();
    ctx.fillStyle = "#7D4E0D";
    ctx.font = "700 18px 'Plus Jakarta Sans', sans-serif";
    ctx.fillText(badgeLabel, 118, 630, 430);
    ctx.restore();
  }

  // Guardian Wax Seal if unlocked (generous inner cream ring margin around text)
  if (hasGuardian) {
    const sealX = width - 146;
    const sealY = 596;
    ctx.save();
    ctx.fillStyle = "#D95B38";
    ctx.beginPath();
    ctx.arc(sealX, sealY, 60, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#F7D9B4";
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(sealX, sealY, 50, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = "#FFF9F2";
    ctx.textAlign = "center";
    if (locale === "zh") {
      ctx.font = "700 14px 'Plus Jakarta Sans', sans-serif";
      ctx.fillText("30天", sealX, sealY - 5, 82);
      ctx.fillText("守护印章", sealX, sealY + 15, 82);
    } else {
      ctx.font = "700 12.5px 'Plus Jakarta Sans', sans-serif";
      ctx.fillText("30-DAY", sealX, sealY - 5, 80);
      ctx.fillText("GUARDIAN", sealX, sealY + 13, 80);
    }
    ctx.textAlign = "left";
    ctx.restore();
  }

  // Personality radar bars
  const traits = [
    { label: locale === "zh" ? "调皮活力" : "Goofy", value: pet.traits.goofy },
    { label: locale === "zh" ? "害羞慢热" : "Shy", value: pet.traits.shy },
    { label: locale === "zh" ? "粘人贴贴" : "Cuddly", value: pet.traits.cuddly },
  ];
  traits.forEach((t, i) => {
    const y = 735 + i * 62;
    ctx.fillStyle = "#182A22";
    ctx.font = "600 24px 'Plus Jakarta Sans', sans-serif";
    ctx.fillText(t.label, 76, y);

    ctx.fillStyle = "#4A5D53";
    ctx.textAlign = "right";
    ctx.fillText(`${t.value}%`, width - 76, y);
    ctx.textAlign = "left";

    drawRoundedRect(ctx, 76, y + 14, width - 152, 16, 8);
    ctx.fillStyle = "#E6EDE7";
    ctx.fill();

    if (t.value > 0) {
      const clampedVal = Math.min(100, Math.max(0, t.value));
      const fillW = ((width - 152) * clampedVal) / 100;
      drawRoundedRect(ctx, 76, y + 14, fillW, 16, Math.min(8, fillW / 2));
      ctx.fillStyle = i === 0 ? "#D95B38" : i === 1 ? "#2F7A54" : "#D99326";
      ctx.fill();
    }
  });

  // Footer shelter buddy dedication (strictly bounded inside rounded card padding)
  const footerX = 76;
  const footerW = width - 152;
  const footerPadX = 32;
  const footerMaxTextW = footerW - footerPadX * 2;
  drawRoundedRect(ctx, footerX, 940, footerW, 114, 20);
  ctx.fillStyle = "#F1F5F0";
  ctx.fill();

  ctx.fillStyle = "#182A22";
  ctx.font = "700 22px 'Plus Jakarta Sans', sans-serif";
  const matchLine = match
    ? locale === "zh"
      ? `同款缘分小伙伴：${match.buddy.nameZh}（契合度 ${Math.round(match.matchScore * 100)}%）`
      : `Lookalike Shelter Buddy: ${match.buddy.name} (${Math.round(match.matchScore * 100)}% match)`
    : locale === "zh"
    ? "100% 浏览器本地精制纪念藏卡"
    : "Crafted 100% locally in your browser";
  ctx.fillText(matchLine, footerX + footerPadX, 986, footerMaxTextW);

  ctx.fillStyle = "#4A5D53";
  ctx.font = "500 17px 'Plus Jakarta Sans', sans-serif";
  const subLine =
    locale === "zh"
      ? "照片永不离开你的设备 · 点亮等待更久的收容所小伙伴"
      : "Your photo never left your device · Supporting long-stay shelter companions";
  ctx.fillText(subLine, footerX + footerPadX, 1022, footerMaxTextW);

  return canvas;
}

export async function exportPawCardPng(
  pet: PetProfile,
  match: MatchedShelterBuddy | null,
  unlockedTiers: Set<TierId>,
  options: ExportPawCardOptions = {}
): Promise<void> {
  const canvas = await renderPawCardCanvas(pet, match, unlockedTiers, options);
  if (!canvas) return;
  const link = document.createElement("a");
  const slug = (pet.name || "pet")
    .toLowerCase()
    .replace(/[^a-z0-9\u4e00-\u9fa5]+/g, "-")
    .replace(/^-+|-+$/g, "") || "pet";
  link.download = `pawcard-${slug}.png`;
  link.href = canvas.toDataURL("image/png");
  link.click();
}
