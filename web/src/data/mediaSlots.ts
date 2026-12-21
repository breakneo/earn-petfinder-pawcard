/**
 * Photorealistic drop-in media asset slot manifest.
 *
 * Keep `MEDIA_ASSETS_ENABLED = false` until generated photorealistic assets
 * (portraits, 3-4s seamless loops, living room backdrops, and transparent props)
 * are placed under `web/public/media/`. When flipped to `true`, components
 * automatically prefer these real photographic assets and fall back gracefully
 * to the built-in vector/canvas illustrations on any missing file.
 */
export const MEDIA_ASSETS_ENABLED = false;

export interface PetMediaSlot {
  id: string;
  portraitUrl: string;
  loopWebmUrl: string;
  loopMp4Url: string;
  width: number;
  height: number;
}

export interface RoomBackdropSlot {
  id: "room-sunny-day" | "room-rainy-evening";
  imageUrl: string;
  loopWebmUrl: string;
  loopMp4Url: string;
  width: number;
  height: number;
}

export interface RoomPropSlot {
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

export const ROOM_BACKDROP_SLOTS: Record<RoomBackdropSlot["id"], RoomBackdropSlot> = {
  "room-sunny-day": {
    id: "room-sunny-day",
    imageUrl: "/media/rooms/room-sunny-day.webp",
    loopWebmUrl: "/media/rooms/room-sunny-day-loop.webm",
    loopMp4Url: "/media/rooms/room-sunny-day-loop.mp4",
    width: 1920,
    height: 960,
  },
  "room-rainy-evening": {
    id: "room-rainy-evening",
    imageUrl: "/media/rooms/room-rainy-evening.webp",
    loopWebmUrl: "/media/rooms/room-rainy-evening-loop.webm",
    loopMp4Url: "/media/rooms/room-rainy-evening-loop.mp4",
    width: 1920,
    height: 960,
  },
};

export const ROOM_PROP_SLOTS: Record<string, RoomPropSlot> = {
  "prop-blossom-frame": {
    id: "prop-blossom-frame",
    imageUrl: "/media/props/prop-blossom-frame.png",
    width: 1024,
    height: 1280,
  },
  "prop-velvet-cushion": {
    id: "prop-velvet-cushion",
    imageUrl: "/media/props/prop-velvet-cushion.png",
    width: 512,
    height: 320,
  },
  "prop-guardian-lantern": {
    id: "prop-guardian-lantern",
    imageUrl: "/media/props/prop-guardian-lantern.png",
    width: 384,
    height: 512,
  },
  "prop-cat-tree": {
    id: "prop-cat-tree",
    imageUrl: "/media/props/prop-cat-tree.png",
    width: 512,
    height: 768,
  },
  "prop-monstera-pot": {
    id: "prop-monstera-pot",
    imageUrl: "/media/props/prop-monstera-pot.png",
    width: 512,
    height: 768,
  },
  "prop-ceramic-bowl": {
    id: "prop-ceramic-bowl",
    imageUrl: "/media/props/prop-ceramic-bowl.png",
    width: 384,
    height: 256,
  },
};
