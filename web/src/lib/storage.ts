import type {
  CoatPalette,
  Locale,
  PersonalityTraits,
  PhotoFrameStyle,
  PhotoMetrics,
  RoomSceneKey,
  RoomViewMode,
  SandboxLedgerEntry,
  Species,
  TierId,
} from "../types";

export const DEMO_STORAGE_KEY = "pawcard:demo-state:v1";

/** Skip persisting uploaded photo data URLs larger than ~380 KB so localStorage quota stays safe. */
export const MAX_PERSISTED_PHOTO_CHARS = 380_000;

const VALID_TIERS = new Set<TierId>(["seasonal_frame", "guardian_seal", "dual_pet_film"]);
const VALID_SCENES = new Set<RoomSceneKey>([
  "room-sunny-idle",
  "room-rainy-idle",
  "room-rainy-lamp-off",
  "room-sunny-treat",
  "room-sunny-play",
  "room-sunny-pat",
]);

export interface PersistedDemoState {
  version: 1;
  locale: Locale;
  lastPresetId: string;
  hasCustomName: boolean;
  pet: {
    id: string;
    name: string;
    nameEn?: string;
    nameZh?: string;
    species: Species;
    palette: CoatPalette;
    traits: PersonalityTraits;
    photoDataUrl: string | null;
    sourceLabel: string;
    sourceLabelZh?: string;
    metrics: PhotoMetrics;
  };
  photoFrameStyle: PhotoFrameStyle;
  allowCrossSpecies: boolean;
  selectedBuddyId: string;
  unlockedTiers: TierId[];
  ledger: SandboxLedgerEntry[];
  extraFundingByBuddy: Record<string, number>;
  roomViewMode: RoomViewMode;
  isRainy: boolean;
  lampOn: boolean;
  roomScene: RoomSceneKey;
}

function clampTrait(v: unknown, fallback: number): number {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(0, Math.min(100, Math.round(n)));
}

function isValidPalette(p: unknown): p is CoatPalette {
  if (!p || typeof p !== "object") return false;
  const obj = p as Record<string, unknown>;
  return (
    typeof obj.primary === "string" &&
    typeof obj.secondary === "string" &&
    typeof obj.accent === "string" &&
    Array.isArray(obj.rgbNormalized) &&
    obj.rgbNormalized.length === 3 &&
    obj.rgbNormalized.every((v) => typeof v === "number" && Number.isFinite(v))
  );
}

function isValidMetrics(m: unknown): m is PhotoMetrics {
  if (!m || typeof m !== "object") return false;
  const obj = m as Record<string, unknown>;
  return (
    typeof obj.brightness === "number" &&
    typeof obj.contrast === "number" &&
    typeof obj.centerBalance === "number" &&
    typeof obj.sharpness === "number" &&
    typeof obj.dhashHex === "string"
  );
}

