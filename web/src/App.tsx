import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CozyLivingRoom } from "./components/CozyLivingRoom";
import { GuardianCertificateModal } from "./components/GuardianCertificateModal";
import { LookalikeSection } from "./components/LookalikeSection";
import { PartnerLandingView } from "./components/PartnerLandingView";
import { PawCardStudio } from "./components/PawCardStudio";
import { SupportSandbox } from "./components/SupportSandbox";
import { ILLUSTRATIVE_SHELTER_BUDDIES, PET_PRESETS, SUPPORT_TIERS } from "./data/companions";
import { exportPawCardPng } from "./lib/cardExport";
import { matchShelterBuddies } from "./lib/matcher";
import { petAudio } from "./lib/petAudio";
import { analyzeLocalPetPhoto, analyzeLocalPetVideo, generatePhotoTips } from "./lib/photoAnalyzer";
import {
  clearPersistedDemoState,
  loadPersistedDemoState,
  savePersistedDemoState,
} from "./lib/storage";
import type {
  AntiFraudState,
  BilingualText,
  Locale,
  PersonalityTraits,
  PetProfile,
  PhotoFrameStyle,
  RoomInteractionKey,
  RoomSceneKey,
  RoomViewMode,
  SandboxLedgerEntry,
  Species,
  TierId,
  WorkbenchTabId,
} from "./types";

const WORKBENCH_TABS: Array<{ id: WorkbenchTabId; en: string; zh: string }> = [
  { id: "studio", en: "Studio", zh: "制卡工坊" },
  { id: "lookalikes", en: "Lookalikes", zh: "寻亲匹配" },
  { id: "room", en: "Keepsake Room", zh: "同框纪念室" },
  { id: "support", en: "Support", zh: "守护支持" },
];

/** Duration of a single action loop (~4.8s) before smoothly settling back into idle. */
const ACTION_LOOP_SETTLE_MS = 4800;

interface ParsedRoute {
  tab: WorkbenchTabId;
  isPartnerLanding: boolean;
  partnerBuddySlug: string | null;
}

