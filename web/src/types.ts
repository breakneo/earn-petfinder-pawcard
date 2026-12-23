export type Species = "cat" | "dog";

export type SpeciesPair = "cat-cat" | "dog-dog" | "cat-dog";

export type Locale = "en" | "zh";

export type PhotoFrameStyle = "rounded" | "circle";

export type WorkbenchTabId = "studio" | "lookalikes" | "room" | "support";

export type RoomViewMode = "keepsake" | "sample-reel";

export type RoomSceneKey =
  | "room-sunny-idle"
  | "room-rainy-idle"
  | "room-rainy-lamp-off"
  | "room-sunny-treat"
  | "room-sunny-play"
  | "room-sunny-pat";

export type PetMediaType = "image" | "video" | "gif";

export type RoomInteractionKey = "treat" | "pat" | "play" | "rainy";

export type RoomVoiceKey = RoomInteractionKey | "rainy-off";

export type RoomHotspotId = "bowl" | "cushion" | "lamp" | "pets";

export interface BilingualText {
  en: string;
  zh: string;
}

export interface PersonalityTraits {
  goofy: number;   // 0..100
  shy: number;     // 0..100
  cuddly: number;  // 0..100
}

export interface CoatPalette {
  primary: string;
  secondary: string;
  accent: string;
  rgbNormalized: [number, number, number];
}

export interface PhotoMetrics {
  brightness: number;       // 0..1
  contrast: number;         // 0..1
  centerBalance: number;    // 0..1 (1 = nicely centered)
  sharpness: number;        // 0..1
  dhashHex: string;         // 16-char 64-bit hex
  isDuplicate: boolean;
  duplicateDistance: number | null;
}

export interface PetProfile {
  id: string;
  name: string;
  nameEn?: string;
  nameZh?: string;
  species: Species;
  palette: CoatPalette;
  traits: PersonalityTraits;
  photoDataUrl: string | null;
  mediaType?: PetMediaType;
  videoObjectUrl?: string | null;
  sourceLabel: string;
  sourceLabelZh?: string;
  metrics: PhotoMetrics;
  tips: string[];
}

export interface CareItem {
  id: string;
  labelEn: string;
  labelZh: string;
  goalUsd: number;
  fundedUsd: number;
}

export interface ShelterBuddy {
  id: string;
  name: string;
  nameZh: string;
  species: Species;
  ageMonths: number;
  coatNoteEn: string;
  coatNoteZh: string;
  shelterRegion: string;
  shelterRegionZh: string;
  palette: CoatPalette;
  traits: PersonalityTraits;
  storyEn: string;
  storyZh: string;
  waitDays: number;
  /** Feature vector matching pawcard_weights.json feature_names (synthetic illustrative profile) */
  featureVector: number[];
  careItems: CareItem[];
}

export interface MatchedShelterBuddy {
  buddy: ShelterBuddy;
  colorSimilarity: number;
  traitSimilarity: number;
  urgencyScore: number;
  matchScore: number;
}

export type TierId = "seasonal_frame" | "guardian_seal" | "dual_pet_film";

export interface SupportTier {
  id: TierId;
  priceUsd: number;
  craftCostUsd?: number;
  titleEn: string;
  titleZh: string;
  perkEn: string;
  perkZh: string;
}

export interface SandboxLedgerEntry {
  id: string;
  tierId: TierId;
  tierLabelEn: string;
  tierLabelZh: string;
  buddyId: string;
  buddyNameEn: string;
  buddyNameZh: string;
  grossUsd: number;
  railFeeUsd: number;
  craftCostUsd: number;
  infraUsd: number;
  netToShelterUsd: number;
  timestamp: string;
}

export interface AntiFraudState {
  seenHashes: string[];
  duplicatesBlocked: number;
  mintsInWindow: number;
  maxMintsPerWindow: number;
  lastAlert: BilingualText | null;
}
