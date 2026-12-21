import type { Locale, MatchedShelterBuddy } from "../types";
import { PetMediaAvatar } from "./LivePetCard";

interface LookalikeSectionProps {
  matches: MatchedShelterBuddy[];
  selectedBuddyId: string;
  extraFundingByBuddy: Record<string, number>;
  locale: Locale;
  onSelectBuddy: (id: string) => void;
  onJumpToSupport: () => void;
}

export function LookalikeSection({
  matches,
  selectedBuddyId,
  extraFundingByBuddy,
  locale,
  onSelectBuddy,
  onJumpToSupport,
}: LookalikeSectionProps) {
  const activeMatch =
    matches.find((m) => m.buddy.id === selectedBuddyId) ?? matches[0];

  if (!activeMatch) return null;

  const { buddy } = activeMatch;
  const extraUsd = extraFundingByBuddy[buddy.id] ?? 0;

  // Distribute extra simulated support across care items cleanly
  let remainingExtra = extraUsd;
  const computedItems = buddy.careItems.map((item) => {
    const gap = Math.max(0, item.goalUsd - item.fundedUsd);
    const added = Math.min(gap, remainingExtra);
    remainingExtra = Math.max(0, remainingExtra - added);
    const current = Number((item.fundedUsd + added).toFixed(2));
    return { ...item, currentUsd: current };
  });

  const topThree = matches.slice(0, 3);

  return (
    <section id="lookalike" className="content-section" aria-labelledby="lookalike-heading">
      <div className="section-head">
        <div>
          <h2 id="lookalike-heading" className="section-title">
            {locale === "zh"
              ? "同款缘分雷达：遇见最需要被看见的它"
              : "Meet your lookalike shelter buddy waiting longest"}
          </h2>
          <p className="section-desc">
            {locale === "zh"
              ? "根据毛色与性格相近度，优先把大龄、深色毛发或等待更久的小伙伴带到你眼前。"
              : "Matched by coat warmth and personality, while giving extra visibility to senior and dark-coated pets who wait longest."}
          </p>
        </div>

        {/* Non-button segmented selector for top 3 matches */}
        <div
          className="segmented-control compact"
          role="tablist"
          aria-label={locale === "zh" ? "最契合的收容所小伙伴" : "Top shelter matches"}
        >
          {topThree.map((m) => {
            const isSelected = m.buddy.id === buddy.id;
            return (
              <button
                key={m.buddy.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                className={`segment-item ${isSelected ? "is-active" : ""}`}
                onClick={() => onSelectBuddy(m.buddy.id)}
              >
                {locale === "zh" ? m.buddy.nameZh : m.buddy.name} ·{" "}
                <span className="tabular-num">{Math.round(m.matchScore * 100)}%</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="lookalike-panel">
        <div className="lookalike-portrait-col">
          <div className="lookalike-portrait-frame">
            <PetMediaAvatar
              petId={buddy.id}
              name={locale === "zh" ? buddy.nameZh : buddy.name}
              species={buddy.species}
              palette={buddy.palette}
              traits={buddy.traits}
              locale={locale}
            />
          </div>
          <p className="rule4b-caption">
            {locale === "zh"
              ? "原创演示档案 · 体验预览"
              : "Original companion profile · Preview mode"}
          </p>
        </div>

        <div className="lookalike-details-col">
          <div className="lookalike-title-row">
            <div>
              <h3 className="buddy-name">
                {locale === "zh" ? buddy.nameZh : buddy.name}
              </h3>
              <p className="buddy-meta">
                {locale === "zh"
                  ? `${buddy.coatNoteZh} · ${buddy.shelterRegionZh}`
                  : `${buddy.coatNoteEn} · ${buddy.shelterRegion}`}
              </p>
            </div>
            <div className="match-readout">
              <span className="tabular-num match-percent">
                {Math.round(activeMatch.matchScore * 100)}%
              </span>
              <span className="match-sublabel">
                {locale === "zh"
                  ? `已等待 ${buddy.waitDays} 天`
                  : `Waiting ${buddy.waitDays} days`}
              </span>
            </div>
          </div>

          <p className="buddy-story">{locale === "zh" ? buddy.storyZh : buddy.storyEn}</p>
        </div>

        <div className="lookalike-care-col">
          <div className="care-list">
            <h4 className="care-list-title">
              {locale === "zh" ? "分项守护心愿" : "Itemized digital care goals"}
            </h4>
            {computedItems.map((item) => {
              const pct = Math.min(100, Math.round((item.currentUsd / item.goalUsd) * 100));
              return (
                <div key={item.id} className="care-row">
                  <div className="care-row-head">
                    <span>{locale === "zh" ? item.labelZh : item.labelEn}</span>
                    <span className="tabular-num">
                      {locale === "zh"
                        ? `${item.currentUsd.toFixed(0)} / ${item.goalUsd} 美元`
                        : `$${item.currentUsd.toFixed(0)} / $${item.goalUsd}`}
                    </span>
                  </div>
                  <div className="meter-track">
                    <div className="meter-fill fill-meadow" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>

          <div className="lookalike-actions">
            <button type="button" className="btn-primary" onClick={onJumpToSupport}>
              {locale === "zh"
                ? `用 2–5 美元数字藏品定向守护 ${buddy.nameZh}`
                : `Support ${buddy.name} with a $2–$5 keepsake`}
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
