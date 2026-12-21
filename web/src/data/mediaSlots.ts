import type {
  BilingualText,
  Locale,
  RoomHotspotId,
  RoomInteractionKey,
  RoomSceneKey,
} from "../types";

/**
 * R5 Photorealistic Drop-in Media & Interactive Hotspot Contract.
 *
 * - Pet portraits & loops live under `web/public/media/pets/` and `web/public/media/loops/`.
 * - Unified 16:9 living-room scenes live under `web/public/media/rooms/`.
 *   When Trinity's 4 integrated R5 clips (`room-sunny-idle`, `room-rainy-idle`,
 *   `room-sunny-treat`, `room-sunny-play`) are placed in `web/public/media/rooms/`,
 *   flip `R5_SCENE_VIDEOS_READY` to `true` for a 1-minute drop-in swap with zero 404s.
 * - Optional pet SFX hooks live under `web/public/media/sfx/`.
 *   Flip `R5_SFX_READY` to `true` once real SFX clips are added; until then,
 *   `petAudio.ts` uses gentle WebAudio cues with zero network 404s.
 * - Dual-voice pre-generated dialogue clips live under `web/public/media/voice/{zh,en}/`.
 */
export const MEDIA_ASSETS_ENABLED = true;

/** Flip to `true` after dropping Trinity's R5 unified 16:9 clips into `web/public/media/rooms/`. */
export const R5_SCENE_VIDEOS_READY = false;

/** Flip to `true` after dropping Trinity's pet SFX MP3 files into `web/public/media/sfx/`. */
export const R5_SFX_READY = false;

export interface PetMediaSlot {
  id: string;
  portraitUrl: string;
  loopWebmUrl: string;
  loopMp4Url: string;
  width: number;
  height: number;
}

export interface R5RoomSceneSlot {
  id: RoomSceneKey;
  /** Target R5 integrated 16:9 clip paths (active when `R5_SCENE_VIDEOS_READY` is true). */
  r5PosterUrl: string;
  r5WebmUrl: string;
  r5Mp4Url: string;
  /** Clean 16:9 photographic fallback paths currently shipped in `web/public/media/rooms/`. */
  fallbackImageUrl: string;
  fallbackLoopWebmUrl: string;
  fallbackLoopMp4Url: string;
  width: number;
  height: number;
}

export interface RoomHotspotSpec {
  id: RoomHotspotId;
  action: RoomInteractionKey;
  /** Percentage bounding box over the 16:9 room stage (easily re-tuned when R5 clips arrive). */
  leftPct: number;
  topPct: number;
  widthPct: number;
  heightPct: number;
  label: BilingualText;
  ariaLabel: BilingualText;
  hint: BilingualText;
}

export interface CardPropSlot {
  id: string;
  imageUrl: string;
  width: number;
  height: number;
}

function makePetSlot(id: string): PetMediaSlot {
  return {
    id,
    portraitUrl: `/media/pets/${id}.webp`,
    loopWebmUrl: `/media/loops/${id}.webm`,
    loopMp4Url: `/media/loops/${id}.mp4`,
    width: 768,
    height: 768,
  };
}

export const PET_MEDIA_SLOTS: Record<string, PetMediaSlot> = {
  "preset-mochi": makePetSlot("preset-mochi"),
  "preset-soot": makePetSlot("preset-soot"),
  "preset-biscuit": makePetSlot("preset-biscuit"),
  "preset-pebble": makePetSlot("preset-pebble"),
  "buddy-charcoal": makePetSlot("buddy-charcoal"),
  "buddy-marmalade": makePetSlot("buddy-marmalade"),
  "buddy-maple": makePetSlot("buddy-maple"),
  "buddy-misty": makePetSlot("buddy-misty"),
  "buddy-shadow": makePetSlot("buddy-shadow"),
  "buddy-sesame": makePetSlot("buddy-sesame"),
  "buddy-clover": makePetSlot("buddy-clover"),
  "buddy-nutmeg": makePetSlot("buddy-nutmeg"),
};

