import { SUPPORT_TIERS } from "../data/companions";
import type { Locale, SandboxLedgerEntry, ShelterBuddy, TierId } from "../types";

interface SupportSandboxProps {
  matchedBuddy: ShelterBuddy;
  unlockedTiers: Set<TierId>;
  ledger: SandboxLedgerEntry[];
  locale: Locale;
  onUnlockTier: (tierId: TierId) => void;
  onResetSandbox: () => void;
}

function formatAmount(amount: number, locale: Locale, decimals = 2): string {
  const fixed = amount.toFixed(decimals);
  return locale === "zh" ? `${fixed} 美元` : `$${fixed}`;
}

export function SupportSandbox({
  matchedBuddy,
  unlockedTiers,
  ledger,
  locale,
  onUnlockTier,
  onResetSandbox,
}: SupportSandboxProps) {
  const totalGross = ledger.reduce((acc, row) => acc + row.grossUsd, 0);

  return (
    <section id="support" className="content-section" aria-labelledby="support-heading">
      <div className="section-head">
        <div>
          <h2 id="support-heading" className="section-title">
            {locale === "zh"
              ? "纯数字纪念装扮：即时点亮藏卡与云客厅"
              : "Digital keepsake upgrades for your matched buddy"}
          </h2>
          <p className="section-desc">
            {locale === "zh"
              ? "体验预览模式（无真实扣费）。点击下方 2 / 3 / 5 美元数字装扮即可实时解锁藏卡与客厅变化，并同步累积守护心愿进度。"
              : "Interactive preview (no real charge). Try any $2, $3, or $5 digital keepsake below to unlock instant card and living room upgrades for your matched buddy."}
          </p>
        </div>

        {ledger.length > 0 && (
          <button type="button" className="btn-secondary" onClick={onResetSandbox}>
            {locale === "zh" ? "重置预览装扮" : "Reset preview"}
          </button>
        )}
      </div>

      <div className="tier-grid">
        {SUPPORT_TIERS.map((tier) => {
          const isUnlocked = unlockedTiers.has(tier.id);
          return (
            <div key={tier.id} className={`tier-column ${isUnlocked ? "is-unlocked" : ""}`}>
              <div className="tier-top">
                <span className="tier-price tabular-num">
                  {locale === "zh" ? `${tier.priceUsd} 美元` : `$${tier.priceUsd}`}
                </span>
                <span className="tier-sandbox-note">
                  {locale === "zh" ? "体验预览 · 无真实扣费" : "Preview · No real charge"}
                </span>
              </div>
              <h3 className="tier-title">{locale === "zh" ? tier.titleZh : tier.titleEn}</h3>
              <p className="tier-perk">{locale === "zh" ? tier.perkZh : tier.perkEn}</p>
              <button
                type="button"
                className={isUnlocked ? "btn-unlocked" : "btn-primary"}
                disabled={isUnlocked}
                onClick={() => onUnlockTier(tier.id)}
              >
                {isUnlocked
                  ? locale === "zh"
                    ? "已解锁并应用到藏卡与客厅"
                    : "Unlocked on card & room"
                  : locale === "zh"
                  ? `预览 ${tier.priceUsd} 美元装扮 · 守护 ${matchedBuddy.nameZh}`
                  : `Try $${tier.priceUsd} upgrade for ${matchedBuddy.name}`}
              </button>
            </div>
          );
        })}
      </div>

      {/* Consumer-Friendly Care Record Preview */}
      <div className="ledger-panel">
        <div className="ledger-head">
          <div>
            <h3 className="ledger-title">
              {locale === "zh" ? "本次守护纪念记录（预览）" : "Your keepsake care record (Preview)"}
            </h3>
            <p className="ledger-sub">
              {locale === "zh"
                ? `每一份纯数字藏品装扮都会即刻点亮你的藏卡与云客厅，并把心意直接记入 ${matchedBuddy.nameZh} 的照护心愿。`
                : `Every digital keepsake transforms your card and cozy living room right away while crediting ${matchedBuddy.name}'s care goals.`}
            </p>
          </div>
          <div className="ledger-totals">
            <span className="tabular-num ledger-net-value">
              {formatAmount(totalGross, locale, 2)}
            </span>
            <span className="ledger-net-label">
              {locale === "zh" ? "累计守护心意预览" : "Total keepsake preview"}
            </span>
          </div>
        </div>

        {ledger.length === 0 ? (
          <p className="ledger-empty">
            {locale === "zh"
              ? "点击上方任意一个 2 / 3 / 5 美元数字装扮，即可实时查看藏卡、云客厅与守护心愿进度的变化。"
              : "Select any $2, $3, or $5 digital keepsake above to watch your PawCard, Living Room, and buddy care goals update right away."}
          </p>
        ) : (
          <div className="ledger-table-wrap">
            <table className="ledger-table">
              <thead>
                <tr>
                  <th>{locale === "zh" ? "时间" : "Time"}</th>
                  <th>{locale === "zh" ? "数字藏品" : "Digital keepsake"}</th>
                  <th>{locale === "zh" ? "守护伙伴" : "Buddy supported"}</th>
                  <th>{locale === "zh" ? "守护心意" : "Care gift"}</th>
                </tr>
              </thead>
              <tbody>
                {ledger.map((row) => (
                  <tr key={row.id}>
                    <td className="tabular-num">{row.timestamp}</td>
                    <td>{locale === "zh" ? row.tierLabelZh : row.tierLabelEn}</td>
                    <td>{locale === "zh" ? row.buddyNameZh : row.buddyNameEn}</td>
                    <td className="tabular-num ledger-positive">
                      {formatAmount(row.grossUsd, locale, 2)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}
