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
 * R6.1 Photorealistic Media, Full 3-Species-Pair Dynamic Routing & INVENTORY.md Center-Locked Hotspots.
 *
 * - `cat-dog`: 4 R5 production scenes (`room-{sunny-idle,rainy-idle,sunny-treat,sunny-play}`) +
 *   2 R6 production scenes (`cd-rainy-lamp-off`, `cd-sunny-pat`) — 6/6 full looping video scenes.
 * - `cat-cat`: 5 R6 production scenes (`cc-{sunny-idle,rainy-idle,sunny-treat,sunny-play,sunny-pat}`);
 *   `room-rainy-lamp-off` uses native `cc-rainy-idle` video with dimmed lamp-off night grade.
 * - `dog-dog`: 5 R6 production scenes (`dd-{sunny-idle,rainy-idle,sunny-treat,sunny-play,sunny-pat}`);
 *   `room-rainy-lamp-off` uses native `dd-rainy-idle` video with dimmed lamp-off night grade.
 * - All 32 room videos verified `audio=0`, `1920x1080`, `24fps`, `4.00s` seamless loops.
 */
export const MEDIA_ASSETS_ENABLED = true;
export const R5_SCENE_VIDEOS_READY = true;
export const R5_SFX_READY = true;

/** All 3 species-pair production video packs are now live! */
export const R6_PAIR_MEDIA_READY: Record<SpeciesPair, boolean> = {
  "cat-dog": true,
  "cat-cat": true,
  "dog-dog": true,
};

/** All 3 species-pair eyes-closed `*-sunny-pat` video clips are live! */
export const R6_PAT_VIDEO_READY: Record<SpeciesPair, boolean> = {
  "cat-dog": true,
  "cat-cat": true,
  "dog-dog": true,
};

/** `cd-rainy-lamp-off` has a native dark lamp-off loop; `cc`/`dd` dim their native dark `*-rainy-idle` loops. */
export const R6_RAINY_LAMP_OFF_VIDEO_READY: Record<SpeciesPair, boolean> = {
  "cat-dog": true,
  "cat-cat": false,
  "dog-dog": false,
};

export function resolveSpeciesPair(speciesA: Species, speciesB: Species): SpeciesPair {
  if (speciesA === "cat" && speciesB === "cat") return "cat-cat";
  if (speciesA === "dog" && speciesB === "dog") return "dog-dog";
  return "cat-dog";
}

/**
 * Resolves any file under `web/public/` against Vite's configured `BASE_URL`
 * (`"./"` by default, or `"/earn-petfinder-pawcard/"` when built for GitHub Pages)
 * so every image, video, audio, and sample clip returns HTTP 200 on both root and subpaths.
 */
export function publicAssetUrl(relativePath: string): string {
  const rawBase = import.meta.env.BASE_URL || "./";
  const normalizedBase = rawBase.endsWith("/") ? rawBase : `${rawBase}/`;
  const cleanPath = relativePath.replace(/^\/+/, "");
  return `${normalizedBase}${cleanPath}`;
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
  /** True only if a pair lacks native scenes (all 3 pairs are now native!). */
  isFallbackPreview: boolean;
  /** True only if a pair lacks a dedicated eyes-closed pat clip (all 3 pairs now have native `*-sunny-pat`!). */
  isPatFallback: boolean;
  /** True when `room-rainy-lamp-off` dims a native `*-rainy-idle` loop via CSS twilight grade (`cc`/`dd`). */
  needsTwilightGrade: boolean;
}

