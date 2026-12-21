import type {
  BilingualText,
  Locale,
  RoomHotspotId,
  RoomInteractionKey,
  RoomSceneKey,
  RoomVoiceKey,
  Species,
  SpeciesPair,
} from "../types";

/**
 * R6 Photorealistic Media, 3-Species-Pair Dynamic Routing & Center-Locked Hotspot Manifest.
 *
 * - `cat-dog`: Production 16:9 scenes live under `web/public/media/rooms/room-*.{webp,mp4,webm}`.
 * - `cat-cat` / `dog-dog`: Drop-in slots ready under `web/public/media/rooms/{cc,dd}-*.{webp,mp4,webm}`.
 *   Flip `R6_PAIR_MEDIA_READY["cat-cat"]` / `["dog-dog"]` to `true` once Trinity's R6 clips land.
 *   Until then, `resolveRoomSceneMedia` honestly marks `isFallbackPreview: true` so the UI never
 *   masquerades a golden-retriever + ginger-cat showcase as another species pair.
 */
export const MEDIA_ASSETS_ENABLED = true;
export const R5_SCENE_VIDEOS_READY = true;
export const R5_SFX_READY = true;

/** Drop-in switches: flip to `true` as soon as Trinity's R6 media packs land under `web/public/media/rooms/`. */
export const R6_PAIR_MEDIA_READY: Record<SpeciesPair, boolean> = {
  "cat-dog": true,
  "cat-cat": false,
  "dog-dog": false,
};

export const R6_PAT_VIDEO_READY: Record<SpeciesPair, boolean> = {
  "cat-dog": false,
  "cat-cat": false,
  "dog-dog": false,
};

export const R6_RAINY_LAMP_OFF_VIDEO_READY: Record<SpeciesPair, boolean> = {
  "cat-dog": false,
  "cat-cat": false,
  "dog-dog": false,
};

export function resolveSpeciesPair(speciesA: Species, speciesB: Species): SpeciesPair {
  if (speciesA === "cat" && speciesB === "cat") return "cat-cat";
  if (speciesA === "dog" && speciesB === "dog") return "dog-dog";
  return "cat-dog";
}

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

export interface ResolvedRoomSceneMedia extends R5RoomSceneSlot {
  requestedPair: SpeciesPair;
  actualVisualPair: SpeciesPair;
  /** True when the requested species pair does not yet have native video clips and falls back to the showcase duo. */
  isFallbackPreview: boolean;
  /** True when `room-sunny-pat` does not yet have a dedicated eyes-closed pat clip and uses gentle resting overlay. */
  isPatFallback: boolean;
  /** True when `room-rainy-lamp-off` uses CSS twilight atmospheric grading until Trinity's dark night loop lands. */
  needsTwilightGrade: boolean;
}