/**
 * R5 unified 16:9 scene slot manifest.
 * Transitional state uses the clean full-bleed photographic room backdrops (zero static PNG props,
 * zero jumping photo circles), ready for 1-minute drop-in of Trinity's unified 16:9 video loops.
 */
export const R5_ROOM_SCENE_SLOTS: Record<RoomSceneKey, R5RoomSceneSlot> = {
  "room-sunny-idle": {
    id: "room-sunny-idle",
    r5PosterUrl: "/media/rooms/room-sunny-idle.webp",
    r5WebmUrl: "/media/rooms/room-sunny-idle.webm",
    r5Mp4Url: "/media/rooms/room-sunny-idle.mp4",
    fallbackImageUrl: "/media/rooms/room-sunny-day.webp",
    fallbackLoopWebmUrl: "/media/rooms/room-sunny-day-loop.webm",
    fallbackLoopMp4Url: "/media/rooms/room-sunny-day-loop.mp4",
    width: 1920,
    height: 1080,
  },
  "room-rainy-idle": {
    id: "room-rainy-idle",
    r5PosterUrl: "/media/rooms/room-rainy-idle.webp",
    r5WebmUrl: "/media/rooms/room-rainy-idle.webm",
    r5Mp4Url: "/media/rooms/room-rainy-idle.mp4",
    fallbackImageUrl: "/media/rooms/room-rainy-evening.webp",
    fallbackLoopWebmUrl: "/media/rooms/room-rainy-evening-loop.webm",
    fallbackLoopMp4Url: "/media/rooms/room-rainy-evening-loop.mp4",
    width: 1920,
    height: 1080,
  },
  "room-sunny-treat": {
    id: "room-sunny-treat",
    r5PosterUrl: "/media/rooms/room-sunny-treat.webp",
    r5WebmUrl: "/media/rooms/room-sunny-treat.webm",
    r5Mp4Url: "/media/rooms/room-sunny-treat.mp4",
    fallbackImageUrl: "/media/rooms/room-sunny-day.webp",
    fallbackLoopWebmUrl: "/media/rooms/room-sunny-day-loop.webm",
    fallbackLoopMp4Url: "/media/rooms/room-sunny-day-loop.mp4",
    width: 1920,
    height: 1080,
  },
  "room-sunny-play": {
    id: "room-sunny-play",
    r5PosterUrl: "/media/rooms/room-sunny-play.webp",
    r5WebmUrl: "/media/rooms/room-sunny-play.webm",
    r5Mp4Url: "/media/rooms/room-sunny-play.mp4",
    fallbackImageUrl: "/media/rooms/room-sunny-day.webp",
    fallbackLoopWebmUrl: "/media/rooms/room-sunny-day-loop.webm",
    fallbackLoopMp4Url: "/media/rooms/room-sunny-day-loop.mp4",
    width: 1920,
    height: 1080,
  },
};

export function resolveRoomSceneMedia(sceneKey: RoomSceneKey): {
  posterUrl: string;
  webmUrl: string;
  mp4Url: string;
  width: number;
  height: number;
} {
  const slot = R5_ROOM_SCENE_SLOTS[sceneKey];
  if (R5_SCENE_VIDEOS_READY) {
    return {
      posterUrl: slot.r5PosterUrl,
      webmUrl: slot.r5WebmUrl,
      mp4Url: slot.r5Mp4Url,
      width: slot.width,
      height: slot.height,
    };
  }
  return {
    posterUrl: slot.fallbackImageUrl,
    webmUrl: slot.fallbackLoopWebmUrl,
    mp4Url: slot.fallbackLoopMp4Url,
    width: slot.width,
    height: slot.height,
  };
}

/**
 * Configurable percentage-based interactive hotspots mapped onto native furniture & zones
 * of the 16:9 living room backdrop (zero pasted PNG overlays).
 */
