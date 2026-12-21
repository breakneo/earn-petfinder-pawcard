import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CozyLivingRoom } from "./components/CozyLivingRoom";
import { LookalikeSection } from "./components/LookalikeSection";
import { PawCardStudio } from "./components/PawCardStudio";
import { SupportSandbox } from "./components/SupportSandbox";
import { ILLUSTRATIVE_SHELTER_BUDDIES, PET_PRESETS, SUPPORT_TIERS } from "./data/companions";
import { exportPawCardPng } from "./lib/cardExport";
import { matchShelterBuddies } from "./lib/matcher";
import { petAudio } from "./lib/petAudio";
import { analyzeLocalPetPhoto, analyzeLocalPetVideo, generatePhotoTips } from "./lib/photoAnalyzer";
import type {
  AntiFraudState,
  BilingualText,
  Locale,
  PersonalityTraits,
  PetProfile,
  PhotoFrameStyle,
  RoomInteractionKey,
  RoomSceneKey,
  SandboxLedgerEntry,
  Species,
  TierId,
  WorkbenchTabId,
} from "./types";

const WORKBENCH_TABS: Array<{ id: WorkbenchTabId; en: string; zh: string }> = [
  { id: "studio", en: "Studio", zh: "制卡工坊" },
  { id: "lookalikes", en: "Lookalikes", zh: "寻亲匹配" },
  { id: "room", en: "Living Room", zh: "迷你云客厅" },
  { id: "support", en: "Support", zh: "守护支持" },
];

