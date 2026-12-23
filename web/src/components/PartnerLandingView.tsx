import { useEffect, useRef, useState } from "react";
import {
  SYNTHETIC_FILM_SAMPLES,
  resolveSyntheticFilmSample,
  type SampleFilmSpecies,
} from "../data/mediaSlots";
import type { Locale, ShelterBuddy } from "../types";
import { PetMediaAvatar, usePrefersReducedMotion } from "./LivePetCard";

interface PartnerLandingViewProps {
  buddy: ShelterBuddy;
  locale: Locale;
  onEnterStudio: () => void;
  onJumpToSupport: () => void;
}

function splitParenthetical(text: string): { main: string; paren: string | null } {
  const match = text.match(/^(.*?)([（(][^）)]+[）)])$/);
  if (!match) return { main: text, paren: null };
  return { main: match[1].trimEnd(), paren: match[2] };
}

export function PartnerLandingView({
  buddy,
  locale,
  onEnterStudio,
  onJumpToSupport,
}: PartnerLandingViewProps) {
  const prefersReduced = usePrefersReducedMotion();
  const [selectedSampleSpecies, setSelectedSampleSpecies] = useState<SampleFilmSpecies>(() =>
    buddy.species === "dog" ? "dog" : "cat"
  );
  const [videoFailed, setVideoFailed] = useState(false);
  const [posterFailed, setPosterFailed] = useState(false);
  const [retryCount, setRetryCount] = useState(0);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    setSelectedSampleSpecies(buddy.species === "dog" ? "dog" : "cat");
  }, [buddy.species]);

  const resolvedSample = resolveSyntheticFilmSample(selectedSampleSpecies);
  const activeSample = resolvedSample.slot;
  const isDogSample = resolvedSample.actualSpecies === "dog";
  const hasBothSamples = SYNTHETIC_FILM_SAMPLES.cat.ready && SYNTHETIC_FILM_SAMPLES.dog.ready;

  useEffect(() => {
    setVideoFailed(false);
    setPosterFailed(false);
  }, [activeSample.id]);

  const displayName = locale === "zh" ? buddy.nameZh : buddy.name;
  const displayCoat = locale === "zh" ? buddy.coatNoteZh : buddy.coatNoteEn;
  const displayRegion = locale === "zh" ? buddy.shelterRegionZh : buddy.shelterRegion;
  const displayStory = locale === "zh" ? buddy.storyZh : buddy.storyEn;
  const regionParts = splitParenthetical(displayRegion);
  const isStaticPreview = prefersReduced || videoFailed;

  const handleSelectSampleSpecies = (species: SampleFilmSpecies) => {
    if (species === selectedSampleSpecies) return;
    setSelectedSampleSpecies(species);
    setVideoFailed(false);
    setPosterFailed(false);
  };

  const handleRetryMedia = () => {
    setVideoFailed(false);
    setPosterFailed(false);
    setRetryCount((c) => c + 1);
  };

  const handleReplay = () => {
    const el = videoRef.current;
    if (!el) return;
    el.currentTime = 0;
    void el.play().catch(() => {});
  };

  return (
    <section
      id="partner-demo"
      className="workbench-pane partner-pane"
      aria-labelledby="partner-heading"
      data-testid="partner-landing-view"
    >
      <div className="pane-header partner-pane-head">
        <div>
          <p className="partner-eyebrow" data-testid="partner-illustrative-badge">
            {locale === "zh"
              ? "原创示例演示 · 开放核验救助站入驻"
              : "Illustrative Preview · Open for Verified Shelter Onboarding"}
          </p>
          <h1 id="partner-heading" className="pane-title">
            {locale === "zh"
              ? "合作救助站公开档案示范页与授权说明"
              : "Shelter Partner Showcase & Public Profile Authorization"}
          </h1>
          <p className="pane-subtitle">
            {locale === "zh"
              ? "扫描寻亲明信片二维码即可直达本页。正式签署书面授权前，本页仅展示原创示例伙伴与原创合成示范短片，绝不抓取第三方网站，也不含任何外部竞赛图库。"
              : "Scanning a PawCard keepsake postcard lands right here. Until written shelter authorization is signed, only original illustrative profiles and synthetic sample clips appear—zero scraping and zero third-party dataset photos."}
          </p>
        </div>

        <div className="partner-head-actions">
          <button
            type="button"
            className="btn-primary compact-btn"
            data-testid="partner-enter-studio"
            onClick={onEnterStudio}
          >
            {locale === "zh" ? "进入制卡工坊体验 →" : "Open PawCard Studio →"}
          </button>
          <button
            type="button"
            className="btn-secondary compact-btn"
            onClick={onJumpToSupport}
          >
            {locale === "zh" ? "查看守护支持说明" : "View support preview"}
          </button>
        </div>
      </div>

      <div className="partner-grid">
        {/* Left: Original Illustrative Companion + 4s Synthetic Sample Film */}
        <div className="partner-showcase-col">
          <article className="partner-card" data-testid="partner-sample-card">
            <div className="partner-card-top">
              <div className="partner-avatar-box">
                <PetMediaAvatar
                  petId={buddy.id}
                  name={displayName}
                  species={buddy.species}
                  palette={buddy.palette}
                  traits={buddy.traits}
                  locale={locale}
                  eager
                />
              </div>
              <div className="partner-card-meta">
                <span className="partner-demo-pill">
                  {locale === "zh" ? "原创示例档案 · 非真实挂牌" : "Illustrative Demo · Not a Live Listing"}
                </span>
                <h2 className="partner-buddy-name">{displayName}</h2>
                <p className="partner-buddy-sub">
                  <span>{displayCoat}</span>
                  {" · "}
                  <span>{regionParts.main}</span>
                  {regionParts.paren && (
                    <>
                      {locale === "en" ? " " : ""}
                      <span className="nowrap-token">{regionParts.paren}</span>
                    </>
                  )}
                </p>
                <p className="partner-wait-pill">
                  {locale === "zh"
                    ? `示例等待时长：${buddy.waitDays} 天`
                    : `Illustrative wait time: ${buddy.waitDays} days`}
                </p>
                <p className="partner-buddy-story">{displayStory}</p>
              </div>
            </div>
          </article>

          <article className="partner-video-card" data-testid="partner-sample-film-card">
            <div className="partner-video-head">
              <div>
                <h2 className="partner-section-title">
                  {locale === "zh"
                    ? "4 秒原创合成双宠示范短片"
                    : "4s Original Synthetic Dual-Pet Sample Film"}
                </h2>
                <p className="partner-section-sub">
                  {isDogSample
                    ? locale === "zh"
                      ? "静音循环预览 · 纯原创合成狗狗示范，未引用任何真实救助动物照片。"
                      : "Muted looping preview · Original synthetic sample dogs with zero real rescue photos."
                    : locale === "zh"
                    ? "静音循环预览 · 纯原创合成猫咪示范，未引用任何真实救助动物照片。"
                    : "Muted looping preview · Original synthetic sample cats with zero real rescue photos."}
                </p>
              </div>
              <div className="partner-video-controls">
                {hasBothSamples && (
                  <div
                    className="mini-mode-pills"
                    role="group"
                    aria-label={
                      locale === "zh"
                        ? "切换双猫或双狗示范短片"
                        : "Switch dual-cat or dual-dog sample film"
                    }
                  >
                    <button
                      type="button"
                      className={`mini-mode-pill ${!isDogSample ? "is-active" : ""}`}
                      aria-pressed={!isDogSample}
                      data-testid="partner-sample-species-cat"
                      onClick={() => handleSelectSampleSpecies("cat")}
                    >
                      {locale === "zh" ? "双猫样片" : "Dual-cat"}
                    </button>
                    <button
                      type="button"
                      className={`mini-mode-pill ${isDogSample ? "is-active" : ""}`}
                      aria-pressed={isDogSample}
                      data-testid="partner-sample-species-dog"
                      onClick={() => handleSelectSampleSpecies("dog")}
                    >
                      {locale === "zh" ? "双狗样片" : "Dual-dog"}
                    </button>
                  </div>
                )}
                {!prefersReduced && !videoFailed && (
                  <button
                    type="button"
                    className="btn-secondary compact-btn"
                    data-testid="partner-sample-replay"
                    onClick={handleReplay}
                  >
                    {locale === "zh" ? "重播 4 秒样片" : "Replay 4s clip"}
                  </button>
                )}
              </div>
            </div>

            <div className={`partner-video-frame ${posterFailed ? "is-offline-fallback" : ""}`}>
              {posterFailed ? (
                <div
                  className="sample-offline-card"
                  role="status"
                  data-testid="partner-sample-offline-fallback"
                >
                  <svg
                    viewBox="0 0 48 48"
                    width="36"
                    height="36"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <rect x="6" y="10" width="36" height="28" rx="6" />
                    <path d="M18 20l12 4-12 4v-8z" fill="currentColor" opacity="0.22" />
                    <path d="M10 34l8-8 6 5 5-4 9 7" opacity="0.55" />
                  </svg>
                  <p className="sample-offline-title">
                    {locale === "zh"
                      ? "示范短片暂不可用（离线或网络受限）"
                      : "Sample clip temporarily unavailable offline"}
                  </p>
                  <p className="sample-offline-desc">
                    {isDogSample
                      ? locale === "zh"
                        ? "连网后可查看 4 秒原创合成双狗示范，其余救助档案与体验功能不受影响。"
                        : "Reconnect to preview the 4s original synthetic dual-dog sample; all profile and studio tools stay ready."
                      : locale === "zh"
                      ? "连网后可查看 4 秒原创合成双猫示范，其余救助档案与体验功能不受影响。"
                      : "Reconnect to preview the 4s original synthetic dual-cat sample; all profile and studio tools stay ready."}
                  </p>
                  <button
                    type="button"
                    className="btn-secondary compact-btn"
                    onClick={handleRetryMedia}
                  >
                    {locale === "zh" ? "重新加载样片" : "Retry sample"}
                  </button>
                </div>
              ) : isStaticPreview ? (
                <>
                  <img
                    key={`partner-poster-${activeSample.id}-${retryCount}`}
                    src={activeSample.posterUrl}
                    alt={
                      isDogSample
                        ? locale === "zh"
                          ? "两只原创示范狗狗在暖阳沙发上相伴的静帧预览"
                          : "Still preview of two original synthetic sample dogs resting on a sunlit sofa"
                        : locale === "zh"
                        ? "两只原创示范猫咪在暖阳沙发上相伴的静帧预览"
                        : "Still preview of two original synthetic sample cats resting on a sunlit sofa"
                    }
                    width={activeSample.width}
                    height={activeSample.height}
                    className="partner-sample-media"
                    data-testid="partner-sample-film-poster"
                    data-sample-species={resolvedSample.actualSpecies}
                    onError={() => setPosterFailed(true)}
                  />
                  <span className="partner-video-chip" data-testid="partner-sample-film-chip">
                    {locale === "zh"
                      ? "原创合成样片 · 静态预览"
                      : "Original sample · Static preview"}
                  </span>
                </>
              ) : (
                <>
                  <video
                    key={`partner-video-${activeSample.id}-${retryCount}`}
                    ref={videoRef}
                    className="partner-sample-media"
                    data-testid="partner-sample-film-video"
                    data-sample-species={resolvedSample.actualSpecies}
                    width={activeSample.width}
                    height={activeSample.height}
                    poster={activeSample.posterUrl}
                    autoPlay
                    loop
                    muted
                    playsInline
                    preload="auto"
                    aria-label={
                      isDogSample
                        ? locale === "zh"
                          ? "4 秒原创合成双狗合拍示范短片（静音循环）"
                          : "4-second original synthetic dual-dog sample film (muted loop)"
                        : locale === "zh"
                        ? "4 秒原创合成双猫合拍示范短片（静音循环）"
                        : "4-second original synthetic dual-cat sample film (muted loop)"
                    }
                    onError={() => setVideoFailed(true)}
                  >
                    <source src={activeSample.webmUrl} type="video/webm" />
                    <source
                      src={activeSample.mp4Url}
                      type="video/mp4"
                      onError={() => setVideoFailed(true)}
                    />
                  </video>
                  <span className="partner-video-chip" data-testid="partner-sample-film-chip">
                    {isDogSample
                      ? locale === "zh"
                        ? "原创合成双狗样片 · 静音 4 秒"
                        : "Original dual-dog sample · 4s muted"
                      : locale === "zh"
                      ? "原创合成双猫样片 · 静音 4 秒"
                      : "Original dual-cat sample · 4s muted"}
                  </span>
                </>
              )}
            </div>
          </article>
        </div>

        {/* Right: Shelter Authorization Protocol & Onboarding Checklist */}
        <aside className="partner-protocol-col" aria-labelledby="partner-protocol-heading">
          <div className="partner-protocol-card">
            <h2 id="partner-protocol-heading" className="partner-section-title">
              {locale === "zh"
                ? "合作救助站上线与授权三步承诺"
                : "Three-Step Shelter Partner Authorization Protocol"}
            </h2>
            <p className="partner-section-sub">
              {locale === "zh"
                ? "所有真实待领养档案仅在救助站书面确认后才可替换上线，基础展示永久零收费、零抽成。"
                : "Real adoptable listings replace illustrative cards only after signed written shelter consent—always zero listing fees and zero adoption commissions."}
            </p>

            <ol className="partner-steps-list">
              <li>
                <strong>
                  {locale === "zh" ? "1. 救助机构身份核验" : "1. Institutional Verification"}
                </strong>
                <span>
                  {locale === "zh"
                    ? "仅面向合规公益救助站与认证收容机构开放，拒绝个人私账号挂牌。"
                    : "Open strictly to registered rescues and verified shelters—never personal accounts."}
                </span>
              </li>
              <li>
                <strong>
                  {locale === "zh"
                    ? "2. 公开档案书面授权与 48 小时撤回"
                    : "2. Written Public-Profile Consent & 48h Removal"}
                </strong>
                <span>
                  {locale === "zh"
                    ? "仅展示救助站主动指定的 5–10 条公开非隐私档案，醒目署名并回链官方领养入口；随时发邮件可在 48 小时内下架。"
                    : "Only 5–10 shelter-selected public profiles (zero personal contact data), visibly credited and linked back to the shelter's official adoption channel, with guaranteed removal within 48 hours of notice."}
                </span>
              </li>
              <li>
                <strong>
                  {locale === "zh"
                    ? "3. 持牌直达分账与领养自动关闭"
                    : "3. Direct Licensed Split Payouts & Auto-Close"}
                </strong>
                <span>
                  {locale === "zh"
                    ? "可选守护心意经持牌支付渠道直达救助站子账户，毛孩领养后自动关闭入口并公开脱敏拨款回执。"
                    : "Optional supporter perks route via licensed payment splits straight to the shelter's sub-account, auto-close upon adoption, and publish redacted payout receipts."}
                </span>
              </li>
            </ol>

            <div className="partner-contact-box">
              <p className="partner-contact-copy">
                {locale === "zh"
                  ? "欢迎合规公益救助站联系我们获取双语授权回执并预约上线演示。"
                  : "Verified rescues interested in a zero-fee pilot can request our bilingual authorization checklist anytime."}
              </p>
              <a
                href={
                  locale === "zh"
                    ? "mailto:hi@breakneo.cv?subject=%E7%88%AA%E8%BF%B9%E8%97%8F%E5%8D%A1%E6%95%91%E5%8A%A9%E7%AB%99%E5%85%AC%E7%9B%8A%E5%90%88%E4%BD%9C%E6%8E%88%E6%9D%83"
                    : "mailto:hi@breakneo.cv?subject=PawCard%20Shelter%20Partner%20Authorization"
                }
                className="btn-primary compact-btn partner-mailto-btn"
              >
                {locale === "zh" ? "邮件申请救助站免费入驻" : "Request zero-fee partner onboarding"}
              </a>
            </div>
          </div>
        </aside>
      </div>
    </section>
  );
}