export function loadPersistedDemoState(): PersistedDemoState | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(DEMO_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PersistedDemoState> | null;
    if (!parsed || parsed.version !== 1 || !parsed.pet) return null;

    const locale: Locale = parsed.locale === "zh" ? "zh" : "en";
    const species: Species = parsed.pet.species === "dog" ? "dog" : "cat";
    if (!isValidPalette(parsed.pet.palette) || !isValidMetrics(parsed.pet.metrics)) {
      return null;
    }

    const traits: PersonalityTraits = {
      goofy: clampTrait(parsed.pet.traits?.goofy, 76),
      shy: clampTrait(parsed.pet.traits?.shy, 24),
      cuddly: clampTrait(parsed.pet.traits?.cuddly, 84),
    };

    const rawPhoto =
      typeof parsed.pet.photoDataUrl === "string" &&
      parsed.pet.photoDataUrl.startsWith("data:image/") &&
      parsed.pet.photoDataUrl.length <= MAX_PERSISTED_PHOTO_CHARS
        ? parsed.pet.photoDataUrl
        : null;

    const unlockedTiers: TierId[] = Array.isArray(parsed.unlockedTiers)
      ? parsed.unlockedTiers.filter((t): t is TierId => VALID_TIERS.has(t as TierId))
      : [];

    const ledger: SandboxLedgerEntry[] = Array.isArray(parsed.ledger)
      ? parsed.ledger.filter(
          (row): row is SandboxLedgerEntry =>
            Boolean(row) &&
            typeof row.id === "string" &&
            VALID_TIERS.has(row.tierId) &&
            typeof row.netToShelterUsd === "number"
        )
      : [];

    const extraFundingByBuddy: Record<string, number> = {};
    if (parsed.extraFundingByBuddy && typeof parsed.extraFundingByBuddy === "object") {
      for (const [k, v] of Object.entries(parsed.extraFundingByBuddy)) {
        if (typeof v === "number" && Number.isFinite(v) && v >= 0) {
          extraFundingByBuddy[k] = v;
        }
      }
    }

    const isRainy = Boolean(parsed.isRainy);
    const lampOn = Boolean(parsed.lampOn);
    const roomScene: RoomSceneKey =
      parsed.roomScene && VALID_SCENES.has(parsed.roomScene)
        ? parsed.roomScene
        : isRainy
        ? lampOn
          ? "room-rainy-idle"
          : "room-rainy-lamp-off"
        : "room-sunny-idle";

    return {
      version: 1,
      locale,
      lastPresetId: typeof parsed.lastPresetId === "string" ? parsed.lastPresetId : "preset-mochi",
      hasCustomName: Boolean(parsed.hasCustomName),
      pet: {
        id: typeof parsed.pet.id === "string" ? parsed.pet.id : "preset-mochi",
        name: typeof parsed.pet.name === "string" ? parsed.pet.name.slice(0, 22) : "",
        nameEn: typeof parsed.pet.nameEn === "string" ? parsed.pet.nameEn : undefined,
        nameZh: typeof parsed.pet.nameZh === "string" ? parsed.pet.nameZh : undefined,
        species,
        palette: parsed.pet.palette,
        traits,
        photoDataUrl: rawPhoto,
        sourceLabel:
          typeof parsed.pet.sourceLabel === "string"
            ? parsed.pet.sourceLabel
            : "Studio Preset · Ginger Loaf",
        sourceLabelZh:
          typeof parsed.pet.sourceLabelZh === "string" ? parsed.pet.sourceLabelZh : undefined,
        metrics: parsed.pet.metrics,
      },
      photoFrameStyle: parsed.photoFrameStyle === "circle" ? "circle" : "rounded",
      allowCrossSpecies: Boolean(parsed.allowCrossSpecies),
      selectedBuddyId: typeof parsed.selectedBuddyId === "string" ? parsed.selectedBuddyId : "",
      unlockedTiers,
      ledger,
      extraFundingByBuddy,
      roomViewMode: parsed.roomViewMode === "sample-reel" ? "sample-reel" : "keepsake",
      isRainy,
      lampOn,
      roomScene,
    };
  } catch {
    return null;
  }
}

export function savePersistedDemoState(state: PersistedDemoState): void {
  if (typeof window === "undefined") return;
  const safePhoto =
    state.pet.photoDataUrl && state.pet.photoDataUrl.length <= MAX_PERSISTED_PHOTO_CHARS
      ? state.pet.photoDataUrl
      : null;

  const payloadWithPhoto: PersistedDemoState = {
    ...state,
    pet: {
      ...state.pet,
      photoDataUrl: safePhoto,
    },
  };

  try {
    window.localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(payloadWithPhoto));
  } catch {
    // Graceful quota fallback: drop photoDataUrl and persist core state (nickname, sliders, locale, lighting, unlocks)
    try {
      const slimPayload: PersistedDemoState = {
        ...payloadWithPhoto,
        pet: {
          ...payloadWithPhoto.pet,
          photoDataUrl: null,
        },
      };
      window.localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(slimPayload));
    } catch {
      // Ignore storage errors in private browsing or restricted sandboxes
    }
  }
}

export function clearPersistedDemoState(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(DEMO_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}
