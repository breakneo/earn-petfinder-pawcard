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
  onRestorePresetPhoto: () => void;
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
  onRestorePresetPhoto,
  onExportPng,
}: PawCardStudioProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const handleFileList = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    onUploadPhoto(files[0]);
  };

  return (
    <section id="studio" className="studio-pane" aria-labelledby="studio-heading">
      <div className="pane-header">
        <div>
          <h1 id="studio-heading" className="pane-title">
            {locale === "zh"
              ? "把你家毛孩做成活体藏卡"
              : "Craft a living pet keepsake card"}
          </h1>
          <p className="pane-subtitle">
            {locale === "zh"
              ? "照片仅留在浏览器本地处理，零上传。调一调性格滑块，即刻更新你的写实藏卡与寻亲缘分。"
              : "Drop any local pet photo or pick a studio companion. Everything stays privately on your device."}
          </p>
        </div>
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
          {(pet.photoDataUrl || pet.videoObjectUrl) && (
            <div
              className="photo-frame-bar"
              role="group"
              aria-label={locale === "zh" ? "照片与短片相框样式" : "Media frame options"}
            >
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
                onClick={onRestorePresetPhoto}
              >
                {locale === "zh" ? "恢复默认照片" : "Restore preset photo"}
              </button>
            </div>
          )}
          <div className="card-action-bar">
            <button type="button" className="btn-primary" onClick={onExportPng}>
              {locale === "zh" ? "保存高清纪念卡" : "Save PNG keepsake card"}
            </button>
          </div>
        </div>

        {/* Right: Studio Controls */}
        <div className="studio-controls-col">
          {/* Quick Presets Segmented Control (4-across on desktop) */}
          <div className="control-block">
            <span className="control-label">
              {locale === "zh" ? "1 秒免上传试玩角色" : "Try a studio companion (zero upload)"}
            </span>
            <div
              className="segmented-control presets-grid"
              role="radiogroup"
              aria-label={locale === "zh" ? "工坊预设角色" : "Studio presets"}
            >
              {PET_PRESETS.map((preset) => {
                const active = pet.id === preset.id && !pet.photoDataUrl && !pet.videoObjectUrl;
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
                ? "或上传你家猫狗照片 / 3–5 秒实拍短片（永不离开浏览器）"
                : "Or drop a pet photo or 3–5s live clip (never leaves your browser)"}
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
                accept="image/*,video/mp4,video/webm,image/gif"
                className="sr-only"
                onChange={(e) => {
                  handleFileList(e.target.files);
                  e.currentTarget.value = "";
                }}
              />
              <span className="dropzone-title">
                {locale === "zh"
                  ? "点击选择照片或 3–5 秒短片，或直接拖拽到这里"
                  : "Choose a photo or 3–5s clip, or drag and drop here"}
              </span>
              <span className="dropzone-hint">
                {locale === "zh"
                  ? "支持常见图片、动图及 15 兆以内实拍短片 · 本地生成活体藏卡"
                  : "PNG, JPG, WebP, GIF, MP4, or WebM (max 15 MB) · Instant local living card"}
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
                className="segmented-control compact species-toggle"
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

          {/* 3 Personality Sliders (compact 3-col grid on desktop) */}
          <div className="control-block">
            <span className="control-label">
              {locale === "zh"
                ? "性格雷达（实时驱动藏卡特质与同款寻亲匹配）"
                : "Personality radar (drives live card & lookalike match)"}
            </span>
            <div className="sliders-grid">
              {(
                [
                  { key: "goofy", en: "Goofy & playful", zh: "调皮活力" },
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
            <h2 className="tips-heading">
              {locale === "zh" ? "出片小贴士" : "Photo tips for your next snapshot"}
            </h2>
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
