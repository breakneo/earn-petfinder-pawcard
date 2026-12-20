import type { MatchedShelterBuddy, PetProfile, TierId } from "../types";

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

export async function exportPawCardPng(
  pet: PetProfile,
  match: MatchedShelterBuddy | null,
  unlockedTiers: Set<TierId>
): Promise<void> {
  const width = 900;
  const height = 1125;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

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
    ctx.lineWidth = 2;
    ctx.strokeStyle = "rgba(217, 147, 38, 0.45)";
    ctx.stroke();

    // Soft floating blossoms in corners
    const petals = [
      [110, 120], [790, 130], [760, 210], [135, 620], [775, 600],
    ];
    for (const [px, py] of petals) {
      ctx.fillStyle = "rgba(240, 166, 135, 0.45)";
      ctx.beginPath();
      ctx.ellipse(px, py, 14, 8, 0.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Header brand + pet name
  ctx.fillStyle = "#4A5D53";
  ctx.font = "600 24px 'Plus Jakarta Sans', sans-serif";
  ctx.fillText("PawCard · Keepsake Edition", 76, 102);

  ctx.fillStyle = "#182A22";
  ctx.font = "700 56px 'Fraunces', Georgia, serif";
  ctx.fillText(pet.name || "Mochi", 76, 170);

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

  if (pet.photoDataUrl) {
    const img = await new Promise<HTMLImageElement | null>((resolve) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => resolve(null);
      el.src = pet.photoDataUrl!;
    });
    if (img) {
      ctx.save();
      drawRoundedRect(ctx, 110, 236, 360, 396, 24);
      ctx.clip();
      ctx.drawImage(img, 110, 236, 360, 396);
      ctx.restore();
      drawIllustratedPet(ctx, 645, 435, pet);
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
    ctx.fillText("30-DAY", width - 148, 594);
    ctx.fillText("GUARDIAN", width - 148, 616);
    ctx.textAlign = "left";
    ctx.restore();
  }

  // Personality radar bars
  const traits = [
    { label: "Goofy", value: pet.traits.goofy },
    { label: "Shy", value: pet.traits.shy },
    { label: "Cuddly", value: pet.traits.cuddly },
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
    ? `Lookalike Shelter Buddy: ${match.buddy.name} (${Math.round(match.matchScore * 100)}% match)`
    : "Crafted 100% locally in your browser";
  ctx.fillText(matchLine, 108, 988);

  ctx.fillStyle = "#4A5D53";
  ctx.font = "500 20px 'Plus Jakarta Sans', sans-serif";
  ctx.fillText(
    "Your photo never left your device · Supporting long-stay shelter companions",
    108,
    1024
  );

  const link = document.createElement("a");
  link.download = `pawcard-${(pet.name || "pet").toLowerCase().replace(/[^a-z0-9]+/g, "-")}.png`;
  link.href = canvas.toDataURL("image/png");
  link.click();
}