export interface RoomHotspotSpec {
  id: RoomHotspotId;
  action: RoomInteractionKey;
  /** Exact 16:9 center-point percentages from INVENTORY.md anchored with `transform: translate(-50%, -50%)`. */
  cxPct: number;
  cyPct: number;
  zIndex: number;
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
    portraitUrl: publicAssetUrl(`media/pets/${id}.webp`),
    loopWebmUrl: publicAssetUrl(`media/loops/${id}.webm`),
    loopMp4Url: publicAssetUrl(`media/loops/${id}.mp4`),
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

function makeVideoSceneSlot(id: RoomSceneKey, fileStem: string): R5RoomSceneSlot {
  return {
    id,
    posterUrl: publicAssetUrl(`media/rooms/${fileStem}.webp`),
    webmUrl: publicAssetUrl(`media/rooms/${fileStem}.webm`),
    mp4Url: publicAssetUrl(`media/rooms/${fileStem}.mp4`),
    hasVideo: true,
    width: 1920,
    height: 1080,
  };
}

/**
 * R6.1 Full 3-Species-Pair Living Room Scene Matrix (`cat-dog`, `cat-cat`, `dog-dog`).
 * Zero legacy static dead images — every single state across all 3 combos plays a seamless 4s muted video loop!
 */
export const R6_ROOM_SCENE_MATRIX: Record<SpeciesPair, Record<RoomSceneKey, R5RoomSceneSlot>> = {
  "cat-dog": {
    "room-sunny-idle": makeVideoSceneSlot("room-sunny-idle", "room-sunny-idle"),
    "room-rainy-idle": makeVideoSceneSlot("room-rainy-idle", "room-rainy-idle"),
    "room-rainy-lamp-off": makeVideoSceneSlot("room-rainy-lamp-off", "cd-rainy-lamp-off"),
    "room-sunny-treat": makeVideoSceneSlot("room-sunny-treat", "room-sunny-treat"),
    "room-sunny-play": makeVideoSceneSlot("room-sunny-play", "room-sunny-play"),
    "room-sunny-pat": makeVideoSceneSlot("room-sunny-pat", "cd-sunny-pat"),
  },
  "cat-cat": {
    "room-sunny-idle": makeVideoSceneSlot("room-sunny-idle", "cc-sunny-idle"),
    "room-rainy-idle": makeVideoSceneSlot("room-rainy-idle", "cc-rainy-idle"),
    "room-rainy-lamp-off": makeVideoSceneSlot("room-rainy-lamp-off", "cc-rainy-idle"),
    "room-sunny-treat": makeVideoSceneSlot("room-sunny-treat", "cc-sunny-treat"),
    "room-sunny-play": makeVideoSceneSlot("room-sunny-play", "cc-sunny-play"),
    "room-sunny-pat": makeVideoSceneSlot("room-sunny-pat", "cc-sunny-pat"),
  },
  "dog-dog": {
    "room-sunny-idle": makeVideoSceneSlot("room-sunny-idle", "dd-sunny-idle"),
    "room-rainy-idle": makeVideoSceneSlot("room-rainy-idle", "dd-rainy-idle"),
    "room-rainy-lamp-off": makeVideoSceneSlot("room-rainy-lamp-off", "dd-rainy-idle"),
    "room-sunny-treat": makeVideoSceneSlot("room-sunny-treat", "dd-sunny-treat"),
    "room-sunny-play": makeVideoSceneSlot("room-sunny-play", "dd-sunny-play"),
    "room-sunny-pat": makeVideoSceneSlot("room-sunny-pat", "dd-sunny-pat"),
  },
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
 * Fixed landmark center points verbatim from Trinity's `INVENTORY.md` (`16:9`, 0–100%).
 * Camera geometry is pixel-locked across all 16 frames of all 3 species combinations.
 */
export const FIXED_LANDMARK_CENTERS = {
  bowl: { cxPct: 26, cyPct: 87 },
  cushion: { cxPct: 72, cyPct: 76 },
  lamp: { cxPct: 95, cyPct: 26 },
} as const;

/**
 * Dynamic `pets` center `{ cxPct, cyPct }` per combo & state, verbatim from Trinity's `INVENTORY.md`.
 */
export const PETS_HOTSPOT_CENTERS: Record<
  SpeciesPair,
  Record<RoomSceneKey, { cxPct: number; cyPct: number }>
> = {
  "cat-dog": {
    "room-sunny-idle": { cxPct: 45, cyPct: 72 },
    "room-rainy-idle": { cxPct: 46, cyPct: 76 },
    "room-rainy-lamp-off": { cxPct: 45, cyPct: 75 },
    "room-sunny-treat": { cxPct: 32, cyPct: 74 },
    "room-sunny-play": { cxPct: 47, cyPct: 72 },
    "room-sunny-pat": { cxPct: 45, cyPct: 75 },
  },
  "cat-cat": {
    "room-sunny-idle": { cxPct: 43, cyPct: 74 },
    "room-rainy-idle": { cxPct: 47, cyPct: 76 },
    "room-rainy-lamp-off": { cxPct: 47, cyPct: 76 },
    "room-sunny-treat": { cxPct: 26, cyPct: 80 },
    "room-sunny-play": { cxPct: 47, cyPct: 70 },
    "room-sunny-pat": { cxPct: 46, cyPct: 75 },
  },
  "dog-dog": {
    "room-sunny-idle": { cxPct: 45, cyPct: 72 },
    "room-rainy-idle": { cxPct: 45, cyPct: 75 },
    "room-rainy-lamp-off": { cxPct: 45, cyPct: 75 },
    "room-sunny-treat": { cxPct: 31, cyPct: 75 },
    "room-sunny-play": { cxPct: 47, cyPct: 69 },
    "room-sunny-pat": { cxPct: 49, cyPct: 75 },
  },
};

/**
 * Scene-aware, pixel-verified center-locked 16:9 hotspot specs (`INVENTORY.md`).
 * Positioned via CSS custom properties + `transform: translate(-50%, -50%)` with edge clamping on narrow mobile.
 */
export function resolveRoomHotspots(
  sceneKey: RoomSceneKey,
  pair: SpeciesPair = "cat-dog",
  isRainy = false
): RoomHotspotSpec[] {
  const isDogPair = pair === "dog-dog";
  const isRainyIdle = isRainy && (sceneKey === "room-rainy-idle" || sceneKey === "room-rainy-lamp-off");
  const petsPos = PETS_HOTSPOT_CENTERS[pair][sceneKey];

  return [
    {
      id: "bowl",
      action: "treat",
      ...FIXED_LANDMARK_CENTERS.bowl,
      zIndex: 20,
      tooltipAlign: "top",
      label: { en: "Treat bowl", zh: "食盆喂零食" },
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
      ...FIXED_LANDMARK_CENTERS.cushion,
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
      ...FIXED_LANDMARK_CENTERS.lamp,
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
  "cat-meow-happy": publicAssetUrl("media/sfx/cat-meow-happy.mp3"),
  "cat-purr": publicAssetUrl("media/sfx/cat-purr.mp3"),
  "dog-bark-playful": publicAssetUrl("media/sfx/dog-bark-playful.mp3"),
  "dog-pant-happy": publicAssetUrl("media/sfx/dog-pant-happy.mp3"),
  "toy-chime": publicAssetUrl("media/sfx/toy-chime.mp3"),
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
    a: publicAssetUrl(`media/voice/${locale}/${code}/${scene}-a.mp3`),
    b: publicAssetUrl(`media/voice/${locale}/${code}/${scene}-b.mp3`),
  };
}

/** Keepsake card seasonal blossom frame overlay (strictly for the collectible card, never room props). */
export const ROOM_PROP_SLOTS: Record<string, CardPropSlot> = {
  "prop-blossom-frame": {
    id: "prop-blossom-frame",
    imageUrl: publicAssetUrl("media/props/prop-blossom-frame.png"),
    width: 1024,
    height: 1280,
  },
};

export type SampleFilmSpecies = "cat" | "dog";

export interface SyntheticFilmSampleSlot {
  id: string;
  species: SampleFilmSpecies;
  mp4Url: string;
  webmUrl: string;
  posterUrl: string;
  width: number;
  height: number;
  durationSec: number;
  ready: boolean;
}

/**
 * R12 species-aware dual-dog 4s sample readiness gate.
 * Set to `true` only once `pawcard-r12-dogs-sample.{mp4,webm,jpg}` exist in `web/public/media/samples/`.
 * Never fabricate or alias dual-cat footage as dual-dog footage.
 */
export const R12_DOG_FILM_SAMPLE_READY = true;

/**
 * Original synthetic 4s dual-pet sample films (1280x720, 24fps, 4.00s, audio=0, zero watermark).
 * Used exclusively to demonstrate the $5 on-demand 4s dual-pet film pack and partner showcase page.
 */
export const SYNTHETIC_FILM_SAMPLES: Record<SampleFilmSpecies, SyntheticFilmSampleSlot> = {
  cat: {
    id: "pawcard-r10-cats-sample",
    species: "cat",
    mp4Url: publicAssetUrl("media/samples/pawcard-r10-cats-sample.mp4"),
    webmUrl: publicAssetUrl("media/samples/pawcard-r10-cats-sample.webm"),
    posterUrl: publicAssetUrl("media/samples/pawcard-r10-cats-sample.jpg"),
    width: 1280,
    height: 720,
    durationSec: 4,
    ready: true,
  },
  dog: {
    id: "pawcard-r12-dogs-sample",
    species: "dog",
    mp4Url: publicAssetUrl("media/samples/pawcard-r12-dogs-sample.mp4"),
    webmUrl: publicAssetUrl("media/samples/pawcard-r12-dogs-sample.webm"),
    posterUrl: publicAssetUrl("media/samples/pawcard-r12-dogs-sample.jpg"),
    width: 1280,
    height: 720,
    durationSec: 4,
    ready: R12_DOG_FILM_SAMPLE_READY,
  },
};

/** Backwards-compatible alias pointing to the R10 dual-cat sample. */
export const R10_SYNTHETIC_FILM_SAMPLE = SYNTHETIC_FILM_SAMPLES.cat;

export interface ResolvedSyntheticFilmSample {
  slot: SyntheticFilmSampleSlot;
  requestedSpecies: SampleFilmSpecies;
  actualSpecies: SampleFilmSpecies;
  /** True only when dog was requested while the dual-dog sample asset is still pending drop-in. */
  isSpeciesFallback: boolean;
}

export function resolveSyntheticFilmSample(preferredSpecies: Species): ResolvedSyntheticFilmSample {
  const requestedSpecies: SampleFilmSpecies = preferredSpecies === "dog" ? "dog" : "cat";
  const target = SYNTHETIC_FILM_SAMPLES[requestedSpecies];
  if (target.ready) {
    return {
      slot: target,
      requestedSpecies,
      actualSpecies: target.species,
      isSpeciesFallback: false,
    };
  }
  return {
    slot: SYNTHETIC_FILM_SAMPLES.cat,
    requestedSpecies,
    actualSpecies: "cat",
    isSpeciesFallback: true,
  };
}
