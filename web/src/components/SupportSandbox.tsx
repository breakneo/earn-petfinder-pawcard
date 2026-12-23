import { useEffect, useRef, useState } from "react";
import { SUPPORT_TIERS } from "../data/companions";
import {
  PET_MEDIA_SLOTS,
  R10_SYNTHETIC_FILM_SAMPLE,
  ROOM_PROP_SLOTS,
} from "../data/mediaSlots";
import type {
  Locale,
  PetProfile,
  PhotoFrameStyle,
  SandboxLedgerEntry,
  ShelterBuddy,
  TierId,
} from "../types";
import { usePrefersReducedMotion } from "./LivePetCard";

interface SupportSandboxProps {
  userPet: PetProfile;
  matchedBuddy: ShelterBuddy;
  photoFrameStyle: PhotoFrameStyle;
  unlockedTiers: Set<TierId>;
  ledger: SandboxLedgerEntry[];
  locale: Locale;
  onUnlockTier: (tierId: TierId) => void;
  onResetSandbox: () => void;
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
  onJumpToStudio,
  onJumpToRoom,
}: SupportSandboxProps) {
  const prefersReduced = usePrefersReducedMotion();
  const previewRef = useRef<HTMLDivElement | null>(null);
  const sampleVideoRef = useRef<HTMLVideoElement | null>(null);
  const [miniRoomMode, setMiniRoomMode] = useState<"keepsake" | "sample-film">("keepsake");
  const [sampleVideoFailed, setSampleVideoFailed] = useState(false);
  const prevHasDecorRef = useRef(unlockedTiers.has("cozy_decor"));

  const totalGross = ledger.reduce((acc, row) => acc + row.grossUsd, 0);
  const totalDeducted = ledger.reduce((acc, row) => acc + row.railFeeUsd + row.craftCostUsd, 0);
  const totalNet = ledger.reduce((acc, row) => acc + row.netToShelterUsd, 0);
  const netRatioPct = totalGross > 0 ? ((totalNet / totalGross) * 100).toFixed(1) : "89.7";

  const hasSeasonal = unlockedTiers.has("seasonal_frame");
  const hasDecor = unlockedTiers.has("cozy_decor");
  const hasGuardian = unlockedTiers.has("guardian_seal");

  useEffect(() => {
    if (hasDecor && !prevHasDecorRef.current) {
      setMiniRoomMode("sample-film");
    } else if (!hasDecor && prevHasDecorRef.current) {
      setMiniRoomMode("keepsake");
    }
    prevHasDecorRef.current = hasDecor;
  }, [hasDecor]);

  const handleReplaySample = () => {
    const el = sampleVideoRef.current;
    if (!el) return;
    el.currentTime = 0;
    void el.play().catch(() => {});
  };

  const displayUserName = userPet.name || (locale === "zh" ? "我的毛孩" : "My Companion");
  const displayBuddyName = locale === "zh" ? matchedBuddy.nameZh : matchedBuddy.name;

  const userThumb = userPet.photoDataUrl ?? PET_MEDIA_SLOTS[userPet.id]?.portraitUrl ?? null;
  const buddyThumb = PET_MEDIA_SLOTS[matchedBuddy.id]?.portraitUrl ?? null;

  return (
    <section id="support" className="workbench-pane support-pane" aria-labelledby="support-heading">
      <div className="pane-header">
        <div>
          <h1 id="support-heading" className="pane-title">
            {locale === "zh"
              ? "守护支持：免费本地同框 + 按需合拍定制，高毛利直达救助站"
              : "Free local keepsake + on-demand custom film, with transparent shelter payout"}
          </h1>
          <p className="pane-subtitle">
            {locale === "zh"
              ? "体验预览无真实扣费。免费端全在浏览器本地运行零开销；仅在解锁 3 美元守护包后按需定制 4 秒真宠合拍短片，扣除通道费与单次制作费后仍有超八成净额直达救助站。"
              : "Preview mode (no real charge). The Keepsake Room, postcard export & 3–5s local clips run 100% free in-browser ($0 server compute); custom 4s films commission only after unlocking the $3 Guardian Pack."}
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
          const split = computeTierFeeSplit(tier.priceUsd, tier.craftCostUsd ?? 0);
          return (
            <div key={tier.id} className={`tier-column ${isUnlocked ? "is-unlocked" : ""}`}>
              <div className="tier-top">
                <span className="tier-price tabular-num">
                  {locale === "zh" ? `${tier.priceUsd} 美元` : `$${tier.priceUsd}`}
                </span>
                <span className="tier-net-pill tabular-num">
                  {locale === "zh"
                    ? `净到账 ${split.netToShelterUsd.toFixed(2)} 美元 (${split.netPct}%)`
                    : `$${split.netToShelterUsd.toFixed(2)} to shelter (${split.netPct}%)`}
                </span>
              </div>
              <h2 className="tier-title">{locale === "zh" ? tier.titleZh : tier.titleEn}</h2>
              <p className="tier-perk">{locale === "zh" ? tier.perkZh : tier.perkEn}</p>
              <button
                type="button"
                className={isUnlocked ? "btn-unlocked" : "btn-primary"}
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
                ) : locale === "zh" ? (
                  <>
                    解锁 {tier.priceUsd} 美元装扮 · 守护{" "}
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

      {/* Mobile-only instant unlock confirmation banner with quick scroll to live preview */}
      {ledger.length > 0 && (
        <div
          className="support-mobile-unlock-bar"
          role="status"
          aria-live="polite"
          data-testid="support-mobile-unlock-bar"
        >
          <p className="support-unlock-summary">
            {locale === "zh"
              ? `已实时点亮 ${unlockedTiers.size} 项装扮 · 累计净到账 ${formatAmount(totalNet, locale, 2)}`
              : `${unlockedTiers.size} perk${unlockedTiers.size > 1 ? "s" : ""} active · ${formatAmount(totalNet, locale, 2)} net to shelter`}
          </p>
          <div className="support-unlock-actions">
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
              {locale === "zh" ? "去纪念室查看 →" : "Open room →"}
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
                {locale === "zh" ? "装扮实时预览窗" : "Live perk preview"}
              </h2>
              <p className="ledger-sub">
                {locale === "zh"
                  ? "解锁上方任意档位，藏卡框、双宠同框印记与暖灯守护光晕会立刻在此点亮。"
                  : "Unlocks appear here instantly on your real pet card and dual-photo Keepsake Room."}
              </p>
            </div>
            <div className="preview-jump-links">
              <button type="button" className="btn-secondary compact-btn" onClick={onJumpToStudio}>
                {locale === "zh" ? "查看藏卡" : "Open card"}
              </button>
              <button type="button" className="btn-secondary compact-btn" onClick={onJumpToRoom}>
                {locale === "zh" ? "进入纪念室" : "Open room"}
              </button>
            </div>
          </div>

          <div className="mini-preview-duo">
            {/* Mini PawCard Live Preview */}
            <div
              className={`mini-card-preview ${hasSeasonal ? "has-seasonal" : ""} ${
                hasDecor ? "has-decor" : ""
              } ${hasGuardian ? "has-guardian" : ""}`}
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
                {hasGuardian && (
                  <span className="mini-wax-seal" data-testid="support-preview-seal">
                    {locale === "zh" ? "守护" : "SEAL"}
                  </span>
                )}
                {hasDecor && (
                  <span className="mini-paired-tag" data-testid="support-preview-card-badge">
                    ♥ {displayUserName} &amp; {displayBuddyName}
                  </span>
                )}
              </div>
              <div className="mini-preview-caption">
                <strong>{locale === "zh" ? "活体藏卡预览" : "PawCard preview"}</strong>
                <span>
                  {hasSeasonal || hasGuardian || hasDecor
                    ? locale === "zh"
                      ? `已点亮 ${[
                          hasSeasonal ? "金框花瓣" : "",
                          hasDecor ? "双宠印记" : "",
                          hasGuardian ? "火漆印章" : "",
                        ]
                          .filter(Boolean)
                          .join(" · ")}`
                      : `Active: ${[
                          hasSeasonal ? "Blossom frame" : "",
                          hasDecor ? "Paired badge" : "",
                          hasGuardian ? "Guardian seal" : "",
                        ]
                          .filter(Boolean)
                          .join(" · ")}`
                    : locale === "zh"
                    ? "点击 2 / 3 / 5 美元点亮效果"
                    : "Unlock $2 / $3 / $5 to preview"}
                </span>
              </div>
            </div>

            {/* Mini Keepsake Room + 4s Original Synthetic Film Sample Preview */}
            <div
              className={`mini-room-preview ${hasDecor ? "has-decor" : ""} ${
                hasGuardian ? "has-guardian" : ""
              }`}
              data-testid="support-mini-room"
              data-mini-room-mode={miniRoomMode}
            >
              <div className="mini-room-stage is-keepsake-mini">
                {miniRoomMode === "sample-film" ? (
                  <>
                    {prefersReduced || sampleVideoFailed ? (
                      <img
                        src={R10_SYNTHETIC_FILM_SAMPLE.posterUrl}
                        alt={
                          locale === "zh"
                            ? "4 秒原创合成双猫示范短片静帧预览"
                            : "Still poster of the 4s original synthetic dual-cat sample film"
                        }
                        className="mini-sample-film-media"
                        data-testid="support-sample-film-poster"
                      />
                    ) : (
                      <video
                        ref={sampleVideoRef}
                        className="mini-sample-film-media"
                        data-testid="support-sample-film-video"
                        poster={R10_SYNTHETIC_FILM_SAMPLE.posterUrl}
                        autoPlay
                        loop
                        muted
                        playsInline
                        preload="auto"
                        aria-label={
                          locale === "zh"
                            ? "4 秒原创合成双宠合拍示范短片（静音循环）"
                            : "4-second original synthetic dual-pet sample film (muted loop)"
                        }
                        onClick={handleReplaySample}
                        onError={() => setSampleVideoFailed(true)}
                      >
                        <source src={R10_SYNTHETIC_FILM_SAMPLE.webmUrl} type="video/webm" />
                        <source
                          src={R10_SYNTHETIC_FILM_SAMPLE.mp4Url}
                          type="video/mp4"
                          onError={() => setSampleVideoFailed(true)}
                        />
                      </video>
                    )}
                    <span className="mini-sample-chip" data-testid="support-sample-film-badge">
                      {locale === "zh" ? "原创合成样片 · 4秒" : "Original synthetic · 4s"}
                    </span>
                  </>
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
                {hasDecor && <span className="mini-sunbeam-wash" aria-hidden="true" />}
                {hasGuardian && (
                  <span
                    className="mini-lamp-aura"
                    data-testid="support-preview-lamp-aura"
                    aria-hidden="true"
                  />
                )}
                {hasDecor && (
                  <span className="mini-room-badge" data-testid="support-preview-room-badge">
                    ♥ {displayUserName} &amp; {displayBuddyName}
                  </span>
                )}
              </div>
              <div className="mini-preview-caption">
                <div className="mini-caption-head">
                  <strong>
                    {miniRoomMode === "sample-film"
                      ? locale === "zh"
                        ? "4 秒合拍样片预览"
                        : "4s sample film preview"
                      : locale === "zh"
                      ? "同框纪念室预览"
                      : "Keepsake Room preview"}
                  </strong>
                  <div
                    className="mini-mode-pills"
                    role="group"
                    aria-label={locale === "zh" ? "切换纪念室或 4 秒样片预览" : "Switch room or 4s film preview"}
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
                <span>
                  {miniRoomMode === "sample-film"
                    ? locale === "zh"
                      ? "原创合成双猫示范（静音循环，非真实救助动物）"
                      : "Original synthetic sample clip (muted loop, zero real shelter footage)"
                    : hasDecor || hasGuardian
                    ? locale === "zh"
                      ? `${hasDecor ? "暖阳双宠印记与 4 秒定制已亮" : ""}${
                          hasDecor && hasGuardian ? " · " : ""
                        }${hasGuardian ? "暖灯守护光晕已亮" : ""}`
                      : `${hasDecor ? "Sunbeam, badge & 4s film" : ""}${
                          hasDecor && hasGuardian ? " · " : ""
                        }${hasGuardian ? "Golden lamp halo" : ""}`
                    : locale === "zh"
                    ? "免费本地同框 · 点右侧看 4 秒合成样片"
                    : "Free local keepsake · Tap 4s film to preview"}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Right: Transparent Shelter Payout Ledger (Zero-Compute Free Tier + On-Demand $3 Film Economics) */}
        <div className="ledger-panel" data-testid="support-transparent-ledger">
          <div className="ledger-head">
            <div>
              <h2 id="ledger-table-heading" className="ledger-title">
                {locale === "zh"
                  ? "透明公益账单（免费零开销 + 按需净到账）"
                  : "Transparent shelter payout & sustainable economics"}
              </h2>
              <p className="ledger-sub">
                {locale === "zh" ? (
                  <>
                    免费同框纪念室、寻亲明信片与 3–5 秒本地短片均零服务器开销；
                    <span className="nowrap-token">3 美元</span>守护包按需定制 4 秒合拍短片（单次制作约{" "}
                    <span className="nowrap-token">0.15–0.35 美元</span>，按均值{" "}
                    <span className="nowrap-token">0.25 美元</span>计）+ 支付通道费（2.4% +{" "}
                    <span className="nowrap-token">0.18 美元）</span>，其余全部支持{" "}
                    <span className="nowrap-token">{displayBuddyName}</span>。
                  </>
                ) : (
                  <>
                    Free local tier ($0 compute): Keepsake Room, postcard &amp; 3–5s local clips. The{" "}
                    <span className="nowrap-token">$3 Guardian Pack</span> triggers custom 4s film craft only after unlock (
                    <span className="nowrap-token">$0.15–$0.35</span> est., shown at{" "}
                    <span className="nowrap-token">$0.25</span> avg) + payment fees (2.4% +{" "}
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
                : "Featured buddies belong strictly to verified shelters—never personal accounts. Production checkout uses licensed payment splits straight into each shelter's sub-account, auto-closes pledges upon adoption, and publishes redacted payout receipts. This preview is a no-charge sandbox."}
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
