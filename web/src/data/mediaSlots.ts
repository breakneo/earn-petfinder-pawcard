import type {
  BilingualText,
  Locale,
  RoomHotspotId,
  RoomInteractionKey,
  RoomSceneKey,
  RoomVoiceKey,
} from "../types";

/**
 * R5.1 Photorealistic Media & Pixel-Locked Hotspot Manifest.
 *
 * - 13 integrated 16:9 living room production files (5 static 2K WebPs + 8 muted 4s H.264/VP9 loops)
 *   live under `web/public/media/rooms/`.
 * - 5 CC0 / Public Domain real pet SFX MP3s live under `web/public/media/sfx/`.
 * - 16 pre-generated edge-tts dual-voice dialogue MP3s live under `web/public/media/voice/{zh,en}/`.
 */
export const MEDIA_ASSETS_ENABLED = true;
export const R5_SCENE_VIDEOS_READY = true;
export const R5_SFX_READY = true;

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
  posterUrl: string;
  webmUrl: string | null;
  mp4Url: string | null;
  hasVideo: boolean;
  width: number;
  height: number;
}

export interface RoomHotspotSpec {
  id: RoomHotspotId;
  action: RoomInteractionKey;
  /** Exact 16:9 percentage coordinates measured against Trinity pixel-locked frames. */
  leftPct: number;
  topPct: number;
  widthPct: number;
  heightPct: number;
  zIndex: number;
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

export type SfxClipId =
  | "cat-meow-happy"
  | "cat-purr"
  | "dog-bark-playful"
  | "dog-pant-happy"
  | "toy-chime";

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
 * R5.1 Unified 16:9 Living Room Scene Slots (all 13 Trinity files active).
 */
export const R5_ROOM_SCENE_SLOTS: Record<RoomSceneKey, R5RoomSceneSlot> = {
  "room-sunny-idle": {
    id: "room-sunny-idle",
    posterUrl: "/media/rooms/room-sunny-idle.webp",
    webmUrl: "/media/rooms/room-sunny-idle.webm",
    mp4Url: "/media/rooms/room-sunny-idle.mp4",
    hasVideo: true,
    width: 1920,
    height: 1080,
  },
  "room-rainy-idle": {
    id: "room-rainy-idle",
    posterUrl: "/media/rooms/room-rainy-idle.webp",
    webmUrl: "/media/rooms/room-rainy-idle.webm",
    mp4Url: "/media/rooms/room-rainy-idle.mp4",
    hasVideo: true,
    width: 1920,
    height: 1080,
  },
  "room-rainy-lamp-off": {
    id: "room-rainy-lamp-off",
    posterUrl: "/media/rooms/room-rainy-lamp-off.webp",
    webmUrl: null,
    mp4Url: null,
    hasVideo: false,
    width: 2048,
    height: 1152,
  },
  "room-sunny-treat": {
    id: "room-sunny-treat",
    posterUrl: "/media/rooms/room-sunny-treat.webp",
    webmUrl: "/media/rooms/room-sunny-treat.webm",
    mp4Url: "/media/rooms/room-sunny-treat.mp4",
    hasVideo: true,
    width: 1920,
    height: 1080,
  },
  "room-sunny-play": {
    id: "room-sunny-play",
    posterUrl: "/media/rooms/room-sunny-play.webp",
    webmUrl: "/media/rooms/room-sunny-play.webm",
    mp4Url: "/media/rooms/room-sunny-play.mp4",
    hasVideo: true,
    width: 1920,
    height: 1080,
  },
};

export function resolveRoomSceneMedia(sceneKey: RoomSceneKey): R5RoomSceneSlot {
  return R5_ROOM_SCENE_SLOTS[sceneKey];
}

/**
 * Pixel-locked 16:9 interactive hotspots matching Trinity's INVENTORY.md measurements:
 * - bowl:    { x: 21, y: 80, w: 10, h: 12 } (z-index 20 > pets z-index 10)
 * - cushion: { x: 61, y: 66, w: 23, h: 19 }
 * - lamp:    { x: 89, y: 18, w: 11, h: 60 }
 * - pets:    { x: 29, y: 55, w: 31, h: 33 }
 */
export const R5_ROOM_HOTSPOTS: RoomHotspotSpec[] = [
  {
    id: "bowl",
    action: "treat",
    leftPct: 21,
    topPct: 80,
    widthPct: 10,
    heightPct: 12,
    zIndex: 20,
    label: { en: "Treat bowl", zh: "食盆喂零食" },
    ariaLabel: {
      en: "Treat bowl: offer treats to both companions",
      zh: "食盆喂零食：点击投喂小零食",
    },
    hint: { en: "Tap to serve treats", zh: "点击撒下小零食" },
  },
  {
    id: "pets",
    action: "play",
    leftPct: 29,
    topPct: 55,
    widthPct: 31,
    heightPct: 33,
    zIndex: 10,
    label: { en: "Play together", zh: "毛孩互动区" },
    ariaLabel: {
      en: "Play together: start a playful chase on the rug",
      zh: "毛孩互动区：点击一起逗玩追逐",
    },
    hint: { en: "Tap to play chase", zh: "点击和双毛孩逗玩" },
  },
  {
    id: "cushion",
    action: "pat",
    leftPct: 61,
    topPct: 66,
    widthPct: 23,
    heightPct: 19,
    zIndex: 10,
    label: { en: "Velvet cushion", zh: "抱枕午睡区" },
    ariaLabel: {
      en: "Velvet cushion: give gentle chin scratches for purrs",
      zh: "抱枕午睡区：点击轻抚听呼噜",
    },
    hint: { en: "Tap for gentle purrs", zh: "点击轻抚听呼噜" },
  },
  {
    id: "lamp",
    action: "rainy",
    leftPct: 89,
    topPct: 18,
    widthPct: 11,
    heightPct: 60,
    zIndex: 10,
    label: { en: "Floor lamp", zh: "落地暖灯" },
    ariaLabel: {
      en: "Floor lamp: switch to rainy evening with warm light",
      zh: "落地暖灯：切换雨夜并开启暖光",
    },
    hint: { en: "Toggle warm floor lamp", zh: "开关落地暖灯" },
  },
];

/** Verified CC0 / Public Domain real pet SFX clips (`web/public/media/sfx/`). */
export const R5_SFX_SLOTS: Record<SfxClipId, string> = {
  "cat-meow-happy": "/media/sfx/cat-meow-happy.mp3",
  "cat-purr": "/media/sfx/cat-purr.mp3",
  "dog-bark-playful": "/media/sfx/dog-bark-playful.mp3",
  "dog-pant-happy": "/media/sfx/dog-pant-happy.mp3",
  "toy-chime": "/media/sfx/toy-chime.mp3",
};

/** Pre-generated dual-voice dialogue audio packs (local edge-tts, zero cloud runtime billing). */
export const R5_VOICE_SLOTS: Record<
  Locale,
  Record<RoomVoiceKey, { a: string; b: string }>
> = {
  zh: {
    treat: { a: "/media/voice/zh/treat-a.mp3", b: "/media/voice/zh/treat-b.mp3" },
    pat: { a: "/media/voice/zh/pat-a.mp3", b: "/media/voice/zh/pat-b.mp3" },
    play: { a: "/media/voice/zh/play-a.mp3", b: "/media/voice/zh/play-b.mp3" },
    rainy: { a: "/media/voice/zh/rainy-a.mp3", b: "/media/voice/zh/rainy-b.mp3" },
    "rainy-off": {
      a: "/media/voice/zh/rainy-off-a.mp3",
      b: "/media/voice/zh/rainy-off-b.mp3",
    },
  },
  en: {
    treat: { a: "/media/voice/en/treat-a.mp3", b: "/media/voice/en/treat-b.mp3" },
    pat: { a: "/media/voice/en/pat-a.mp3", b: "/media/voice/en/pat-b.mp3" },
    play: { a: "/media/voice/en/play-a.mp3", b: "/media/voice/en/play-b.mp3" },
    rainy: { a: "/media/voice/en/rainy-a.mp3", b: "/media/voice/en/rainy-b.mp3" },
    "rainy-off": {
      a: "/media/voice/en/rainy-off-a.mp3",
      b: "/media/voice/en/rainy-off-b.mp3",
    },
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
