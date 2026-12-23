import { useEffect, useRef, useState, type CSSProperties } from "react";
import { PET_PRESETS } from "../data/companions";
import {
  MEDIA_ASSETS_ENABLED,
  PET_MEDIA_SLOTS,
  publicAssetUrl,
  resolveRoomHotspots,
  resolveRoomSceneMedia,
  resolveSpeciesPair,
} from "../data/mediaSlots";
import { getRoomDialogue, petAudio } from "../lib/petAudio";
import {
  drawEmbossedWaxSealOnCanvas,
  resolveTierEntitlements,
} from "../lib/guardianCertificate";
import { drawQrCodeOnCanvas } from "../lib/qrCode";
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
import { WaxSealEmblem } from "./WaxSealEmblem";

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
  ceremonyNonce?: number;
  onChangeViewMode: (mode: RoomViewMode) => void;
  onToggleSound: () => void;
  onTriggerInteraction: (action: RoomInteractionKey, source?: "hotspot" | "toolbar") => void;
  onPostcardSaved: () => void;
  onOpenCertificate?: () => void;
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

export const POSTCARD_QR_ANCHOR_URL =
  "https://breakneo.github.io/earn-petfinder-pawcard/#/partner";

function buildPostcardDemoUrl(): string {
  return POSTCARD_QR_ANCHOR_URL;
}

function buildShareCaption(opts: {
  locale: Locale;
  userName: string;
  buddyName: string;
  shelterRegion: string;
  waitDays: number;
}): string {
  if (opts.locale === "zh") {
    return `刚给「${opts.userName}」做了一张活体纪念卡，匹配到了同款流浪伙伴「${opts.buddyName}」！它在${opts.shelterRegion}已经等待了 ${opts.waitDays} 天。顺手转发这张同框明信片，帮等待最久的毛孩多被看见一次。`;
  }
  return `Just crafted a living PawCard for ${opts.userName} and met their shelter twin ${opts.buddyName}! ${opts.buddyName} has been waiting ${opts.waitDays} days at ${opts.shelterRegion}. Sharing this keepsake postcard so a long-stay companion can finally be seen.`;
}

