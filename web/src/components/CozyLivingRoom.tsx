import { useEffect, useRef, useState } from "react";
import { ILLUSTRATIVE_SHELTER_BUDDIES, PET_PRESETS } from "../data/companions";
import {
  MEDIA_ASSETS_ENABLED,
  PET_MEDIA_SLOTS,
  ROOM_BACKDROP_SLOTS,
  ROOM_PROP_SLOTS,
} from "../data/mediaSlots";
import type {
  BilingualText,
  CoatPalette,
  Locale,
  PersonalityTraits,
  PetProfile,
  ShelterBuddy,
  Species,
  TierId,
} from "../types";
import { usePrefersReducedMotion } from "./LivePetCard";

interface CozyLivingRoomProps {
  userPet: PetProfile;
  matchedBuddy: ShelterBuddy;
  unlockedTiers: Set<TierId>;
  locale: Locale;
}

type PetActionState = "wander" | "greet" | "chase_toy" | "nap" | "snack" | "window_watch";

interface RoomPet {
  id: string;
  sourceId: string;
  photoSrc: string | null;
  name: string;
  species: Species;
  palette: CoatPalette;
  traits: PersonalityTraits;
  isUser: boolean;
  isMatched: boolean;
  x: number;
  y: number;
  targetX: number;
  targetY: number;
  facing: number; // 1 right, -1 left
  state: PetActionState;
  stateTimer: number;
  bubble: BilingualText | null;
  bubbleTimer: number;
  bobPhase: number;
}

interface RoomToy {
  x: number;
  y: number;
  vx: number;
  vy: number;
  ttl: number;
  trail: Array<{ x: number; y: number }>;
}

interface RoomTreat {
  x: number;
  y: number;
  ttl: number;
}

interface HeartParticle {
  x: number;
  y: number;
  vy: number;
  life: number;
}

const LOGICAL_W = 960;
const LOGICAL_H = 480;

function resolvePetPhotoSrc(
  sourceId: string,
  customPhotoUrl?: string | null
): string | null {
  if (customPhotoUrl) return customPhotoUrl;
  if (!MEDIA_ASSETS_ENABLED) return null;
  return PET_MEDIA_SLOTS[sourceId]?.portraitUrl ?? null;
}

function drawCoverImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  dx: number,
  dy: number,
  dw: number,
  dh: number,
  focusY = 0.24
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

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