export interface RoomHotspotSpec {
  id: RoomHotspotId;
  action: RoomInteractionKey;
  /** Exact 16:9 center-point percentages anchored with `transform: translate(-50%, -50%)`. */
  cxPct: number;
  cyPct: number;
  zIndex: number;
  /** Optional tooltip placement side so edge dots (like the right-side lamp) never clip. */
  tooltipAlign?: "top" | "left";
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

function makePairSceneMap(prefix: string, pair: SpeciesPair): Record<RoomSceneKey, R5RoomSceneSlot> {
  const patReady = R6_PAT_VIDEO_READY[pair];
  const lampOffVideoReady = R6_RAINY_LAMP_OFF_VIDEO_READY[pair];
  const baseIdle: R5RoomSceneSlot = {
    id: "room-sunny-idle",
    posterUrl: `/media/rooms/${prefix}-sunny-idle.webp`,
    webmUrl: `/media/rooms/${prefix}-sunny-idle.webm`,
    mp4Url: `/media/rooms/${prefix}-sunny-idle.mp4`,
    hasVideo: true,
    width: 1920,
    height: 1080,
  };

  return {
    "room-sunny-idle": baseIdle,
    "room-rainy-idle": {
      id: "room-rainy-idle",
      posterUrl: `/media/rooms/${prefix}-rainy-idle.webp`,
      webmUrl: `/media/rooms/${prefix}-rainy-idle.webm`,
      mp4Url: `/media/rooms/${prefix}-rainy-idle.mp4`,
      hasVideo: true,
      width: 1920,
      height: 1080,
    },
    "room-rainy-lamp-off": {
      id: "room-rainy-lamp-off",
      posterUrl: `/media/rooms/${prefix}-rainy-lamp-off.webp`,
      webmUrl: lampOffVideoReady ? `/media/rooms/${prefix}-rainy-lamp-off.webm` : null,
      mp4Url: lampOffVideoReady ? `/media/rooms/${prefix}-rainy-lamp-off.mp4` : null,
      hasVideo: lampOffVideoReady,
      width: lampOffVideoReady ? 1920 : 2048,
      height: lampOffVideoReady ? 1080 : 1152,
    },
    "room-sunny-treat": {
      id: "room-sunny-treat",
      posterUrl: `/media/rooms/${prefix}-sunny-treat.webp`,
      webmUrl: `/media/rooms/${prefix}-sunny-treat.webm`,
      mp4Url: `/media/rooms/${prefix}-sunny-treat.mp4`,
      hasVideo: true,
      width: 1920,
      height: 1080,
    },
    "room-sunny-play": {
      id: "room-sunny-play",
      posterUrl: `/media/rooms/${prefix}-sunny-play.webp`,
      webmUrl: `/media/rooms/${prefix}-sunny-play.webm`,
      mp4Url: `/media/rooms/${prefix}-sunny-play.mp4`,
      hasVideo: true,
      width: 1920,
      height: 1080,
    },
    "room-sunny-pat": patReady
      ? {
          id: "room-sunny-pat",
          posterUrl: `/media/rooms/${prefix}-sunny-pat.webp`,
          webmUrl: `/media/rooms/${prefix}-sunny-pat.webm`,
          mp4Url: `/media/rooms/${prefix}-sunny-pat.mp4`,
          hasVideo: true,
          width: 1920,
          height: 1080,
        }
      : {
          ...baseIdle,
          id: "room-sunny-pat",
        },
  };
}

/**
 * R6 3-Species-Pair Living Room Scene Matrix (`cat-dog`, `cat-cat`, `dog-dog`).
 */
export const R6_ROOM_SCENE_MATRIX: Record<SpeciesPair, Record<RoomSceneKey, R5RoomSceneSlot>> = {
  "cat-dog": makePairSceneMap("room", "cat-dog"),
  "cat-cat": makePairSceneMap("cc", "cat-cat"),
  "dog-dog": makePairSceneMap("dd", "dog-dog"),
};

/** Backwards-compatible default alias pointing to the active `cat-dog` scenes. */
export const R5_ROOM_SCENE_SLOTS = R6_ROOM_SCENE_MATRIX["cat-dog"];

export function resolveRoomSceneMedia(
  sceneKey: RoomSceneKey,
  pair: SpeciesPair = "cat-dog"
): ResolvedRoomSceneMedia {
  const nativeReady = R6_PAIR_MEDIA_READY[pair];
  const actualVisualPair: SpeciesPair = nativeReady ? pair : "cat-dog";
  const slot = R6_ROOM_SCENE_MATRIX[actualVisualPair][sceneKey];
  const isPatFallback = sceneKey === "room-sunny-pat" && !R6_PAT_VIDEO_READY[actualVisualPair];
  const needsTwilightGrade =
    sceneKey === "room-rainy-lamp-off" && !R6_RAINY_LAMP_OFF_VIDEO_READY[actualVisualPair];

  return {
    ...slot,
    requestedPair: pair,
    actualVisualPair,
    isFallbackPreview: !nativeReady,
    isPatFallback,
    needsTwilightGrade,
  };
}

/**
 * Scene-aware, center-locked 16:9 hotspot coordinates (`cxPct`, `cyPct`).
 * Every dot uses `left: cxPct%; top: cyPct%; transform: translate(-50%, -50%)`
 * so the 44x44px touch target expands evenly in all directions and NEVER overflows
 * below the bottom edge on mobile (390x844) or floats onto empty floor/wall!
 */
export function resolveRoomHotspots(
  sceneKey: RoomSceneKey,
  pair: SpeciesPair = "cat-dog",
  isRainy = false
): RoomHotspotSpec[] {
  const isDogPair = pair === "dog-dog";
  const isRainyIdle = isRainy && (sceneKey === "room-rainy-idle" || sceneKey === "room-rainy-lamp-off");
  const isTreatScene = sceneKey === "room-sunny-treat";
  const isPlayScene = sceneKey === "room-sunny-play";

  // Coordinates calibrated pixel-by-pixel against each 16:9 state
  const bowlPos = isTreatScene ? { cxPct: 26, cyPct: 83 } : { cxPct: 26, cyPct: 84 };
  const petsPos = isTreatScene
    ? { cxPct: 37, cyPct: 71 }
    : isPlayScene
    ? { cxPct: 51, cyPct: 77 }
    : isRainyIdle
    ? { cxPct: 68, cyPct: 74 }
    : { cxPct: 48, cyPct: 69 };

  // In rainy idle/lamp-off, both companions curl up together on the rug (~45%, 75%)
  // rather than on the empty cushion — anchor the gentle-pat dot directly on them!
  const cushionPos = isRainyIdle
    ? { cxPct: 45, cyPct: 75 }
    : isTreatScene
    ? { cxPct: 72, cyPct: 73 }
    : isPlayScene
    ? { cxPct: 73, cyPct: 73 }
    : { cxPct: 71, cyPct: 70 };

  // Anchored on the floor lampshade / pull-cord switch (93%, 29% stays inside 390px viewport with 44px hitbox)
  const lampPos = { cxPct: 93, cyPct: 29 };

  return [
    {
      id: "bowl",
      action: "treat",
      ...bowlPos,
      zIndex: 20,
      tooltipAlign: "top",
      label: {
        en: isDogPair ? "Treat bowl" : "Treat bowl",
        zh: "食盆喂零食",
      },
      ariaLabel: {
        en: isDogPair
          ? "Treat bowl: offer crunchy jerky treats to both pups"
          : "Treat bowl: offer tasty treats to both companions",
        zh: isDogPair ? "食盆喂零食：点击投喂肉干和小骨头饼干" : "食盆喂零食：点击投喂小零食",
      },
      hint: { en: "Tap to serve treats", zh: "点击撒下小零食" },
    },
    {
      id: "pets",
      action: "play",
      ...petsPos,
      zIndex: 12,
      tooltipAlign: "top",
      label: { en: "Yarn ball play", zh: "毛线球逗玩" },
      ariaLabel: {
        en: "Yarn ball play: roll a bouncy yarn ball for both companions",
        zh: "毛线球逗玩：点击一起追逐毛线球",
      },
      hint: { en: "Tap to roll yarn ball", zh: "点击滚出毛线球" },
    },
    {
      id: "cushion",
      action: "pat",
      ...cushionPos,
      zIndex: 14,
      tooltipAlign: "top",
      label: isRainyIdle
        ? { en: "Gentle pat", zh: "轻抚安睡" }
        : { en: "Cozy cushion", zh: "抱枕轻抚" },
      ariaLabel: {
        en: isDogPair
          ? "Gentle pat: give soothing ear rubs and calm rests"
          : "Gentle pat: give soft chin scratches for cozy rest",
        zh: isDogPair
          ? "轻抚安抚：点击轻挠耳朵安心小憩"
          : "抱枕轻抚：点击温柔轻抚安心打盹",
      },
      hint: {
        en: isDogPair ? "Tap for gentle ear rubs" : "Tap for gentle chin rubs",
        zh: isDogPair ? "点击轻挠耳朵" : "点击温柔轻抚",
      },
    },
    {
      id: "lamp",
      action: "rainy",
      ...lampPos,
      zIndex: 15,
      tooltipAlign: "left",
      label: { en: "Floor lamp", zh: "落地暖灯" },
      ariaLabel: {
        en: "Floor lamp: toggle rainy evening and warm lamp glow",
        zh: "落地暖灯：切换雨夜氛围与暖光开关",
      },
      hint: { en: "Toggle warm floor lamp", zh: "开关落地暖灯" },
    },
  ];
}

/** Backwards-compatible default hotspots export for idle scene. */
export const R5_ROOM_HOTSPOTS: RoomHotspotSpec[] = resolveRoomHotspots("room-sunny-idle", "cat-dog", false);

/** Verified CC0 / Public Domain real pet SFX clips (`web/public/media/sfx/`). */
export const R5_SFX_SLOTS: Record<SfxClipId, string> = {
  "cat-meow-happy": "/media/sfx/cat-meow-happy.mp3",
  "cat-purr": "/media/sfx/cat-purr.mp3",
  "dog-bark-playful": "/media/sfx/dog-bark-playful.mp3",
  "dog-pant-happy": "/media/sfx/dog-pant-happy.mp3",
  "toy-chime": "/media/sfx/toy-chime.mp3",
};

const PAIR_VOICE_CODE: Record<SpeciesPair, "cc" | "dd" | "cd"> = {
  "cat-cat": "cc",
  "dog-dog": "dd",
  "cat-dog": "cd",
};

export function resolveVoicePairUrls(
  locale: Locale,
  scene: RoomVoiceKey,
  pair: SpeciesPair
): { a: string; b: string } {
  const code = PAIR_VOICE_CODE[pair];
  return {
    a: `/media/voice/${locale}/${code}/${scene}-a.mp3`,
    b: `/media/voice/${locale}/${code}/${scene}-b.mp3`,
  };
}

/** Keepsake card seasonal blossom frame overlay (strictly for the collectible card, never room props). */
export const ROOM_PROP_SLOTS: Record<string, CardPropSlot> = {
  "prop-blossom-frame": {
    id: "prop-blossom-frame",
    imageUrl: "/media/props/prop-blossom-frame.png",
    width: 1024,
    height: 1280,
  },
};
