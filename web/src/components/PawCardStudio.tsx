import { useRef, useState } from "react";
import { PET_PRESETS } from "../data/companions";
import type {
  Locale,
  MatchedShelterBuddy,
  PersonalityTraits,
  PetProfile,
  PhotoFrameStyle,
  Species,
  TierId,
} from "../types";
import { LivePetCard } from "./LivePetCard";

interface PawCardStudioProps {
  pet: PetProfile;
  locale: Locale;
  unlockedTiers: Set<TierId>;
  topMatch: MatchedShelterBuddy | null;
  uploadNotice: string | null;
  uploadNoticeTone?: "info" | "error";
  photoFrameStyle: PhotoFrameStyle;
  onSelectPreset: (preset: PetProfile) => void;
  onUploadPhoto: (file: File) => void;
  onChangeName: (name: string) => void;
  onChangeSpecies: (species: Species) => void;
  onChangeTraits: (traits: PersonalityTraits) => void;
  onChangePhotoFrameStyle: (style: PhotoFrameStyle) => void;
  onRestoreIllustration: () => void;
  onExportPng: () => void;
}

export function PawCardStudio({
  pet,
  locale,
  unlockedTiers,
  topMatch,
  uploadNotice,
  uploadNoticeTone = "info",
  photoFrameStyle,
  onSelectPreset,
  onUploadPhoto,
  onChangeName,
  onChangeSpecies,
  onChangeTraits,
  onChangePhotoFrameStyle,
  onRestoreIllustration,
  onExportPng,
}: PawCardStudioProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const handleFileList = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    onUploadPhoto(files[0]);
  };

  return (
    <section id="studio" className="studio-section" aria-labelledby="studio-heading">
      <div className="studio-intro">
        <h1 id="studio-heading" className="hero-title">
          {locale === "zh"
            ? "把你家毛孩做成活体藏卡，点亮它的同款流浪小伙伴"
            : "Turn your pet into a living keepsake card for a shelter lookalike"}
        </h1>
        <p className="hero-subtitle">
          {locale === "zh"
            ? "照片全程留在你的浏览器里，零上传。调一调性格滑块，认识等待已久的同款小伙伴，一起住进迷你云客厅。"
            : "Drop any pet photo or try a studio preset below. Everything stays privately on your device while helping overlooked shelter companions shine."}
        </p>
      </div>

      <div className="studio-grid">
        {/* Left: Live Collectible Card + Single Primary CTA */}
        <div className="studio-card-col">
          <LivePetCard
            pet={pet}
            locale={locale}
            unlockedTiers={unlockedTiers}
            photoFrameStyle={photoFrameStyle}
            matchedBuddyName={
              topMatch ? (locale === "zh" ? topMatch.buddy.nameZh : topMatch.buddy.name) : undefined
            }
          />
          {pet.photoDataUrl && (
            <div className="photo-frame-bar" role="group" aria-label={locale === "zh" ? "照片相框样式" : "Photo frame options"}>
              <div
                className="segmented-control compact frame-toggle"
                role="radiogroup"
                aria-label={locale === "zh" ? "切换相框形状" : "Photo frame shape"}
              >
                <button
                  type="button"
                  role="radio"
                  aria-checked={photoFrameStyle === "rounded"}
                  className={`segment-item ${photoFrameStyle === "rounded" ? "is-active" : ""}`}
                  onClick={() => onChangePhotoFrameStyle("rounded")}
                >
                  {locale === "zh" ? "圆角相框" : "Rounded frame"}
                </button>
                <button
                  type="button"
                  role="radio"
                  aria-checked={photoFrameStyle === "circle"}
                  className={`segment-item ${photoFrameStyle === "circle" ? "is-active" : ""}`}
                  onClick={() => onChangePhotoFrameStyle("circle")}
                >
                  {locale === "zh" ? "圆形相框" : "Circle portrait"}
                </button>
              </div>
              <button
                type="button"
                className="btn-secondary compact-btn"
                onClick={onRestoreIllustration}
              >
                {locale === "zh" ? "恢复默认立绘" : "Restore illustration"}
              </button>
            </div>
          )}
          <div className="card-action-bar">
            <button type="button" className="btn-primary" onClick={onExportPng}>
              {locale === "zh" ? "导出高清 PNG 纪念卡" : "Save PNG keepsake card"}
            </button>
          </div>
        </div>

        {/* Right: Studio Controls */}
        <div className="studio-controls-col">
          {/* Quick Presets Segmented Control */}
          <div className="control-block">
            <label className="control-label">
              {locale === "zh" ? "1 秒免上传试玩角色" : "Try a studio companion (zero upload)"}
            </label>
            <div
              className="segmented-control"
              role="radiogroup"
              aria-label={locale === "zh" ? "工坊预设角色" : "Studio presets"}
            >
              {PET_PRESETS.map((preset) => {
                const active = pet.id === preset.id && !pet.photoDataUrl;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    className={`segment-item ${active ? "is-active" : ""}`}
                    onClick={() => onSelectPreset(preset)}
                  >
                    <span
                      className="segment-swatch"
                      style={{ backgroundColor: preset.palette.primary }}
                      aria-hidden="true"
                    />
                    {locale === "zh" ? preset.nameZh ?? preset.name : preset.name}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Local Photo Dropzone */}
          <div className="control-block">
            <label htmlFor="pet-photo-upload" className="control-label">
              {locale === "zh"
                ? "或上传你家猫狗照片（永不离开浏览器）"
                : "Or drop your own pet photo (never leaves your browser)"}
            </label>
            <div
              className={`dropzone ${isDragging ? "is-dragging" : ""}`}
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragging(false);
                handleFileList(e.dataTransfer.files);
              }}
              onClick={() => fileInputRef.current?.click()}
            >
              <input
                ref={fileInputRef}
                id="pet-photo-upload"
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="sr-only"
                onChange={(e) => {
                  handleFileList(e.target.files);
                  e.currentTarget.value = "";
                }}
              />
              <span className="dropzone-title">
                {locale === "zh"
                  ? "点击选择照片，或直接拖拽到这里"
                  : "Choose a photo or drag and drop here"}
              </span>
              <span className="dropzone-hint">
                {locale === "zh"
                  ? "支持 PNG / JPG / WebP · 浏览器本地取色与构图分析"
                  : "PNG, JPG, or WebP · Instant local coat palette & framing check"}
              </span>
            </div>
            {uploadNotice && (
              <p
                className={`upload-notice ${uploadNoticeTone === "error" ? "is-error" : ""}`}
                role={uploadNoticeTone === "error" ? "alert" : "status"}
              >
                {uploadNotice}
              </p>
            )}
          </div>

          {/* Name & Species */}
          <div className="control-row-split">
            <div className="control-block">
              <label htmlFor="pet-name-input" className="control-label">
                {locale === "zh" ? "毛孩昵称" : "Pet name"}
              </label>
              <input
                id="pet-name-input"
                type="text"
                maxLength={22}
                value={pet.name}
                onChange={(e) => onChangeName(e.target.value)}
                className="text-input"
                placeholder={locale === "zh" ? "例如：麻薯" : "e.g. Mochi"}
              />
            </div>

            <div className="control-block">
              <span className="control-label">{locale === "zh" ? "物种" : "Companion"}</span>
              <div
                className="segmented-control compact"
                role="radiogroup"
                aria-label={locale === "zh" ? "选择物种" : "Species"}
              >
                {(["cat", "dog"] as Species[]).map((sp) => (
                  <button
                    key={sp}
                    type="button"
                    role="radio"
                    aria-checked={pet.species === sp}
                    className={`segment-item ${pet.species === sp ? "is-active" : ""}`}
                    onClick={() => onChangeSpecies(sp)}
                  >
                    {sp === "cat" ? (locale === "zh" ? "猫咪" : "Cat") : locale === "zh" ? "狗狗" : "Dog"}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* 3 Personality Sliders */}
          <div className="control-block">
            <span className="control-label">
              {locale === "zh" ? "性格雷达（实时驱动藏卡表情与云客厅互动）" : "Personality radar (drives live card & room habits)"}
            </span>
            <div className="sliders-stack">
              {(
                [
                  { key: "goofy", en: "Goofy & playful", zh: "调皮爱玩" },
                  { key: "shy", en: "Shy & observant", zh: "害羞慢热" },
                  { key: "cuddly", en: "Cuddly & velcro", zh: "粘人贴贴" },
                ] as const
              ).map((item) => (
                <div key={item.key} className="slider-row">
                  <div className="slider-head">
                    <label htmlFor={`slider-${item.key}`}>
                      {locale === "zh" ? item.zh : item.en}
                    </label>
                    <span className="tabular-num">{pet.traits[item.key]}%</span>
                  </div>
                  <input
                    id={`slider-${item.key}`}
                    type="range"
                    min={0}
                    max={100}
                    value={pet.traits[item.key]}
                    onChange={(e) =>
                      onChangeTraits({
                        ...pet.traits,
                        [item.key]: Number(e.target.value),
                      })
                    }
                    className="trait-slider"
                  />
                </div>
              ))}
            </div>
          </div>

          {/* Natural-Language Photo Tips */}
          <div className="tips-panel">
            <h3 className="tips-heading">
              {locale === "zh" ? "出片小贴士" : "Photo tips for your next snapshot"}
            </h3>
            <ul className="tips-list">
              {pet.tips.map((tip, idx) => (
                <li key={idx}>{tip}</li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </section>
  );
}
