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

export function SupportSandbox({
  matchedBuddy,
  unlockedTiers,
  ledger,
  locale,
  onUnlockTier,
  onResetSandbox,
}: SupportSandboxProps) {
  const totalNet = ledger.reduce((acc, row) => acc + row.netToShelterUsd, 0);
  const totalGross = ledger.reduce((acc, row) => acc + row.grossUsd, 0);

  return (
    <section id="support" className="content-section" aria-labelledby="support-heading">
      <div className="section-head">
        <div>
          <h2 id="support-heading" className="section-title">
            {locale === "zh"
              ? "纯数字微守护沙盒：立刻换装藏卡与云客厅"
              : "Digital keepsake upgrades for your matched buddy"}
          </h2>
          <p className="section-desc">
            {locale === "zh"
              ? "沙盒模拟（绝无真实扣费）。点击下方 $2 / $3 / $5 纯数字装扮即可实时解锁藏卡与客厅效果，并查看透明分账明细。"
              : "Sandbox Simulation (no real charge). Try any $2, $3, or $5 digital keepsake below to unlock instant card and room upgrades and inspect the directed shelter split."}
          </p>
        </div>

        {ledger.length > 0 && (
          <button type="button" className="btn-secondary" onClick={onResetSandbox}>
            {locale === "zh" ? "重置沙盒状态" : "Reset sandbox"}
          </button>
        )}
      </div>

      <div className="tier-grid">
        {SUPPORT_TIERS.map((tier) => {
          const isUnlocked = unlockedTiers.has(tier.id);
          return (
            <div key={tier.id} className={`tier-column ${isUnlocked ? "is-unlocked" : ""}`}>
              <div className="tier-top">
                <span className="tier-price tabular-num">${tier.priceUsd}</span>
                <span className="tier-sandbox-note">
                  {locale === "zh" ? "沙盒模拟 · 无真实扣款" : "Sandbox · No real charge"}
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
                  ? `沙盒解锁 $${tier.priceUsd} 定向守护 ${matchedBuddy.nameZh}`
                  : `Try $${tier.priceUsd} upgrade for ${matchedBuddy.name}`}
              </button>
            </div>
          );
        })}
      </div>

      {/* Directed Shelter Split Ledger */}
      <div className="ledger-panel">
        <div className="ledger-head">
          <div>
            <h3 className="ledger-title">
              {locale === "zh" ? "透明定向分账账本（沙盒）" : "Directed shelter care ledger (Sandbox)"}
            </h3>
            <p className="ledger-sub">
              {locale === "zh"
                ? `100% 纯数字藏品，零物流仓储成本；按混合支付通道费（2.4% + $0.18，如 $2 扣 $0.23 / $3 扣 $0.25 / $5 扣 $0.30）扣除后，净额全部定向计入 ${matchedBuddy.nameZh} 的照护目标。`
                : `100% digital keepsakes with zero shipping overhead. After blended local e-wallet/card rail fees (2.4% + $0.18: $0.23 on $2, $0.25 on $3, $0.30 on $5), net proceeds route directly to ${matchedBuddy.name}'s care goals.`}
            </p>
          </div>
          <div className="ledger-totals">
            <span className="tabular-num ledger-net-value">${totalNet.toFixed(2)}</span>
            <span className="ledger-net-label">
              {locale === "zh"
                ? `净定向支持（总额 $${totalGross.toFixed(2)}）`
                : `Net directed (of $${totalGross.toFixed(2)} gross)`}
            </span>
          </div>
        </div>

        {ledger.length === 0 ? (
          <p className="ledger-empty">
            {locale === "zh"
              ? "点击上方任意一个 $2 / $3 / $5 数字藏品，即可查看实时分账拆分并立即看到藏卡和云客厅变化。"
              : "Select any $2, $3, or $5 digital keepsake above to inspect the fee breakdown and see your PawCard and Living Room transform right away."}
          </p>
        ) : (
          <div className="ledger-table-wrap">
            <table className="ledger-table">
              <thead>
                <tr>
                  <th>{locale === "zh" ? "时间" : "Time"}</th>
                  <th>{locale === "zh" ? "数字藏品" : "Digital keepsake"}</th>
                  <th>{locale === "zh" ? "定向受助" : "Directed buddy"}</th>
                  <th>{locale === "zh" ? "通道费估算" : "Est. rail fee"}</th>
                  <th>{locale === "zh" ? "服务器费" : "Photo server"}</th>
                  <th>{locale === "zh" ? "净额入账" : "Net to buddy"}</th>
                </tr>
              </thead>
              <tbody>
                {ledger.map((row) => (
                  <tr key={row.id}>
                    <td className="tabular-num">{row.timestamp}</td>
                    <td>{locale === "zh" ? row.tierLabelZh : row.tierLabelEn}</td>
                    <td>{locale === "zh" ? row.buddyNameZh : row.buddyNameEn}</td>
                    <td className="tabular-num">${row.railFeeUsd.toFixed(2)}</td>
                    <td className="tabular-num">${row.infraUsd.toFixed(3)}</td>
                    <td className="tabular-num ledger-positive">${row.netToShelterUsd.toFixed(2)}</td>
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
