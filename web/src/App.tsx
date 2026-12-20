import { useMemo, useState } from "react";
import { CozyLivingRoom } from "./components/CozyLivingRoom";
import { ImpactDialog } from "./components/ImpactDialog";
import { LookalikeSection } from "./components/LookalikeSection";
import { PawCardStudio } from "./components/PawCardStudio";
import { SupportSandbox } from "./components/SupportSandbox";
import { ILLUSTRATIVE_SHELTER_BUDDIES, PET_PRESETS, SUPPORT_TIERS } from "./data/companions";
import { exportPawCardPng } from "./lib/cardExport";
import { matchShelterBuddies } from "./lib/matcher";
import { analyzeLocalPetPhoto, generatePhotoTips } from "./lib/photoAnalyzer";
import type {
  AntiFraudState,
  BilingualText,
  Locale,
  PersonalityTraits,
  PetProfile,
  PhotoFrameStyle,
  SandboxLedgerEntry,
  Species,
  TierId,
} from "./types";

export default function App() {
  const [locale, setLocale] = useState<Locale>("en");
  const [pet, setPet] = useState<PetProfile>(PET_PRESETS[0]);
  const [photoFrameStyle, setPhotoFrameStyle] = useState<PhotoFrameStyle>("rounded");
  const [selectedBuddyId, setSelectedBuddyId] = useState<string>("");
  const [unlockedTiers, setUnlockedTiers] = useState<Set<TierId>>(() => new Set());
  const [ledger, setLedger] = useState<SandboxLedgerEntry[]>([]);
  const [extraFundingByBuddy, setExtraFundingByBuddy] = useState<Record<string, number>>({});
  const [impactOpen, setImpactOpen] = useState(false);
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

  const matches = useMemo(
    () => matchShelterBuddies(pet, ILLUSTRATIVE_SHELTER_BUDDIES),
    [pet]
  );

  const activeMatch = useMemo(() => {
    return matches.find((m) => m.buddy.id === selectedBuddyId) ?? matches[0];
  }, [matches, selectedBuddyId]);

  const handleSelectPreset = (preset: PetProfile) => {
    setUploadNotice(null);
    setSelectedBuddyId("");
    setPet({
      ...preset,
      name: locale === "zh" ? preset.nameZh ?? preset.name : preset.name,
      tips: generatePhotoTips(preset.metrics, locale),
    });
  };

  const handleUploadPhoto = async (file: File) => {
    const hasImageMime = file.type.startsWith("image/");
    const hasImageExt = /\.(png|jpe?g|webp|gif|bmp)$/i.test(file.name);
    if (!hasImageMime && !(file.type === "" && hasImageExt)) {
      setUploadNotice({
        tone: "error",
        text: {
          en: "Unsupported file type. Please choose a PNG, JPG, or WebP pet photo (your current keepsake was kept safe).",
          zh: "不支持的文件格式：请选择 PNG、JPG 或 WebP 宠物照片（当前藏卡未受影响）。",
        },
      });
      return;
    }

    if (antiFraud.mintsInWindow >= antiFraud.maxMintsPerWindow) {
      const msg: BilingualText = {
        en: "Local rate limit reached (6 photo mints per 10 min). You can still customize sliders or switch presets.",
        zh: "已触发本地 10 分钟防刷频控（最多 6 次新照片制卡），你仍可自由调节滑块与试玩预设。",
      };
      setUploadNotice({ tone: "error", text: msg });
      setAntiFraud((prev) => ({ ...prev, lastAlert: msg }));
      return;
    }

    try {
      const analyzed = await analyzeLocalPetPhoto(file, antiFraud.seenHashes, locale);
      if (analyzed.metrics.isDuplicate) {
        const dupMsg: BilingualText = {
          en: `Local duplicate guard flagged this photo (distance ${analyzed.metrics.duplicateDistance} <= 6) and prevented duplicate minting.`,
          zh: `本地指纹去重已拦截重复照片（海明距离 ${analyzed.metrics.duplicateDistance} <= 6），不计入重复刷卡。`,
        };
        setUploadNotice({ tone: "error", text: dupMsg });
        setAntiFraud((prev) => ({
          ...prev,
          duplicatesBlocked: prev.duplicatesBlocked + 1,
          lastAlert: dupMsg,
        }));
        return;
      }

      const rawName = file.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").trim();
      const friendlyName =
        rawName.length >= 2 && rawName.length <= 16
          ? rawName
          : pet.name || (locale === "zh" ? "小伙伴" : "Buddy");

      setPet((prev) => ({
        ...prev,
        id: `upload-${Date.now()}`,
        name: friendlyName,
        palette: analyzed.palette,
        photoDataUrl: analyzed.photoDataUrl,
        sourceLabel: "Local Photo · Zero Upload",
        sourceLabelZh: "本地照片 · 零上传",
        metrics: analyzed.metrics,
        tips: analyzed.tips,
      }));
      setSelectedBuddyId("");
      setUploadNotice({
        tone: "info",
        text: {
          en: "Photo processed locally in your browser (0 bytes uploaded). Coat palette, photo tips, and lookalike match updated.",
          zh: "照片已在浏览器本地解析完成（0 字节上传），毛色色板、出片贴士与同款小伙伴已实时更新。",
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
          en: "Could not decode that image file locally. Please try a standard PNG, JPG, or WebP photo.",
          zh: "无法读取或解码该图片文件，请换一张标准的 PNG / JPG / WebP 照片试试。",
        },
      });
    }
  };

  const handleRestoreIllustration = () => {
    setPet((prev) => ({
      ...prev,
      photoDataUrl: null,
      sourceLabel: "Studio Illustration · Custom Coat",
      sourceLabelZh: "工坊立绘 · 自定义毛色",
    }));
    setUploadNotice({
      tone: "info",
      text: {
        en: "Restored the living illustrated avatar while keeping your extracted coat palette and personality sliders.",
        zh: "已恢复动态手绘立绘，同时保留刚才提取的毛色色板与性格滑块设置。",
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

    // Blended local e-wallet / Stripe rail estimate (2.4% + $0.18) and $0.001 amortized CDN/DNS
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
      timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" }),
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

  const handleSimulateDuplicateCheck = () => {
    const alertMsg: BilingualText = {
      en: `Simulated duplicate caught: hash ${pet.metrics.dhashHex} (distance 0 <= 6) blocked before minting.`,
      zh: `模拟命中重复照片：指纹 ${pet.metrics.dhashHex}（海明距离 0 <= 6）已被本地去重拦截。`,
    };
    setAntiFraud((prev) => ({
      ...prev,
      duplicatesBlocked: prev.duplicatesBlocked + 1,
      lastAlert: alertMsg,
    }));
  };

  const handleToggleLocale = () => {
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
          <a href="#studio" className="brand-wordmark">
            {locale === "zh" ? (
              <>
                爪迹藏卡 <span className="brand-sub">PawCard</span>
              </>
            ) : (
              <>
                PawCard <span className="brand-sub">爪迹藏卡</span>
              </>
            )}
          </a>

          <nav
            className="header-nav"
            aria-label={locale === "zh" ? "主导航" : "Primary sections"}
          >
            <a href="#studio">{locale === "zh" ? "藏卡工坊" : "Studio"}</a>
            <a href="#lookalike">{locale === "zh" ? "同款缘分" : "Lookalike"}</a>
            <a href="#room">{locale === "zh" ? "云客厅" : "Cozy Room"}</a>
            <a href="#support">{locale === "zh" ? "守护沙盒" : "Support"}</a>
          </nav>

          <div className="header-actions">
            <button
              type="button"
              className="nav-text-btn"
              onClick={handleToggleLocale}
              aria-label={locale === "zh" ? "EN 切换为英文" : "中文 Switch to Chinese"}
            >
              {locale === "en" ? "中文" : "EN"}
            </button>
            <button
              type="button"
              className="btn-secondary compact-btn"
              onClick={() => setImpactOpen(true)}
            >
              {locale === "zh" ? "成本与透明面板" : "Impact & Cost"}
            </button>
          </div>
        </div>
      </header>

      <main className="main-content">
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
          onRestoreIllustration={handleRestoreIllustration}
          onExportPng={handleExportPng}
        />

        {activeMatch && (
          <LookalikeSection
            matches={matches}
            selectedBuddyId={activeMatch.buddy.id}
            extraFundingByBuddy={extraFundingByBuddy}
            locale={locale}
            onSelectBuddy={setSelectedBuddyId}
            onJumpToSupport={() => {
              document.getElementById("support")?.scrollIntoView({ behavior: "smooth" });
            }}
          />
        )}

        {activeMatch && (
          <CozyLivingRoom
            userPet={pet}
            matchedBuddy={activeMatch.buddy}
            unlockedTiers={unlockedTiers}
            locale={locale}
          />
        )}

        {activeMatch && (
          <SupportSandbox
            matchedBuddy={activeMatch.buddy}
            unlockedTiers={unlockedTiers}
            ledger={ledger}
            locale={locale}
            onUnlockTier={handleUnlockTier}
            onResetSandbox={handleResetSandbox}
          />
        )}
      </main>

      <footer className="site-footer">
        <div className="footer-inner">
          <p>
            {locale === "zh"
              ? "爪迹藏卡 · 纯浏览器零后端体验 · 照片永不上传服务器 · 仅限原创演示档案"
              : "PawCard · Zero-backend browser keepsake studio · Photos never leave your device · Original demo shelter profiles only"}
          </p>
          <p>
            <button
              type="button"
              className="footer-link-btn"
              onClick={() => setImpactOpen(true)}
            >
              {locale === "zh" ? "查看成本与防刷说明" : "Impact, Cost & Privacy"}
            </button>
            {" · "}
            <a href="mailto:hi@breakneo.cv">hi@breakneo.cv</a>
          </p>
        </div>
      </footer>

      <ImpactDialog
        open={impactOpen}
        locale={locale}
        pet={pet}
        antiFraud={antiFraud}
        onClose={() => setImpactOpen(false)}
        onSimulateDuplicateCheck={handleSimulateDuplicateCheck}
      />
    </div>
  );
}
