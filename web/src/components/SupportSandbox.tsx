import { useEffect, useRef, useState } from "react";
import { SUPPORT_TIERS } from "../data/companions";
import {
  PET_MEDIA_SLOTS,
  ROOM_PROP_SLOTS,
  resolveSyntheticFilmSample,
} from "../data/mediaSlots";
import { resolveTierEntitlements } from "../lib/guardianCertificate";
import type {
  Locale,
  PetProfile,
  PhotoFrameStyle,
  SandboxLedgerEntry,
  ShelterBuddy,
  TierId,
} from "../types";
import { usePrefersReducedMotion } from "./LivePetCard";
import { WaxSealEmblem } from "./WaxSealEmblem";

interface SupportSandboxProps {
  userPet: PetProfile;
  matchedBuddy: ShelterBuddy;
  photoFrameStyle: PhotoFrameStyle;
  unlockedTiers: Set<TierId>;
  ledger: SandboxLedgerEntry[];
  locale: Locale;
  onUnlockTier: (tierId: TierId) => void;
  onResetSandbox: () => void;
  onOpenCertificate: (withCeremony: boolean) => void;
  onJumpToStudio: () => void;
  onJumpToRoom: () => void;
}

function formatAmount(amount: number, locale: Locale, decimals = 2): string {
  const fixed = amount.toFixed(decimals);
  return locale === "zh" ? `${fixed}\u00A0美元` : `$${fixed}`;
}

export function computeTierFeeSplit(grossUsd: number, craftCostUsd = 0) {
  const railFeeUsd = Number((grossUsd * 0.024 + 0.18).toFixed(2));
  const craftUsd = Number(craftCostUsd.toFixed(2));
  const netToShelterUsd = Number(Math.max(0, grossUsd - railFeeUsd - craftUsd).toFixed(2));
  const netPct = Math.round((netToShelterUsd / grossUsd) * 1000) / 10;
  return { grossUsd, railFeeUsd, craftUsd, netToShelterUsd, netPct };
}

