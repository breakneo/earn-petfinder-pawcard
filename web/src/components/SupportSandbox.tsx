import { SUPPORT_TIERS } from "../data/companions";
import { PET_MEDIA_SLOTS, ROOM_PROP_SLOTS, resolveRoomSceneMedia, resolveSpeciesPair } from "../data/mediaSlots";
import type {
  Locale,
  PetProfile,
  PhotoFrameStyle,
  SandboxLedgerEntry,
  ShelterBuddy,
  TierId,
} from "../types";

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
  return locale === "zh" ? `${fixed} 美元` : `$${fixed}`;
}

export function computeTierFeeSplit(grossUsd: number) {
  const railFeeUsd = Number((grossUsd * 0.024 + 0.18).toFixed(2));
  const netToShelterUsd = Number(Math.max(0, grossUsd - railFeeUsd).toFixed(2));
  const netPct = Math.round((netToShelterUsd / grossUsd) * 1000) / 10;
  return { grossUsd, railFeeUsd, netToShelterUsd, netPct };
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
  const totalGross = ledger.reduce((acc, row) => acc + row.grossUsd, 0);
  const totalFee = ledger.reduce((acc, row) => acc + row.railFeeUsd, 0);
  const totalNet = ledger.reduce((acc, row) => acc + row.netToShelterUsd, 0);
  const netRatioPct = totalGross > 0 ? ((totalNet / totalGross) * 100).toFixed(1) : "91.8";

  const hasSeasonal = unlockedTiers.has("seasonal_frame");
  const hasDecor = unlockedTiers.has("cozy_decor");
  const hasGuardian = unlockedTiers.has("guardian_seal");

  const displayUserName = userPet.name || (locale === "zh" ? "麻薯" : "Mochi");
  const displayBuddyName = locale === "zh" ? matchedBuddy.nameZh : matchedBuddy.name;

  const userThumb = userPet.photoDataUrl ?? PET_MEDIA_SLOTS[userPet.id]?.portraitUrl ?? null;
  const speciesPair = resolveSpeciesPair(userPet.species, matchedBuddy.species);
  const roomPreviewMedia = resolveRoomSceneMedia("room-sunny-idle", speciesPair);

  return (
    <section id="support" className="workbench-pane support-pane" aria-labelledby="support-heading">
      <div className="pane-header">
        <div>
          <h1 id="support-heading" className="pane-title">
            {locale === "zh"
              ? "守护支持：解锁数字纪念装扮，直达救助站净到账"
              : "Digital keepsake perks with transparent shelter payout"}
          </h1>
          <p className="pane-subtitle">
            {locale === "zh"
              ? "体验预览无真实扣费。点选任意档位，即可在下方实时预览藏卡与云客厅变化，并公开查看每一笔通道费与救助站净到账。"
              : "Preview mode (no real charge). Unlock any tier below to watch your card and living room transform live alongside the exact shelter payout split."}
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
          const split = computeTierFeeSplit(tier.priceUsd);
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
                {isUnlocked
                  ? locale === "zh"
                    ? "已解锁并实时生效"
                    : "Unlocked & active below"
                  : locale === "zh"
                  ? `解锁 ${tier.priceUsd} 美元装扮 · 守护 ${displayBuddyName}`
                  : `Unlock $${tier.priceUsd} perk for ${displayBuddyName}`}
              </button>
            </div>
          );
        })}
      </div>

      {/* Bottom Row: Side-by-Side Live Preview Window + Transparent Shelter Impact Ledger */}
      <div className="support-bottom-grid">
        {/* Left: Real-Time In-Place Mini Preview Window */}
        <div className="support-live-preview" data-testid="support-live-preview">
          <div className="support-preview-head">
            <div>
              <h2 className="ledger-title">
                {locale === "zh" ? "装扮实时预览窗" : "Live perk preview"}
              </h2>
              <p className="ledger-sub">
                {locale === "zh"
                  ? "解锁上方任意档位，藏卡框、双宠印记与暖灯守护光晕会立刻在此点亮。"
                  : "Unlocks appear here instantly—no need to hunt across tabs."}
              </p>
            </div>
            <div className="preview-jump-links">
              <button type="button" className="btn-secondary compact-btn" onClick={onJumpToStudio}>
                {locale === "zh" ? "查看藏卡" : "Open card"}
              </button>
              <button type="button" className="btn-secondary compact-btn" onClick={onJumpToRoom}>
                {locale === "zh" ? "进入客厅" : "Open room"}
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
                    alt={locale === "zh" ? `${displayUserName} 藏卡微缩预览` : `${displayUserName} mini card preview`}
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

            {/* Mini Living Room Live Preview */}
            <div
              className={`mini-room-preview ${hasDecor ? "has-decor" : ""} ${
                hasGuardian ? "has-guardian" : ""
              }`}
              data-testid="support-mini-room"
            >
              <div className="mini-room-stage">
                <img
                  src={roomPreviewMedia.posterUrl}
                  alt={locale === "zh" ? "云客厅装扮微缩预览" : "Living room upgrade preview"}
                  className="mini-room-img"
                />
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
                <strong>{locale === "zh" ? "云客厅光影预览" : "Living Room preview"}</strong>
                <span>
                  {hasDecor || hasGuardian
                    ? locale === "zh"
                      ? `${hasDecor ? "暖阳双宠印记已亮" : ""}${hasDecor && hasGuardian ? " · " : ""}${
                          hasGuardian ? "暖灯守护光晕已亮" : ""
                        }`
                      : `${hasDecor ? "Sunbeam & paired badge" : ""}${
                          hasDecor && hasGuardian ? " · " : ""
                        }${hasGuardian ? "Golden lamp halo" : ""}`
                    : locale === "zh"
                    ? "解锁 3 / 5 美元点亮客厅氛围"
                    : "Unlock $3 / $5 to light up the room"}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Right: Transparent Shelter Payout Ledger (Payment Fee & Net-to-Shelter Always Visible!) */}
        <div className="ledger-panel" data-testid="support-transparent-ledger">
          <div className="ledger-head">
            <div>
              <h2 id="ledger-table-heading" className="ledger-title">
                {locale === "zh"
                  ? "透明公益账单（通道费与救助站净到账）"
                  : "Transparent shelter payout ledger"}
              </h2>
              <p className="ledger-sub">
                {locale === "zh"
                  ? `纯浏览器零服务端开销，仅扣除标准支付通道费（2.4% + 0.18 美元），其余 100% 计入 ${displayBuddyName} 的照护心愿。`
                  : `Zero server overhead: after standard payment fees (2.4% + $0.18), every remaining cent supports ${displayBuddyName}.`}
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
                    -{formatAmount(totalFee, locale, 2)}
                  </span>
                  <span className="ledger-net-label">
                    {locale === "zh" ? "支付通道费" : "Payment fees"}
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
                    ? "各档位通道费与救助站净到账公开明细表"
                    : "Transparent per-tier payment fee and shelter net payout schedule"}
                </caption>
                <thead>
                  <tr>
                    <th scope="col">{locale === "zh" ? "数字藏品档位" : "Keepsake tier"}</th>
                    <th scope="col">{locale === "zh" ? "心意金额" : "Gift"}</th>
                    <th scope="col">{locale === "zh" ? "支付通道费" : "Payment fee"}</th>
                    <th scope="col">{locale === "zh" ? "救助站净到账" : "Net to shelter"}</th>
                    <th scope="col">{locale === "zh" ? "净到账占比" : "Shelter share"}</th>
                  </tr>
                </thead>
                <tbody>
                  {SUPPORT_TIERS.map((tier) => {
                    const split = computeTierFeeSplit(tier.priceUsd);
                    return (
                      <tr key={tier.id}>
                        <td>{locale === "zh" ? tier.titleZh : tier.titleEn}</td>
                        <td className="tabular-num">{formatAmount(split.grossUsd, locale, 2)}</td>
                        <td className="tabular-num ledger-fee-cell">
                          -{formatAmount(split.railFeeUsd, locale, 2)}
                        </td>
                        <td className="tabular-num ledger-positive">
                          {formatAmount(split.netToShelterUsd, locale, 2)}
                        </td>
                        <td className="tabular-num ledger-positive">{split.netPct.toFixed(1)}%</td>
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
                    <th scope="col">{locale === "zh" ? "总心意" : "Gift"}</th>
                    <th scope="col">{locale === "zh" ? "通道费" : "Fee"}</th>
                    <th scope="col">{locale === "zh" ? "救助站净到账" : "Net to shelter"}</th>
                  </tr>
                </thead>
                <tbody>
                  {ledger.map((row) => (
                    <tr key={row.id}>
                      <td className="tabular-num">{row.timestamp}</td>
                      <td>{locale === "zh" ? row.tierLabelZh : row.tierLabelEn}</td>
                      <td>{locale === "zh" ? row.buddyNameZh : row.buddyNameEn}</td>
                      <td className="tabular-num">{formatAmount(row.grossUsd, locale, 2)}</td>
                      <td className="tabular-num ledger-fee-cell">
                        -{formatAmount(row.railFeeUsd, locale, 2)}
                      </td>
                      <td className="tabular-num ledger-positive">
                        {formatAmount(row.netToShelterUsd, locale, 2)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
