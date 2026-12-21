import { useEffect, useState, type CSSProperties } from "react";
import { PET_PRESETS } from "../data/companions";
import {
  MEDIA_ASSETS_ENABLED,
  PET_MEDIA_SLOTS,
  resolveRoomHotspots,
  resolveRoomSceneMedia,
  resolveSpeciesPair,
} from "../data/mediaSlots";
import { getRoomDialogue, petAudio } from "../lib/petAudio";
import type {
  CoatPalette,
  Locale,
  PetProfile,
  RoomInteractionKey,
  RoomSceneKey,
  RoomViewMode,
  RoomVoiceKey,
  ShelterBuddy,
  TierId,
} from "../types";
import { PetMediaAvatar, usePrefersReducedMotion } from "./LivePetCard";

interface CozyLivingRoomProps {
  userPet: PetProfile;
  matchedBuddy: ShelterBuddy;
  unlockedTiers: Set<TierId>;
  locale: Locale;
  viewMode: RoomViewMode;
  isRainy: boolean;
  lampOn: boolean;
  roomScene: RoomSceneKey;
  soundEnabled: boolean;
  activeInteraction: RoomInteractionKey;
  interactionCount: number;
  isActionSettled: boolean;
  postcardSaved: boolean;
  onChangeViewMode: (mode: RoomViewMode) => void;
  onToggleSound: () => void;
  onTriggerInteraction: (action: RoomInteractionKey, source?: "hotspot" | "toolbar") => void;
  onPostcardSaved: () => void;
  onJumpToSupport?: () => void;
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
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function drawCoverImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  dx: number,
  dy: number,
  dw: number,
  dh: number,
  focusY = 0.25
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

function drawPairedBadgeTitle(
  ctx: CanvasRenderingContext2D,
  leftName: string,
  rightName: string,
  x: number,
  y: number,
  maxWidth: number,
  inkColor = "#182A22",
  heartColor = "#D11A3B"
) {
  const leftPart = `${leftName} `;
  const heartPart = "♥";
  const rightPart = ` ${rightName}`;

  const wLeft = ctx.measureText(leftPart).width;
  const wHeart = ctx.measureText(heartPart).width;
  const wRight = ctx.measureText(rightPart).width;
  const totalW = wLeft + wHeart + wRight;
  const scale = totalW > maxWidth && totalW > 0 ? maxWidth / totalW : 1;

  ctx.save();
  ctx.translate(x, y);
  if (scale < 1) {
    ctx.scale(scale, 1);
  }
  ctx.fillStyle = inkColor;
  ctx.fillText(leftPart, 0, 0);
  ctx.fillStyle = heartColor;
  ctx.fillText(heartPart, wLeft, 0);
  ctx.fillStyle = inkColor;
  ctx.fillText(rightPart, wLeft + wHeart, 0);
  ctx.restore();
}

function describeCoatTone(palette: CoatPalette, locale: Locale): string {
  const [r, g, b] = palette.rgbNormalized;
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  if (lum < 0.28) {
    return locale === "zh" ? "丝绒深色毛发" : "Velvet dark coat";
  }
  if (lum > 0.74) {
    return locale === "zh" ? "柔和奶油毛色" : "Soft cream coat";
  }
  if (r - b > 0.26 && r > 0.56) {
    return locale === "zh" ? "暖橘琥珀毛色" : "Warm amber coat";
  }
  if (r - b > 0.14) {
    return locale === "zh" ? "暖棕栗色毛发" : "Warm chestnut coat";
  }
  return locale === "zh" ? "银灰柔和毛色" : "Soft silver coat";
}

function getShortWish(story: string, maxLen: number): string {
  const firstClause = story.split(/[。.!?]/)[0]?.trim() || story.trim();
  if (firstClause.length <= maxLen) return firstClause;
  return `${firstClause.slice(0, maxLen - 1)}…`;
}

export function CozyLivingRoom({
  userPet,
  matchedBuddy,
  unlockedTiers,
  locale,
  viewMode,
  isRainy,
  lampOn,
  roomScene,
  soundEnabled,
  activeInteraction,
  interactionCount,
  isActionSettled,
  postcardSaved,
  onChangeViewMode,
  onToggleSound,
  onTriggerInteraction,
  onPostcardSaved,
  onJumpToSupport,
}: CozyLivingRoomProps) {
  const prefersReduced = usePrefersReducedMotion();
  const [backdropVideoFailed, setBackdropVideoFailed] = useState(false);
  const [activeSpeaker, setActiveSpeaker] = useState<"a" | "b" | null>(null);
  const [dismissedTooltip, setDismissedTooltip] = useState<RoomInteractionKey | null>(null);

  const isKeepsakeMode = viewMode === "keepsake";
  const hasDecor = unlockedTiers.has("cozy_decor");
  const hasGuardian = unlockedTiers.has("guardian_seal");

  const speciesPair = resolveSpeciesPair(userPet.species, matchedBuddy.species);
  const sceneMedia = resolveRoomSceneMedia(roomScene, speciesPair);
  const hotspots = resolveRoomHotspots(roomScene, speciesPair, isRainy);

  const isCustomUpload = Boolean(userPet.photoDataUrl || userPet.videoObjectUrl);
  const isCustomVideo = userPet.mediaType === "video" && Boolean(userPet.videoObjectUrl);
  const isCustomGif = userPet.mediaType === "gif" && Boolean(userPet.videoObjectUrl);
  const showShowcaseBadge = !isKeepsakeMode && (sceneMedia.isFallbackPreview || isCustomUpload);

  // Preserve dark rainy evening mood during treat/play/pat instead of flashing sunny daylight
  const isRainyActionOverlay =
    isRainy &&
    (roomScene === "room-sunny-treat" ||
      roomScene === "room-sunny-play" ||
      roomScene === "room-sunny-pat");
  const needsTwilightGrade =
    sceneMedia.needsTwilightGrade || (isRainyActionOverlay && !lampOn);
  const needsRainyWarmGrade = isRainyActionOverlay && lampOn;
  const showRainStreakVeil = isRainy && (needsTwilightGrade || needsRainyWarmGrade);
  const showLampDimmer = !isKeepsakeMode && isRainy && !lampOn && sceneMedia.needsTwilightGrade;
  const showLampAura = (isRainy && lampOn) || (hasGuardian && (!isRainy || lampOn));

  const keepsakeBackdropUrl = isRainy
    ? lampOn
      ? "/media/rooms/room-rainy-idle.webp"
      : "/media/rooms/cd-rainy-lamp-off.webp"
    : "/media/rooms/room-sunny-idle.webp";

  useEffect(() => {
    setBackdropVideoFailed(false);
  }, [roomScene, speciesPair, viewMode]);

  useEffect(() => {
    return () => {
      petAudio.stopAll();
    };
  }, []);

  const matchedPreset = PET_PRESETS.find((p) => p.id === userPet.id);
  const isPresetDefaultName =
    matchedPreset &&
    (userPet.name === matchedPreset.name || userPet.name === matchedPreset.nameZh);
  const userPetNameEn = isPresetDefaultName
    ? matchedPreset.name
    : userPet.name || "My Companion";
  const userPetNameZh = isPresetDefaultName
    ? matchedPreset.nameZh ?? matchedPreset.name
    : userPet.name || "我的毛孩";

  const displayUserName = locale === "zh" ? userPetNameZh : userPetNameEn;
  const displayBuddyName = locale === "zh" ? matchedBuddy.nameZh : matchedBuddy.name;

  const userAvatarSrc =
    userPet.photoDataUrl ?? PET_MEDIA_SLOTS[userPet.id]?.portraitUrl ?? null;
  const buddyAvatarSrc = PET_MEDIA_SLOTS[matchedBuddy.id]?.portraitUrl ?? null;

  const userSpeciesTag =
    userPet.species === "cat"
      ? locale === "zh"
        ? "猫咪"
        : "Cat"
      : locale === "zh"
      ? "狗狗"
      : "Dog";
  const buddySpeciesTag =
    matchedBuddy.species === "cat"
      ? locale === "zh"
        ? "猫咪"
        : "Cat"
      : locale === "zh"
      ? "狗狗"
      : "Dog";

  const userCoatLabel = describeCoatTone(userPet.palette, locale);
  const userFrameRibbon = isCustomVideo
    ? locale === "zh"
      ? "我的实拍短片"
      : "Your Live Clip"
    : isCustomUpload
    ? locale === "zh"
      ? "我的真实照片"
      : "Your Real Photo"
    : locale === "zh"
    ? "我的毛孩肖像"
    : "Your Companion";

  const buddyWishLine =
    locale === "zh"
      ? getShortWish(matchedBuddy.storyZh, 22)
      : getShortWish(matchedBuddy.storyEn, 46);

  const dialogueStateKey = (() => {
    if (interactionCount === 0) return "idle" as const;
    if (activeInteraction === "rainy") {
      if (!isRainy) return "sunny-return" as const;
      return lampOn ? ("rainy" as const) : ("rainy-off" as const);
    }
    return activeInteraction;
  })();

  const dialogue = getRoomDialogue(dialogueStateKey, userPet.species, matchedBuddy.species, viewMode);
  const isDogPair = speciesPair === "dog-dog";

  const showcaseBadgeText = (() => {
    if (isCustomUpload) {
      return locale === "zh"
        ? `示范陪伴剧场 · ${displayUserName} 与 ${displayBuddyName}`
        : `Showcase theater · ${displayUserName} & ${displayBuddyName}`;
    }
    return locale === "zh"
      ? "样片预览 · 示范陪伴剧场"
      : "Sample preview · Showcase theater";
  })();

  const momentCaption = (() => {
    if (postcardSaved) {
      return locale === "zh"
        ? "已导出高清寻亲明信片，快分享给朋友，帮等待中的伙伴被看见。"
        : "Exported a crisp Keepsake Postcard—share it to help your shelter twin be seen.";
    }
    if (interactionCount === 0) {
      return isKeepsakeMode
        ? locale === "zh"
          ? "点击下方图标喂零食、轻抚、逗玩，或点右下角图标切换晴雨光影。"
          : "Use the icons below to treat, pat, or play, or tap the corner toggle for sunny/rainy lighting."
        : locale === "zh"
        ? "点击画面中的食盆、毛线球、抱枕或落地暖灯，即可触发示范短片互动与对话。"
        : "Click the treat bowl, companions, cushion, or floor lamp to preview sample moments.";
    }
    if (isActionSettled && activeInteraction !== "rainy") {
      if (activeInteraction === "treat") {
        return locale === "zh"
          ? `${displayUserName} 与 ${displayBuddyName} 享受完零食，又惬意地靠在一起小憩。`
          : `${displayUserName} and ${displayBuddyName} finished their treats and settled back in.`;
      }
      if (activeInteraction === "play") {
        return locale === "zh"
          ? `${displayUserName} 与 ${displayBuddyName} 追完毛线球，正趴回软毯慢慢歇口气。`
          : `${displayUserName} and ${displayBuddyName} wrapped up their yarn-ball chase and relaxed.`;
      }
      return locale === "zh"
        ? `${displayUserName} 与 ${displayBuddyName} 在轻抚安抚后进入安稳小憩状态。`
        : `${displayUserName} and ${displayBuddyName} settled into a calm post-pat rest.`;
    }
    if (activeInteraction === "rainy") {
      if (isRainy && !lampOn) {
        return locale === "zh"
          ? `落地暖灯已轻轻关上，${displayUserName} 与 ${displayBuddyName} 在幽静蓝调雨夜中安稳入睡。`
          : `The floor lamp clicked off as ${displayUserName} and ${displayBuddyName} drifted into a quiet twilight nap.`;
      }
      return isRainy
        ? locale === "zh"
          ? `窗外下起小雨，落地暖灯亮了起来，${displayUserName} 与 ${displayBuddyName} 一起听雨取暖。`
          : `The floor lamp clicked on as soft rain tapped the window around ${displayUserName} and ${displayBuddyName}.`
        : locale === "zh"
        ? `午后阳光重新洒满纪念室，${displayUserName} 与 ${displayBuddyName} 惬意地晒着太阳。`
        : `Golden afternoon sunlight returned across the room for ${displayUserName} and ${displayBuddyName}.`;
    }
    if (activeInteraction === "treat") {
      return isDogPair
        ? locale === "zh"
          ? `食盆里添上了香喷喷的肉干与骨头饼干，${displayUserName} 和 ${displayBuddyName} 摇着尾巴一起分享。`
          : `Crunchy jerky treats landed in the bowl as ${displayUserName} and ${displayBuddyName} wagged happily.`
        : locale === "zh"
        ? `食盆里添上了香喷喷的小零食，${displayUserName} 开心得和 ${displayBuddyName} 一起分享。`
        : `Tasty treats landed in the ceramic bowl, and ${displayUserName} happily shared with ${displayBuddyName}.`;
    }
    if (activeInteraction === "pat") {
      return isDogPair
        ? locale === "zh"
          ? `轻轻挠着耳朵和下巴，${displayUserName} 和 ${displayBuddyName} 舒服得轻轻喘气犯起困。`
          : `Gentle ear rubs sent ${displayUserName} and ${displayBuddyName} into a warm, content rest.`
        : locale === "zh"
        ? `温柔轻抚抱枕旁的毛孩，${displayUserName} 和 ${displayBuddyName} 舒服地放慢呼吸准备打盹。`
        : `Soft chin scratches sent ${displayUserName} and ${displayBuddyName} into a cozy rest.`;
    }
    return locale === "zh"
      ? `圆滚滚的毛线球滚过地毯，${displayUserName} 兴奋地邀约 ${displayBuddyName} 一起扑球逗玩。`
      : `A bouncy yarn ball rolled across the room as ${displayUserName} invited ${displayBuddyName} to chase.`;
  })();

  const handleAction = (action: RoomInteractionKey, source: "hotspot" | "toolbar" = "toolbar") => {
    let voiceKey: RoomVoiceKey | null = action;
    if (action === "rainy") {
      if (source === "hotspot") {
        voiceKey = isRainy && lampOn ? "rainy-off" : "rainy";
      } else {
        voiceKey = isRainy ? null : "rainy";
      }
    }

    onTriggerInteraction(action, source);
    if (voiceKey) {
      void petAudio.playInteraction(voiceKey, locale, {
        soundEnabled,
        speciesA: userPet.species,
        speciesB: matchedBuddy.species,
        onSpeakerChange: setActiveSpeaker,
      });
    } else {
      petAudio.stopAll();
      setActiveSpeaker(null);
    }
  };

  const handleToggleSoundClick = () => {
    if (soundEnabled) {
      petAudio.stopAll();
      setActiveSpeaker(null);
    }
    onToggleSound();
  };

  const handleSnapPostcard = async () => {
    const exportW = 1920;
    const exportH = 1080;
    const out = document.createElement("canvas");
    out.width = exportW;
    out.height = exportH;
    const ctx = out.getContext("2d");
    if (!ctx) return;

    if (isKeepsakeMode) {
      // 1. Warm blurred real-scene living room backdrop
      const bgImg = await loadImage(keepsakeBackdropUrl);
      if (bgImg) {
        ctx.save();
        ctx.filter = isRainy
          ? lampOn
            ? "blur(18px) brightness(0.68) saturate(0.88)"
            : "blur(18px) brightness(0.46) saturate(0.62) hue-rotate(-10deg)"
          : "blur(18px) brightness(1.03) saturate(0.92)";
        drawCoverImage(ctx, bgImg, -40, -40, exportW + 80, exportH + 80, 0.5);
        ctx.restore();
      } else {
        ctx.fillStyle = isRainy ? "#222E3B" : "#F3ECE0";
        ctx.fillRect(0, 0, exportW, exportH);
      }

      // Soft warm gallery atmosphere scrim
      const scrim = ctx.createLinearGradient(0, 0, 0, exportH);
      if (isRainy) {
        scrim.addColorStop(0, lampOn ? "rgba(22, 30, 42, 0.44)" : "rgba(14, 22, 34, 0.62)");
        scrim.addColorStop(1, lampOn ? "rgba(38, 30, 24, 0.56)" : "rgba(12, 18, 28, 0.72)");
      } else {
        scrim.addColorStop(0, "rgba(251, 247, 238, 0.50)");
        scrim.addColorStop(1, "rgba(241, 231, 212, 0.58)");
      }
      ctx.fillStyle = scrim;
      ctx.fillRect(0, 0, exportW, exportH);

      // $3 Golden sunbeam wash
      if (hasDecor) {
        const wash = ctx.createLinearGradient(0, 0, exportW * 0.74, exportH * 0.74);
        wash.addColorStop(0, "rgba(255, 222, 146, 0.34)");
        wash.addColorStop(0.5, "rgba(255, 228, 168, 0.12)");
        wash.addColorStop(1, "rgba(255, 228, 168, 0)");
        ctx.fillStyle = wash;
        ctx.fillRect(0, 0, exportW, exportH);
      }

      // $5 Guardian / Rainy Warm Lamp Radial Glow
      if (showLampAura) {
        const lx = exportW * 0.91;
        const ly = exportH * 0.24;
        const glow = ctx.createRadialGradient(lx, ly, 24, lx, ly, 360);
        glow.addColorStop(0, hasGuardian ? "rgba(255, 216, 118, 0.62)" : "rgba(255, 206, 114, 0.42)");
        glow.addColorStop(0.55, "rgba(252, 196, 88, 0.16)");
        glow.addColorStop(1, "rgba(255, 212, 126, 0)");
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(lx, ly, 360, 0, Math.PI * 2);
        ctx.fill();
      }

      // Load both REAL pet photos in parallel
      const [userImg, buddyImg] = await Promise.all([
        userAvatarSrc ? loadImage(userAvatarSrc) : Promise.resolve(null),
        buddyAvatarSrc ? loadImage(buddyAvatarSrc) : Promise.resolve(null),
      ]);

      // Helper to render one crisp Polaroid frame
      const drawPolaroid = (opts: {
        cx: number;
        cy: number;
        w: number;
        h: number;
        tiltDeg: number;
        img: HTMLImageElement | null;
        fallbackColor: string;
        name: string;
        speciesTag: string;
        subline: string;
        swatches?: [string, string, string];
        topBadge?: string;
        ribbonLabel: string;
      }) => {
        ctx.save();
        ctx.translate(opts.cx, opts.cy);
        ctx.rotate((opts.tiltDeg * Math.PI) / 180);

        const x = -opts.w / 2;
        const y = -opts.h / 2;

        // Card drop shadow + ivory stationery sheet
        ctx.shadowColor = "rgba(20, 32, 26, 0.24)";
        ctx.shadowBlur = 38;
        ctx.shadowOffsetY = 18;
        drawRoundedRect(ctx, x, y, opts.w, opts.h, 24);
        ctx.fillStyle = "#FFFDF8";
        ctx.fill();

        ctx.shadowColor = "transparent";
        ctx.lineWidth = hasDecor ? 3 : 2;
        ctx.strokeStyle = hasDecor ? "rgba(217, 147, 38, 0.72)" : "rgba(218, 212, 198, 0.95)";
        ctx.stroke();

        // Top ribbon tag
        const ribW = 220;
        const ribH = 38;
        drawRoundedRect(ctx, -ribW / 2, y - 19, ribW, ribH, 19);
        ctx.fillStyle = "#182A22";
        ctx.fill();
        ctx.fillStyle = "#FBFBF7";
        ctx.font = "700 18px 'Plus Jakarta Sans', sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(opts.ribbonLabel, 0, y + 6, ribW - 24);
        ctx.textAlign = "left";

        // Inner photo window
        const pad = 28;
        const photoW = opts.w - pad * 2;
        const photoH = 510;
        const px = x + pad;
        const py = y + 34;

        ctx.save();
        drawRoundedRect(ctx, px, py, photoW, photoH, 16);
        ctx.clip();
        if (opts.img) {
          drawCoverImage(ctx, opts.img, px, py, photoW, photoH, 0.22);
        } else {
          ctx.fillStyle = opts.fallbackColor;
          ctx.fillRect(px, py, photoW, photoH);
        }
        ctx.restore();

        // Subtle inner border around photo
        drawRoundedRect(ctx, px, py, photoW, photoH, 16);
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = "rgba(24, 42, 34, 0.12)";
        ctx.stroke();

        // Optional wait-days badge on photo top-right
        if (opts.topBadge) {
          ctx.font = "700 20px 'Plus Jakarta Sans', sans-serif";
          const tw = Math.min(280, ctx.measureText(opts.topBadge).width + 36);
          const bx = px + photoW - tw - 16;
          const by = py + 16;
          drawRoundedRect(ctx, bx, by, tw, 42, 21);
          ctx.fillStyle = "rgba(190, 73, 39, 0.94)";
          ctx.fill();
          ctx.fillStyle = "#FFFDF8";
          ctx.textAlign = "center";
          ctx.fillText(opts.topBadge, bx + tw / 2, by + 28, tw - 20);
          ctx.textAlign = "left";
        }

        // Caption area below photo
        const capY = py + photoH + 48;
        ctx.fillStyle = "#182A22";
        ctx.font = "700 34px 'Fraunces', Georgia, serif";
        ctx.fillText(opts.name, px + 4, capY, photoW - 140);

        // Species pill on right of caption
        ctx.font = "700 18px 'Plus Jakarta Sans', sans-serif";
        const spW = Math.max(76, ctx.measureText(opts.speciesTag).width + 30);
        drawRoundedRect(ctx, px + photoW - spW, capY - 28, spW, 34, 17);
        ctx.fillStyle = "#EDF5EF";
        ctx.fill();
        ctx.fillStyle = "#2A6B4A";
        ctx.textAlign = "center";
        ctx.fillText(opts.speciesTag, px + photoW - spW / 2, capY - 5);
        ctx.textAlign = "left";

        // Subline + optional coat palette dots
        let subX = px + 4;
        const subY = capY + 42;
        if (opts.swatches) {
          opts.swatches.forEach((col, i) => {
            ctx.fillStyle = col;
            ctx.beginPath();
            ctx.arc(subX + 10 + i * 24, subY - 7, 9, 0, Math.PI * 2);
            ctx.fill();
            ctx.lineWidth = 2;
            ctx.strokeStyle = "#FFFFFF";
            ctx.stroke();
          });
          subX += 84;
        }
        ctx.fillStyle = "#4F6057";
        ctx.font = "600 21px 'Plus Jakarta Sans', sans-serif";
        ctx.fillText(opts.subline, subX, subY, photoW - (subX - px) - 4);

        ctx.restore();
      };

      drawPolaroid({
        cx: 565,
        cy: 465,
        w: 610,
        h: 700,
        tiltDeg: -1.35,
        img: userImg,
        fallbackColor: userPet.palette.secondary,
        name: displayUserName,
        speciesTag: userSpeciesTag,
        subline: userCoatLabel,
        swatches: [userPet.palette.primary, userPet.palette.secondary, userPet.palette.accent],
        ribbonLabel: userFrameRibbon,
      });

      drawPolaroid({
        cx: 1355,
        cy: 465,
        w: 610,
        h: 700,
        tiltDeg: 1.35,
        img: buddyImg,
        fallbackColor: matchedBuddy.palette.secondary,
        name: displayBuddyName,
        speciesTag: buddySpeciesTag,
        subline: locale === "zh" ? matchedBuddy.coatNoteZh : matchedBuddy.coatNoteEn,
        topBadge:
          locale === "zh"
            ? `已等待 ${matchedBuddy.waitDays} 天`
            : `Waiting ${matchedBuddy.waitDays} days`,
        ribbonLabel: locale === "zh" ? "同款待领养伙伴" : "Shelter Lookalike",
      });

      // Center heart connector medallion
      ctx.save();
      ctx.shadowColor = "rgba(24, 42, 34, 0.22)";
      ctx.shadowBlur = 22;
      ctx.shadowOffsetY = 8;
      ctx.beginPath();
      ctx.arc(960, 420, 44, 0, Math.PI * 2);
      ctx.fillStyle = hasDecor ? "#FFF6E0" : "#FFFDF8";
      ctx.fill();
      ctx.shadowColor = "transparent";
      ctx.lineWidth = 4;
      ctx.strokeStyle = hasDecor ? "#D99326" : "#D95B38";
      ctx.stroke();
      ctx.fillStyle = "#D95B38";
      ctx.font = "700 40px 'Plus Jakarta Sans', sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("♥", 960, 434);
      ctx.textAlign = "left";
      ctx.restore();

      // $3 Paired Keepsake Badge
      if (hasDecor) {
        const badgeW = 420;
        const badgeH = 68;
        const bx = exportW - badgeW - 44;
        const by = exportH - 166 - badgeH - 18;
        ctx.save();
        drawRoundedRect(ctx, bx, by, badgeW, badgeH, 34);
        ctx.fillStyle = "rgba(251, 247, 236, 0.96)";
        ctx.fill();
        ctx.lineWidth = 3;
        ctx.strokeStyle = "#D99326";
        ctx.stroke();
        ctx.fillStyle = userPet.palette.primary;
        ctx.beginPath();
        ctx.arc(bx + 34, by + badgeH / 2, 10, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = matchedBuddy.palette.primary;
        ctx.beginPath();
        ctx.arc(bx + 54, by + badgeH / 2, 10, 0, Math.PI * 2);
        ctx.fill();
        ctx.font = "700 21px 'Plus Jakarta Sans', sans-serif";
        drawPairedBadgeTitle(
          ctx,
          displayUserName,
          displayBuddyName,
          bx + 78,
          by + 30,
          badgeW - 96
        );
        ctx.fillStyle = "#8B5A12";
        ctx.font = "600 16px 'Plus Jakarta Sans', sans-serif";
        ctx.fillText(
          locale === "zh" ? "专属双宠印记 · 守护支持" : "Paired Keepsake Badge",
          bx + 78,
          by + 53,
          badgeW - 96
        );
        ctx.restore();
      }

      // Warm botanical postcard footer strip with rescue visibility callout
      ctx.fillStyle = "rgba(24, 42, 34, 0.88)";
      ctx.fillRect(0, exportH - 166, exportW, 166);
      ctx.fillStyle = "#FBFBF7";
      ctx.font = "700 32px 'Fraunces', Georgia, serif";
      ctx.fillText(
        locale === "zh"
          ? `爪迹同框寻亲明信片 · ${userPetNameZh} 与 ${matchedBuddy.nameZh}`
          : `PawCard Keepsake Postcard · ${userPetNameEn} & ${matchedBuddy.name}`,
        56,
        exportH - 110
      );
      ctx.fillStyle = "#F7D9B4";
      ctx.font = "600 23px 'Plus Jakarta Sans', sans-serif";
      ctx.fillText(
        locale === "zh"
          ? `${matchedBuddy.nameZh} 已在救助站等待 ${matchedBuddy.waitDays} 天 · 转发这张同框明信片，帮它被未来的家人看见`
          : `${matchedBuddy.name} has waited ${matchedBuddy.waitDays} days for a home · Share this keepsake postcard to help them be seen`,
        56,
        exportH - 68,
        exportW - 112
      );
      ctx.fillStyle = "rgba(251, 251, 247, 0.86)";
      ctx.font = "500 21px 'Plus Jakarta Sans', sans-serif";
      ctx.fillText(
        `${displayUserName}: "${dialogue.a[locale]}"   ·   ${displayBuddyName}: "${dialogue.b[locale]}"`,
        56,
        exportH - 28,
        exportW - 112
      );
    } else {
      // Sample Film Preview postcard export (preserves R6.2 behavior)
      const backdropImg = await loadImage(sceneMedia.posterUrl);
      if (backdropImg) {
        ctx.save();
        if (needsTwilightGrade) {
          ctx.filter = "brightness(0.54) contrast(1.12) saturate(0.72) hue-rotate(-14deg)";
        } else if (needsRainyWarmGrade) {
          ctx.filter = "brightness(0.72) contrast(1.06) saturate(0.84) hue-rotate(-6deg)";
        }
        drawCoverImage(ctx, backdropImg, 0, 0, exportW, exportH, 0.5);
        ctx.restore();
      } else {
        ctx.fillStyle = isRainy ? "#242F3B" : "#F7F5EE";
        ctx.fillRect(0, 0, exportW, exportH);
      }

      if (hasDecor) {
        const wash = ctx.createLinearGradient(0, 0, exportW * 0.72, exportH * 0.72);
        wash.addColorStop(0, "rgba(255, 224, 152, 0.28)");
        wash.addColorStop(0.5, "rgba(255, 228, 168, 0.10)");
        wash.addColorStop(1, "rgba(255, 228, 168, 0)");
        ctx.fillStyle = wash;
        ctx.fillRect(0, 0, exportW, exportH);
      }

      if (showLampAura) {
        const lx = exportW * 0.93;
        const ly = exportH * 0.29;
        const glow = ctx.createRadialGradient(lx, ly, 24, lx, ly, 280);
        glow.addColorStop(0, hasGuardian ? "rgba(255, 212, 112, 0.58)" : "rgba(255, 206, 114, 0.40)");
        glow.addColorStop(1, "rgba(255, 212, 126, 0)");
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(lx, ly, 280, 0, Math.PI * 2);
        ctx.fill();
      }

      if (hasDecor) {
        const badgeW = 430;
        const badgeH = 74;
        const bx = exportW - badgeW - 44;
        const by = exportH - 132 - badgeH - 22;
        ctx.save();
        drawRoundedRect(ctx, bx, by, badgeW, badgeH, 37);
        ctx.fillStyle = "rgba(251, 247, 236, 0.94)";
        ctx.fill();
        ctx.lineWidth = 3;
        ctx.strokeStyle = "#D99326";
        ctx.stroke();
        ctx.fillStyle = userPet.palette.primary;
        ctx.beginPath();
        ctx.arc(bx + 36, by + badgeH / 2, 11, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = matchedBuddy.palette.primary;
        ctx.beginPath();
        ctx.arc(bx + 58, by + badgeH / 2, 11, 0, Math.PI * 2);
        ctx.fill();
        ctx.font = "700 22px 'Plus Jakarta Sans', sans-serif";
        drawPairedBadgeTitle(
          ctx,
          displayUserName,
          displayBuddyName,
          bx + 84,
          by + 33,
          badgeW - 104
        );
        ctx.fillStyle = "#8B5A12";
        ctx.font = "600 17px 'Plus Jakarta Sans', sans-serif";
        ctx.fillText(
          locale === "zh" ? "专属双宠印记" : "Paired Keepsake Badge",
          bx + 84,
          by + 57,
          badgeW - 104
        );
        ctx.restore();
      }

      ctx.fillStyle = "rgba(24, 42, 34, 0.80)";
      ctx.fillRect(0, exportH - 132, exportW, 132);
      ctx.fillStyle = "#FBFBF7";
      ctx.font = "700 30px 'Fraunces', Georgia, serif";
      ctx.fillText(
        locale === "zh"
          ? `爪迹示范短片明信片 · ${userPetNameZh} 与 ${matchedBuddy.nameZh}`
          : `PawCard Sample Film Postcard · ${userPetNameEn} & ${matchedBuddy.name}`,
        56,
        exportH - 76
      );
      ctx.fillStyle = "rgba(251, 251, 247, 0.9)";
      ctx.font = "500 24px 'Plus Jakarta Sans', sans-serif";
      ctx.fillText(
        `${displayUserName}: "${dialogue.a[locale]}"   ${displayBuddyName}: "${dialogue.b[locale]}"`,
        56,
        exportH - 34,
        exportW - 112
      );
    }

    const link = document.createElement("a");
    const slug =
      (userPet.name || "pet")
        .toLowerCase()
        .replace(/[^a-z0-9\u4e00-\u9fa5]+/g, "-")
        .replace(/^-+|-+$/g, "") || "pet";
    link.download = isKeepsakeMode
      ? `pawcard-keepsake-postcard-${slug}.png`
      : `pawcard-sample-room-${slug}.png`;
    link.href = out.toDataURL("image/png");
    link.click();

    onPostcardSaved();
  };

  const renderDialogueBubbles = (layoutClass: string) => (
    <div
      className={layoutClass}
      aria-live="polite"
      data-dialogue-scene={dialogueStateKey}
      data-dialogue-pair={speciesPair}
      data-testid="room-dialogue-bubbles"
    >
      <div className={`dialogue-bubble is-speaker-a ${activeSpeaker === "a" ? "is-speaking" : ""}`}>
        <span className="speaker-name">
          {userAvatarSrc ? (
            <img src={userAvatarSrc} alt="" aria-hidden="true" className="speaker-avatar" />
          ) : (
            <span className="speaker-dot dot-coral" aria-hidden="true" />
          )}
          <span className="speaker-title">{displayUserName}</span>
          <span className="speaker-role-chip">{userSpeciesTag}</span>
          {activeSpeaker === "a" && <span className="speaker-wave" aria-hidden="true" />}
        </span>
        <p className="speaker-line">{dialogue.a[locale]}</p>
      </div>
      <div className={`dialogue-bubble is-speaker-b ${activeSpeaker === "b" ? "is-speaking" : ""}`}>
        <span className="speaker-name">
          {buddyAvatarSrc ? (
            <img src={buddyAvatarSrc} alt="" aria-hidden="true" className="speaker-avatar" />
          ) : (
            <span className="speaker-dot dot-meadow" aria-hidden="true" />
          )}
          <span className="speaker-title">{displayBuddyName}</span>
          <span className="speaker-role-chip">{buddySpeciesTag}</span>
          {activeSpeaker === "b" && <span className="speaker-wave" aria-hidden="true" />}
        </span>
        <p className="speaker-line">{dialogue.b[locale]}</p>
      </div>
    </div>
  );

  const weatherToggleLabel = isRainy
    ? locale === "zh"
      ? "切换午后阳光"
      : "Switch to sunny afternoon"
    : locale === "zh"
    ? "切换雨夜暖灯"
    : "Switch to rainy evening lamp";

  return (
    <section id="room" className="workbench-pane room-pane" aria-labelledby="room-heading">
      <div className="pane-header room-pane-head">
        <div>
          <h1 id="room-heading" className="pane-title">
            {isKeepsakeMode
              ? locale === "zh"
                ? "同框纪念室"
                : "Keepsake Room"
              : locale === "zh"
              ? "示范短片"
              : "Sample Film"}
          </h1>
          <p className="pane-subtitle">
            {isKeepsakeMode
              ? locale === "zh"
                ? `${displayUserName} 与同款待领养伙伴 ${displayBuddyName} 真实同框相伴，导出寻亲明信片帮它更快被看见。`
                : `Your real ${displayUserName} framed beside shelter twin ${displayBuddyName}—export a keepsake postcard to help them be seen.`
              : locale === "zh"
              ? `点击画面中的食盆、毛线球、抱枕或落地暖灯，体验双毛孩客厅互动与对话。`
              : `Click the bowl, companions, cushion, or floor lamp to explore the sample interactive living room.`}
          </p>
        </div>

        <div className="room-head-actions">
          <button
            type="button"
            className={`sound-toggle-btn ${soundEnabled ? "is-on" : ""}`}
            aria-pressed={soundEnabled}
            data-testid="room-sound-toggle"
            onClick={handleToggleSoundClick}
          >
            <svg
              className="sound-icon"
              viewBox="0 0 24 24"
              width="18"
              height="18"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
              {soundEnabled ? (
                <>
                  <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
                  <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
                </>
              ) : (
                <>
                  <line x1="22" y1="9" x2="16" y2="15" />
                  <line x1="16" y1="9" x2="22" y2="15" />
                </>
              )}
            </svg>
            <span>
              {soundEnabled
                ? locale === "zh"
                  ? "声音：已开启"
                  : "Sound: On"
                : locale === "zh"
                ? "声音：静音"
                : "Sound: Muted"}
            </span>
          </button>

          <button
            type="button"
            className="btn-primary compact-btn"
            data-testid="room-export-postcard"
            onClick={() => void handleSnapPostcard()}
          >
            {locale === "zh" ? "导出寻亲明信片" : "Export Keepsake Postcard"}
          </button>

          {onJumpToSupport && (
            <button
              type="button"
              className="btn-secondary compact-btn room-support-shortcut"
              onClick={onJumpToSupport}
            >
              {locale === "zh" ? "点亮装扮与守护 →" : "Unlock perks →"}
            </button>
          )}
        </div>
      </div>

      <div
        className={`room-stage-shell ${isKeepsakeMode ? "is-keepsake-shell" : "is-sample-shell"}`}
        data-room-view-mode={viewMode}
      >
        {/* Top Mode Switcher Bar: Keepsake Room (Default, 100% Real Photo) | Sample Film Preview */}
        <div className="room-mode-bar">
          <div
            className="segmented-control compact room-mode-switcher"
            role="radiogroup"
            aria-label={locale === "zh" ? "切换纪念室视图模式" : "Keepsake room view mode"}
            data-testid="room-mode-switcher"
          >
            <button
              type="button"
              role="radio"
              aria-checked={isKeepsakeMode}
              data-room-mode="keepsake"
              className={`segment-item ${isKeepsakeMode ? "is-active" : ""}`}
              onClick={() => onChangeViewMode("keepsake")}
            >
              {locale === "zh" ? "同框纪念室" : "Keepsake Room"}
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={!isKeepsakeMode}
              data-room-mode="sample-reel"
              className={`segment-item ${!isKeepsakeMode ? "is-active" : ""}`}
              onClick={() => onChangeViewMode("sample-reel")}
            >
              {locale === "zh" ? "示范短片" : "Sample Film"}
            </button>
          </div>

          {isKeepsakeMode ? (
            <p className="room-mode-note is-authentic" data-testid="keepsake-authentic-note">
              <span className="authentic-dot" aria-hidden="true" />
              {locale === "zh"
                ? "你的毛孩与同款待领养伙伴同框 · 浏览器本地免费运行"
                : "Your companion framed beside your shelter buddy · Free local keepsake"}
            </p>
          ) : (
            <p className="room-mode-note is-sample-notice" data-testid="sample-reel-notice">
              <span>
                {locale === "zh"
                  ? "示范样片｜升级 3 美元守护包，可按你的真实照片定制专属 4 秒合拍短片。"
                  : "Sample reel · Unlock the $3 Guardian Pack to commission a custom 4s film from your actual photos."}
              </span>
              {onJumpToSupport && (
                <button
                  type="button"
                  className="mode-note-link"
                  onClick={onJumpToSupport}
                >
                  {locale === "zh" ? "了解守护包 →" : "View $3 Pack →"}
                </button>
              )}
            </p>
          )}
        </div>

        <div className="room-stage-body">
          <div
            className={`room-stage-frame ${isKeepsakeMode ? "is-keepsake-stage" : "is-sample-stage"} ${
            isRainy ? "is-rainy" : "is-sunny"
          } ${lampOn ? "is-lamp-on" : "is-lamp-off"} ${hasDecor ? "has-sunbeam-decor" : ""} ${
            hasGuardian ? "has-guardian-halo" : ""
          } ${!isKeepsakeMode && needsTwilightGrade ? "is-twilight-graded" : ""} ${
            !isKeepsakeMode && needsRainyWarmGrade ? "is-rainy-action-graded" : ""
          } is-interaction-${activeInteraction}`}
          data-view-mode={viewMode}
          data-scene={roomScene}
          data-pair={speciesPair}
          data-fallback-preview={!isKeepsakeMode && sceneMedia.isFallbackPreview ? "true" : "false"}
          data-custom-upload={isCustomUpload ? "true" : "false"}
          data-interaction={activeInteraction}
          data-rainy={isRainy ? "true" : "false"}
          data-lamp-on={lampOn ? "true" : "false"}
          data-has-paired-badge={hasDecor ? "true" : "false"}
          data-has-lamp-aura={showLampAura ? "true" : "false"}
        >
          {isKeepsakeMode ? (
            <>
              {/* Warm Real-Scene Living Room Bokeh Atmosphere (Sunny / Rainy Warm Lamp, Zero Fake Rain Stripes) */}
              <img
                src={keepsakeBackdropUrl}
                alt=""
                aria-hidden="true"
                className={`keepsake-atmosphere-bg ${
                  isRainy ? (lampOn ? "is-rainy-warm" : "is-rainy-dark") : "is-sunny"
                }`}
              />
              <div
                className={`keepsake-atmosphere-scrim ${
                  isRainy ? (lampOn ? "is-rainy-warm" : "is-rainy-dark") : "is-sunny"
                }`}
                aria-hidden="true"
              />

              {/* $3 Golden Sunbeam Wash */}
              {hasDecor && (
                <div
                  className={`room-sunbeam-wash ${isRainy ? "is-rainy-tint" : ""}`}
                  data-testid="room-sunbeam-wash"
                  aria-hidden="true"
                />
              )}

              {/* $5 Guardian Floor Lamp Golden Aura — silky feathered glow in both Sunny & Rainy */}
              {showLampAura && (
                <div
                  className={`room-lamp-aura ${hasGuardian ? "is-guardian" : ""}`}
                  data-testid="room-lamp-aura"
                  aria-hidden="true"
                />
              )}

              {/* Centerpiece: Dual-Pet Real-Photo Polaroid Keepsake Wall */}
              <div
                className={`keepsake-duo-wall ${
                  interactionCount > 0 && !isActionSettled ? `is-fx-${activeInteraction}` : ""
                }`}
                data-testid="keepsake-duo-wall"
              >
                {/* Left Polaroid: 100% User's Real Pet Photo / Clip / Preset */}
                <figure className="keepsake-polaroid is-left" data-testid="keepsake-left-frame">
                  <span className="polaroid-ribbon">{userFrameRibbon}</span>
                  <div className="keepsake-photo-window">
                    {isCustomVideo && userPet.videoObjectUrl ? (
                      <video
                        key={userPet.videoObjectUrl}
                        src={userPet.videoObjectUrl}
                        poster={userPet.photoDataUrl ?? undefined}
                        autoPlay
                        loop
                        muted
                        playsInline
                        className="keepsake-photo-media"
                        data-testid="keepsake-user-video"
                        aria-label={
                          locale === "zh"
                            ? `${displayUserName} 的本地实拍短片`
                            : `${displayUserName} local live video clip`
                        }
                      />
                    ) : isCustomGif && userPet.videoObjectUrl ? (
                      <img
                        src={userPet.videoObjectUrl}
                        alt={
                          locale === "zh"
                            ? `${displayUserName} 的本地动图`
                            : `${displayUserName} local animated clip`
                        }
                        className="keepsake-photo-media"
                        data-testid="keepsake-user-photo"
                      />
                    ) : userPet.photoDataUrl ? (
                      <img
                        src={userPet.photoDataUrl}
                        alt={
                          locale === "zh"
                            ? `${displayUserName} 的真实上传照片`
                            : `${displayUserName} uploaded real photo`
                        }
                        className="keepsake-photo-media"
                        data-testid="keepsake-user-photo"
                      />
                    ) : (
                      <div className="keepsake-preset-wrap" data-testid="keepsake-user-preset">
                        <PetMediaAvatar
                          petId={userPet.id}
                          name={displayUserName}
                          species={userPet.species}
                          palette={userPet.palette}
                          traits={userPet.traits}
                          locale={locale}
                          eager
                          className="keepsake-photo-media"
                        />
                      </div>
                    )}
                  </div>
                  <figcaption className="keepsake-polaroid-caption">
                    <div className="polaroid-title-row">
                      <strong className="keepsake-pet-name">{displayUserName}</strong>
                      <span className="polaroid-species-pill">{userSpeciesTag}</span>
                    </div>
                    <div className="polaroid-meta-row">
                      <span className="polaroid-swatches" aria-hidden="true">
                        <span
                          className="polaroid-swatch-dot"
                          style={{ backgroundColor: userPet.palette.primary }}
                        />
                        <span
                          className="polaroid-swatch-dot"
                          style={{ backgroundColor: userPet.palette.secondary }}
                        />
                        <span
                          className="polaroid-swatch-dot"
                          style={{ backgroundColor: userPet.palette.accent }}
                        />
                      </span>
                      <span className="polaroid-coat-label">{userCoatLabel}</span>
                    </div>
                  </figcaption>
                </figure>

                {/* Center Heart Medallion */}
                <div
                  className={`keepsake-heart-connector ${hasDecor ? "is-golden" : ""}`}
                  aria-hidden="true"
                >
                  <span>♥</span>
                </div>

                {/* Right Polaroid: Matched Shelter Buddy Real Portrait + Wait Days */}
                <figure className="keepsake-polaroid is-right" data-testid="keepsake-right-frame">
                  <span className="polaroid-ribbon is-shelter">
                    {locale === "zh" ? "同款待领养伙伴" : "Shelter Lookalike"}
                  </span>
                  <div className="keepsake-photo-window">
                    <PetMediaAvatar
                      petId={matchedBuddy.id}
                      name={displayBuddyName}
                      species={matchedBuddy.species}
                      palette={matchedBuddy.palette}
                      traits={matchedBuddy.traits}
                      locale={locale}
                      eager
                      className="keepsake-photo-media"
                    />
                    <span className="keepsake-wait-badge" data-testid="keepsake-wait-badge">
                      {locale === "zh"
                        ? `已等待 ${matchedBuddy.waitDays} 天`
                        : `Waiting ${matchedBuddy.waitDays} days`}
                    </span>
                  </div>
                  <figcaption className="keepsake-polaroid-caption">
                    <div className="polaroid-title-row">
                      <strong className="keepsake-pet-name">{displayBuddyName}</strong>
                      <span className="polaroid-species-pill">{buddySpeciesTag}</span>
                    </div>
                    <p className="polaroid-wish-line" title={buddyWishLine}>
                      {buddyWishLine}
                    </p>
                  </figcaption>
                </figure>
              </div>
            </>
          ) : (
            <>
              {/* Sample Film Preview Mode: 100% Preserved R6.2 3-Species Native Looping Videos */}
              {MEDIA_ASSETS_ENABLED &&
                (prefersReduced || backdropVideoFailed || !sceneMedia.hasVideo || !sceneMedia.mp4Url ? (
                  <img
                    key={`${roomScene}-${sceneMedia.posterUrl}`}
                    src={sceneMedia.posterUrl}
                    alt={
                      locale === "zh"
                        ? isRainy
                          ? lampOn
                            ? "雨夜暖灯开启时的温馨客厅实景"
                            : "雨夜落地灯关闭后的静谧客厅实景"
                          : "午后阳光洒满地毯的温馨客厅实景"
                        : isRainy
                        ? lampOn
                          ? "Cozy living room lit by the rainy evening floor lamp"
                          : "Quiet twilight living room with floor lamp switched off"
                        : "Sunlit cozy living room with woven oval rug"
                    }
                    width={sceneMedia.width}
                    height={sceneMedia.height}
                    fetchPriority="high"
                    className="room-backdrop-media is-fade-in"
                  />
                ) : (
                  <video
                    key={`${roomScene}-${sceneMedia.mp4Url}`}
                    className="room-backdrop-media is-fade-in"
                    width={sceneMedia.width}
                    height={sceneMedia.height}
                    poster={sceneMedia.posterUrl}
                    autoPlay
                    loop
                    muted
                    playsInline
                    preload="auto"
                    aria-hidden="true"
                    onError={() => setBackdropVideoFailed(true)}
                  >
                    {sceneMedia.webmUrl && <source src={sceneMedia.webmUrl} type="video/webm" />}
                    <source
                      src={sceneMedia.mp4Url}
                      type="video/mp4"
                      onError={() => setBackdropVideoFailed(true)}
                    />
                  </video>
                ))}

              {/* Rainy night soft ambient twilight wash (zero indoor diagonal rain stripes) */}
              {showRainStreakVeil && (
                <div
                  className={`room-rain-veil ${needsTwilightGrade ? "is-dark-night" : "is-warm-rain"}`}
                  aria-hidden="true"
                />
              )}

              {/* Soft feathered lamp-extinguish dimmer for cc/dd lamp-off */}
              {showLampDimmer && (
                <div className="room-lamp-dimmer" data-testid="room-lamp-dimmer" aria-hidden="true" />
              )}

              {/* $3 Golden Sunbeam Wash */}
              {hasDecor && (
                <div
                  className={`room-sunbeam-wash ${isRainy ? "is-rainy-tint" : ""}`}
                  data-testid="room-sunbeam-wash"
                  aria-hidden="true"
                />
              )}

              {/* $5 Guardian Floor Lamp Golden Aura */}
              {showLampAura && (
                <div
                  className={`room-lamp-aura ${hasGuardian ? "is-guardian" : ""}`}
                  data-testid="room-lamp-aura"
                  aria-hidden="true"
                />
              )}

              {/* Honest Showcase Disclosure Pill */}
              {showShowcaseBadge && (
                <div className="room-showcase-badge" data-testid="room-showcase-badge">
                  <span className="showcase-avatars" aria-hidden="true">
                    {userAvatarSrc ? (
                      <img src={userAvatarSrc} alt="" className="showcase-avatar-img" />
                    ) : (
                      <span
                        className="showcase-avatar-dot"
                        style={{ backgroundColor: userPet.palette.primary }}
                      />
                    )}
                    {buddyAvatarSrc ? (
                      <img src={buddyAvatarSrc} alt="" className="showcase-avatar-img" />
                    ) : (
                      <span
                        className="showcase-avatar-dot"
                        style={{ backgroundColor: matchedBuddy.palette.primary }}
                      />
                    )}
                  </span>
                  <span className="showcase-badge-text">{showcaseBadgeText}</span>
                </div>
              )}

              {/* 4 Center-Anchored Scene Hotspots (44x44px hit target, zero PPT boxes!) */}
              <div className="room-hotspots-layer">
                {hotspots.map((spot) => {
                  const isLamp = spot.id === "lamp";
                  const isActive =
                    (isLamp && lampOn) ||
                    (!isLamp &&
                      interactionCount > 0 &&
                      !isActionSettled &&
                      activeInteraction === spot.action);
                  const visibleLabel =
                    isLamp && isRainy
                      ? lampOn
                        ? locale === "zh"
                          ? "关落地灯"
                          : "Lamp off"
                        : locale === "zh"
                        ? "开落地灯"
                        : "Lamp on"
                      : spot.label[locale];
                  const accessibleLabel =
                    isLamp && isRainy
                      ? lampOn
                        ? locale === "zh"
                          ? "关落地灯：关闭雨夜落地暖灯"
                          : "Lamp off: switch off the rainy evening floor lamp"
                        : locale === "zh"
                        ? "开落地灯：重新点亮雨夜落地暖灯"
                        : "Lamp on: switch on the rainy evening floor lamp"
                      : spot.ariaLabel[locale];
                  return (
                    <button
                      key={spot.id}
                      type="button"
                      className={`room-hotspot hotspot-${spot.id} ${
                        spot.tooltipAlign === "left" ? "tooltip-left" : "tooltip-top"
                      } ${isActive ? "is-active" : ""}`}
                      style={
                        {
                          "--cx": `${spot.cxPct}%`,
                          "--cy": `${spot.cyPct}%`,
                          zIndex: spot.zIndex,
                        } as CSSProperties
                      }
                      aria-label={accessibleLabel}
                      aria-pressed={isLamp ? lampOn : undefined}
                      data-hotspot={spot.id}
                      data-action={spot.action}
                      data-cx={spot.cxPct}
                      data-cy={spot.cyPct}
                      onClick={() => handleAction(spot.action, "hotspot")}
                    >
                      <span className="hotspot-beacon" aria-hidden="true" />
                      <span className="hotspot-label">{visibleLabel}</span>
                    </button>
                  );
                })}
              </div>
            </>
          )}

          {/* Bottom-Right Stage Corner Dock: Optional $3 Paired Keepsake Badge + Sun/Moon Weather Toggle */}
          <div className="room-corner-dock" data-testid="room-corner-dock">
            {hasDecor && (
              <div
                className="room-paired-badge"
                data-testid="room-paired-badge"
                aria-label={
                  locale === "zh"
                    ? `专属双宠印记：${displayUserName} 与 ${displayBuddyName}`
                    : `Paired keepsake badge for ${displayUserName} and ${displayBuddyName}`
                }
              >
                <span className="paired-badge-swatches" aria-hidden="true">
                  <span
                    className="paired-badge-dot"
                    style={{ backgroundColor: userPet.palette.primary }}
                  />
                  <span
                    className="paired-badge-dot"
                    style={{ backgroundColor: matchedBuddy.palette.primary }}
                  />
                </span>
                <span className="paired-badge-copy">
                  <strong>
                    {displayUserName}{" "}
                    <span
                      className="paired-badge-heart"
                      data-testid="paired-badge-heart"
                      aria-hidden="true"
                    >
                      ♥
                    </span>{" "}
                    {displayBuddyName}
                  </strong>
                  <span>{locale === "zh" ? "专属双宠印记" : "Paired Keepsake"}</span>
                </span>
              </div>
            )}

            <button
              type="button"
              className={`room-weather-toggle ${isRainy ? "is-rainy" : "is-sunny"}`}
              data-testid="room-weather-toggle"
              data-weather-icon={isRainy ? "sun" : "moon"}
              aria-pressed={isRainy}
              aria-label={weatherToggleLabel}
              title={weatherToggleLabel}
              onClick={() => handleAction("rainy", "toolbar")}
            >
              {isRainy ? (
                <svg
                  className="weather-toggle-icon"
                  viewBox="0 0 24 24"
                  width="20"
                  height="20"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                  focusable="false"
                >
                  <circle cx="12" cy="12" r="4" fill="currentColor" fillOpacity="0.25" />
                  <line x1="12" y1="2" x2="12" y2="4.5" />
                  <line x1="12" y1="19.5" x2="12" y2="22" />
                  <line x1="4.93" y1="4.93" x2="6.7" y2="6.7" />
                  <line x1="17.3" y1="17.3" x2="19.07" y2="19.07" />
                  <line x1="2" y1="12" x2="4.5" y2="12" />
                  <line x1="19.5" y1="12" x2="22" y2="12" />
                  <line x1="4.93" y1="19.07" x2="6.7" y2="17.3" />
                  <line x1="17.3" y1="6.7" x2="19.07" y2="4.93" />
                </svg>
              ) : (
                <svg
                  className="weather-toggle-icon"
                  viewBox="0 0 24 24"
                  width="20"
                  height="20"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                  focusable="false"
                >
                  <path
                    d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"
                    fill="currentColor"
                    fillOpacity="0.24"
                  />
                </svg>
              )}
            </button>
          </div>

          {/* Transient interactive visual effects tied to active interaction */}
          {interactionCount > 0 && !isActionSettled && activeInteraction === "treat" && (
            <div key={`treat-${interactionCount}`} className="room-fx-layer fx-treat" aria-hidden="true">
              <span className="fx-particle fx-p1">♥</span>
              <span className="fx-particle fx-p2">✦</span>
              <span className="fx-particle fx-p3">♥</span>
            </div>
          )}

          {interactionCount > 0 && !isActionSettled && activeInteraction === "pat" && (
            <div key={`pat-${interactionCount}`} className="room-fx-layer fx-pat" aria-hidden="true">
              <span className="pat-breath-halo" />
              <span className="fx-particle fx-zzz1">♡</span>
              <span className="fx-particle fx-zzz2">♡</span>
              {!isKeepsakeMode && sceneMedia.isPatFallback && (
                <span className="pat-mood-pill" data-testid="room-pat-mood-pill">
                  {locale === "zh" ? "轻抚安抚中 · 柔和呼吸微光" : "Gentle pat · Cozy rest glow"}
                </span>
              )}
            </div>
          )}

          {interactionCount > 0 && !isActionSettled && activeInteraction === "play" && (
            <div key={`play-${interactionCount}`} className="room-fx-layer fx-play" aria-hidden="true">
              <span className="play-yarn-arc" />
              <span className="fx-particle fx-spark1">✦</span>
              <span className="fx-particle fx-spark2">✦</span>
            </div>
          )}
        </div>

        {/* Synchronized Dual Companion Dialogue:
            - Keepsake Room: clean 2-col bar aligned beneath Left & Right Polaroids (zero photo overlap!)
            - Sample Film Preview: floating upper-left open-wall overlay anchored inside room-stage-body */}
        {!isKeepsakeMode && renderDialogueBubbles("room-dialogue-overlay")}
        </div>

        {isKeepsakeMode && renderDialogueBubbles("room-dialogue-strip")}

        {/* Compact Bottom Action Toolbar (Inline SVG Icons + Hover/Focus Tooltips) + Single-line Moment Status */}
        <div className="room-bottom-bar">
          <div
            className="room-toolbar"
            role="toolbar"
            aria-label={locale === "zh" ? "纪念室互动操作" : "Keepsake room actions"}
          >
            {(
              [
                {
                  key: "treat" as const,
                  labelZh: "投喂",
                  labelEn: "Treat",
                  icon: (
                    <svg
                      className="room-tool-icon"
                      viewBox="0 0 24 24"
                      width="20"
                      height="20"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.9"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                      focusable="false"
                    >
                      <path
                        d="M3.5 13h17l-1.5 5.4a2.2 2.2 0 0 1-2.1 1.6H7.1A2.2 2.2 0 0 1 5 18.4L3.5 13Z"
                        fill="currentColor"
                        fillOpacity="0.12"
                      />
                      <path d="M6.8 13a3.2 3.2 0 0 1 5.2-2.2A3.2 3.2 0 0 1 17.2 13" />
                      <circle cx="9.6" cy="7.4" r="1" fill="currentColor" stroke="none" />
                      <circle cx="14.4" cy="7.4" r="1" fill="currentColor" stroke="none" />
                      <circle cx="12" cy="5.5" r="1" fill="currentColor" stroke="none" />
                    </svg>
                  ),
                },
                {
                  key: "pat" as const,
                  labelZh: "轻抚",
                  labelEn: "Pat",
                  icon: (
                    <svg
                      className="room-tool-icon"
                      viewBox="0 0 24 24"
                      width="20"
                      height="20"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.9"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                      focusable="false"
                    >
                      <path
                        d="M12 6.6c.75-1.3 2.55-1.55 3.55-.45.95 1.05.78 2.65-.35 3.7L12 12.7l-3.2-2.85c-1.13-1.05-1.3-2.65-.35-3.7 1-1.1 2.8-.85 3.55.45Z"
                        fill="currentColor"
                        fillOpacity="0.16"
                      />
                      <path d="M4 15.8h3.4l2.4 1.5h4.9a1.6 1.6 0 0 1 0 3.2H9.2L4 18.7" />
                      <path d="M4 14.5v5.5" />
                    </svg>
                  ),
                },
                {
                  key: "play" as const,
                  labelZh: "逗玩",
                  labelEn: "Play",
                  icon: (
                    <svg
                      className="room-tool-icon"
                      viewBox="0 0 24 24"
                      width="20"
                      height="20"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.9"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                      focusable="false"
                    >
                      <circle cx="11.2" cy="11.2" r="7.2" fill="currentColor" fillOpacity="0.1" />
                      <path d="M5.6 8.2c2.8 1.5 6.3 1.7 10.6.4" />
                      <path d="M4.4 12.6c3.4-1.5 7.2-1.2 11.4 1.1" />
                      <path d="M8.6 17.8c1.1-3.2 2.9-5.9 6.3-8.4" />
                      <path d="M16.5 16.2c1.4 1.2 2.8 2 4.3 1.2.6-.3.9-.9.8-1.5" />
                    </svg>
                  ),
                },
              ] as const
            ).map((tool) => {
              const label = locale === "zh" ? tool.labelZh : tool.labelEn;
              const isRecent =
                activeInteraction === tool.key && interactionCount > 0 && !isActionSettled;
              const isDismissed = dismissedTooltip === tool.key;
              return (
                <button
                  key={tool.key}
                  type="button"
                  className={`room-tool-btn is-icon-btn ${isRecent ? "is-recent" : ""} ${
                    isDismissed ? "is-tooltip-dismissed" : ""
                  }`}
                  data-testid={`room-tool-${tool.key}`}
                  data-tool-action={tool.key}
                  aria-label={label}
                  title={label}
                  onClick={() => handleAction(tool.key, "toolbar")}
                  onMouseEnter={() => {
                    if (dismissedTooltip === tool.key) setDismissedTooltip(null);
                  }}
                  onMouseLeave={() => {
                    if (dismissedTooltip === tool.key) setDismissedTooltip(null);
                  }}
                  onBlur={() => {
                    if (dismissedTooltip === tool.key) setDismissedTooltip(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Escape") {
                      setDismissedTooltip(tool.key);
                    }
                  }}
                >
                  {tool.icon}
                  <span className="room-tool-tooltip" aria-hidden="true">
                    {label}
                  </span>
                </button>
              );
            })}
          </div>

          <p className="room-moment-caption" aria-live="polite">
            {momentCaption}
          </p>
        </div>
      </div>
    </section>
  );
}