export function SupportSandbox({
  userPet,
  matchedBuddy,
  photoFrameStyle,
  unlockedTiers,
  ledger,
  locale,
  onUnlockTier,
  onResetSandbox,
  onOpenCertificate,
  onJumpToStudio,
  onJumpToRoom,
}: SupportSandboxProps) {
  const prefersReduced = usePrefersReducedMotion();
  const previewRef = useRef<HTMLDivElement | null>(null);
  const sampleVideoRef = useRef<HTMLVideoElement | null>(null);
  const [miniRoomMode, setMiniRoomMode] = useState<"keepsake" | "sample-film">("keepsake");
  const [sampleVideoFailed, setSampleVideoFailed] = useState(false);
  const [samplePosterFailed, setSamplePosterFailed] = useState(false);
  const [sampleRetryCount, setSampleRetryCount] = useState(0);

  const {
    hasSeasonalFrame: hasSeasonal,
    hasGuardianKeepsake,
    hasFilmPack,
  } = resolveTierEntitlements(unlockedTiers);

  const prevHasFilmRef = useRef(hasFilmPack);

  const totalGross = ledger.reduce((acc, row) => acc + row.grossUsd, 0);
  const totalDeducted = ledger.reduce((acc, row) => acc + row.railFeeUsd + row.craftCostUsd, 0);
  const totalNet = ledger.reduce((acc, row) => acc + row.netToShelterUsd, 0);
  const netRatioPct = totalGross > 0 ? ((totalNet / totalGross) * 100).toFixed(1) : "89.7";

  useEffect(() => {
    if (hasFilmPack && !prevHasFilmRef.current) {
      setMiniRoomMode("sample-film");
    } else if (!hasFilmPack && prevHasFilmRef.current) {
      setMiniRoomMode("keepsake");
    }
    prevHasFilmRef.current = hasFilmPack;
  }, [hasFilmPack]);

  const handleReplaySample = () => {
    const el = sampleVideoRef.current;
    if (!el) return;
    el.currentTime = 0;
    void el.play().catch(() => {});
  };

  const handleRetrySample = () => {
    setSampleVideoFailed(false);
    setSamplePosterFailed(false);
    setSampleRetryCount((c) => c + 1);
  };

  const displayUserName = userPet.name || (locale === "zh" ? "我的毛孩" : "My Companion");
  const displayBuddyName = locale === "zh" ? matchedBuddy.nameZh : matchedBuddy.name;

  const userThumb = userPet.photoDataUrl ?? PET_MEDIA_SLOTS[userPet.id]?.portraitUrl ?? null;
  const buddyThumb = PET_MEDIA_SLOTS[matchedBuddy.id]?.portraitUrl ?? null;
  const isStaticSample = prefersReduced || sampleVideoFailed;
  const hasDogProfile = userPet.species === "dog" || matchedBuddy.species === "dog";
  const resolvedSample = resolveSyntheticFilmSample(hasDogProfile ? "dog" : "cat");
  const activeSample = resolvedSample.slot;
  const isDogSamplePlaying = resolvedSample.actualSpecies === "dog";

  useEffect(() => {
    setSampleVideoFailed(false);
    setSamplePosterFailed(false);
  }, [activeSample.id]);

  return (
    <section id="support" className="workbench-pane support-pane" aria-labelledby="support-heading">
      <div className="pane-header">
        <div>
          <h1 id="support-heading" className="pane-title">
            {locale === "zh"
              ? "守护支持：鎏金典藏礼与按需合拍定制，近九成净额直达救助站"
              : "Gilded keepsakes & on-demand dual-pet film, with ~90% net to shelters"}
          </h1>
          <p className="pane-subtitle">
            {locale === "zh"
              ? "体验预览无真实扣费。免费端全在本地零开销；3\u00A0美元颁发高清鎏金守护证书与立体火漆铭牌，5\u00A0美元再加按需定制 4\u00A0秒真宠合拍短片与星火暖灯光晕。"
              : "Preview mode (no real charge). Local keepsakes cost $0 to run; $3 awards a downloadable Gilded Guardian Certificate & embossed wax seal, while $5 adds a custom 4s dual-pet film."}
          </p>
        </div>

        {ledger.length > 0 && (
          <button type="button" className="btn-secondary compact-btn" onClick={onResetSandbox}>
            {locale === "zh" ? "重置预览装扮" : "Reset preview"}
          </button>
        )}
      </div>

      {/* Top Row: $2 / $3 / $5 Digital Keepsake Tier Cards */}
      <div className="tier-grid">
        {SUPPORT_TIERS.map((tier) => {
          const isUnlocked = unlockedTiers.has(tier.id);
          const isIncludedByFive = tier.id === "guardian_seal" && !isUnlocked && hasFilmPack;
          const split = computeTierFeeSplit(tier.priceUsd, tier.craftCostUsd ?? 0);
          return (
            <div
              key={tier.id}
              className={`tier-column ${isUnlocked || isIncludedByFive ? "is-unlocked" : ""} ${
                tier.id === "guardian_seal" ? "is-featured-keepsake" : ""
              }`}
            >
              <div className="tier-top">
                <span className="tier-price tabular-num">
                  {locale === "zh" ? `${tier.priceUsd} 美元` : `$${tier.priceUsd}`}
                </span>
                <span className="tier-net-pill tabular-num">
                  {locale === "zh"
                    ? `净到账 ${split.netToShelterUsd.toFixed(2)} 美元 (${split.netPct.toFixed(1)}%)`
                    : `$${split.netToShelterUsd.toFixed(2)} to shelter (${split.netPct.toFixed(1)}%)`}
                </span>
              </div>
              <h2 className="tier-title">{locale === "zh" ? tier.titleZh : tier.titleEn}</h2>
              <p className="tier-perk">{locale === "zh" ? tier.perkZh : tier.perkEn}</p>
              <button
                type="button"
                className={isUnlocked || isIncludedByFive ? "btn-unlocked" : "btn-primary"}
                disabled={isUnlocked}
                data-tier-btn={tier.id}
                onClick={() => onUnlockTier(tier.id)}
              >
                {isUnlocked ? (
                  locale === "zh" ? (
                    "✓ 已解锁并实时生效"
                  ) : (
                    "✓ Unlocked & active below"
                  )
                ) : isIncludedByFive ? (
                  locale === "zh" ? (
                    "✓ 5 美元包已含权益 · 也可追加"
                  ) : (
                    "✓ Included in $5 · Add $3 gift"
                  )
                ) : locale === "zh" ? (
                  <>
                    解锁 {tier.priceUsd} 美元心意 · 守护{" "}
                    <span className="nowrap-token">{displayBuddyName}</span>
                  </>
                ) : (
                  <>
                    Unlock ${tier.priceUsd} perk for{" "}
                    <span className="nowrap-token">{displayBuddyName}</span>
                  </>
                )}
              </button>
            </div>
          );
        })}
      </div>

      {/* Mobile-only instant unlock confirmation banner with quick jump to certificate & live preview */}
      {ledger.length > 0 && (
        <div
          className="support-mobile-unlock-bar"
          role="status"
          aria-live="polite"
          data-testid="support-mobile-unlock-bar"
        >
          <p className="support-unlock-summary">
            {locale === "zh"
              ? `已实时点亮 ${unlockedTiers.size} 项心意 · 累计净到账 ${formatAmount(totalNet, locale, 2)}`
              : `${unlockedTiers.size} perk${unlockedTiers.size > 1 ? "s" : ""} active · ${formatAmount(totalNet, locale, 2)} net to shelter`}
          </p>
          <div className="support-unlock-actions">
            {hasGuardianKeepsake && (
              <button
                type="button"
                className="btn-primary compact-btn"
                onClick={() => onOpenCertificate(true)}
              >
                {locale === "zh" ? "查看鎏金证书" : "Open certificate"}
              </button>
            )}
            <button
              type="button"
              className="btn-secondary compact-btn"
              onClick={() =>
                previewRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })
              }
            >
              {locale === "zh" ? "查看实时预览 ↓" : "See live preview ↓"}
            </button>
            <button type="button" className="btn-secondary compact-btn" onClick={onJumpToRoom}>
              {locale === "zh" ? "去纪念室 →" : "Open room →"}
            </button>
          </div>
        </div>
      )}

      {/* Bottom Row: Side-by-Side Live Preview Window + Transparent Shelter Impact Ledger */}
      <div className="support-bottom-grid">
        {/* Left: Real-Time In-Place Mini Preview Window */}
        <div ref={previewRef} className="support-live-preview" data-testid="support-live-preview">
          <div className="support-preview-head">
            <div>
              <h2 className="ledger-title">
                {locale === "zh" ? "装扮与证书实时预览" : "Live keepsake preview"}
              </h2>
              <p className="ledger-sub">
                {locale === "zh"
                  ? "解锁 2 / 3 / 5 美元心意后，花瓣金框、鎏金火漆证书与 4 秒合拍样片会立刻点亮。"
                  : "Unlock $2, $3, or $5 to light up the blossom frame, Gilded Certificate, and 4s film preview."}
              </p>
            </div>
            <div className="preview-jump-links">
              {hasGuardianKeepsake && (
                <button
                  type="button"
                  className="btn-primary compact-btn"
                  data-testid="support-open-certificate"
                  onClick={() => onOpenCertificate(true)}
                >
                  {locale === "zh" ? "查看并下载证书" : "View certificate"}
                </button>
              )}
              <button type="button" className="btn-secondary compact-btn" onClick={onJumpToStudio}>
                {locale === "zh" ? "查看藏卡" : "Open card"}
              </button>
              <button type="button" className="btn-secondary compact-btn" onClick={onJumpToRoom}>
                {locale === "zh" ? "进入纪念室" : "Open room"}
              </button>
            </div>
          </div>

          <div className="mini-preview-duo">
            {/* Mini PawCard + Embossed Wax Seal Live Preview */}
            <div
              className={`mini-card-preview ${hasSeasonal ? "has-seasonal" : ""} ${
                hasGuardianKeepsake ? "has-decor has-guardian" : ""
              }`}
              data-testid="support-mini-card"
            >
              <div className="mini-preview-stage">
                {userThumb ? (
                  <img
                    src={userThumb}
                    alt={
                      locale === "zh"
                        ? `${displayUserName} 藏卡微缩预览`
                        : `${displayUserName} mini card preview`
                    }
                    className={`mini-card-img ${photoFrameStyle === "circle" && userPet.photoDataUrl ? "is-circle" : ""}`}
                  />
                ) : (
                  <div
                    className="mini-card-fallback"
                    style={{ backgroundColor: userPet.palette.secondary }}
                  />
                )}
                {hasSeasonal && ROOM_PROP_SLOTS["prop-blossom-frame"] && (
                  <img
                    src={ROOM_PROP_SLOTS["prop-blossom-frame"].imageUrl}
                    alt=""
                    aria-hidden="true"
                    className="mini-blossom-overlay"
                  />
                )}
                {hasGuardianKeepsake && (
                  <span
                    className="mini-wax-seal is-embossed"
                    role="img"
                    data-testid="support-preview-seal"
                    aria-label={locale === "zh" ? "立体火漆守护印章" : "Embossed guardian wax seal"}
                  >
                    <WaxSealEmblem locale={locale} size={42} withRibbons compact />
                  </span>
                )}
                {hasGuardianKeepsake && (
                  <span className="mini-paired-tag is-gilded" data-testid="support-preview-card-badge">
                    {displayUserName}{" "}
                    <span className="mini-heart-crimson" aria-hidden="true">♥</span>{" "}
                    {displayBuddyName}
                  </span>
                )}
              </div>
              <div className="mini-preview-caption">
                <strong>{locale === "zh" ? "活体藏卡与证书预览" : "PawCard & seal preview"}</strong>
                <span className="mini-caption-desc">
                  {hasSeasonal || hasGuardianKeepsake || hasFilmPack
                    ? locale === "zh"
                      ? `已点亮 ${[
                          hasSeasonal ? "金框花瓣" : "",
                          hasGuardianKeepsake ? "鎏金证书与火漆" : "",
                          hasFilmPack ? "4秒合拍资格" : "",
                        ]
                          .filter(Boolean)
                          .join("\u00A0· ")}`
                      : `Active: ${[
                          hasSeasonal ? "Blossom\u00A0frame" : "",
                          hasGuardianKeepsake ? "Gilded certificate & wax\u00A0seal" : "",
                          hasFilmPack ? "4s\u00A0custom\u00A0film" : "",
                        ]
                          .filter(Boolean)
                          .join("\u00A0· ")}`
                    : locale === "zh"
                    ? "点击 2 / 3 / 5 美元点亮效果"
                    : "Unlock $2 / $3 / $5 to preview"}
                </span>
              </div>
            </div>

            {/* Mini Keepsake Room + $5 4s Original Synthetic Film Sample Preview */}
            <div
              className={`mini-room-preview ${hasGuardianKeepsake ? "has-decor" : ""} ${
                hasFilmPack ? "has-guardian" : ""
              }`}
              data-testid="support-mini-room"
              data-mini-room-mode={miniRoomMode}
            >
              <div className="mini-room-stage is-keepsake-mini">
                {miniRoomMode === "sample-film" ? (
                  samplePosterFailed ? (
                    <div
                      className="sample-offline-card is-compact"
                      role="status"
                      data-testid="support-sample-offline-fallback"
                    >
                      <p className="sample-offline-title">
                        {locale === "zh"
                          ? "示范短片暂不可用（离线或网络受限）"
                          : "Sample clip unavailable offline"}
                      </p>
                      <button
                        type="button"
                        className="btn-secondary compact-btn"
                        onClick={handleRetrySample}
                      >
                        {locale === "zh" ? "重试加载" : "Retry"}
                      </button>
                    </div>
                  ) : (
                    <>
                      {isStaticSample ? (
                        <img
                          key={`support-poster-${activeSample.id}-${sampleRetryCount}`}
                          src={activeSample.posterUrl}
                          alt={
                            isDogSamplePlaying
                              ? locale === "zh"
                                ? "4 秒原创合成双狗示范短片静帧预览"
                                : "Still poster of the 4s original synthetic dual-dog sample film"
                              : locale === "zh"
                              ? "4 秒原创合成双猫示范短片静帧预览"
                              : "Still poster of the 4s original synthetic dual-cat sample film"
                          }
                          className="mini-sample-film-media"
                          data-testid="support-sample-film-poster"
                          onError={() => setSamplePosterFailed(true)}
                        />
                      ) : (
                        <video
                          key={`support-video-${activeSample.id}-${sampleRetryCount}`}
                          ref={sampleVideoRef}
                          className="mini-sample-film-media"
                          data-testid="support-sample-film-video"
                          data-sample-species={resolvedSample.actualSpecies}
                          poster={activeSample.posterUrl}
                          autoPlay
                          loop
                          muted
                          playsInline
                          preload="auto"
                          aria-label={
                            isDogSamplePlaying
                              ? locale === "zh"
                                ? "5 美元专属合拍包：4 秒原创合成双狗示范短片（静音循环）"
                                : "$5 Dual-Pet Film Pack: 4-second original synthetic dual-dog sample film (muted loop)"
                              : locale === "zh"
                              ? "5 美元专属合拍包：4 秒原创合成双猫示范短片（静音循环）"
                              : "$5 Dual-Pet Film Pack: 4-second original synthetic dual-cat sample film (muted loop)"
                          }
                          onClick={handleReplaySample}
                          onError={() => setSampleVideoFailed(true)}
                        >
                          <source src={activeSample.webmUrl} type="video/webm" />
                          <source
                            src={activeSample.mp4Url}
                            type="video/mp4"
                            onError={() => setSampleVideoFailed(true)}
                          />
                        </video>
                      )}
                      <span className="mini-sample-chip" data-testid="support-sample-film-badge">
                        {isStaticSample
                          ? locale === "zh"
                            ? "原创合成样片 · 静态预览"
                            : "Original sample · Static preview"
                          : locale === "zh"
                          ? "5美元专属合拍样片 · 4秒"
                          : "$5 film sample · 4s muted"}
                      </span>
                    </>
                  )
                ) : (
                  <>
                    <img
                      src="/media/rooms/room-sunny-idle.webp"
                      alt=""
                      aria-hidden="true"
                      className="mini-room-bg-blur"
                    />
                    <div className="mini-keepsake-frames">
                      <span className="mini-polaroid is-left">
                        {userThumb ? (
                          <img
                            src={userThumb}
                            alt={
                              locale === "zh"
                                ? `${displayUserName} 纪念室缩略图`
                                : `${displayUserName} keepsake frame`
                            }
                          />
                        ) : (
                          <span
                            className="mini-polaroid-fill"
                            style={{ backgroundColor: userPet.palette.primary }}
                          />
                        )}
                      </span>
                      <span className="mini-polaroid-heart" aria-hidden="true">
                        ♥
                      </span>
                      <span className="mini-polaroid is-right">
                        {buddyThumb ? (
                          <img
                            src={buddyThumb}
                            alt={
                              locale === "zh"
                                ? `${displayBuddyName} 纪念室缩略图`
                                : `${displayBuddyName} keepsake frame`
                            }
                          />
                        ) : (
                          <span
                            className="mini-polaroid-fill"
                            style={{ backgroundColor: matchedBuddy.palette.primary }}
                          />
                        )}
                      </span>
                    </div>
                  </>
                )}
                {hasGuardianKeepsake && miniRoomMode === "keepsake" && (
                  <span
                    className="mini-sunbeam-wash"
                    data-testid="support-preview-sunbeam-wash"
                    aria-hidden="true"
                  />
                )}
                {hasFilmPack && miniRoomMode === "keepsake" && (
                  <span
                    className="mini-lamp-aura"
                    data-testid="support-preview-lamp-aura"
                    aria-hidden="true"
                  />
                )}
                {hasGuardianKeepsake && miniRoomMode === "keepsake" && (
                  <span className="mini-room-badge is-gilded" data-testid="support-preview-room-badge">
                    {displayUserName}{" "}
                    <span className="mini-heart-crimson" aria-hidden="true">♥</span>{" "}
                    {displayBuddyName}
                  </span>
                )}
                {hasGuardianKeepsake && miniRoomMode === "sample-film" && !samplePosterFailed && (
                  <span
                    className="mini-room-badge is-sample-label"
                    data-testid="support-preview-room-badge"
                    data-sample-species={resolvedSample.actualSpecies}
                  >
                    {isDogSamplePlaying
                      ? locale === "zh"
                        ? "原创合成双狗示范"
                        : "Synthetic dual-dog sample"
                      : locale === "zh"
                      ? "原创合成双猫示范"
                      : "Synthetic dual-cat sample"}
                  </span>
                )}
              </div>
              <div className="mini-preview-caption">
                <div className="mini-caption-head">
                  <strong>
                    {miniRoomMode === "sample-film"
                      ? locale === "zh"
                        ? "5 美元合拍样片预览"
                        : "$5 film pack preview"
                      : locale === "zh"
                      ? "同框纪念室预览"
                      : "Keepsake Room preview"}
                  </strong>
                  <div
                    className="mini-mode-pills"
                    role="group"
                    aria-label={locale === "zh" ? "切换纪念室或 5 美元合拍样片预览" : "Switch room or $5 film preview"}
                  >
                    <button
                      type="button"
                      className={`mini-mode-pill ${miniRoomMode === "keepsake" ? "is-active" : ""}`}
                      aria-pressed={miniRoomMode === "keepsake"}
                      data-testid="support-preview-mode-keepsake"
                      onClick={() => setMiniRoomMode("keepsake")}
                    >
                      {locale === "zh" ? "同框" : "Room"}
                    </button>
                    <button
                      type="button"
                      className={`mini-mode-pill ${miniRoomMode === "sample-film" ? "is-active" : ""}`}
                      aria-pressed={miniRoomMode === "sample-film"}
                      data-testid="support-preview-mode-film"
                      onClick={() => setMiniRoomMode("sample-film")}
                    >
                      {locale === "zh" ? "4秒样片" : "4s film"}
                    </button>
                  </div>
                </div>
                <span
                  className="mini-caption-desc"
                  data-testid={miniRoomMode === "sample-film" && hasDogProfile ? "support-dog-sample-note" : undefined}
                >
                  {miniRoomMode === "sample-film"
                    ? resolvedSample.isSpeciesFallback
                      ? locale === "zh"
                        ? "当前为原创合成双猫示范；正式 5 美元合拍将按你上传的毛孩实拍专属定制。"
                        : "Shows our original synthetic dual-cat sample; $5 fulfillment renders your matched pets from your uploaded photos."
                      : isDogSamplePlaying
                      ? locale === "zh"
                        ? "5 美元专属合拍包示范（原创合成双狗静音循环，正式订单按实拍定制）"
                        : "$5 Dual-Pet Film Pack sample (original synthetic dual-dog clip; $5 fulfillment renders your uploaded photos)"
                      : locale === "zh"
                      ? "5 美元专属合拍包示范（原创合成双猫静音循环，非真实救助动物）"
                      : "$5 Dual-Pet Film Pack sample (original synthetic dual-cat clip, muted loop)"
                    : hasGuardianKeepsake || hasFilmPack
                    ? locale === "zh"
                      ? `已点亮 ${[
                          hasGuardianKeepsake ? "3美元鎏金火漆与暖阳" : "",
                          hasFilmPack ? "5美元星火暖灯与合拍" : "",
                        ]
                          .filter(Boolean)
                          .join("\u00A0· ")}`
                      : `${hasGuardianKeepsake ? "$3 Gilded seal & sunbeam" : ""}${
                          hasGuardianKeepsake && hasFilmPack ? "\u00A0· " : ""
                        }${hasFilmPack ? "$5 lamp aura & 4s\u00A0film" : ""}`
                    : locale === "zh"
                    ? "免费本地同框\u00A0· 点右侧预览 5 美元合拍样片"
                    : "Free local keepsake\u00A0· Tap 4s\u00A0film for $5\u00A0preview"}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Right: Transparent Shelter Payout Ledger (Zero-Compute $2/$3 + On-Demand $5 Film Economics) */}
        <div className="ledger-panel" data-testid="support-transparent-ledger">
          <div className="ledger-head">
            <div>
              <h2 id="ledger-table-heading" className="ledger-title">
                {locale === "zh"
                  ? "透明公益账单（零服务器开销 + 按需净到账）"
                  : "Transparent shelter payout & sustainable economics"}
              </h2>
              <p className="ledger-sub">
                {locale === "zh" ? (
                  <>
                    免费同框、2 美元花瓣框与 3 美元鎏金守护证书均零服务器开销；仅{" "}
                    <span className="nowrap-token">5 美元</span>专属合拍包含单次{" "}
                    <span className="nowrap-token">4 秒</span>短片制作预算（约{" "}
                    <span className="nowrap-token">0.15–0.35 美元，</span>按均值{" "}
                    <span className="nowrap-token">0.25 美元计）</span>及支付通道费（
                    <span className="nowrap-token">2.4% + 0.18 美元</span>），其余净额全部支持{" "}
                    <span className="nowrap-token">{displayBuddyName}</span>。
                  </>
                ) : (
                  <>
                    Free local keepsakes, $2 frame, and $3 Gilded Certificate run at $0 compute. Only the{" "}
                    <span className="nowrap-token">$5 Film Pack</span> deducts on-demand 4s craft (
                    <span className="nowrap-token">$0.15–$0.35</span> est., shown at{" "}
                    <span className="nowrap-token">$0.25</span> avg) plus payment rail fees (2.4% +{" "}
                    <span className="nowrap-token">$0.18</span>), routing the rest to{" "}
                    <span className="nowrap-token">{displayBuddyName}</span>.
                  </>
                )}
              </p>
            </div>
            <div className="ledger-summary-pills">
              <div className="ledger-stat">
                <span className="tabular-num ledger-net-value">
                  {formatAmount(totalNet, locale, 2)}
                </span>
                <span className="ledger-net-label">
                  {locale === "zh"
                    ? `救助站净到账 (${netRatioPct}%)`
                    : `Net to shelter (${netRatioPct}%)`}
                </span>
              </div>
              {ledger.length > 0 && (
                <div className="ledger-stat is-muted">
                  <span className="tabular-num ledger-fee-value">
                    -{formatAmount(totalDeducted, locale, 2)}
                  </span>
                  <span className="ledger-net-label">
                    {locale === "zh" ? "通道与制作费" : "Fees & craft"}
                  </span>
                </div>
              )}
            </div>
          </div>

          <div
            className="ledger-table-wrap"
            tabIndex={0}
            role="region"
            aria-labelledby="ledger-table-heading"
          >
            {ledger.length === 0 ? (
              <table className="ledger-table" data-testid="payout-schedule-table">
                <caption className="sr-only">
                  {locale === "zh"
                    ? "各档位通道费、按需短片制作费与救助站净到账公开明细表"
                    : "Transparent per-tier payment fee, on-demand film craft cost, and shelter net payout schedule"}
                </caption>
                <thead>
                  <tr>
                    <th scope="col">{locale === "zh" ? "数字藏品档位" : "Keepsake tier"}</th>
                    <th scope="col">{locale === "zh" ? "心意" : "Gift"}</th>
                    <th scope="col">{locale === "zh" ? "通道费" : "Pay fee"}</th>
                    <th scope="col">{locale === "zh" ? "按需制作" : "On-demand"}</th>
                    <th scope="col">{locale === "zh" ? "救助站净到账" : "Net to shelter"}</th>
                    <th scope="col">{locale === "zh" ? "净占比" : "Share"}</th>
                  </tr>
                </thead>
                <tbody>
                  {SUPPORT_TIERS.map((tier) => {
                    const split = computeTierFeeSplit(tier.priceUsd, tier.craftCostUsd ?? 0);
                    return (
                      <tr key={tier.id}>
                        <td data-label={locale === "zh" ? "数字藏品档位" : "Keepsake tier"}>
                          {locale === "zh" ? tier.titleZh : tier.titleEn}
                        </td>
                        <td
                          className="tabular-num"
                          data-label={locale === "zh" ? "心意" : "Gift"}
                        >
                          {formatAmount(split.grossUsd, locale, 2)}
                        </td>
                        <td
                          className="tabular-num ledger-fee-cell"
                          data-label={locale === "zh" ? "通道费" : "Pay fee"}
                        >
                          -{formatAmount(split.railFeeUsd, locale, 2)}
                        </td>
                        <td
                          className="tabular-num"
                          data-label={locale === "zh" ? "按需制作" : "On-demand"}
                        >
                          {split.craftUsd > 0
                            ? `-${formatAmount(split.craftUsd, locale, 2)}`
                            : locale === "zh"
                            ? "0.00 美元"
                            : "$0.00"}
                        </td>
                        <td
                          className="tabular-num ledger-positive"
                          data-label={locale === "zh" ? "救助站净到账" : "Net to shelter"}
                        >
                          {formatAmount(split.netToShelterUsd, locale, 2)}
                        </td>
                        <td
                          className="tabular-num ledger-positive"
                          data-label={locale === "zh" ? "净占比" : "Share"}
                        >
                          {split.netPct.toFixed(1)}%
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            ) : (
              <table className="ledger-table" data-testid="live-ledger-table">
                <caption className="sr-only">
                  {locale === "zh" ? "本次守护透明公益明细表" : "Live preview shelter payout ledger"}
                </caption>
                <thead>
                  <tr>
                    <th scope="col">{locale === "zh" ? "时间" : "Time"}</th>
                    <th scope="col">{locale === "zh" ? "数字藏品" : "Keepsake"}</th>
                    <th scope="col">{locale === "zh" ? "伙伴" : "Buddy"}</th>
                    <th scope="col">{locale === "zh" ? "心意" : "Gift"}</th>
                    <th scope="col">{locale === "zh" ? "通道与制作" : "Fee & craft"}</th>
                    <th scope="col">{locale === "zh" ? "救助站净到账" : "Net to shelter"}</th>
                  </tr>
                </thead>
                <tbody>
                  {ledger.map((row) => (
                    <tr key={row.id}>
                      <td
                        className="tabular-num"
                        data-label={locale === "zh" ? "时间" : "Time"}
                      >
                        {row.timestamp}
                      </td>
                      <td data-label={locale === "zh" ? "数字藏品" : "Keepsake"}>
                        {locale === "zh" ? row.tierLabelZh : row.tierLabelEn}
                      </td>
                      <td data-label={locale === "zh" ? "伙伴" : "Buddy"}>
                        {locale === "zh" ? row.buddyNameZh : row.buddyNameEn}
                      </td>
                      <td
                        className="tabular-num"
                        data-label={locale === "zh" ? "心意" : "Gift"}
                      >
                        {formatAmount(row.grossUsd, locale, 2)}
                      </td>
                      <td
                        className="tabular-num ledger-fee-cell"
                        data-label={locale === "zh" ? "通道与制作" : "Fee & craft"}
                      >
                        -{formatAmount(row.railFeeUsd + row.craftCostUsd, locale, 2)}
                      </td>
                      <td
                        className="tabular-num ledger-positive"
                        data-label={locale === "zh" ? "救助站净到账" : "Net to shelter"}
                      >
                        {formatAmount(row.netToShelterUsd, locale, 2)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          <div className="shelter-trust-note" data-testid="shelter-trust-note">
            <svg
              className="shelter-trust-icon"
              viewBox="0 0 24 24"
              width="16"
              height="16"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
              focusable="false"
            >
              <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z" />
              <path d="m9 12 2 2 4-4" />
            </svg>
            <p className="shelter-trust-copy">
              <strong>
                {locale === "zh" ? "资金直达救助站保障：" : "Direct-to-Shelter Safeguard: "}
              </strong>
              {locale === "zh"
                ? "所有守护对象均属经机构核验的合作救助站，绝不流入个人私账户；正式版经持牌支付分账直达救助站子账户，伙伴领养后自动关闭守护入口并公开脱敏拨款回执。当前体验版为无真实扣款的模拟沙盒。"
                : "Featured buddies belong strictly to verified shelters, never personal accounts. Production checkout uses licensed payment splits straight into each shelter's sub-account, auto-closes pledges upon adoption, and publishes redacted payout receipts. This preview is a no-charge sandbox."}
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