function legacyCopyText(text: string): boolean {
  const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  const field = document.createElement("textarea");
  field.value = text;
  field.setAttribute("readonly", "");
  field.style.cssText = "position:fixed;inset-block-start:0;opacity:0;pointer-events:none;";
  document.body.append(field);
  field.select();
  try {
    return document.execCommand("copy");
  } catch {
    return false;
  } finally {
    field.remove();
    previousFocus?.focus({ preventScroll: true });
  }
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
  ceremonyNonce = 0,
  onChangeViewMode,
  onToggleSound,
  onTriggerInteraction,
  onPostcardSaved,
  onOpenCertificate,
  onJumpToSupport,
}: CozyLivingRoomProps) {
  const prefersReduced = usePrefersReducedMotion();
  const [backdropVideoFailed, setBackdropVideoFailed] = useState(false);
  const [activeSpeaker, setActiveSpeaker] = useState<"a" | "b" | null>(null);
  const [dismissedTooltip, setDismissedTooltip] = useState<RoomInteractionKey | null>(null);
  const [dismissedWeatherTooltip, setDismissedWeatherTooltip] = useState(false);
  const [copyState, setCopyState] = useState<"idle" | "copied" | "failed">("idle");
  const [copyLiveMsg, setCopyLiveMsg] = useState("");
  const copyTimerRef = useRef<number | null>(null);
  const lastLiveMsgRef = useRef<string>("");

  const isKeepsakeMode = viewMode === "keepsake";
  const { hasGuardianKeepsake: hasDecor, hasFilmPack: hasGuardian } =
    resolveTierEntitlements(unlockedTiers);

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
      ? publicAssetUrl("media/rooms/room-rainy-idle.webp")
      : publicAssetUrl("media/rooms/cd-rainy-lamp-off.webp")
    : publicAssetUrl("media/rooms/room-sunny-idle.webp");

  useEffect(() => {
    setBackdropVideoFailed(false);
  }, [roomScene, speciesPair, viewMode]);

  useEffect(() => {
    return () => {
      petAudio.stopAll();
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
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
      ? getShortWish(matchedBuddy.storyZh, 80)
      : getShortWish(matchedBuddy.storyEn, 130);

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
          ? "点击彩色图标喂零食、轻抚、逗玩，或点画面右下角图标切换晴雨光影。"
          : "Tap the color icons to treat, pat, or play, or use the corner sun/moon button for lighting."
        : locale === "zh"
        ? "点击画面中的食盆、毛线球、抱枕或落地暖灯互动，点右下角图标可切换晴雨光影。"
        : "Click the bowl, companions, cushion, or lamp to preview moments, or tap the corner toggle for lighting.";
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

  const handleCopyShareCaption = async () => {
    const shelterRegion = locale === "zh" ? matchedBuddy.shelterRegionZh : matchedBuddy.shelterRegion;
    const caption = buildShareCaption({
      locale,
      userName: displayUserName,
      buddyName: displayBuddyName,
      shelterRegion,
      waitDays: matchedBuddy.waitDays,
    });

    let ok = false;
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
        await navigator.clipboard.writeText(caption);
        ok = true;
      } else {
        ok = legacyCopyText(caption);
      }
    } catch {
      ok = legacyCopyText(caption);
    }

    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = null;
    }

    setCopyState(ok ? "copied" : "failed");
    let msg = ok
      ? locale === "zh"
        ? "已复制分享文案"
        : "Share caption copied"
      : locale === "zh"
      ? "复制失败，请重试"
      : "Copy failed";
    if (msg === lastLiveMsgRef.current) {
      msg += "\u00A0";
    }
    lastLiveMsgRef.current = msg;
    setCopyLiveMsg("");
    requestAnimationFrame(() => setCopyLiveMsg(msg));

    copyTimerRef.current = window.setTimeout(() => {
      setCopyState("idle");
      setCopyLiveMsg("");
      copyTimerRef.current = null;
    }, 2400);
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

      // $3 Golden sunbeam wash (delicate warm shaft, zero glare)
      if (hasDecor) {
        const wash = ctx.createLinearGradient(0, 0, exportW * 0.74, exportH * 0.74);
        wash.addColorStop(0, isRainy ? "rgba(255, 206, 126, 0.14)" : "rgba(255, 224, 152, 0.15)");
        wash.addColorStop(0.5, "rgba(255, 228, 168, 0.06)");
        wash.addColorStop(1, "rgba(255, 228, 168, 0)");
        ctx.fillStyle = wash;
        ctx.fillRect(0, 0, exportW, exportH);
      }

      // $5 Guardian / Rainy Warm Lamp Radial Glow (soft ambient halo)
      if (showLampAura) {
        const lx = exportW * 0.91;
        const ly = exportH * 0.24;
        const glow = ctx.createRadialGradient(lx, ly, 24, lx, ly, 360);
        const peakAlpha = isRainy ? (hasGuardian ? 0.36 : 0.28) : 0.2;
        glow.addColorStop(0, `rgba(255, 216, 124, ${peakAlpha})`);
        glow.addColorStop(0.55, `rgba(252, 196, 88, ${(peakAlpha * 0.38).toFixed(2)})`);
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
        const pad = 26;
        const photoW = opts.w - pad * 2;
        const photoH = 390;
        const px = x + pad;
        const py = y + 28;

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

        // Bold thumbnail-readable wait-days badge on photo bottom-right (clear even at 400px!)
        if (opts.topBadge) {
          ctx.font = "800 32px 'Plus Jakarta Sans', sans-serif";
          const tw = Math.min(photoW - 32, ctx.measureText(opts.topBadge).width + 44);
          const th = 56;
          const bx = px + photoW - tw - 14;
          const by = py + photoH - th - 14;
          ctx.save();
          ctx.shadowColor = "rgba(20, 32, 26, 0.34)";
          ctx.shadowBlur = 14;
          ctx.shadowOffsetY = 4;
          drawRoundedRect(ctx, bx, by, tw, th, 28);
          ctx.fillStyle = "rgba(190, 56, 26, 0.96)";
          ctx.fill();
          ctx.shadowColor = "transparent";
          ctx.lineWidth = 2.5;
          ctx.strokeStyle = "rgba(255, 248, 236, 0.85)";
          ctx.stroke();
          ctx.fillStyle = "#FFFDF8";
          ctx.textAlign = "center";
          ctx.fillText(opts.topBadge, bx + tw / 2, by + 39, tw - 24);
          ctx.textAlign = "left";
          ctx.restore();
        }

        // Caption area below photo
        const capY = py + photoH + 52;
        ctx.fillStyle = "#182A22";
        ctx.font = "700 40px 'Fraunces', Georgia, serif";
        ctx.fillText(opts.name, px + 4, capY, photoW - 140);

        // Species pill on right of caption
        ctx.font = "700 20px 'Plus Jakarta Sans', sans-serif";
        const spW = Math.max(82, ctx.measureText(opts.speciesTag).width + 32);
        drawRoundedRect(ctx, px + photoW - spW, capY - 30, spW, 36, 18);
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
        ctx.font = "600 23px 'Plus Jakarta Sans', sans-serif";
        ctx.fillText(opts.subline, subX, subY, photoW - (subX - px) - 4);

        ctx.restore();
      };

      drawPolaroid({
        cx: 540,
        cy: 322,
        w: 552,
        h: 576,
        tiltDeg: -1.25,
        img: userImg,
        fallbackColor: userPet.palette.secondary,
        name: displayUserName,
        speciesTag: userSpeciesTag,
        subline: userCoatLabel,
        swatches: [userPet.palette.primary, userPet.palette.secondary, userPet.palette.accent],
        ribbonLabel: userFrameRibbon,
      });

      drawPolaroid({
        cx: 1380,
        cy: 322,
        w: 552,
        h: 576,
        tiltDeg: 1.25,
        img: buddyImg,
        fallbackColor: matchedBuddy.palette.secondary,
        name: displayBuddyName,
        speciesTag: buddySpeciesTag,
        subline: locale === "zh" ? matchedBuddy.coatNoteZh : matchedBuddy.coatNoteEn,
        topBadge:
          locale === "zh"
            ? `等待 ${matchedBuddy.waitDays} 天`
            : `Waiting ${matchedBuddy.waitDays} days`,
        ribbonLabel: locale === "zh" ? "同款待领养伙伴" : "Shelter Lookalike",
      });

      // Center heart connector medallion
      ctx.save();
      ctx.shadowColor = "rgba(24, 42, 34, 0.22)";
      ctx.shadowBlur = 22;
      ctx.shadowOffsetY = 8;
      ctx.beginPath();
      ctx.arc(960, 312, 44, 0, Math.PI * 2);
      ctx.fillStyle = hasDecor ? "#FFF6E0" : "#FFFDF8";
      ctx.fill();
      ctx.shadowColor = "transparent";
      ctx.lineWidth = 4;
      ctx.strokeStyle = hasDecor ? "#D99326" : "#D95B38";
      ctx.stroke();
      ctx.fillStyle = "#D95B38";
      ctx.font = "700 40px 'Plus Jakarta Sans', sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("♥", 960, 326);
      ctx.textAlign = "left";
      ctx.restore();

      const footerH = 276;
      const footerTop = exportH - footerH;
      const qrCardW = 398;
      const qrCardH = 424;
      const qrCardX = exportW - qrCardW - 34;
      const qrCardY = exportH - qrCardH - 16;

      // $3 Gilded Guardian Nameplate + Embossed Wax Seal Emblem (cleanly above footer & left of enlarged QR card — zero overlap)
      if (hasDecor) {
        const badgeW = 430;
        const badgeH = 68;
        const bx = qrCardX - badgeW - 26;
        const by = footerTop - badgeH - 18;
        ctx.save();
        drawRoundedRect(ctx, bx, by, badgeW, badgeH, 34);
        const plateGrad = ctx.createLinearGradient(bx, by, bx + badgeW, by + badgeH);
        plateGrad.addColorStop(0, "rgba(252, 245, 224, 0.97)");
        plateGrad.addColorStop(0.55, "rgba(244, 225, 178, 0.97)");
        plateGrad.addColorStop(1, "rgba(232, 198, 128, 0.97)");
        ctx.fillStyle = plateGrad;
        ctx.fill();
        ctx.lineWidth = 2.8;
        ctx.strokeStyle = "#B68226";
        ctx.stroke();

        // Compact 3D embossed wax seal emblem anchored at left of brushed brass nameplate
        drawEmbossedWaxSealOnCanvas(ctx, bx + 38, by + badgeH / 2, 24, locale, {
          withRibbons: false,
          compact: true,
        });

        ctx.font = "700 21px 'Plus Jakarta Sans', sans-serif";
        drawPairedBadgeTitle(
          ctx,
          displayUserName,
          displayBuddyName,
          bx + 76,
          by + 29,
          badgeW - 94
        );
        ctx.fillStyle = "#6F470B";
        ctx.font = "700 16px 'Plus Jakarta Sans', sans-serif";
        ctx.fillText(
          locale === "zh" ? "鎏金守护铭牌 · 火漆印记" : "Gilded Guardian Nameplate",
          bx + 76,
          by + 53,
          badgeW - 94
        );
        ctx.restore();
      }

      // High-contrast 400px-thumbnail-readable postcard footer strip + enlarged ~1.6x scannable QR card
      const textMaxW = qrCardX - 96;
      const shelterLabel =
        locale === "zh" ? matchedBuddy.shelterRegionZh : matchedBuddy.shelterRegion;
      const qrUrl = buildPostcardDemoUrl();
      const postcardDialogueLine =
        locale === "zh"
          ? `${displayUserName}：“${dialogue.a.zh}”   ·   ${displayBuddyName}：“${dialogue.b.zh}”`
          : `${displayUserName}: "${dialogue.a.en}"   ·   ${displayBuddyName}: "${dialogue.b.en}"`;

      ctx.fillStyle = "rgba(18, 35, 27, 0.94)";
      ctx.fillRect(0, footerTop, exportW, footerH);
      ctx.fillStyle = hasDecor ? "rgba(217, 147, 38, 0.85)" : "rgba(247, 217, 180, 0.48)";
      ctx.fillRect(0, footerTop, exportW, 3);

      // Row 1: Prominent wait-days pill + shelter name (crystal clear even at 400px phone thumbnail!)
      const waitPillText =
        locale === "zh"
          ? `等待 ${matchedBuddy.waitDays} 天`
          : `Waiting ${matchedBuddy.waitDays} days`;
      ctx.font = "800 36px 'Plus Jakarta Sans', sans-serif";
      const pillW = Math.min(420, ctx.measureText(waitPillText).width + 44);
      const pillH = 58;
      const pillX = 56;
      const pillY = footerTop + 28;
      drawRoundedRect(ctx, pillX, pillY, pillW, pillH, 29);
      ctx.fillStyle = "#C94E2C";
      ctx.fill();
      ctx.fillStyle = "#FFFDF8";
      ctx.textAlign = "center";
      ctx.fillText(waitPillText, pillX + pillW / 2, pillY + 41, pillW - 22);
      ctx.textAlign = "left";

      ctx.fillStyle = "#F7D9B4";
      ctx.font = "700 36px 'Plus Jakarta Sans', sans-serif";
      ctx.fillText(
        shelterLabel,
        pillX + pillW + 24,
        pillY + 42,
        textMaxW - pillW - 24
      );

      // Row 2: Hero twin headline
      ctx.fillStyle = "#FFFDF8";
      ctx.font = "700 46px 'Fraunces', Georgia, serif";
      ctx.fillText(
        locale === "zh"
          ? `${userPetNameZh} 的同款流浪伙伴 · ${matchedBuddy.nameZh}`
          : `${userPetNameEn}'s Shelter Twin · ${matchedBuddy.name}`,
        56,
        footerTop + 148,
        textMaxW
      );

      // Row 3: Warm social share hook (large bold copy readable at 400px!)
      ctx.fillStyle = "#E8F3EC";
      ctx.font = "600 31px 'Plus Jakarta Sans', sans-serif";
      ctx.fillText(
        locale === "zh"
          ? `转发这张同框明信片，帮等待 ${matchedBuddy.waitDays} 天的 ${matchedBuddy.nameZh} 被未来的家人看见 ♥`
          : `Share this postcard so ${matchedBuddy.name} can be seen after ${matchedBuddy.waitDays} days waiting ♥`,
        56,
        footerTop + 204,
        textMaxW
      );

      // Row 4: Quiet dialogue with proper Chinese curly quotes in ZH
      ctx.fillStyle = "rgba(251, 251, 247, 0.80)";
      ctx.font = "500 21px 'Plus Jakarta Sans', sans-serif";
      ctx.fillText(postcardDialogueLine, 56, footerTop + 248, textMaxW);

      // Enlarged (~1.6x) crisp white QR code card on right (pixel-snapped 10px modules + 3.4-module pure white quiet zone — decodable down to 400px thumbnails!)
      ctx.save();
      ctx.shadowColor = "rgba(12, 24, 18, 0.32)";
      ctx.shadowBlur = 24;
      ctx.shadowOffsetY = 8;
      drawRoundedRect(ctx, qrCardX, qrCardY, qrCardW, qrCardH, 22);
      ctx.fillStyle = "#FFFFFF";
      ctx.fill();
      ctx.shadowColor = "transparent";
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = hasDecor ? "rgba(217, 147, 38, 0.72)" : "rgba(24, 42, 34, 0.16)";
      ctx.stroke();

      const qrBoxSize = 370;
      const qrBoxX = qrCardX + Math.round((qrCardW - qrBoxSize) / 2);
      const qrBoxY = qrCardY + 12;
      drawQrCodeOnCanvas(ctx, qrUrl, qrBoxX, qrBoxY, qrBoxSize, {
        quietModules: 2,
        darkColor: "#111111",
        lightColor: "#FFFFFF",
      });

      ctx.fillStyle = "#182A22";
      ctx.font = "700 20px 'Plus Jakarta Sans', sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(
        locale === "zh" ? "扫码查看示例救助卡" : "Scan · Demo Shelter Card",
        qrCardX + qrCardW / 2,
        qrCardY + qrCardH - 16,
        qrCardW - 24
      );
      ctx.textAlign = "left";
      ctx.restore();
    } else {
      // Sample Film Preview postcard export (with matching scannable QR + thumbnail-readable hook)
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
        wash.addColorStop(0, isRainy ? "rgba(255, 206, 126, 0.14)" : "rgba(255, 224, 152, 0.14)");
        wash.addColorStop(0.5, "rgba(255, 228, 168, 0.05)");
        wash.addColorStop(1, "rgba(255, 228, 168, 0)");
        ctx.fillStyle = wash;
        ctx.fillRect(0, 0, exportW, exportH);
      }

      if (showLampAura) {
        const lx = exportW * 0.93;
        const ly = exportH * 0.29;
        const glow = ctx.createRadialGradient(lx, ly, 24, lx, ly, 280);
        const peakAlpha = isRainy ? (hasGuardian ? 0.36 : 0.28) : 0.2;
        glow.addColorStop(0, `rgba(255, 214, 122, ${peakAlpha})`);
        glow.addColorStop(1, "rgba(255, 212, 126, 0)");
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(lx, ly, 280, 0, Math.PI * 2);
        ctx.fill();
      }

      const sampleFooterH = 260;
      const sampleFooterTop = exportH - sampleFooterH;
      const qrCardW = 398;
      const qrCardH = 424;
      const qrCardX = exportW - qrCardW - 34;
      const qrCardY = exportH - qrCardH - 16;

      if (hasDecor) {
        const badgeW = 430;
        const badgeH = 70;
        const bx = qrCardX - badgeW - 26;
        const by = sampleFooterTop - badgeH - 18;
        ctx.save();
        drawRoundedRect(ctx, bx, by, badgeW, badgeH, 35);
        const plateGrad = ctx.createLinearGradient(bx, by, bx + badgeW, by + badgeH);
        plateGrad.addColorStop(0, "rgba(252, 245, 224, 0.96)");
        plateGrad.addColorStop(1, "rgba(232, 198, 128, 0.96)");
        ctx.fillStyle = plateGrad;
        ctx.fill();
        ctx.lineWidth = 2.8;
        ctx.strokeStyle = "#B68226";
        ctx.stroke();
        drawEmbossedWaxSealOnCanvas(ctx, bx + 38, by + badgeH / 2, 24, locale, {
          withRibbons: false,
          compact: true,
        });
        ctx.font = "700 22px 'Plus Jakarta Sans', sans-serif";
        drawPairedBadgeTitle(
          ctx,
          displayUserName,
          displayBuddyName,
          bx + 76,
          by + 31,
          badgeW - 96
        );
        ctx.fillStyle = "#6F470B";
        ctx.font = "700 17px 'Plus Jakarta Sans', sans-serif";
        ctx.fillText(
          locale === "zh" ? "鎏金守护铭牌" : "Gilded Guardian Nameplate",
          bx + 76,
          by + 55,
          badgeW - 96
        );
        ctx.restore();
      }

      const textMaxW = qrCardX - 96;
      const shelterLabel =
        locale === "zh" ? matchedBuddy.shelterRegionZh : matchedBuddy.shelterRegion;
      const qrUrl = buildPostcardDemoUrl();
      const sampleDialogueLine =
        locale === "zh"
          ? `${displayUserName}：“${dialogue.a.zh}”   ·   ${displayBuddyName}：“${dialogue.b.zh}”`
          : `${displayUserName}: "${dialogue.a.en}"   ·   ${displayBuddyName}: "${dialogue.b.en}"`;

      ctx.fillStyle = "rgba(18, 35, 27, 0.92)";
      ctx.fillRect(0, sampleFooterTop, exportW, sampleFooterH);

      const waitPillText =
        locale === "zh"
          ? `等待 ${matchedBuddy.waitDays} 天`
          : `Waiting ${matchedBuddy.waitDays} days`;
      ctx.font = "800 34px 'Plus Jakarta Sans', sans-serif";
      const pillW = Math.min(400, ctx.measureText(waitPillText).width + 40);
      const pillH = 54;
      drawRoundedRect(ctx, 56, sampleFooterTop + 26, pillW, pillH, 27);
      ctx.fillStyle = "#C94E2C";
      ctx.fill();
      ctx.fillStyle = "#FFFDF8";
      ctx.textAlign = "center";
      ctx.fillText(waitPillText, 56 + pillW / 2, sampleFooterTop + 64, pillW - 20);
      ctx.textAlign = "left";

      ctx.fillStyle = "#F7D9B4";
      ctx.font = "700 35px 'Plus Jakarta Sans', sans-serif";
      ctx.fillText(shelterLabel, 56 + pillW + 22, sampleFooterTop + 64, textMaxW - pillW - 22);

      ctx.fillStyle = "#FBFBF7";
      ctx.font = "700 42px 'Fraunces', Georgia, serif";
      ctx.fillText(
        locale === "zh"
          ? `爪迹示范短片明信片 · ${userPetNameZh} 与 ${matchedBuddy.nameZh}`
          : `PawCard Sample Film Postcard · ${userPetNameEn} & ${matchedBuddy.name}`,
        56,
        sampleFooterTop + 142,
        textMaxW
      );
      ctx.fillStyle = "#E8F3EC";
      ctx.font = "600 27px 'Plus Jakarta Sans', sans-serif";
      ctx.fillText(sampleDialogueLine, 56, sampleFooterTop + 206, textMaxW);

      ctx.save();
      ctx.shadowColor = "rgba(12, 24, 18, 0.32)";
      ctx.shadowBlur = 24;
      ctx.shadowOffsetY = 8;
      drawRoundedRect(ctx, qrCardX, qrCardY, qrCardW, qrCardH, 22);
      ctx.fillStyle = "#FFFFFF";
      ctx.fill();
      ctx.shadowColor = "transparent";
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = hasDecor ? "rgba(217, 147, 38, 0.72)" : "rgba(24, 42, 34, 0.16)";
      ctx.stroke();

      const qrBoxSize = 370;
      drawQrCodeOnCanvas(
        ctx,
        qrUrl,
        qrCardX + Math.round((qrCardW - qrBoxSize) / 2),
        qrCardY + 12,
        qrBoxSize,
        { quietModules: 2, darkColor: "#111111", lightColor: "#FFFFFF" }
      );
      ctx.fillStyle = "#182A22";
      ctx.font = "700 20px 'Plus Jakarta Sans', sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(
        locale === "zh" ? "扫码查看示例救助卡" : "Scan · Demo Shelter Card",
        qrCardX + qrCardW / 2,
        qrCardY + qrCardH - 16,
        qrCardW - 24
      );
      ctx.textAlign = "left";
      ctx.restore();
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
          {soundEnabled && activeSpeaker === "a" && (
            <span className="speaker-wave" aria-hidden="true">
              <i />
              <i />
              <i />
            </span>
          )}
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
          {soundEnabled && activeSpeaker === "b" && (
            <span className="speaker-wave" aria-hidden="true">
              <i />
              <i />
              <i />
            </span>
          )}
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

          <span className="room-copy-wrap">
            <button
              type="button"
              className={`btn-secondary compact-btn room-copy-caption-btn ${
                copyState === "copied" ? "is-copied" : copyState === "failed" ? "is-failed" : ""
              }`}
              data-testid="room-copy-caption"
              data-copied={copyState === "copied" ? "" : undefined}
              data-failed={copyState === "failed" ? "" : undefined}
              onClick={() => void handleCopyShareCaption()}
            >
              <svg
                className="copy-caption-icon"
                viewBox="0 0 24 24"
                width="15"
                height="15"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.1"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
                focusable="false"
              >
                {copyState === "copied" ? (
                  <path d="m5 12.5 4.2 4.2L19 7" />
                ) : (
                  <>
                    <rect x="9" y="9" width="11" height="11" rx="2" />
                    <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
                  </>
                )}
              </svg>
              <span>
                {copyState === "copied"
                  ? locale === "zh"
                    ? "已复制文案"
                    : "Caption copied"
                  : copyState === "failed"
                  ? locale === "zh"
                    ? "复制失败"
                    : "Copy failed"
                  : locale === "zh"
                  ? "复制分享文案"
                  : "Copy share caption"}
              </span>
            </button>
            <span className="sr-only" role="status" data-testid="room-copy-status">
              {copyLiveMsg}
            </span>
          </span>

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
              <span>
                {locale === "zh"
                  ? "你的毛孩与同款待领养伙伴同框 · 浏览器本地免费运行"
                  : "Your companion framed beside your shelter buddy · Free local keepsake"}
              </span>
            </p>
          ) : (
            <p className="room-mode-note is-sample-notice" data-testid="sample-reel-notice">
              <span>
                {locale === "zh"
                  ? "示范样片｜升级 5 美元专属合拍包，可按你的真实照片定制专属 4 秒合拍短片。"
                  : "Sample reel · Unlock the $5 Dual-Pet Film Pack to commission a custom 4s film from your actual photos."}
              </span>
              {onJumpToSupport && (
                <button
                  type="button"
                  className="mode-note-link"
                  onClick={onJumpToSupport}
                >
                  {locale === "zh" ? "了解合拍包 →" : "View $5 Pack →"}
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

          {/* Bottom-Right Stage Corner Weather Toggle (Sun / Moon) */}
          <div className="room-corner-dock" data-testid="room-corner-dock">
            {!isKeepsakeMode && (
              <span
                className={`sample-weather-hint ${isRainy ? "is-rainy" : "is-sunny"}`}
                data-testid="sample-weather-hint"
                aria-hidden="true"
              >
                {locale === "zh" ? "晴雨光影" : "Lighting"}
              </span>
            )}
            <button
              type="button"
              className={`room-weather-toggle ${isRainy ? "is-rainy" : "is-sunny"} ${
                dismissedWeatherTooltip ? "is-tooltip-dismissed" : ""
              }`}
              data-testid="room-weather-toggle"
              data-weather-icon={isRainy ? "sun" : "moon"}
              aria-pressed={isRainy}
              aria-label={weatherToggleLabel}
              title={weatherToggleLabel}
              onClick={(e) => {
                if (e.detail > 0) {
                  e.currentTarget.blur();
                }
                handleAction("rainy", "toolbar");
              }}
              onPointerMove={() => {
                if (dismissedWeatherTooltip) setDismissedWeatherTooltip(false);
              }}
              onMouseEnter={() => {
                if (dismissedWeatherTooltip) setDismissedWeatherTooltip(false);
              }}
              onMouseLeave={() => {
                if (dismissedWeatherTooltip) setDismissedWeatherTooltip(false);
              }}
              onBlur={() => {
                if (dismissedWeatherTooltip) setDismissedWeatherTooltip(false);
              }}
              onKeyDown={(e) => {
                if (e.key === "Escape") {
                  setDismissedWeatherTooltip(true);
                }
              }}
            >
              {isRainy ? (
                <svg
                  className="weather-toggle-icon"
                  viewBox="0 0 24 24"
                  width="22"
                  height="22"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.1"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                  focusable="false"
                >
                  <circle cx="12" cy="12" r="4.4" fill="currentColor" fillOpacity="0.34" />
                  <line x1="12" y1="2.2" x2="12" y2="4.8" />
                  <line x1="12" y1="19.2" x2="12" y2="21.8" />
                  <line x1="5.07" y1="5.07" x2="6.9" y2="6.9" />
                  <line x1="17.1" y1="17.1" x2="18.93" y2="18.93" />
                  <line x1="2.2" y1="12" x2="4.8" y2="12" />
                  <line x1="19.2" y1="12" x2="21.8" y2="12" />
                  <line x1="5.07" y1="18.93" x2="6.9" y2="17.1" />
                  <line x1="17.1" y1="6.9" x2="18.93" y2="5.07" />
                </svg>
              ) : (
                <svg
                  className="weather-toggle-icon"
                  viewBox="0 0 24 24"
                  width="22"
                  height="22"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.95"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                  focusable="false"
                >
                  <path
                    d="M20.4 13.4A8.5 8.5 0 1 1 10.6 3.6a6.7 6.7 0 0 0 9.8 9.8Z"
                    fill="currentColor"
                    fillOpacity="0.32"
                  />
                  <circle cx="17.6" cy="5.6" r="1.05" fill="currentColor" stroke="none" />
                  <circle cx="19.8" cy="8.6" r="0.7" fill="currentColor" stroke="none" />
                </svg>
              )}
              <span className="weather-toggle-tooltip" aria-hidden="true">
                {weatherToggleLabel}
              </span>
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

          {/* $3 Gilded Guardian Nameplate + Embossed Wax Seal Ribbon: click to view/download Certificate; desktop floats beside corner toggle; mobile docks below stage */}
          {hasDecor && (
            <button
              key={`guardian-plate-${ceremonyNonce}`}
              type="button"
              className={`room-paired-badge is-gilded-nameplate ${
                isKeepsakeMode ? "is-keepsake-badge" : "is-sample-badge"
              } ${ceremonyNonce > 0 ? "is-wax-ceremony" : ""}`}
              data-testid="room-paired-badge"
              onClick={() => onOpenCertificate?.()}
            >
              <span className="paired-badge-seal" aria-hidden="true">
                <WaxSealEmblem locale={locale} size={34} withRibbons={false} compact />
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
                <span>{locale === "zh" ? "鎏金守护证书 · 点击查看" : "Gilded Certificate · View"}</span>
              </span>
              {ceremonyNonce > 0 && (
                <span className="room-ceremony-sparkles" aria-hidden="true">
                  <i className="rc-sp s1">✦</i>
                  <i className="rc-sp s2">✦</i>
                  <i className="rc-sp s3">✦</i>
                </span>
              )}
            </button>
          )}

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
                      width="24"
                      height="24"
                      fill="none"
                      aria-hidden="true"
                      focusable="false"
                    >
                      {/* Warm Amber/Orange duotone pet food bowl heaped with kibble */}
                      <path
                        d="M6.4 12.6a3.4 3.4 0 0 1 5.6-2.4 3.4 3.4 0 0 1 5.6 2.4H6.4Z"
                        fill="#F59E0B"
                      />
                      <circle cx="9.2" cy="8.1" r="1.3" fill="#D97706" />
                      <circle cx="14.8" cy="8.1" r="1.3" fill="#D97706" />
                      <circle cx="12" cy="6.1" r="1.35" fill="#F59E0B" />
                      <path
                        d="M3.2 12.8h17.6l-1.6 5.6a2.4 2.4 0 0 1-2.3 1.7H7.1a2.4 2.4 0 0 1-2.3-1.7l-1.6-5.6Z"
                        fill="#D95B16"
                      />
                      <path
                        d="M5.2 14.3h13.6"
                        stroke="#FDE68A"
                        strokeWidth="1.7"
                        strokeLinecap="round"
                      />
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
                      width="24"
                      height="24"
                      fill="none"
                      aria-hidden="true"
                      focusable="false"
                    >
                      {/* Rose Red/Pink duotone heart + gentle petting palm */}
                      <path
                        d="M12.2 5.9c.95-1.55 3.1-1.85 4.3-.55 1.15 1.25.95 3.2-.4 4.45L12.2 13.3l-3.9-3.5c-1.35-1.25-1.55-3.2-.4-4.45 1.2-1.3 3.35-1 4.3.55Z"
                        fill="#E11D48"
                      />
                      <path
                        d="M4.2 15.1h3.5l2.5 1.5h5.3a1.75 1.75 0 0 1 0 3.5H9.1l-4.9-2v-3Z"
                        fill="#FB7185"
                        stroke="#BE123C"
                        strokeWidth="1.4"
                        strokeLinejoin="round"
                      />
                      <rect x="3.2" y="14.1" width="2.2" height="6.2" rx="1.1" fill="#BE123C" />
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
                      width="24"
                      height="24"
                      fill="none"
                      aria-hidden="true"
                      focusable="false"
                    >
                      {/* Simplified Emerald Green yarn ball (2 crisp inner arcs + playful loose thread) */}
                      <circle cx="10.5" cy="11.5" r="7.2" fill="#10B981" />
                      <path
                        d="M4.4 7.7Q10.5 11.4 17.5 9.8M4.2 15Q10.8 14 15.6 6.4"
                        stroke="#064E3B"
                        strokeWidth="2"
                        strokeLinecap="round"
                      />
                      <path
                        d="M15.8 16.4C17.6 18.2 20 18.6 21.2 17C22 15.9 21.6 14.5 20.6 14.3"
                        stroke="#059669"
                        strokeWidth="2.1"
                        strokeLinecap="round"
                      />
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
                  className={`room-tool-btn is-icon-btn is-tone-${tool.key} ${
                    isRecent ? "is-recent" : ""
                  } ${isDismissed ? "is-tooltip-dismissed" : ""}`}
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
