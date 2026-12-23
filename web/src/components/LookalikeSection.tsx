import type { Locale, MatchedShelterBuddy } from "../types";
import { PetMediaAvatar } from "./LivePetCard";

interface LookalikeSectionProps {
  matches: MatchedShelterBuddy[];
  selectedBuddyId: string;
  extraFundingByBuddy: Record<string, number>;
  allowCrossSpecies: boolean;
  locale: Locale;
  onToggleCrossSpecies: () => void;
  onSelectBuddy: (id: string) => void;
  onJumpToSupport: () => void;
  onJumpToRoom: () => void;
}

function getCareProgressTier(pct: number): "low" | "mid" | "high" {
  if (pct < 35) return "low";
  if (pct < 70) return "mid";
  return "high";
}

function splitParenthetical(text: string): { main: string; paren: string | null } {
  const match = text.match(/^(.*?)([（(][^）)]+[）)])$/);
  if (!match) return { main: text, paren: null };
  return { main: match[1].trimEnd(), paren: match[2] };
}

export function LookalikeSection({
  matches,
  selectedBuddyId,
  extraFundingByBuddy,
  allowCrossSpecies,
  locale,
  onToggleCrossSpecies,
  onSelectBuddy,
  onJumpToSupport,
  onJumpToRoom,
}: LookalikeSectionProps) {
  const activeMatch =
    matches.find((m) => m.buddy.id === selectedBuddyId) ?? matches[0];

  if (!activeMatch) return null;

  const { buddy } = activeMatch;
  const extraUsd = extraFundingByBuddy[buddy.id] ?? 0;

  let remainingExtra = extraUsd;
  const computedItems = buddy.careItems.map((item) => {
    const gap = Math.max(0, item.goalUsd - item.fundedUsd);
    const added = Math.min(gap, remainingExtra);
    remainingExtra = Math.max(0, remainingExtra - added);
    const current = Number((item.fundedUsd + added).toFixed(2));
    return { ...item, currentUsd: current };
  });

  const topThree = matches.slice(0, 3);
  const colorPct = Math.round(activeMatch.colorSimilarity * 100);
  const traitPct = Math.round(activeMatch.traitSimilarity * 100);

  return (
    <section id="lookalikes" className="workbench-pane" aria-labelledby="lookalike-heading">
      <div className="pane-header">
        <div>
          <h1 id="lookalike-heading" className="pane-title">
            {locale === "zh"
              ? "寻亲匹配：遇见最需要被看见的同款毛孩"
              : "Meet your lookalike shelter buddy waiting longest"}
          </h1>
          <p className="pane-subtitle">
            {locale === "zh"
              ? "默认严格按同物种、毛色与性格优先匹配，把大龄、深色毛发或等待更久的小伙伴带到你眼前。"
              : "Same-species priority by default, matching coat warmth and temperament to spotlight senior and long-stay shelter companions."}
          </p>
        </div>

        <div className="lookalike-header-controls">
          <button
            type="button"
            className={`cross-species-btn ${allowCrossSpecies ? "is-on" : ""}`}
            aria-pressed={allowCrossSpecies}
            data-testid="cross-species-toggle"
            onClick={onToggleCrossSpecies}
          >
            <span className="cross-species-label">
              <span className="cross-species-dot" aria-hidden="true" />
              {locale === "zh" ? "跨物种找伴" : "Cross-species matching"}
            </span>
            <span className="cross-species-pill" aria-hidden="true">
              {locale === "zh"
                ? allowCrossSpecies
                  ? "已开启"
                  : "关"
                : allowCrossSpecies
                ? "ON"
                : "OFF"}
            </span>
          </button>

          <div
            className="segmented-control compact lookalike-buddy-switcher"
            role="radiogroup"
            aria-label={locale === "zh" ? "最契合的收容所小伙伴" : "Top shelter matches"}
          >
            {topThree.map((m) => {
              const isSelected = m.buddy.id === buddy.id;
              const spTag =
                m.buddy.species === "cat"
                  ? locale === "zh"
                    ? "猫"
                    : "Cat"
                  : locale === "zh"
                  ? "狗"
                  : "Dog";
              return (
                <button
                  key={m.buddy.id}
                  type="button"
                  role="radio"
                  aria-checked={isSelected}
                  data-buddy-id={m.buddy.id}
                  data-buddy-species={m.buddy.species}
                  className={`segment-item ${isSelected ? "is-active" : ""}`}
                  onClick={() => onSelectBuddy(m.buddy.id)}
                >
                  <span className="buddy-chip-name">
                    {locale === "zh" ? m.buddy.nameZh : m.buddy.name}
                  </span>
                  <span className="buddy-chip-meta">
                    <span className="chip-species-tag">{spTag}</span>
                    <span className="tabular-num">{Math.round(m.matchScore * 100)}%</span>
                  </span>
                </button>
              );
            })}
          </div>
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
              eager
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
              <h2 className="buddy-name">
                {locale === "zh" ? buddy.nameZh : buddy.name}
              </h2>
              <p className="buddy-meta">
                {(() => {
                  const regionText = locale === "zh" ? buddy.shelterRegionZh : buddy.shelterRegion;
                  const { main, paren } = splitParenthetical(regionText);
                  return (
                    <>
                      <span>{locale === "zh" ? buddy.coatNoteZh : buddy.coatNoteEn}</span>
                      {" · "}
                      <span>{main}</span>
                      {paren && (
                        <>
                          {locale === "en" ? " " : ""}
                          <span className="nowrap-token">{paren}</span>
                        </>
                      )}
                    </>
                  );
                })()}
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

          <div className="affinity-strip">
            <div className="affinity-item">
              <div className="care-row-head">
                <span>{locale === "zh" ? "毛色契合度" : "Coat warmth match"}</span>
                <span className="tabular-num">{colorPct}%</span>
              </div>
              <div className="meter-track">
                <div className="meter-fill fill-coral" style={{ width: `${colorPct}%` }} />
              </div>
            </div>
            <div className="affinity-item">
              <div className="care-row-head">
                <span>{locale === "zh" ? "性格默契度" : "Temperament harmony"}</span>
                <span className="tabular-num">{traitPct}%</span>
              </div>
              <div className="meter-track">
                <div className="meter-fill fill-honey" style={{ width: `${traitPct}%` }} />
              </div>
            </div>
          </div>

          <div className="lookalike-room-link">
            <button type="button" className="btn-secondary" onClick={onJumpToRoom}>
              {locale === "zh" ? (
                <>
                  去同框纪念室与 <span className="nowrap-token">{buddy.nameZh}</span> 合影互动 →
                </>
              ) : (
                <>
                  Visit <span className="nowrap-token">{buddy.name}</span> in Keepsake Room →
                </>
              )}
            </button>
          </div>
        </div>

        <div className="lookalike-care-col">
          <div className="care-list">
            <h2 className="care-list-title">
              {locale === "zh" ? "分项守护心愿" : "Itemized digital care goals"}
            </h2>
            {computedItems.map((item) => {
              const pct = Math.min(100, Math.round((item.currentUsd / item.goalUsd) * 100));
              const careTier = getCareProgressTier(pct);
              return (
                <div key={item.id} className="care-row">
                  <div className="care-row-head">
                    <span>{locale === "zh" ? item.labelZh : item.labelEn}</span>
                    <span className="care-amount-group tabular-num">
                      <span>
                        {locale === "zh"
                          ? `${item.currentUsd.toFixed(0)} / ${item.goalUsd} 美元`
                          : `$${item.currentUsd.toFixed(0)} / $${item.goalUsd}`}
                      </span>
                      <span className={`care-pct-pill is-care-${careTier}`}>{pct}%</span>
                    </span>
                  </div>
                  <div className={`meter-track care-meter-track is-care-${careTier}`}>
                    <div
                      className={`meter-fill fill-care-${careTier}`}
                      data-care-tier={careTier}
                      data-care-pct={pct}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          <div className="lookalike-actions">
            <button type="button" className="btn-primary" onClick={onJumpToSupport}>
              {locale === "zh" ? (
                <>
                  用 <span className="nowrap-token">2–5 美元</span>数字藏品定向守护{" "}
                  <span className="nowrap-token">{buddy.nameZh}</span>
                </>
              ) : (
                <>
                  Support <span className="nowrap-token">{buddy.name}</span> with a{" "}
                  <span className="nowrap-token">$2–$5</span> keepsake
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