function parseTabFromHash(hash: string): WorkbenchTabId {
  const clean = hash.replace(/^#/, "").trim().toLowerCase();
  if (clean === "lookalikes" || clean === "lookalike") return "lookalikes";
  if (clean === "room") return "room";
  if (clean === "support") return "support";
  return "studio";
}

function detectInitialLocale(): Locale {
  if (typeof navigator !== "undefined" && /^zh\b/i.test(navigator.language || "")) {
    return "zh";
  }
  return "en";
}

export default function App() {
  const [locale, setLocale] = useState<Locale>(() => detectInitialLocale());
  const [activeTab, setActiveTab] = useState<WorkbenchTabId>(() =>
    typeof window !== "undefined" ? parseTabFromHash(window.location.hash) : "studio"
  );
  const tabRefs = useRef<Record<WorkbenchTabId, HTMLButtonElement | null>>({
    studio: null,
    lookalikes: null,
    room: null,
    support: null,
  });

  const [lastPresetId, setLastPresetId] = useState<string>(PET_PRESETS[0].id);
  const [pet, setPet] = useState<PetProfile>(() => {
    const initialLocale = detectInitialLocale();
    const base = PET_PRESETS[0];
    return {
      ...base,
      name: initialLocale === "zh" ? base.nameZh ?? base.name : base.name,
      tips: generatePhotoTips(base.metrics, initialLocale),
    };
  });
  const [photoFrameStyle, setPhotoFrameStyle] = useState<PhotoFrameStyle>("rounded");
  const [selectedBuddyId, setSelectedBuddyId] = useState<string>("");
  const [unlockedTiers, setUnlockedTiers] = useState<Set<TierId>>(() => new Set());
  const [ledger, setLedger] = useState<SandboxLedgerEntry[]>([]);
  const [extraFundingByBuddy, setExtraFundingByBuddy] = useState<Record<string, number>>({});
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

  // Track local Object URL for uploaded videos/GIFs so we always revoke on swap or unmount
  const activeObjectUrlRef = useRef<string | null>(null);
  const revokeActiveObjectUrl = useCallback(() => {
    if (activeObjectUrlRef.current) {
      URL.revokeObjectURL(activeObjectUrlRef.current);
      activeObjectUrlRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      revokeActiveObjectUrl();
    };
  }, [revokeActiveObjectUrl]);

  // Lifted Living Room state so switching tabs preserves weather, lamp, sound, scene, and dialogue state
  const [isRainy, setIsRainy] = useState(false);
  const [lampOn, setLampOn] = useState(false);
  const [roomScene, setRoomScene] = useState<RoomSceneKey>("room-sunny-idle");
  const [soundEnabled, setSoundEnabled] = useState(false); // Strictly muted by default
  const [activeInteraction, setActiveInteraction] = useState<RoomInteractionKey>("treat");
  const [interactionCount, setInteractionCount] = useState(0);
  const [postcardSaved, setPostcardSaved] = useState(false);

  // URL hash & browser Back/Forward synchronization
  useEffect(() => {
    const syncFromUrl = () => {
      const next = parseTabFromHash(window.location.hash);
      setActiveTab((prev) => {
        if (prev === "room" && next !== "room") {
          petAudio.stopAll();
        }
        return next;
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

  // Synchronize HTML lang and per-tab document title for strict bilingual isolation & accessibility
  useEffect(() => {
    document.documentElement.lang = locale === "zh" ? "zh-CN" : "en";
    const currentTabMeta = WORKBENCH_TABS.find((t) => t.id === activeTab) ?? WORKBENCH_TABS[0];
    document.title =
      locale === "zh"
        ? `${currentTabMeta.zh} · 爪迹藏卡`
        : `${currentTabMeta.en} · PawCard`;
  }, [locale, activeTab]);

  const matches = useMemo(
    () => matchShelterBuddies(pet, ILLUSTRATIVE_SHELTER_BUDDIES),
    [pet]
  );

  const activeMatch = useMemo(() => {
    return matches.find((m) => m.buddy.id === selectedBuddyId) ?? matches[0];
  }, [matches, selectedBuddyId]);

  const handleSelectPreset = (preset: PetProfile) => {
    revokeActiveObjectUrl();
    setUploadNotice(null);
    setSelectedBuddyId("");
    setLastPresetId(preset.id);
    setPet({
      ...preset,
      mediaType: "image",
      videoObjectUrl: null,
      name: locale === "zh" ? preset.nameZh ?? preset.name : preset.name,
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
      const rawName = file.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").trim();
      const friendlyName =
        rawName.length >= 2 && rawName.length <= 16
          ? rawName
          : pet.name || (locale === "zh" ? "小伙伴" : "Buddy");

      if (isVideoFile) {
        const analyzed = await analyzeLocalPetVideo(file, antiFraud.seenHashes, locale);
        const nextUrl = URL.createObjectURL(file);
        revokeActiveObjectUrl();
        activeObjectUrlRef.current = nextUrl;

        setPet((prev) => ({
          ...prev,
          id: `upload-${Date.now()}`,
          name: friendlyName,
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

      setPet((prev) => ({
        ...prev,
        id: `upload-${Date.now()}`,
        name: friendlyName,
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
    setPet((prev) => ({ ...prev, name }));
  };

  const handleChangeSpecies = (species: Species) => {
    setSelectedBuddyId("");
    setPet((prev) => ({ ...prev, species }));
  };

  const handleChangeTraits = (traits: PersonalityTraits) => {
    setPet((prev) => ({ ...prev, traits }));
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

    const nextUnlocked = new Set(unlockedTiers);
    nextUnlocked.add(tierId);
    setUnlockedTiers(nextUnlocked);

    const railFee = Number((tier.priceUsd * 0.024 + 0.18).toFixed(2));
    const infra = 0.001;
    const net = Number(Math.max(0, tier.priceUsd - railFee - infra).toFixed(2));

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
  };

  const handleRoomInteraction = (
    action: RoomInteractionKey,
    source: "hotspot" | "toolbar" = "toolbar"
  ) => {
    setPostcardSaved(false);
    setActiveInteraction(action);
    setInteractionCount((c) => c + 1);

    if (action === "rainy") {
      if (source === "hotspot") {
        // Clicking the floor lamp hotspot: Sunny -> Rainy Lamp ON -> Rainy Lamp OFF -> Rainy Lamp ON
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
        // Toolbar weather toggle cleanly switches Sunny afternoon <-> Rainy evening (lamp on)
        const nextRainy = !isRainy;
        setIsRainy(nextRainy);
        setLampOn(nextRainy);
        setRoomScene(nextRainy ? "room-rainy-idle" : "room-sunny-idle");
      }
      return;
    }

    if (action === "treat") {
      setIsRainy(false);
      setLampOn(false);
      setRoomScene("room-sunny-treat");
      return;
    }

    if (action === "pat") {
      setRoomScene(isRainy ? (lampOn ? "room-rainy-idle" : "room-rainy-lamp-off") : "room-sunny-idle");
      return;
    }

    // play
    setIsRainy(false);
    setLampOn(false);
    setRoomScene("room-sunny-play");
  };

  const handleToggleLocale = () => {
    petAudio.stopAll();
    const next: Locale = locale === "en" ? "zh" : "en";
    setLocale(next);
    setPet((prev) => {
      const matchedPreset = PET_PRESETS.find((p) => p.id === prev.id);
      let nextName = prev.name;
      if (matchedPreset && (prev.name === matchedPreset.name || prev.name === matchedPreset.nameZh)) {
        nextName = next === "zh" ? matchedPreset.nameZh ?? matchedPreset.name : matchedPreset.name;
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
              const selected = activeTab === tab.id;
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
                  tabIndex={selected ? 0 : -1}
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
          role="tabpanel"
          aria-labelledby={`tab-${activeTab}`}
          className="tab-panel"
          data-active-tab={activeTab}
        >
          <div className="tab-panel-inner">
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
              />
            )}

            {activeTab === "lookalikes" && activeMatch && (
              <LookalikeSection
                matches={matches}
                selectedBuddyId={activeMatch.buddy.id}
                extraFundingByBuddy={extraFundingByBuddy}
                locale={locale}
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
                isRainy={isRainy}
                lampOn={lampOn}
                roomScene={roomScene}
                soundEnabled={soundEnabled}
                activeInteraction={activeInteraction}
                interactionCount={interactionCount}
                postcardSaved={postcardSaved}
                onToggleSound={() => setSoundEnabled((prev) => !prev)}
                onTriggerInteraction={handleRoomInteraction}
                onPostcardSaved={() => setPostcardSaved(true)}
              />
            )}

            {activeTab === "support" && activeMatch && (
              <SupportSandbox
                matchedBuddy={activeMatch.buddy}
                unlockedTiers={unlockedTiers}
                ledger={ledger}
                locale={locale}
                onUnlockTier={handleUnlockTier}
                onResetSandbox={handleResetSandbox}
              />
            )}
          </div>
        </div>
      </main>

      <footer className="site-footer">
        <div className="footer-inner">
          <p>
            {locale === "zh"
              ? "爪迹藏卡 · 浏览器本地生成 · 照片仅保留在你的设备中"
              : "PawCard · Crafted locally in your browser · Photos stay on your device"}
          </p>
          <p>
            <a href="mailto:hi@breakneo.cv">
              {locale === "zh" ? "联系我们" : "hi@breakneo.cv"}
            </a>
          </p>
        </div>
      </footer>
    </div>
  );
}