export function CozyLivingRoom({
  userPet,
  matchedBuddy,
  unlockedTiers,
  locale,
}: CozyLivingRoomProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const petsRef = useRef<RoomPet[]>([]);
  const petImageCacheRef = useRef<Map<string, HTMLImageElement>>(new Map());
  const toyRef = useRef<RoomToy | null>(null);
  const treatsRef = useRef<RoomTreat[]>([]);
  const heartsRef = useRef<HeartParticle[]>([]);

  const prefersReduced = usePrefersReducedMotion();
  const [isRainy, setIsRainy] = useState(false);
  const [backdropVideoFailed, setBackdropVideoFailed] = useState(false);

  const isRainyRef = useRef(isRainy);
  isRainyRef.current = isRainy;

  const localeRef = useRef<Locale>(locale);
  localeRef.current = locale;

  const hasDecor = unlockedTiers.has("cozy_decor");
  const hasLantern = unlockedTiers.has("guardian_seal");

  useEffect(() => {
    setBackdropVideoFailed(false);
  }, [isRainy]);

  const activeRoomSlot =
    ROOM_BACKDROP_SLOTS[isRainy ? "room-rainy-evening" : "room-sunny-day"];

  const matchedPreset = PET_PRESETS.find((p) => p.id === userPet.id);
  const isPresetDefaultName =
    matchedPreset &&
    (userPet.name === matchedPreset.name || userPet.name === matchedPreset.nameZh);
  const userPetNameEn = isPresetDefaultName
    ? matchedPreset.name
    : userPet.name || "Mochi";
  const userPetNameZh = isPresetDefaultName
    ? matchedPreset.nameZh ?? matchedPreset.name
    : userPet.name || "麻薯";

  const userPortraitUrl = resolvePetPhotoSrc(userPet.id, userPet.photoDataUrl);
  const buddyPortraitUrl = resolvePetPhotoSrc(matchedBuddy.id);

  const [moments, setMoments] = useState<BilingualText[]>([
    {
      en: `${userPetNameEn} stepped into the cozy living room to say hello to ${matchedBuddy.name}.`,
      zh: `${userPetNameZh} 刚搬进迷你云客厅，正和 ${matchedBuddy.nameZh} 互相嗅嗅打招呼。`,
    },
  ]);

  useEffect(() => {
    setMoments((prev) => {
      const greeting: BilingualText = {
        en: `${userPetNameEn} stepped into the cozy living room to say hello to ${matchedBuddy.name}.`,
        zh: `${userPetNameZh} 刚搬进迷你云客厅，正和 ${matchedBuddy.nameZh} 互相嗅嗅打招呼。`,
      };
      if (prev.length <= 1) return [greeting];
      return [prev[0], ...prev.slice(1, 3)];
    });
  }, [userPetNameEn, userPetNameZh, matchedBuddy.name, matchedBuddy.nameZh]);

  const pushMoment = (msg: BilingualText) => {
    setMoments((prev) => [msg, ...prev].slice(0, 3));
  };

  // Preload photographic portraits for active pets into canvas cache
  const ensureCachedImage = (src: string | null) => {
    if (!src) return;
    if (petImageCacheRef.current.has(src)) return;
    const img = new Image();
    img.onload = () => {
      petImageCacheRef.current.set(src, img);
    };
    img.src = src;
  };

  // Sync pets whenever userPet, matchedBuddy, or locale changes
  useEffect(() => {
    const roommates = ILLUSTRATIVE_SHELTER_BUDDIES.filter(
      (b) => b.id !== matchedBuddy.id
    ).slice(0, 2);

    const existing = new Map(petsRef.current.map((p) => [p.id, p]));
    const buildPet = (
      id: string,
      sourceId: string,
      photoSrc: string | null,
      name: string,
      species: Species,
      palette: CoatPalette,
      traits: PersonalityTraits,
      isUser: boolean,
      isMatched: boolean,
      defaultX: number,
      defaultY: number
    ): RoomPet => {
      ensureCachedImage(photoSrc);
      const prev = existing.get(id);
      if (prev) {
        return {
          ...prev,
          sourceId,
          photoSrc,
          name,
          species,
          palette,
          traits,
          isUser,
          isMatched,
        };
      }
      return {
        id,
        sourceId,
        photoSrc,
        name,
        species,
        palette,
        traits,
        isUser,
        isMatched,
        x: defaultX,
        y: defaultY,
        targetX: defaultX,
        targetY: defaultY,
        facing: defaultX > LOGICAL_W / 2 ? -1 : 1,
        state: "wander",
        stateTimer: 1.8 + Math.random() * 2.5,
        bubble: null,
        bubbleTimer: 0,
        bobPhase: Math.random() * Math.PI * 2,
      };
    };

    petsRef.current = [
      buildPet(
        "user-pet",
        userPet.id,
        resolvePetPhotoSrc(userPet.id, userPet.photoDataUrl),
        userPet.name || (locale === "zh" ? "麻薯" : "Mochi"),
        userPet.species,
        userPet.palette,
        userPet.traits,
        true,
        false,
        355,
        368
      ),
      buildPet(
        "matched-buddy",
        matchedBuddy.id,
        resolvePetPhotoSrc(matchedBuddy.id),
        locale === "zh" ? matchedBuddy.nameZh : matchedBuddy.name,
        matchedBuddy.species,
        matchedBuddy.palette,
        matchedBuddy.traits,
        false,
        true,
        528,
        358
      ),
      ...roommates.map((rm, idx) =>
        buildPet(
          rm.id,
          rm.id,
          resolvePetPhotoSrc(rm.id),
          locale === "zh" ? rm.nameZh : rm.name,
          rm.species,
          rm.palette,
          rm.traits,
          false,
          false,
          idx === 0 ? 730 : 228,
          idx === 0 ? 392 : 386
        )
      ),
    ];
  }, [userPet, matchedBuddy, locale]);

  // Interactive visitor triggers
  const handleOfferTreat = () => {
    const tx = 395 + Math.random() * 170;
    const ty = 356 + Math.random() * 28;
    treatsRef.current.push({ x: tx, y: ty, ttl: 9 });
    const snackOffsets: Array<[number, number]> = [
      [-98, 4],
      [98, 4],
      [-68, 34],
      [68, 34],
    ];
    petsRef.current.forEach((p, idx) => {
      if (p.state !== "nap" || p.traits.goofy > 40) {
        p.state = "snack";
        const [ox, oy] = snackOffsets[idx % snackOffsets.length];
        p.targetX = Math.max(175, Math.min(805, tx + ox));
        p.targetY = Math.max(330, Math.min(420, ty + oy));
        p.stateTimer = 4.2;
        p.bubble = { en: "Yum!", zh: "小鱼干！" };
        p.bubbleTimer = 2.6;
      }
    });
    pushMoment({
      en: `You placed warm treats on the rug, and ${userPetNameEn} trotted over with ${matchedBuddy.name}.`,
      zh: `你撒下一把香喷喷的小零食，${userPetNameZh} 和 ${matchedBuddy.nameZh} 迈着小碎步凑了过来。`,
    });
  };

  const handleGentlePat = () => {
    petsRef.current.forEach((p, idx) => {
      if (idx < 2) {
        heartsRef.current.push({ x: p.x, y: p.y - 46, vy: -28, life: 1.8 });
        heartsRef.current.push({ x: p.x + 16, y: p.y - 38, vy: -34, life: 1.5 });
        p.bubble =
          p.species === "cat"
            ? { en: "Purrr ♡", zh: "呼噜噜 ♡" }
            : { en: "Woof ♡", zh: "摇尾巴 ♡" };
        p.bubbleTimer = 2.8;
      }
    });
    pushMoment({
      en: `Gentle chin scratches! ${matchedBuddy.name} blinked slowly with pure cozy bliss.`,
      zh: `轻柔摸了摸下巴，${matchedBuddy.nameZh} 开心得眯起了眼睛。`,
    });
  };

  const handleTossToy = () => {
    toyRef.current = {
      x: 245,
      y: 344,
      vx: 195 + Math.random() * 65,
      vy: -105,
      ttl: 10,
      trail: [{ x: 245, y: 344 }],
    };
    const chaseBubbles: BilingualText[] = [
      { en: "Got it!", zh: "接住它！" },
      { en: "So fluttery!", zh: "羽毛飘呀飘~" },
      { en: "Pounce!", zh: "看我一扑！" },
    ];
    petsRef.current.forEach((p, idx) => {
      if (p.traits.goofy >= 35) {
        p.state = "chase_toy";
        p.stateTimer = 6.5;
        p.bubble = chaseBubbles[idx % chaseBubbles.length];
        p.bubbleTimer = 2.5;
      }
    });
    pushMoment({
      en: "A bouncy feather toy arced across the rug, leaving a light flutter trail as playful paws gave chase.",
      zh: "羽毛逗猫球划出轻盈弧线弹过地毯，活泼的小伙伴立刻追着羽毛跑了起来！",
    });
  };

  const handleToggleWeather = () => {
    const next = !isRainy;
    setIsRainy(next);
    if (next) {
      const rainyReactions: Array<{ state: PetActionState; bubble: BilingualText; timer: number }> = [
        { state: "nap", bubble: { en: "Cozy nap~", zh: "窝着打个盹~" }, timer: 2.9 },
        { state: "window_watch", bubble: { en: "Listening to rain...", zh: "听窗外小雨..." }, timer: 3.4 },
        { state: "nap", bubble: { en: "Warm lamp ♡", zh: "暖灯好舒服 ♡" }, timer: 2.5 },
        { state: "wander", bubble: { en: "Snug rug!", zh: "地毯暖洋洋~" }, timer: 3.1 },
      ];
      petsRef.current.forEach((p, idx) => {
        const reaction = rainyReactions[idx % rainyReactions.length];
        p.state = reaction.state;
        p.stateTimer = 5.5 + idx * 0.8;
        p.bubble = reaction.bubble;
        p.bubbleTimer = reaction.timer;
        if (reaction.state === "window_watch") {
          p.targetX = 635;
          p.targetY = 338;
        }
      });
      pushMoment({
        en: "Soft rain began tapping the window; the warm floor lamp clicked on as everyone curled up.",
        zh: "窗外飘起温柔小雨，落地暖灯亮了起来，大家窝在地毯上听雨小憩。",
      });
    } else {
      pushMoment({
        en: "Golden afternoon sunlight returned across the wooden floorboards.",
        zh: "午后阳光重新洒满木地板，窗台边的小绿植暖洋洋的。",
      });
    }
  };

  const handleSnapPostcard = async () => {
    const fgCanvas = canvasRef.current;
    if (!fgCanvas) return;

    const exportW = 1920;
    const exportH = 960;
    const out = document.createElement("canvas");
    out.width = exportW;
    out.height = exportH;
    const ctx = out.getContext("2d");
    if (!ctx) return;

    // 1. Photorealistic room backdrop
    const backdropImg = await loadImage(activeRoomSlot.imageUrl);
    if (backdropImg) {
      ctx.drawImage(backdropImg, 0, 0, exportW, exportH);
    } else {
      ctx.fillStyle = isRainy ? "#2D3840" : "#F7F5EE";
      ctx.fillRect(0, 0, exportW, exportH);
    }

    // Helper for drawing transparent prop with grounded contact shadow
    const drawProp = async (
      propId: string,
      leftPct: number,
      bottomPct: number | null,
      topPct: number | null,
      widthPct: number,
      aspectRatio: number,
      castGroundShadow: boolean
    ) => {
      const slot = ROOM_PROP_SLOTS[propId];
      if (!slot) return;
      const img = await loadImage(slot.imageUrl);
      if (!img) return;
      const dw = (widthPct / 100) * exportW;
      const dh = dw / aspectRatio;
      const dx = (leftPct / 100) * exportW;
      const dy =
        topPct !== null
          ? (topPct / 100) * exportH
          : exportH - (bottomPct! / 100) * exportH - dh;

      ctx.save();
      if (castGroundShadow) {
        const sx = dx + dw * 0.5;
        const sy = dy + dh * 0.94;
        const grad = ctx.createRadialGradient(sx, sy, dw * 0.08, sx, sy, dw * 0.46);
        grad.addColorStop(0, isRainy ? "rgba(18, 14, 10, 0.36)" : "rgba(38, 28, 18, 0.24)");
        grad.addColorStop(1, "rgba(38, 28, 18, 0)");
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.ellipse(sx, sy, dw * 0.45, dh * 0.1, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      if (isRainy && propId !== "prop-guardian-lantern") {
        ctx.filter = "brightness(0.86) saturate(0.95) sepia(0.08)";
      }
      ctx.drawImage(img, dx, dy, dw, dh);
      ctx.restore();
    };

    // 2. Props matching exact DOM placement
    await drawProp("prop-cat-tree", 44.8, 33.5, null, 8.6, 512 / 768, true);

    // $3 Framed Dual-Pet Wall Portrait above oak bookshelf
    if (hasDecor) {
      const fx = exportW * 0.252;
      const fy = exportH * 0.145;
      const fw = exportW * 0.158;
      const fh = exportH * 0.225;
      ctx.save();
      if (isRainy) {
        ctx.filter = "brightness(0.76) sepia(0.14)";
      }
      ctx.shadowColor = "rgba(24, 20, 16, 0.26)";
      ctx.shadowBlur = 18;
      ctx.shadowOffsetY = 7;
      ctx.fillStyle = "#A47D46";
      ctx.beginPath();
      ctx.roundRect(fx, fy, fw, fh, 10);
      ctx.fill();
      ctx.shadowColor = "transparent";

      ctx.fillStyle = "#F4EFE4";
      ctx.beginPath();
      ctx.roundRect(fx + 8, fy + 8, fw - 16, fh - 16, 5);
      ctx.fill();

      const photoW = (fw - 40) / 2;
      const photoH = fh - 36;
      const uImg = userPortraitUrl ? await loadImage(userPortraitUrl) : null;
      const bImg = buddyPortraitUrl ? await loadImage(buddyPortraitUrl) : null;

      if (uImg) {
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(fx + 16, fy + 18, photoW, photoH, 4);
        ctx.clip();
        drawCoverImage(ctx, uImg, fx + 16, fy + 18, photoW, photoH, 0.16);
        ctx.restore();
      }
      if (bImg) {
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(fx + 24 + photoW, fy + 18, photoW, photoH, 4);
        ctx.clip();
        drawCoverImage(ctx, bImg, fx + 24 + photoW, fy + 18, photoW, photoH, 0.16);
        ctx.restore();
      }

      // Centered heart emblem matching DOM frame
      const cx = fx + fw / 2;
      const cy = fy + fh / 2;
      ctx.fillStyle = "rgba(251, 248, 241, 0.94)";
      ctx.beginPath();
      ctx.arc(cx, cy, 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#D95B38";
      ctx.font = "700 18px sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("♥", cx, cy + 1);
      ctx.restore();
    }

    // $5 Guardian Hanging Lantern + warm ambient glow
    if (hasLantern) {
      const lx = exportW * 0.485;
      const ly = exportH * 0.145;
      const glow = ctx.createRadialGradient(lx, ly, 16, lx, ly, 210);
      glow.addColorStop(0, "rgba(255, 208, 122, 0.48)");
      glow.addColorStop(1, "rgba(255, 208, 122, 0)");
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(lx, ly, 210, 0, Math.PI * 2);
      ctx.fill();
      await drawProp("prop-guardian-lantern", 44.6, null, 0, 7.8, 384 / 512, false);
    }

    if (hasDecor) {
      await drawProp("prop-velvet-cushion", 65.5, 14.5, null, 13.6, 512 / 320, true);
    }
    await drawProp("prop-ceramic-bowl", 12.0, 11.5, null, 7.2, 384 / 256, true);
    await drawProp("prop-monstera-pot", 0.8, 4.5, null, 10.6, 512 / 768, true);

    // 3. Foreground live interactive pets, treats, toys & bubbles
    ctx.drawImage(fgCanvas, 0, 0, exportW, exportH);

    const link = document.createElement("a");
    const slug =
      (userPet.name || "pet")
        .toLowerCase()
        .replace(/[^a-z0-9\u4e00-\u9fa5]+/g, "-")
        .replace(/^-+|-+$/g, "") || "pet";
    link.download = `pawcard-cozy-room-${slug}.png`;
    link.href = out.toDataURL("image/png");
    link.click();

    pushMoment({
      en: "Saved a live postcard snapshot of your Mini Cozy Living Room!",
      zh: "已保存此刻的云客厅合照！",
    });
  };

  // Main foreground Canvas animation & autonomous FSM loop (transparent over real room!)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let rafId = 0;
    let lastTs = performance.now();

    const drawPet = (c: CanvasRenderingContext2D, p: RoomPet, timeSec: number) => {
      c.save();
      const moving = Math.hypot(p.targetX - p.x, p.targetY - p.y) > 4 && p.state !== "nap";
      const bob = prefersReduced
        ? 0
        : moving
        ? Math.abs(Math.sin(timeSec * 7.5 + p.bobPhase)) * 5.5
        : Math.sin(timeSec * 2.1 + p.bobPhase) * 1.5;
      const breatheScale = prefersReduced
        ? 1
        : 1 + Math.sin(timeSec * 2.2 + p.bobPhase) * 0.018;

      const radius = p.isUser || p.isMatched ? 36 : 29;
      const px = p.x;
      const py = p.y - radius * 0.55 - bob;
      const shadowScale = 1 - bob * 0.018;

      // Grounded perspective contact shadow on the woven rug / oak floor
      const shGrad = c.createRadialGradient(
        p.x,
        p.y + 12,
        radius * 0.15,
        p.x,
        p.y + 12,
        radius * 1.05 * shadowScale
      );
      shGrad.addColorStop(0, isRainyRef.current ? "rgba(18, 16, 14, 0.38)" : "rgba(32, 26, 20, 0.28)");
      shGrad.addColorStop(1, "rgba(32, 26, 20, 0)");
      c.fillStyle = shGrad;
      c.beginPath();
      c.ellipse(p.x, p.y + 12, radius * 1.02 * shadowScale, radius * 0.31 * shadowScale, 0, 0, Math.PI * 2);
      c.fill();

      // Photorealistic pet portrait medallion
      c.save();
      c.translate(px, py);
      c.scale(breatheScale, breatheScale);
      if (p.state === "nap") {
        c.rotate(p.facing * 0.08);
      }

      // Soft lift shadow behind cameo
      c.shadowColor = "rgba(20, 26, 22, 0.24)";
      c.shadowBlur = 12;
      c.shadowOffsetY = 4;

      // Warm ivory backing
      c.fillStyle = "#FAF7F0";
      c.beginPath();
      c.arc(0, 0, radius + 3.5, 0, Math.PI * 2);
      c.fill();
      c.shadowColor = "transparent";

      const cachedImg = p.photoSrc ? petImageCacheRef.current.get(p.photoSrc) : undefined;
      c.save();
      c.beginPath();
      c.arc(0, 0, radius, 0, Math.PI * 2);
      c.clip();

      if (cachedImg && cachedImg.complete && cachedImg.naturalWidth > 0) {
        if (p.facing < 0) {
          c.scale(-1, 1);
        }
        drawCoverImage(c, cachedImg, -radius, -radius, radius * 2, radius * 2, 0.22);
      } else {
        // Subtle coat-palette fallback while image loads
        c.fillStyle = p.palette.primary;
        c.fillRect(-radius, -radius, radius * 2, radius * 2);
      }

      // Gentle rainy evening warm ambiance tint or cozy nap glaze
      if (isRainyRef.current) {
        c.fillStyle = "rgba(42, 34, 26, 0.1)";
        c.fillRect(-radius, -radius, radius * 2, radius * 2);
      }
      if (p.state === "nap") {
        c.fillStyle = "rgba(24, 34, 42, 0.16)";
        c.fillRect(-radius, -radius, radius * 2, radius * 2);
      }
      c.restore();

      // Distinct outer role ring (coral for user pet, meadow for matched buddy, warm linen for roommates)
      c.strokeStyle = p.isUser
        ? "#D95B38"
        : p.isMatched
        ? "#2F7A54"
        : "rgba(245, 240, 230, 0.92)";
      c.lineWidth = p.isUser || p.isMatched ? 3 : 2;
      c.beginPath();
      c.arc(0, 0, radius + 2.5, 0, Math.PI * 2);
      c.stroke();

      c.restore();

      // Subtle name pill underneath
      c.font =
        p.isUser || p.isMatched
          ? "700 13px 'Plus Jakarta Sans', sans-serif"
          : "600 12px 'Plus Jakarta Sans', sans-serif";
      c.textAlign = "center";
      const label = p.isUser ? `${p.name} ★` : p.name;
      const metrics = c.measureText(label);
      const pillW = metrics.width + 16;
      c.fillStyle = p.isUser
        ? "rgba(217, 91, 56, 0.94)"
        : p.isMatched
        ? "rgba(47, 122, 84, 0.94)"
        : "rgba(24, 38, 32, 0.78)";
      c.beginPath();
      c.roundRect(p.x - pillW / 2, p.y + 18, pillW, 21, 10.5);
      c.fill();
      c.fillStyle = "#FFFFFF";
      c.fillText(label, p.x, p.y + 33);

      // Floating speech bubble (strictly localized)
      if (p.bubble && p.bubbleTimer > 0) {
        const bubbleText = p.bubble[localeRef.current];
        c.font = "600 13px 'Plus Jakarta Sans', sans-serif";
        const bw = c.measureText(bubbleText).width + 20;
        const bx = p.x - bw / 2;
        const by = py - radius - 36;
        c.fillStyle = "rgba(255, 255, 255, 0.96)";
        c.strokeStyle = "rgba(212, 222, 214, 0.95)";
        c.lineWidth = 1.5;
        c.beginPath();
        c.roundRect(bx, by, bw, 28, 12);
        c.fill();
        c.stroke();
        c.fillStyle = "#182A22";
        c.fillText(bubbleText, p.x, by + 18);
      }

      c.restore();
    };

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - lastTs) / 1000);
      lastTs = now;
      const timeSec = now / 1000;
      const rainy = isRainyRef.current;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (canvas.width !== LOGICAL_W * dpr || canvas.height !== LOGICAL_H * dpr) {
        canvas.width = LOGICAL_W * dpr;
        canvas.height = LOGICAL_H * dpr;
      }

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, LOGICAL_W, LOGICAL_H);

      // 1. Scattered Treats on Rug
      treatsRef.current = treatsRef.current.filter((t) => {
        t.ttl -= dt;
        ctx.fillStyle = "rgba(38, 24, 14, 0.22)";
        ctx.beginPath();
        ctx.ellipse(t.x + 1, t.y + 6, 15, 5, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = "#9E5A2B";
        ctx.beginPath();
        ctx.arc(t.x, t.y, 5, 0, Math.PI * 2);
        ctx.arc(t.x + 10, t.y + 3, 4.5, 0, Math.PI * 2);
        ctx.arc(t.x - 8, t.y + 4, 4, 0, Math.PI * 2);
        ctx.fill();
        return t.ttl > 0;
      });

      // 2. Bouncing Feather Toy + Airy Arc Trail
      const toy = toyRef.current;
      if (toy) {
        toy.ttl -= dt;
        if (!prefersReduced) {
          toy.x += toy.vx * dt;
          toy.y += toy.vy * dt;
          toy.vy += 260 * dt;
          if (toy.y > 416) {
            toy.y = 416;
            toy.vy = -Math.abs(toy.vy) * 0.65;
            toy.vx *= 0.88;
          }
          if (toy.x < 165 || toy.x > 815) {
            toy.vx = -toy.vx * 0.85;
            toy.x = Math.max(165, Math.min(815, toy.x));
          }
          const lastPt = toy.trail[toy.trail.length - 1];
          if (!lastPt || Math.hypot(toy.x - lastPt.x, toy.y - lastPt.y) > 10) {
            toy.trail.push({ x: toy.x, y: toy.y });
            if (toy.trail.length > 18) toy.trail.shift();
          }
        }

        if (toy.trail.length > 1) {
          ctx.save();
          for (let i = 0; i < toy.trail.length; i++) {
            const pt = toy.trail[i];
            const ratio = (i + 1) / toy.trail.length;
            ctx.fillStyle = `rgba(217, 91, 56, ${(ratio * 0.42).toFixed(2)})`;
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, 1.8 + ratio * 2.2, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();
        }

        ctx.save();
        ctx.strokeStyle = "#F5B841";
        ctx.lineWidth = 3;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(toy.x, toy.y - 6);
        ctx.quadraticCurveTo(toy.x - 10, toy.y - 24, toy.x - 20, toy.y - 16);
        ctx.stroke();
        ctx.strokeStyle = "#E8927C";
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(toy.x + 2, toy.y - 7);
        ctx.quadraticCurveTo(toy.x - 2, toy.y - 25, toy.x - 11, toy.y - 23);
        ctx.stroke();
        ctx.fillStyle = "#D95B38";
        ctx.beginPath();
        ctx.arc(toy.x, toy.y, 8.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        if (toy.ttl <= 0) toyRef.current = null;
      }

      // 3. Autonomous Pet State Machines & Depth-Sorted Photorealistic Cameos
      const pets = petsRef.current;
      for (const p of pets) {
        p.stateTimer -= dt;
        if (p.bubbleTimer > 0) p.bubbleTimer -= dt;

        if (p.state === "chase_toy" && toyRef.current) {
          p.targetX = toyRef.current.x;
          p.targetY = Math.max(330, Math.min(422, toyRef.current.y));
        }

        if (p.stateTimer <= 0) {
          const r = Math.random();
          const napChance = rainy ? 0.48 : p.traits.shy > 60 ? 0.34 : 0.2;
          const greetChance = 0.28 + (p.traits.cuddly / 100) * 0.22;

          if (r < napChance) {
            p.state = "nap";
            p.stateTimer = 4.5 + Math.random() * 3.5;
            p.bubble = { en: "zZz", zh: "打盹中~" };
            p.bubbleTimer = 2.6;
          } else if (r < napChance + greetChance && pets.length > 1) {
            const friend = pets.find((other) => other.id !== p.id) ?? pets[0];
            p.state = "greet";
            p.targetX = Math.max(180, Math.min(805, friend.x + (p.x < friend.x ? -82 : 82)));
            p.targetY = Math.max(332, Math.min(422, friend.y));
            p.stateTimer = 3.6;
            p.bubble = { en: "Hi! ♡", zh: "你好呀 ♡" };
            p.bubbleTimer = 2.2;
          } else if (r < 0.85) {
            p.state = "wander";
            p.targetX = 185 + Math.random() * 610;
            p.targetY = 332 + Math.random() * 90;
            p.stateTimer = 3.0 + Math.random() * 3.0;
          } else {
            p.state = "window_watch";
            p.targetX = 605 + Math.random() * 145;
            p.targetY = 334;
            p.stateTimer = 4.0;
            p.bubble = rainy
              ? { en: "Rain...", zh: "听雨中..." }
              : { en: "Sunbeam!", zh: "晒太阳！" };
            p.bubbleTimer = 2.2;
          }
        }

        if (!prefersReduced && p.state !== "nap") {
          const dx = p.targetX - p.x;
          const dy = p.targetY - p.y;
          const dist = Math.hypot(dx, dy);
          if (dist > 3) {
            const speed = p.state === "chase_toy" ? 135 : 40 + (p.traits.goofy / 100) * 30;
            p.x += (dx / dist) * Math.min(dist, speed * dt);
            p.y += (dy / dist) * Math.min(dist, speed * dt);
            if (Math.abs(dx) > 2) p.facing = dx > 0 ? 1 : -1;
          }
        }
      }

      // Gentle pairwise spacing so pet medallions & name pills never overlap
      for (let i = 0; i < pets.length; i++) {
        for (let j = i + 1; j < pets.length; j++) {
          const a = pets[i];
          const b = pets[j];
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const dist = Math.hypot(dx, dy) || 0.01;
          const minDist = 114;
          if (dist < minDist) {
            const push = (minDist - dist) * 0.5 * Math.min(1, dt * 6);
            const ux = dx / dist;
            const uy = dy / dist;
            a.x = Math.max(175, Math.min(810, a.x - ux * push));
            b.x = Math.max(175, Math.min(810, b.x + ux * push));
            a.y = Math.max(330, Math.min(424, a.y - uy * push * 0.45));
            b.y = Math.max(330, Math.min(424, b.y + uy * push * 0.45));
          }
        }
      }

      // Keep name pills clear of ground treats
      for (const p of pets) {
        for (const tr of treatsRef.current) {
          const pillCenterY = p.y + 28;
          const dx = p.x - tr.x;
          const dy = pillCenterY - tr.y;
          if (Math.abs(dx) < 52 && Math.abs(dy) < 22) {
            const pushX = dx >= 0 ? 1 : -1;
            p.x = Math.max(175, Math.min(810, p.x + pushX * (52 - Math.abs(dx)) * 0.35));
            p.y = Math.max(330, Math.min(424, p.y + (dy >= 0 ? 1 : -1) * (22 - Math.abs(dy)) * 0.25));
          }
        }
      }

      const sortedPets = [...pets].sort((a, b) => a.y - b.y);
      for (const p of sortedPets) {
        drawPet(ctx, p, timeSec);
      }

      // 4. Floating Heart Particles
      heartsRef.current = heartsRef.current.filter((h) => {
        h.life -= dt;
        h.y += h.vy * dt;
        ctx.fillStyle = `rgba(217, 91, 56, ${Math.max(0, h.life / 1.8)})`;
        ctx.font = "700 20px sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("♥", h.x, h.y);
        return h.life > 0;
      });

      ctx.restore();
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [prefersReduced, userPet.id, matchedBuddy.id]);

  return (
    <section id="room" className="room-pane" aria-labelledby="room-heading">
      <div className="room-pane-head">
        <div>
          <h2 id="room-heading" className="room-pane-title">
            {locale === "zh" ? "迷你云客厅" : "Mini Cozy Living Room"}
          </h2>
          <p className="room-pane-desc">
            {locale === "zh"
              ? `你家毛孩正和同款伙伴 ${matchedBuddy.nameZh} 住在一起，试试投喂、摸头、丢逗猫球或切换雨夜暖灯。`
              : `Your pet hangs out live with matched buddy ${matchedBuddy.name}. Offer treats, toss a toy, or switch on the rainy evening lamp.`}
          </p>
        </div>

        <button
          type="button"
          className="btn-secondary compact-btn"
          onClick={() => void handleSnapPostcard()}
        >
          {locale === "zh" ? "保存客厅合照" : "Snap room postcard"}
        </button>
      </div>

      <div className="room-stage-shell">
        <div className={`room-stage-frame ${isRainy ? "is-rainy" : ""}`}>
          {/* Layer 1: Photorealistic Sunny / Rainy Living Room Backdrop (ambient muted loop + reduced-motion static fallback) */}
          {MEDIA_ASSETS_ENABLED && (
            prefersReduced || backdropVideoFailed ? (
              <img
                src={activeRoomSlot.imageUrl}
                alt={
                  locale === "zh"
                    ? isRainy
                      ? "雨夜暖灯模式下的温馨客厅实景"
                      : "午后阳光洒满地毯的温馨客厅实景"
                    : isRainy
                    ? "Cozy living room in rainy evening lamplight"
                    : "Sunlit cozy living room with woven oval rug"
                }
                width={activeRoomSlot.width}
                height={activeRoomSlot.height}
                fetchPriority="high"
                className="room-backdrop-media"
              />
            ) : (
              <video
                key={activeRoomSlot.id}
                className="room-backdrop-media"
                width={activeRoomSlot.width}
                height={activeRoomSlot.height}
                poster={activeRoomSlot.imageUrl}
                autoPlay
                loop
                muted
                playsInline
                preload="auto"
                aria-hidden="true"
                onError={() => setBackdropVideoFailed(true)}
              >
                <source src={activeRoomSlot.loopWebmUrl} type="video/webm" />
                <source
                  src={activeRoomSlot.loopMp4Url}
                  type="video/mp4"
                  onError={() => setBackdropVideoFailed(true)}
                />
              </video>
            )
          )}

          {/* Layer 2: Grounded Transparent Photorealistic Props & Unlocked Decor */}
          {MEDIA_ASSETS_ENABLED && (
            <div className="room-prop-layer" aria-hidden="true">
              {/* Midground Sisal Cat Perch */}
              <img
                src={ROOM_PROP_SLOTS["prop-cat-tree"].imageUrl}
                alt=""
                width={ROOM_PROP_SLOTS["prop-cat-tree"].width}
                height={ROOM_PROP_SLOTS["prop-cat-tree"].height}
                className="room-prop-img prop-cat-tree"
              />

              {/* $3 Unlocked Framed Dual-Pet Wall Portrait above Bookshelf */}
              {hasDecor && (
                <div className="room-wall-portrait">
                  <div className="room-wall-portrait-mat">
                    {userPortraitUrl && (
                      <img
                        src={userPortraitUrl}
                        alt=""
                        className="room-wall-portrait-img"
                      />
                    )}
                    {buddyPortraitUrl && (
                      <img
                        src={buddyPortraitUrl}
                        alt=""
                        className="room-wall-portrait-img"
                      />
                    )}
                    <span className="room-wall-portrait-heart">♥</span>
                  </div>
                </div>
              )}

              {/* $5 Unlocked Warm Guardian Hanging Lantern */}
              {hasLantern && (
                <>
                  <div className="room-lantern-glow" />
                  <img
                    src={ROOM_PROP_SLOTS["prop-guardian-lantern"].imageUrl}
                    alt=""
                    width={ROOM_PROP_SLOTS["prop-guardian-lantern"].width}
                    height={ROOM_PROP_SLOTS["prop-guardian-lantern"].height}
                    className="room-prop-img prop-guardian-lantern"
                  />
                </>
              )}

              {/* $3 Unlocked Plush Tufted Velvet Pet Cushion on Rug */}
              {hasDecor && (
                <img
                  src={ROOM_PROP_SLOTS["prop-velvet-cushion"].imageUrl}
                  alt=""
                  width={ROOM_PROP_SLOTS["prop-velvet-cushion"].width}
                  height={ROOM_PROP_SLOTS["prop-velvet-cushion"].height}
                  className="room-prop-img prop-velvet-cushion"
                />
              )}

              {/* Stoneware Snack Bowl on Left Edge of Rug */}
              <img
                src={ROOM_PROP_SLOTS["prop-ceramic-bowl"].imageUrl}
                alt=""
                width={ROOM_PROP_SLOTS["prop-ceramic-bowl"].width}
                height={ROOM_PROP_SLOTS["prop-ceramic-bowl"].height}
                className="room-prop-img prop-ceramic-bowl"
              />

              {/* Left Foreground Potted Monstera */}
              <img
                src={ROOM_PROP_SLOTS["prop-monstera-pot"].imageUrl}
                alt=""
                width={ROOM_PROP_SLOTS["prop-monstera-pot"].width}
                height={ROOM_PROP_SLOTS["prop-monstera-pot"].height}
                className="room-prop-img prop-monstera-pot"
              />
            </div>
          )}

          {/* Layer 3: Interactive Live Pet & Toy Overlay Canvas */}
          <canvas
            ref={canvasRef}
            className="room-canvas"
            aria-label={
              locale === "zh"
                ? "互动迷你云客厅，展示你的毛孩分身与同款收容所小伙伴"
                : "Interactive Mini Cozy Living Room with pet avatars"
            }
          />
        </div>

        <div
          className="room-toolbar"
          role="toolbar"
          aria-label={locale === "zh" ? "客厅互动操作" : "Living room actions"}
        >
          <button type="button" className="room-tool-btn" onClick={handleOfferTreat}>
            {locale === "zh" ? "投喂小零食" : "Offer treat"}
          </button>
          <button type="button" className="room-tool-btn" onClick={handleGentlePat}>
            {locale === "zh" ? "轻柔摸摸头" : "Gentle pat"}
          </button>
          <button type="button" className="room-tool-btn" onClick={handleTossToy}>
            {locale === "zh" ? "丢出逗猫球" : "Toss feather toy"}
          </button>
          <button
            type="button"
            className={`room-tool-btn ${isRainy ? "is-toggled" : ""}`}
            aria-pressed={isRainy}
            onClick={handleToggleWeather}
          >
            {isRainy
              ? locale === "zh"
                ? "切换午后阳光"
                : "Sunny afternoon"
              : locale === "zh"
              ? "切换雨夜暖灯"
              : "Rainy evening lamp"}
          </button>
        </div>

        <div className="room-moments" aria-live="polite">
          <h3 className="moments-heading">
            {locale === "zh" ? "客厅小剧场日志" : "Living room moments"}
          </h3>
          <ul className="moments-list">
            {moments.map((m, idx) => (
              <li key={idx}>{m[locale]}</li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
