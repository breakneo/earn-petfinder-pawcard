import type { Locale, MatchedShelterBuddy, PetProfile, PhotoFrameStyle, TierId } from "../types";

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawIllustratedPet(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  pet: PetProfile
) {
  const { primary, secondary, accent } = pet.palette;

  // Soft sunlit halo behind pet
  ctx.save();
  ctx.fillStyle = secondary;
  ctx.beginPath();
  ctx.arc(cx, cy + 16, 138, 0, Math.PI * 2);
  ctx.fill();

  // Body
  ctx.fillStyle = primary;
  ctx.beginPath();
  ctx.ellipse(cx, cy + 88, 92, 74, 0, 0, Math.PI * 2);
  ctx.fill();

  // Chest patch
  ctx.fillStyle = secondary;
  ctx.beginPath();
  ctx.ellipse(cx, cy + 98, 48, 44, 0, 0, Math.PI * 2);
  ctx.fill();

  // Ears
  ctx.fillStyle = primary;
  if (pet.species === "cat") {
    ctx.beginPath();
    ctx.moveTo(cx - 78, cy - 26);
    ctx.lineTo(cx - 56, cy - 114);
    ctx.lineTo(cx - 12, cy - 58);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(cx + 78, cy - 26);
    ctx.lineTo(cx + 56, cy - 114);
    ctx.lineTo(cx + 12, cy - 58);
    ctx.closePath();
    ctx.fill();
  } else {
    ctx.beginPath();
    ctx.ellipse(cx - 86, cy - 12, 30, 62, 0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(cx + 86, cy - 12, 30, 62, -0.25, 0, Math.PI * 2);
    ctx.fill();
  }

  // Head
  ctx.fillStyle = primary;
  ctx.beginPath();
  ctx.ellipse(cx, cy - 14, 86, 74, 0, 0, Math.PI * 2);
  ctx.fill();

  // Muzzle
  ctx.fillStyle = secondary;
  ctx.beginPath();
  ctx.ellipse(cx, cy + 10, 42, 30, 0, 0, Math.PI * 2);
  ctx.fill();

  // Eyes
  ctx.fillStyle = "#182A22";
  ctx.beginPath();
  ctx.arc(cx - 32, cy - 22, 10, 0, Math.PI * 2);
  ctx.arc(cx + 32, cy - 22, 10, 0, Math.PI * 2);
  ctx.fill();

  // Eye sparkles
  ctx.fillStyle = "#FFFFFF";
  ctx.beginPath();
  ctx.arc(cx - 29, cy - 25, 3.5, 0, Math.PI * 2);
  ctx.arc(cx + 35, cy - 25, 3.5, 0, Math.PI * 2);
  ctx.fill();

  // Rosy cheeks driven by cuddly trait
  ctx.fillStyle = `rgba(217, 91, 56, ${0.18 + (pet.traits.cuddly / 100) * 0.28})`;
  ctx.beginPath();
  ctx.ellipse(cx - 52, cy - 2, 16, 10, 0, 0, Math.PI * 2);
  ctx.ellipse(cx + 52, cy - 2, 16, 10, 0, 0, Math.PI * 2);
  ctx.fill();

  // Nose & gentle smile
  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.ellipse(cx, cy + 2, 10, 7, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = accent;
  ctx.lineWidth = 4;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.arc(cx - 9, cy + 12, 9, 0.1 * Math.PI, 0.9 * Math.PI);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx + 9, cy + 12, 9, 0.1 * Math.PI, 0.9 * Math.PI);
  ctx.stroke();
  ctx.restore();
}

function drawCoverImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  dx: number,
  dy: number,
  dw: number,
  dh: number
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
    sy = (ih - sh) / 2;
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

    // Soft floating blossoms in corners
    const petals = [
      [110, 120, 0.5],
      [790, 130, -0.4],
      [760, 210, 0.7],
      [135, 620, -0.5],
      [775, 600, 0.6],
      [165, 195, -0.3],
    ];
    for (const [px, py, rot] of petals) {
      ctx.fillStyle = "rgba(240, 166, 135, 0.55)";
      ctx.beginPath();
      ctx.ellipse(px, py, 14, 8, rot, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Header brand + pet name
  ctx.fillStyle = "#4A5D53";
  ctx.font = "600 24px 'Plus Jakarta Sans', sans-serif";
  ctx.fillText(
    locale === "zh" ? "PawCard · 爪迹纪念藏卡" : "PawCard · Keepsake Edition",
    76,
    102
  );

  ctx.fillStyle = "#182A22";
  ctx.font = "700 56px 'Fraunces', Georgia, serif";
  ctx.fillText(pet.name || (locale === "zh" ? "麻薯" : "Mochi"), 76, 170);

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
  }

  if (pet.photoDataUrl) {
    const img = await new Promise<HTMLImageElement | null>((resolve) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => resolve(null);
      el.src = pet.photoDataUrl!;
    });
    if (img) {
      if (photoFrameStyle === "circle") {
        // Soft sunlit backdrop behind centered circular cameo portrait
        const cx = 315;
        const cy = 436;
        const radius = 178;

        ctx.save();
        ctx.fillStyle = pet.palette.secondary;
        ctx.globalAlpha = 0.45;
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
        // Rounded stationery photo frame with crisp mat border
        const fx = 112;
        const fy = 238;
        const fw = 380;
        const fh = 396;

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

      // Live illustrated companion medallion beside the user's photo
      drawIllustratedPet(ctx, 668, 436, pet);
    } else {
      drawIllustratedPet(ctx, width / 2, 435, pet);
    }
  } else {
    drawIllustratedPet(ctx, width / 2, 435, pet);
  }

  // Guardian Wax Seal if unlocked
  if (hasGuardian) {
    ctx.save();
    ctx.fillStyle = "#D95B38";
    ctx.beginPath();
    ctx.arc(width - 148, 600, 56, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#F7D9B4";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(width - 148, 600, 44, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = "#FFF9F2";
    ctx.font = "700 16px 'Plus Jakarta Sans', sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(locale === "zh" ? "30天守护" : "30-DAY", width - 148, 594);
    ctx.fillText(locale === "zh" ? "印章" : "GUARDIAN", width - 148, 616);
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

    drawRoundedRect(ctx, 76, y + 14, ((width - 152) * t.value) / 100, 16, 8);
    ctx.fillStyle = i === 0 ? "#D95B38" : i === 1 ? "#2F7A54" : "#D99326";
    ctx.fill();
  });

  // Footer shelter buddy dedication
  drawRoundedRect(ctx, 76, 940, width - 152, 114, 20);
  ctx.fillStyle = "#F1F5F0";
  ctx.fill();

  ctx.fillStyle = "#182A22";
  ctx.font = "700 24px 'Plus Jakarta Sans', sans-serif";
  const matchLine = match
    ? locale === "zh"
      ? `同款缘分小伙伴：${match.buddy.nameZh}（契合度 ${Math.round(match.matchScore * 100)}%）`
      : `Lookalike Shelter Buddy: ${match.buddy.name} (${Math.round(match.matchScore * 100)}% match)`
    : locale === "zh"
    ? "100% 浏览器本地精制纪念藏卡"
    : "Crafted 100% locally in your browser";
  ctx.fillText(matchLine, 108, 988);

  ctx.fillStyle = "#4A5D53";
  ctx.font = "500 20px 'Plus Jakarta Sans', sans-serif";
  ctx.fillText(
    locale === "zh"
      ? "照片永不离开你的设备 · 点亮等待更久的收容所小伙伴"
      : "Your photo never left your device · Supporting long-stay shelter companions",
    108,
    1024
  );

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