export const R5_ROOM_HOTSPOTS: RoomHotspotSpec[] = [
  {
    id: "bowl",
    action: "treat",
    leftPct: 14,
    topPct: 68,
    widthPct: 16,
    heightPct: 22,
    label: { en: "Treat bowl", zh: "食盆喂零食" },
    ariaLabel: {
      en: "Offer treats at the snack bowl",
      zh: "点击食盆投喂小零食",
    },
    hint: { en: "Tap to serve treats", zh: "点击撒下小零食" },
  },
  {
    id: "pets",
    action: "play",
    leftPct: 35,
    topPct: 60,
    widthPct: 30,
    heightPct: 28,
    label: { en: "Play on rug", zh: "地毯逗玩区" },
    ariaLabel: {
      en: "Play together with both companions on the rug",
      zh: "点击毛孩互动区一起逗玩",
    },
    hint: { en: "Tap to play chase", zh: "点击和双毛孩逗玩" },
  },
  {
    id: "cushion",
    action: "pat",
    leftPct: 55,
    topPct: 40,
    widthPct: 25,
    heightPct: 22,
    label: { en: "Nap cushion", zh: "抱枕午睡区" },
    ariaLabel: {
      en: "Gentle pat on the sofa cushions for a cozy nap",
      zh: "点击沙发抱枕轻抚午睡",
    },
    hint: { en: "Tap for gentle purrs", zh: "点击轻抚听呼噜" },
  },
  {
    id: "lamp",
    action: "rainy",
    leftPct: 84,
    topPct: 18,
    widthPct: 15,
    heightPct: 52,
    label: { en: "Floor lamp", zh: "落地暖灯" },
    ariaLabel: {
      en: "Switch floor lamp between sunny afternoon and rainy evening",
      zh: "点击落地暖灯切换晴天午后与雨夜暖灯",
    },
    hint: { en: "Toggle sunny or rainy lamp", zh: "切换晴天与雨夜暖灯" },
  },
];

/** Optional real pet SFX hooks (used when `R5_SFX_READY` is flipped to `true`). */
export const R5_SFX_SLOTS: Record<RoomInteractionKey, string> = {
  treat: "/media/sfx/sfx-treat.mp3",
  pat: "/media/sfx/sfx-pat.mp3",
  play: "/media/sfx/sfx-play.mp3",
  rainy: "/media/sfx/sfx-rainy.mp3",
};

/** Pre-generated dual-voice dialogue audio packs (local edge-tts, zero cloud runtime billing). */
export const R5_VOICE_SLOTS: Record<
  Locale,
  Record<RoomInteractionKey, { a: string; b: string }>
> = {
  zh: {
    treat: { a: "/media/voice/zh/treat-a.mp3", b: "/media/voice/zh/treat-b.mp3" },
    pat: { a: "/media/voice/zh/pat-a.mp3", b: "/media/voice/zh/pat-b.mp3" },
    play: { a: "/media/voice/zh/play-a.mp3", b: "/media/voice/zh/play-b.mp3" },
    rainy: { a: "/media/voice/zh/rainy-a.mp3", b: "/media/voice/zh/rainy-b.mp3" },
  },
  en: {
    treat: { a: "/media/voice/en/treat-a.mp3", b: "/media/voice/en/treat-b.mp3" },
    pat: { a: "/media/voice/en/pat-a.mp3", b: "/media/voice/en/pat-b.mp3" },
    play: { a: "/media/voice/en/play-a.mp3", b: "/media/voice/en/play-b.mp3" },
    rainy: { a: "/media/voice/en/rainy-a.mp3", b: "/media/voice/en/rainy-b.mp3" },
  },
};

/** Keepsake card seasonal blossom frame overlay (strictly for the collectible card, never room props). */
export const ROOM_PROP_SLOTS: Record<string, CardPropSlot> = {
  "prop-blossom-frame": {
    id: "prop-blossom-frame",
    imageUrl: "/media/props/prop-blossom-frame.png",
    width: 1024,
    height: 1280,
  },
};