function parseRouteFromHash(hash: string): ParsedRoute {
  const raw = hash.replace(/^#/, "").trim();
  const [beforeQuery, rawQuery = ""] = raw.split("?");
  // Support double-hash sub-anchors like `#/partner-demo/#shelter-card` cleanly (P2-01)
  const [primaryRoute = ""] = beforeQuery.split("#");
  const queryPart = rawQuery.split("#")[0] ?? "";
  const cleanPath = primaryRoute.replace(/^\/+/, "").replace(/\/+$/, "").toLowerCase();

  if (
    cleanPath === "partner" ||
    cleanPath === "partner-demo" ||
    cleanPath === "shelter-card"
  ) {
    const params = new URLSearchParams(queryPart);
    const buddy = params.get("buddy") || params.get("b");
    return {
      tab: "studio",
      isPartnerLanding: true,
      partnerBuddySlug: buddy ? buddy.trim().toLowerCase() : null,
    };
  }
  if (cleanPath === "lookalikes" || cleanPath === "lookalike") {
    return { tab: "lookalikes", isPartnerLanding: false, partnerBuddySlug: null };
  }
  if (cleanPath === "room") {
    return { tab: "room", isPartnerLanding: false, partnerBuddySlug: null };
  }
  if (cleanPath === "support") {
    return { tab: "support", isPartnerLanding: false, partnerBuddySlug: null };
  }
  return { tab: "studio", isPartnerLanding: false, partnerBuddySlug: null };
}

function detectInitialLocale(): Locale {
  if (typeof navigator !== "undefined" && /^zh\b/i.test(navigator.language || "")) {
    return "zh";
  }
  return "en";
}

/**
 * Turns a raw uploaded filename like `buddy-charcoal.webp` or `Marmalade-Warm.png`
 * into a clean human-friendly pet name without leaking generic prefixes or raw camera IDs.
 */
function formatUploadedPetName(fileName: string, locale: Locale): string {
  const neutralFallback = locale === "zh" ? "我的毛孩" : "My Companion";
  const rawStem = fileName.replace(/\.[^.]+$/, "").trim();
  if (
    !rawStem ||
    rawStem.length > 18 ||
    /\d{3,}/.test(rawStem) ||
    /(^|[-_ ])(upload|test|sample|demo|image|photo|pic|camera|wechat|mmexport|dcim|screenshot|screen|video|clip|file|download|export)([-_ ]|$)/i.test(
      rawStem
    )
  ) {
    return neutralFallback;
  }

  const stem = rawStem
    .replace(/^(buddy|preset|img|photo|dsc|pxl|screenshot)[-_ ]+/i, "")
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (!stem || stem.length < 2 || stem.length > 18 || /^\d+$/.test(stem)) {
    return neutralFallback;
  }

  const hasCjk = /[\u4e00-\u9fff]/.test(stem);
  if (locale === "zh" && !hasCjk) {
    // Keep strict ZH isolation when auto-deriving a name from an English filename
    return neutralFallback;
  }
  if (locale === "en" && hasCjk) {
    // Keep strict EN isolation when auto-deriving a name from a Chinese filename
    return neutralFallback;
  }

  return stem
    .split(" ")
    .map((word) => (word.length > 0 ? word[0].toUpperCase() + word.slice(1) : ""))
    .join(" ");
}

export default function App() {
  const [initialSaved] = useState(() => loadPersistedDemoState());
  const isFirstPersistRunRef = useRef(true);
  const skipNextPersistRef = useRef(false);

  const [locale, setLocale] = useState<Locale>(() => initialSaved?.locale ?? detectInitialLocale());
  const initialRoute = useMemo(
    () => (typeof window !== "undefined" ? parseRouteFromHash(window.location.hash) : { tab: "studio" as WorkbenchTabId, isPartnerLanding: false, partnerBuddySlug: null }),
    []
  );
  const [activeTab, setActiveTab] = useState<WorkbenchTabId>(() => initialRoute.tab);
  const [isPartnerLanding, setIsPartnerLanding] = useState<boolean>(
    () => initialRoute.isPartnerLanding
  );
  const [partnerBuddySlug, setPartnerBuddySlug] = useState<string | null>(
    () => initialRoute.partnerBuddySlug
  );
  const tabRefs = useRef<Record<WorkbenchTabId, HTMLButtonElement | null>>({
    studio: null,
    lookalikes: null,
    room: null,
    support: null,
  });

  const [lastPresetId, setLastPresetId] = useState<string>(
    () => initialSaved?.lastPresetId ?? PET_PRESETS[0].id
  );
  const [hasCustomName, setHasCustomName] = useState<boolean>(
    () => initialSaved?.hasCustomName ?? false
  );
  const [pet, setPet] = useState<PetProfile>(() => {
    const initialLocale = initialSaved?.locale ?? detectInitialLocale();
    if (initialSaved?.pet) {
      return {
        ...initialSaved.pet,
        mediaType: "image",
        videoObjectUrl: null,
        tips: generatePhotoTips(initialSaved.pet.metrics, initialLocale),
      };
    }
    const base = PET_PRESETS[0];
    return {
      ...base,
      name: initialLocale === "zh" ? base.nameZh ?? base.name : base.name,
      tips: generatePhotoTips(base.metrics, initialLocale),
    };
  });
  const [photoFrameStyle, setPhotoFrameStyle] = useState<PhotoFrameStyle>(
    () => initialSaved?.photoFrameStyle ?? "rounded"
  );
  const [allowCrossSpecies, setAllowCrossSpecies] = useState(
    () => initialSaved?.allowCrossSpecies ?? false
  );
  const [selectedBuddyId, setSelectedBuddyId] = useState<string>(
    () => initialSaved?.selectedBuddyId ?? ""
  );
  const [unlockedTiers, setUnlockedTiers] = useState<Set<TierId>>(
    () => new Set(initialSaved?.unlockedTiers ?? [])
  );
  const [ledger, setLedger] = useState<SandboxLedgerEntry[]>(() => initialSaved?.ledger ?? []);
  const [extraFundingByBuddy, setExtraFundingByBuddy] = useState<Record<string, number>>(
    () => initialSaved?.extraFundingByBuddy ?? {}
  );
  const [uploadNotice, setUploadNotice] = useState<{
    text: BilingualText;
    tone: "info" | "error";
  } | null>(null);

  const [antiFraud, setAntiFraud] = useState<AntiFraudState>({
    seenHashes: [PET_PRESETS[0].metrics.dhashHex],
    duplicatesBlocked: 0,
    mintsInWindow: 1,
    maxMintsPerWindow: 6,
    lastAlert: null,
  });

  const activeObjectUrlRef = useRef<string | null>(null);
  const revokeActiveObjectUrl = useCallback(() => {
    if (activeObjectUrlRef.current) {
      URL.revokeObjectURL(activeObjectUrlRef.current);
      activeObjectUrlRef.current = null;
    }
  }, []);

  // Keepsake Room state (preserved across tab switches; defaults to 100% real-photo Keepsake Room)
  const [roomViewMode, setRoomViewMode] = useState<RoomViewMode>(
    () => initialSaved?.roomViewMode ?? "keepsake"
  );
  const [isRainy, setIsRainy] = useState(() => initialSaved?.isRainy ?? false);
  const [lampOn, setLampOn] = useState(() => initialSaved?.lampOn ?? false);
  const [roomScene, setRoomScene] = useState<RoomSceneKey>(
    () => initialSaved?.roomScene ?? "room-sunny-idle"
  );
  const [soundEnabled, setSoundEnabled] = useState(false); // Strictly muted by default
  const [activeInteraction, setActiveInteraction] = useState<RoomInteractionKey>("treat");
  const [interactionCount, setInteractionCount] = useState(0);
  const [isActionSettled, setIsActionSettled] = useState(false);
  const [postcardSaved, setPostcardSaved] = useState(false);
  const [certModalOpen, setCertModalOpen] = useState(false);
  const [certPlayCeremony, setCertPlayCeremony] = useState(false);
  const [roomCeremonyNonce, setRoomCeremonyNonce] = useState(0);

  const actionSettleTimerRef = useRef<number | null>(null);
  const clearActionSettleTimer = useCallback(() => {
    if (actionSettleTimerRef.current !== null) {
      window.clearTimeout(actionSettleTimerRef.current);
      actionSettleTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      revokeActiveObjectUrl();
      clearActionSettleTimer();
    };
  }, [revokeActiveObjectUrl, clearActionSettleTimer]);

  // URL hash & browser Back/Forward synchronization
  useEffect(() => {
    const syncFromUrl = () => {
      const next = parseRouteFromHash(window.location.hash);
      setIsPartnerLanding(next.isPartnerLanding);
      setPartnerBuddySlug(next.partnerBuddySlug);
      setActiveTab((prev) => {
        if (prev === "room" && (next.isPartnerLanding || next.tab !== "room")) {
          petAudio.stopAll();
        }
        return next.tab;
      });
    };
    window.addEventListener("hashchange", syncFromUrl);
    window.addEventListener("popstate", syncFromUrl);
    return () => {
      window.removeEventListener("hashchange", syncFromUrl);
      window.removeEventListener("popstate", syncFromUrl);
    };
  }, []);

  const handleSelectTab = useCallback((nextTab: WorkbenchTabId) => {
    setIsPartnerLanding(false);
    setPartnerBuddySlug(null);
    setActiveTab((prev) => {
      if (prev === "room" && nextTab !== "room") {
        petAudio.stopAll();
      }
      return nextTab;
    });
    if (typeof window !== "undefined") {
      const targetHash = `#${nextTab}`;
      if (window.location.hash !== targetHash) {
        window.history.pushState({ tab: nextTab }, "", targetHash);
      }
    }
  }, []);

  const handleOpenPartnerLanding = useCallback(() => {
    petAudio.stopAll();
    setIsPartnerLanding(true);
    setPartnerBuddySlug(null);
    if (typeof window !== "undefined") {
      const targetHash = "#/partner-demo";
      if (window.location.hash !== targetHash) {
        window.history.pushState({ route: "partner-demo" }, "", targetHash);
      }
    }
  }, []);

  const handleTabKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const idx = WORKBENCH_TABS.findIndex((t) => t.id === activeTab);
    if (idx < 0) return;
    let nextIdx = idx;
    if (e.key === "ArrowRight") {
      nextIdx = (idx + 1) % WORKBENCH_TABS.length;
    } else if (e.key === "ArrowLeft") {
      nextIdx = (idx - 1 + WORKBENCH_TABS.length) % WORKBENCH_TABS.length;
    } else if (e.key === "Home") {
      nextIdx = 0;
    } else if (e.key === "End") {
      nextIdx = WORKBENCH_TABS.length - 1;
    } else {
      return;
    }
    e.preventDefault();
    const target = WORKBENCH_TABS[nextIdx].id;
    handleSelectTab(target);
    tabRefs.current[target]?.focus();
  };

  useEffect(() => {
    document.documentElement.lang = locale === "zh" ? "zh-CN" : "en";
    if (isPartnerLanding) {
      document.title =
        locale === "zh" ? "合作救助站公开档案示范页 · 爪迹藏卡" : "Shelter Partner Showcase · PawCard";
      return;
    }
    const currentTabMeta = WORKBENCH_TABS.find((t) => t.id === activeTab) ?? WORKBENCH_TABS[0];
    document.title =
      locale === "zh"
        ? `${currentTabMeta.zh} · 爪迹藏卡`
        : `${currentTabMeta.en} · PawCard`;
  }, [locale, activeTab, isPartnerLanding]);

  const matches = useMemo(
    () => matchShelterBuddies(pet, ILLUSTRATIVE_SHELTER_BUDDIES, { allowCrossSpecies }),
    [pet, allowCrossSpecies]
  );

  const activeMatch = useMemo(() => {
    return matches.find((m) => m.buddy.id === selectedBuddyId) ?? matches[0];
  }, [matches, selectedBuddyId]);

  const partnerBuddy = useMemo(() => {
    if (partnerBuddySlug) {
      const matchedBySlug = ILLUSTRATIVE_SHELTER_BUDDIES.find(
        (b) =>
          b.id === partnerBuddySlug ||
          b.id === `buddy-${partnerBuddySlug}` ||
          b.name.toLowerCase() === partnerBuddySlug
      );
      if (matchedBySlug) return matchedBySlug;
    }
    return activeMatch?.buddy ?? ILLUSTRATIVE_SHELTER_BUDDIES[0];
  }, [partnerBuddySlug, activeMatch]);

  // BUG-R6-04: Reset stale Living Room weather/dialogue bubbles whenever the user switches pet, uploads a new photo, or changes matched buddy
  const activePairKey = `${pet.id}::${activeMatch?.buddy.id ?? ""}`;
  const prevPairKeyRef = useRef<string>(activePairKey);
  useEffect(() => {
    if (prevPairKeyRef.current !== activePairKey) {
      prevPairKeyRef.current = activePairKey;
      clearActionSettleTimer();
      petAudio.stopAll();
      setIsRainy(false);
      setLampOn(false);
      setRoomScene("room-sunny-idle");
      setActiveInteraction("treat");
      setInteractionCount(0);
      setIsActionSettled(false);
      setPostcardSaved(false);
    }
  }, [activePairKey, clearActionSettleTimer]);

  const handleSelectPreset = (preset: PetProfile) => {
    revokeActiveObjectUrl();
    setUploadNotice(null);
    setSelectedBuddyId("");
    setLastPresetId(preset.id);
    setHasCustomName(false);
    setPet({
      ...preset,
      mediaType: "image",
      videoObjectUrl: null,
      name: locale === "zh" ? preset.nameZh ?? preset.name : preset.name,
      nameEn: preset.name,
      nameZh: preset.nameZh ?? preset.name,
      tips: generatePhotoTips(preset.metrics, locale),
    });
  };

  const handleUploadPhoto = async (file: File) => {
    const isVideoMime = file.type === "video/mp4" || file.type === "video/webm";
    const isVideoExt = /\.(mp4|webm)$/i.test(file.name);
    const isVideoFile = isVideoMime || (file.type === "" && isVideoExt);

    const isGifFile = file.type === "image/gif" || /\.gif$/i.test(file.name);
    const hasImageMime = file.type.startsWith("image/");
    const hasImageExt = /\.(png|jpe?g|webp|gif|bmp)$/i.test(file.name);
    const isImageFile = hasImageMime || (file.type === "" && hasImageExt);

    if (!isVideoFile && !isImageFile) {
      setUploadNotice({
        tone: "error",
        text: {
          en: "Unsupported file type. Please choose a pet photo, GIF, or 3–5s MP4/WebM clip (your current keepsake was kept safe).",
          zh: "不支持的文件格式：请选择宠物照片、动图或常见实拍短片（当前藏卡未受影响）。",
        },
      });
      return;
    }

    const MAX_CLIP_BYTES = 15 * 1024 * 1024;
    if ((isVideoFile || isGifFile) && file.size > MAX_CLIP_BYTES) {
      setUploadNotice({
        tone: "error",
        text: {
          en: "Clip is over 15 MB. Please pick a shorter 3–5s clip under 15 MB (your current keepsake was kept safe).",
          zh: "短片体积超过 15 兆，请换一段 3–5 秒以内的精简实拍短片（当前藏卡未受影响）。",
        },
      });
      return;
    }

    if (antiFraud.mintsInWindow >= antiFraud.maxMintsPerWindow) {
      const msg: BilingualText = {
        en: "Local rate limit reached (6 media mints per 10 min). You can still customize sliders or switch presets.",
        zh: "已触发本地 10 分钟防刷频控（最多 6 次新素材制卡），你仍可自由调节滑块与试玩预设。",
      };
      setUploadNotice({ tone: "error", text: msg });
      setAntiFraud((prev) => ({ ...prev, lastAlert: msg }));
      return;
    }

    try {
      const autoNameEn = formatUploadedPetName(file.name, "en");
      const autoNameZh = formatUploadedPetName(file.name, "zh");
      const friendlyName = locale === "zh" ? autoNameZh : autoNameEn;

      if (isVideoFile) {
        const analyzed = await analyzeLocalPetVideo(file, antiFraud.seenHashes, locale);
        const nextUrl = URL.createObjectURL(file);
        revokeActiveObjectUrl();
        activeObjectUrlRef.current = nextUrl;

        setHasCustomName(false);
        setPet((prev) => ({
          ...prev,
          id: `upload-${Date.now()}`,
          name: friendlyName,
          nameEn: autoNameEn,
          nameZh: autoNameZh,
          palette: analyzed.palette,
          photoDataUrl: analyzed.photoDataUrl,
          mediaType: "video",
          videoObjectUrl: nextUrl,
          sourceLabel: "Local Live Clip · Zero Upload",
          sourceLabelZh: "本地实拍短片 · 零上传",
          metrics: analyzed.metrics,
          tips: analyzed.tips,
        }));
        setSelectedBuddyId("");
        const isLongClip = analyzed.durationSec > 6;
        setUploadNotice({
          tone: "info",
          text: isLongClip
            ? {
                en: "Live clip loaded locally (0 bytes uploaded). Tip: 3–5s clips loop best on your keepsake card.",
                zh: "实拍短片已在本地加载为活体藏卡（零上传）。小建议：3–5 秒短片循环观感更自然。",
              }
            : {
                en: "Live clip loaded locally (0 bytes uploaded). Your keepsake card is now playing in true motion.",
                zh: "实拍短片已在浏览器本地加载完成（零上传），你的真正活体藏卡已开始静音循环播放。",
              },
        });
        setAntiFraud((prev) => ({
          ...prev,
          seenHashes: [...prev.seenHashes, analyzed.metrics.dhashHex],
          mintsInWindow: prev.mintsInWindow + 1,
          lastAlert: null,
        }));
        return;
      }

      const analyzed = await analyzeLocalPetPhoto(file, antiFraud.seenHashes, locale);
      if (analyzed.metrics.isDuplicate) {
        const dupMsg: BilingualText = {
          en: `Local duplicate guard flagged this photo (distance ${analyzed.metrics.duplicateDistance} <= 6) and prevented duplicate minting.`,
          zh: `本地相似图查重已拦截重复照片（差异距离 ${analyzed.metrics.duplicateDistance} <= 6），避免重复制卡。`,
        };
        setUploadNotice({ tone: "error", text: dupMsg });
        setAntiFraud((prev) => ({
          ...prev,
          duplicatesBlocked: prev.duplicatesBlocked + 1,
          lastAlert: dupMsg,
        }));
        return;
      }

      let gifObjectUrl: string | null = null;
      if (isGifFile) {
        gifObjectUrl = URL.createObjectURL(file);
        revokeActiveObjectUrl();
        activeObjectUrlRef.current = gifObjectUrl;
      } else {
        revokeActiveObjectUrl();
      }

      setHasCustomName(false);
      setPet((prev) => ({
        ...prev,
        id: `upload-${Date.now()}`,
        name: friendlyName,
        nameEn: autoNameEn,
        nameZh: autoNameZh,
        palette: analyzed.palette,
        photoDataUrl: analyzed.photoDataUrl,
        mediaType: isGifFile ? "gif" : "image",
        videoObjectUrl: gifObjectUrl,
        sourceLabel: isGifFile ? "Local Animated Clip · Zero Upload" : "Local Photo · Zero Upload",
        sourceLabelZh: isGifFile ? "本地动图 · 零上传" : "本地照片 · 零上传",
        metrics: analyzed.metrics,
        tips: analyzed.tips,
      }));
      setSelectedBuddyId("");
      setUploadNotice({
        tone: "info",
        text: isGifFile
          ? {
              en: "Animated pet clip loaded locally (0 bytes uploaded). Coat palette and lookalike match updated.",
              zh: "本地动图已加载为活体藏卡（零上传），毛色色板与同款小伙伴已实时更新。",
            }
          : {
              en: "Subtle motion added to your photo; upload a 3–5s clip for true live motion.",
              zh: "静态照片已加纪念光影动态；上传 3–5 秒实拍短片即可生成真活体藏卡。",
            },
      });
      setAntiFraud((prev) => ({
        ...prev,
        seenHashes: [...prev.seenHashes, analyzed.metrics.dhashHex],
        mintsInWindow: prev.mintsInWindow + 1,
        lastAlert: null,
      }));
    } catch {
      setUploadNotice({
        tone: "error",
        text: {
          en: "Could not decode that local file. Please try a standard PNG, JPG, WebP photo or MP4/WebM clip.",
          zh: "无法读取或解码该本地文件，请换一张常见宠物照片或实拍短片试试。",
        },
      });
    }
  };

  const handleRestorePresetPhoto = () => {
    revokeActiveObjectUrl();
    setPet((prev) => {
      const preferredPreset =
        PET_PRESETS.find((p) => p.id === lastPresetId && p.species === prev.species) ??
        PET_PRESETS.find((p) => p.species === prev.species) ??
        PET_PRESETS[0];
      return {
        ...prev,
        id: preferredPreset.id,
        photoDataUrl: null,
        mediaType: "image",
        videoObjectUrl: null,
        sourceLabel: "Studio Portrait · Custom Coat",
        sourceLabelZh: "工坊实拍 · 自定义毛色",
      };
    });
    setUploadNotice({
      tone: "info",
      text: {
        en: "Restored the studio preset portrait while keeping your extracted coat palette and personality sliders.",
        zh: "已恢复工坊默认照片，同时保留刚才提取的毛色色板与性格滑块设置。",
      },
    });
  };

  const handleChangeName = (name: string) => {
    setHasCustomName(name.trim().length > 0);
    setPet((prev) => ({ ...prev, name }));
  };

  /**
   * Synchronizes Studio preset photo/video whenever the user toggles Cat <-> Dog
   * on a studio preset (so an orange cat video is NEVER labeled "Dog"!).
   * Preserves custom uploaded user photos/videos when the user is tagging their own pet.
   */
  const handleChangeSpecies = (species: Species) => {
    if (species === pet.species) return;
    setSelectedBuddyId("");
    setPet((prev) => {
      const hasCustomMedia = Boolean(prev.photoDataUrl || prev.videoObjectUrl);
      if (hasCustomMedia) {
        return { ...prev, species };
      }

      const currentPreset = PET_PRESETS.find((p) => p.id === prev.id);
      const targetPreset =
        PET_PRESETS.find((p) => p.id === lastPresetId && p.species === species) ??
        PET_PRESETS.find((p) => p.species === species) ??
        PET_PRESETS[0];

      const isUsingPresetName =
        !currentPreset ||
        prev.name === currentPreset.name ||
        prev.name === currentPreset.nameZh;

      const nextName = isUsingPresetName
        ? locale === "zh"
          ? targetPreset.nameZh ?? targetPreset.name
          : targetPreset.name
        : prev.name;

      setLastPresetId(targetPreset.id);

      return {
        ...targetPreset,
        name: nextName,
        mediaType: "image",
        videoObjectUrl: null,
        tips: generatePhotoTips(targetPreset.metrics, locale),
      };
    });
  };

  const handleChangeTraits = (traits: PersonalityTraits) => {
    setPet((prev) => ({ ...prev, traits }));
  };

  const handleToggleCrossSpecies = () => {
    setSelectedBuddyId("");
    setAllowCrossSpecies((prev) => !prev);
  };

  const handleExportPng = () => {
    void exportPawCardPng(pet, activeMatch ?? null, unlockedTiers, {
      photoFrameStyle,
      locale,
    });
  };

  const handleUnlockTier = (tierId: TierId) => {
    const tier = SUPPORT_TIERS.find((t) => t.id === tierId);
    if (!tier || !activeMatch || unlockedTiers.has(tierId)) return;

    const hadGuardianBefore =
      unlockedTiers.has("guardian_seal") || unlockedTiers.has("dual_pet_film");
    const nextUnlocked = new Set(unlockedTiers);
    nextUnlocked.add(tierId);
    setUnlockedTiers(nextUnlocked);
    if (!hadGuardianBefore && (tierId === "guardian_seal" || tierId === "dual_pet_film")) {
      setRoomCeremonyNonce((n) => n + 1);
    }

    const railFee = Number((tier.priceUsd * 0.024 + 0.18).toFixed(2));
    const craftCost = Number((tier.craftCostUsd ?? 0).toFixed(2));
    const infra = 0.001;
    const net = Number(Math.max(0, tier.priceUsd - railFee - craftCost).toFixed(2));

    const entry: SandboxLedgerEntry = {
      id: `${tierId}-${Date.now()}`,
      tierId,
      tierLabelEn: tier.titleEn,
      tierLabelZh: tier.titleZh,
      buddyId: activeMatch.buddy.id,
      buddyNameEn: activeMatch.buddy.name,
      buddyNameZh: activeMatch.buddy.nameZh,
      grossUsd: tier.priceUsd,
      railFeeUsd: railFee,
      craftCostUsd: craftCost,
      infraUsd: infra,
      netToShelterUsd: net,
      timestamp: new Date().toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hour12: false,
      }),
    };

    setLedger((prev) => [entry, ...prev]);
    setExtraFundingByBuddy((prev) => ({
      ...prev,
      [activeMatch.buddy.id]: Number(((prev[activeMatch.buddy.id] ?? 0) + net).toFixed(2)),
    }));
  };

  const handleResetSandbox = () => {
    setUnlockedTiers(new Set());
    setLedger([]);
    setExtraFundingByBuddy({});
    setCertModalOpen(false);
    setCertPlayCeremony(false);
    setRoomCeremonyNonce(0);
  };

  const handleOpenCertificate = (withCeremony = false) => {
    setCertPlayCeremony(withCeremony);
    setCertModalOpen(true);
  };

  const scheduleActionSettle = useCallback(
    (rainyAtStart: boolean, lampAtStart: boolean) => {
      clearActionSettleTimer();
      actionSettleTimerRef.current = window.setTimeout(() => {
        setIsActionSettled(true);
        setRoomScene(
          rainyAtStart
            ? lampAtStart
              ? "room-rainy-idle"
              : "room-rainy-lamp-off"
            : "room-sunny-idle"
        );
        actionSettleTimerRef.current = null;
      }, ACTION_LOOP_SETTLE_MS);
    },
    [clearActionSettleTimer]
  );

  const handleRoomInteraction = (
    action: RoomInteractionKey,
    source: "hotspot" | "toolbar" = "toolbar"
  ) => {
    clearActionSettleTimer();
    setPostcardSaved(false);
    setIsActionSettled(false);
    setActiveInteraction(action);
    setInteractionCount((c) => c + 1);

    if (action === "rainy") {
      if (source === "hotspot") {
        if (!isRainy) {
          setIsRainy(true);
          setLampOn(true);
          setRoomScene("room-rainy-idle");
        } else {
          const nextLampOn = !lampOn;
          setLampOn(nextLampOn);
          setRoomScene(nextLampOn ? "room-rainy-idle" : "room-rainy-lamp-off");
        }
      } else {
        const nextRainy = !isRainy;
        setIsRainy(nextRainy);
        setLampOn(nextRainy);
        setRoomScene(nextRainy ? "room-rainy-idle" : "room-sunny-idle");
      }
      return;
    }

    // Preserve rainy evening mood & lamp state during treat/play/pat (NEVER teleport back to sunny day!)
    if (action === "treat") {
      setRoomScene("room-sunny-treat");
      scheduleActionSettle(isRainy, lampOn);
      return;
    }

    if (action === "pat") {
      setRoomScene(
        isRainy ? (lampOn ? "room-rainy-idle" : "room-rainy-lamp-off") : "room-sunny-pat"
      );
      scheduleActionSettle(isRainy, lampOn);
      return;
    }

    // play (yarn ball)
    setRoomScene("room-sunny-play");
    scheduleActionSettle(isRainy, lampOn);
  };

  // Persist key demo state to localStorage with safe try/catch & quota fallback
  useEffect(() => {
    if (isFirstPersistRunRef.current) {
      isFirstPersistRunRef.current = false;
      return;
    }
    if (skipNextPersistRef.current) {
      skipNextPersistRef.current = false;
      return;
    }
    savePersistedDemoState({
      version: 1,
      locale,
      lastPresetId,
      hasCustomName,
      pet: {
        id: pet.id,
        name: pet.name,
        nameEn: pet.nameEn,
        nameZh: pet.nameZh,
        species: pet.species,
        palette: pet.palette,
        traits: pet.traits,
        photoDataUrl: pet.photoDataUrl,
        sourceLabel: pet.sourceLabel,
        sourceLabelZh: pet.sourceLabelZh,
        metrics: pet.metrics,
      },
      photoFrameStyle,
      allowCrossSpecies,
      selectedBuddyId,
      unlockedTiers: Array.from(unlockedTiers),
      ledger,
      extraFundingByBuddy,
      roomViewMode,
      isRainy,
      lampOn,
      roomScene,
    });
  }, [
    locale,
    lastPresetId,
    hasCustomName,
    pet,
    photoFrameStyle,
    allowCrossSpecies,
    selectedBuddyId,
    unlockedTiers,
    ledger,
    extraFundingByBuddy,
    roomViewMode,
    isRainy,
    lampOn,
    roomScene,
  ]);

  const handleResetDemo = () => {
    clearPersistedDemoState();
    skipNextPersistRef.current = true;
    revokeActiveObjectUrl();
    clearActionSettleTimer();
    petAudio.stopAll();

    const base = PET_PRESETS[0];
    setLastPresetId(base.id);
    setHasCustomName(false);
    setPet({
      ...base,
      mediaType: "image",
      videoObjectUrl: null,
      name: locale === "zh" ? base.nameZh ?? base.name : base.name,
      nameEn: base.name,
      nameZh: base.nameZh ?? base.name,
      tips: generatePhotoTips(base.metrics, locale),
    });
    setPhotoFrameStyle("rounded");
    setAllowCrossSpecies(false);
    setSelectedBuddyId("");
    setUnlockedTiers(new Set());
    setLedger([]);
    setExtraFundingByBuddy({});
    setUploadNotice(null);
    setAntiFraud({
      seenHashes: [base.metrics.dhashHex],
      duplicatesBlocked: 0,
      mintsInWindow: 1,
      maxMintsPerWindow: 6,
      lastAlert: null,
    });
    setRoomViewMode("keepsake");
    setIsRainy(false);
    setLampOn(false);
    setRoomScene("room-sunny-idle");
    setActiveInteraction("treat");
    setInteractionCount(0);
    setIsActionSettled(false);
    setPostcardSaved(false);
    setCertModalOpen(false);
    setCertPlayCeremony(false);
    setRoomCeremonyNonce(0);
  };

  const handleToggleLocale = () => {
    petAudio.stopAll();
    const next: Locale = locale === "en" ? "zh" : "en";
    setLocale(next);
    setPet((prev) => {
      // Strictly preserve any user-edited custom name across EN <-> ZH toggles (BUG-R7-02)
      if (hasCustomName && prev.name.trim().length > 0) {
        return {
          ...prev,
          tips: generatePhotoTips(prev.metrics, next),
        };
      }

      const matchedPreset = PET_PRESETS.find((p) => p.id === prev.id);
      let nextName = prev.name;
      if (matchedPreset && (prev.name === matchedPreset.name || prev.name === matchedPreset.nameZh)) {
        nextName = next === "zh" ? matchedPreset.nameZh ?? matchedPreset.name : matchedPreset.name;
      } else if (prev.id.startsWith("upload-")) {
        nextName = next === "zh" ? prev.nameZh || "我的毛孩" : prev.nameEn || "My Companion";
      } else if (next === "zh" && /^[A-Za-z0-9 _-]+$/.test(prev.name.trim())) {
        nextName = prev.nameZh && /[\u4e00-\u9fff]/.test(prev.nameZh) ? prev.nameZh : "我的毛孩";
      } else if (next === "en" && /[\u4e00-\u9fff]/.test(prev.name)) {
        nextName = prev.nameEn || "My Companion";
      }
      return {
        ...prev,
        name: nextName,
        tips: generatePhotoTips(prev.metrics, next),
      };
    });
  };

  return (
    <div className="app-shell">
      <header className="site-header">
        <div className="header-inner">
          <a
            href="#studio"
            className="brand-wordmark"
            onClick={(e) => {
              e.preventDefault();
              handleSelectTab("studio");
            }}
          >
            {locale === "zh" ? "爪迹藏卡" : "PawCard"}
          </a>

          <div
            className="workbench-tablist"
            role="tablist"
            aria-label={locale === "zh" ? "主工作台标签" : "Workbench tabs"}
            onKeyDown={handleTabKeyDown}
          >
            {WORKBENCH_TABS.map((tab) => {
              const selected = !isPartnerLanding && activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  ref={(el) => {
                    tabRefs.current[tab.id] = el;
                  }}
                  type="button"
                  role="tab"
                  id={`tab-${tab.id}`}
                  aria-selected={selected}
                  tabIndex={selected || (isPartnerLanding && tab.id === "studio") ? 0 : -1}
                  className="workbench-tab"
                  data-tab={tab.id}
                  onClick={() => handleSelectTab(tab.id)}
                >
                  {locale === "zh" ? tab.zh : tab.en}
                </button>
              );
            })}
          </div>

          <div className="header-actions">
            <button
              type="button"
              className="btn-ghost compact-btn reset-demo-btn"
              data-testid="reset-demo-btn"
              onClick={handleResetDemo}
              title={locale === "zh" ? "恢复初始演示状态" : "Restore default demo state"}
            >
              {locale === "zh" ? "重置演示" : "Reset demo"}
            </button>
            <button
              type="button"
              className="btn-secondary compact-btn lang-switch-btn"
              onClick={handleToggleLocale}
              aria-label={locale === "zh" ? "切换为英文版" : "Switch language to Chinese"}
            >
              {locale === "zh" ? "英文版" : "Chinese"}
            </button>
          </div>
        </div>
      </header>

      <main className="main-content">
        <div
          role={isPartnerLanding ? undefined : "tabpanel"}
          aria-labelledby={isPartnerLanding ? undefined : `tab-${activeTab}`}
          className="tab-panel"
          data-active-tab={isPartnerLanding ? "partner-demo" : activeTab}
        >
          <div className="tab-panel-inner">
            {isPartnerLanding ? (
              <PartnerLandingView
                buddy={partnerBuddy}
                locale={locale}
                onEnterStudio={() => handleSelectTab("studio")}
                onJumpToSupport={() => handleSelectTab("support")}
              />
            ) : (
              <>
                {activeTab === "studio" && (
                  <PawCardStudio
                    pet={pet}
                    locale={locale}
                    unlockedTiers={unlockedTiers}
                    topMatch={activeMatch ?? null}
                    uploadNotice={uploadNotice ? uploadNotice.text[locale] : null}
                    uploadNoticeTone={uploadNotice?.tone ?? "info"}
                    photoFrameStyle={photoFrameStyle}
                    onSelectPreset={handleSelectPreset}
                    onUploadPhoto={handleUploadPhoto}
                    onChangeName={handleChangeName}
                    onChangeSpecies={handleChangeSpecies}
                    onChangeTraits={handleChangeTraits}
                    onChangePhotoFrameStyle={setPhotoFrameStyle}
                    onRestorePresetPhoto={handleRestorePresetPhoto}
                    onExportPng={handleExportPng}
                    onJumpToLookalikes={() => handleSelectTab("lookalikes")}
                    onJumpToRoom={() => handleSelectTab("room")}
                    onJumpToSupport={() => handleSelectTab("support")}
                  />
                )}

                {activeTab === "lookalikes" && activeMatch && (
                  <LookalikeSection
                    matches={matches}
                    selectedBuddyId={activeMatch.buddy.id}
                    extraFundingByBuddy={extraFundingByBuddy}
                    allowCrossSpecies={allowCrossSpecies}
                    locale={locale}
                    onToggleCrossSpecies={handleToggleCrossSpecies}
                    onSelectBuddy={setSelectedBuddyId}
                    onJumpToSupport={() => handleSelectTab("support")}
                    onJumpToRoom={() => handleSelectTab("room")}
                  />
                )}

                {activeTab === "room" && activeMatch && (
                  <CozyLivingRoom
                    userPet={pet}
                    matchedBuddy={activeMatch.buddy}
                    unlockedTiers={unlockedTiers}
                    locale={locale}
                    viewMode={roomViewMode}
                    isRainy={isRainy}
                    lampOn={lampOn}
                    roomScene={roomScene}
                    soundEnabled={soundEnabled}
                    activeInteraction={activeInteraction}
                    interactionCount={interactionCount}
                    isActionSettled={isActionSettled}
                    postcardSaved={postcardSaved}
                    ceremonyNonce={roomCeremonyNonce}
                    onChangeViewMode={(nextMode) => {
                      setRoomViewMode(nextMode);
                      setPostcardSaved(false);
                    }}
                    onToggleSound={() => setSoundEnabled((prev) => !prev)}
                    onTriggerInteraction={handleRoomInteraction}
                    onPostcardSaved={() => setPostcardSaved(true)}
                    onOpenCertificate={() => handleOpenCertificate(false)}
                    onJumpToSupport={() => handleSelectTab("support")}
                  />
                )}

                {activeTab === "support" && activeMatch && (
                  <SupportSandbox
                    userPet={pet}
                    matchedBuddy={activeMatch.buddy}
                    photoFrameStyle={photoFrameStyle}
                    unlockedTiers={unlockedTiers}
                    ledger={ledger}
                    locale={locale}
                    onUnlockTier={handleUnlockTier}
                    onResetSandbox={handleResetSandbox}
                    onOpenCertificate={(ceremony) => handleOpenCertificate(ceremony)}
                    onJumpToStudio={() => handleSelectTab("studio")}
                    onJumpToRoom={() => handleSelectTab("room")}
                  />
                )}
              </>
            )}
          </div>
        </div>
      </main>

      {activeMatch && (
        <GuardianCertificateModal
          open={certModalOpen}
          userPet={pet}
          matchedBuddy={activeMatch.buddy}
          locale={locale}
          playCeremony={certPlayCeremony}
          onClose={() => setCertModalOpen(false)}
        />
      )}

      <footer className="site-footer">
        <div className="footer-inner">
          <p>
            {locale === "zh"
              ? "爪迹藏卡 · 浏览器本地生成 · 照片仅保留在你的设备中"
              : "PawCard · Crafted locally in your browser · Photos stay on your device"}
          </p>
          <p className="footer-links">
            <a
              href="#/partner-demo"
              data-testid="footer-partner-link"
              onClick={(e) => {
                e.preventDefault();
                handleOpenPartnerLanding();
              }}
            >
              {locale === "zh" ? "合作救助站" : "Shelter Partners"}
            </a>
            <span aria-hidden="true">·</span>
            <a href="mailto:hi@breakneo.cv">
              {locale === "zh" ? "联系我们" : "hi@breakneo.cv"}
            </a>
          </p>
        </div>
      </footer>
    </div>
  );
}
