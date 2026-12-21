import { useEffect, useState } from "react";
import { MEDIA_ASSETS_ENABLED, PET_MEDIA_SLOTS, ROOM_PROP_SLOTS } from "../data/mediaSlots";
import type { CoatPalette, Locale, PersonalityTraits, PetProfile, PhotoFrameStyle, Species, TierId } from "../types";

export function usePrefersReducedMotion(): boolean {
  const [prefersReduced, setPrefersReduced] = useState<boolean>(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
      return false;
    }
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  });

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onChange = (e: MediaQueryListEvent) => setPrefersReduced(e.matches);
    setPrefersReduced(mq.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  return prefersReduced;
}

interface PetSvgProps {
  species: Species;
  palette: CoatPalette;
  traits: PersonalityTraits;
  locale?: Locale;
  animated?: boolean;
  className?: string;
}

export function PetIllustrationSvg({
  species,
  palette,
  traits,
  locale = "en",
  animated = true,
  className = "",
}: PetSvgProps) {
  const wagDuration = `${Math.max(0.65, 2.4 - (traits.goofy / 100) * 1.6).toFixed(2)}s`;
  const blushOpacity = (0.14 + (traits.cuddly / 100) * 0.34).toFixed(2);
  const earTilt = ((traits.shy - 50) / 50) * 9; // positive = gently shy ear angle
  const eyeScale = traits.goofy > 70 ? 1.12 : 1.0;

  return (
    <svg
      viewBox="0 0 280 280"
      className={`pet-avatar-svg ${animated ? "is-living" : ""} ${className}`}
      role="img"
      aria-label={
        locale === "zh"
          ? species === "cat"
            ? "猫咪动态立绘"
            : "狗狗动态立绘"
          : `${species} companion illustration`
      }
    >
      {/* Sunlit botanical backdrop circle */}
      <circle cx="140" cy="148" r="108" fill={palette.secondary} opacity="0.65" />
      <circle cx="140" cy="148" r="88" fill={palette.secondary} opacity="0.5" />

      {/* Wagging tail */}
      <g
        className={animated ? "pet-tail" : ""}
        style={{
          transformOrigin: "194px 196px",
          animationDuration: wagDuration,
        }}
      >
        {species === "cat" ? (
          <path
            d="M188 198 C228 192, 242 152, 224 128 C216 118, 206 124, 211 136 C220 154, 209 178, 184 184"
            fill="none"
            stroke={palette.primary}
            strokeWidth="15"
            strokeLinecap="round"
          />
        ) : (
          <path
            d="M192 194 C222 182, 236 156, 228 138"
            fill="none"
            stroke={palette.primary}
            strokeWidth="17"
            strokeLinecap="round"
          />
        )}
      </g>

      {/* Breathing body group */}
      <g className={animated ? "pet-body-breathe" : ""}>
        <ellipse cx="140" cy="204" rx="64" ry="50" fill={palette.primary} />
        <ellipse cx="140" cy="212" rx="34" ry="32" fill={palette.secondary} />

        {/* Little front paws */}
        <ellipse cx="112" cy="240" rx="16" ry="11" fill={palette.secondary} stroke={palette.accent} strokeWidth="2" />
        <ellipse cx="168" cy="240" rx="16" ry="11" fill={palette.secondary} stroke={palette.accent} strokeWidth="2" />

        {/* Head + Ears */}
        <g transform={`translate(0, ${traits.shy > 70 ? 5 : 0})`}>
          {/* Ears */}
          {species === "cat" ? (
            <>
              <g transform={`rotate(${-earTilt} 96 86)`}>
                <polygon points="82,112 92,48 132,84" fill={palette.primary} />
                <polygon points="92,102 98,64 122,86" fill={palette.secondary} opacity="0.8" />
              </g>
              <g transform={`rotate(${earTilt} 184 86)`}>
                <polygon points="198,112 188,48 148,84" fill={palette.primary} />
                <polygon points="188,102 182,64 158,86" fill={palette.secondary} opacity="0.8" />
              </g>
            </>
          ) : (
            <>
              <g transform={`rotate(${14 + earTilt} 86 112)`}>
                <ellipse cx="78" cy="116" rx="22" ry="44" fill={palette.accent} opacity="0.92" />
              </g>
              <g transform={`rotate(${-(14 + earTilt)} 194 112)`}>
                <ellipse cx="202" cy="116" rx="22" ry="44" fill={palette.accent} opacity="0.92" />
              </g>
            </>
          )}

          {/* Face oval */}
          <ellipse cx="140" cy="124" rx="62" ry="54" fill={palette.primary} />

          {/* Forehead gentle stripe / marking */}
          <path
            d="M128 76 Q140 94 152 76"
            fill="none"
            stroke={palette.accent}
            strokeWidth="4"
            strokeLinecap="round"
            opacity="0.45"
          />

          {/* Muzzle */}
          <ellipse cx="140" cy="142" rx="30" ry="22" fill={palette.secondary} />

          {/* Cheeks driven by Cuddly */}
          <ellipse cx="101" cy="134" rx="12" ry="7.5" fill="#D95B38" opacity={blushOpacity} />
          <ellipse cx="179" cy="134" rx="12" ry="7.5" fill="#D95B38" opacity={blushOpacity} />

          {/* Blinking eyes */}
          <g className={animated ? "pet-eyes-blink" : ""} style={{ transformOrigin: "140px 118px" }}>
            <circle cx="116" cy="118" r={7.5 * eyeScale} fill="#182A22" />
            <circle cx="164" cy="118" r={7.5 * eyeScale} fill="#182A22" />
            <circle cx="118.5" cy="115.5" r="2.6" fill="#FFFFFF" />
            <circle cx="166.5" cy="115.5" r="2.6" fill="#FFFFFF" />
          </g>

          {/* Whiskers for cats */}
          {species === "cat" && (
            <g stroke={palette.accent} strokeWidth="2" strokeLinecap="round" opacity="0.55">
              <line x1="72" y1="132" x2="96" y2="136" />
              <line x1="70" y1="142" x2="95" y2="142" />
              <line x1="208" y1="132" x2="184" y2="136" />
              <line x1="210" y1="142" x2="185" y2="142" />
            </g>
          )}

          {/* Nose & Smile */}
          <ellipse cx="140" cy="136" rx="7.5" ry="5.5" fill={palette.accent} />
          <path
            d={
              traits.goofy > 72
                ? "M130 144 Q140 156 150 144"
                : "M131 144 Q135.5 149 140 144 Q144.5 149 149 144"
            }
            fill="none"
            stroke={palette.accent}
            strokeWidth="2.8"
            strokeLinecap="round"
          />

          {/* Goofy little tongue peek when very playful */}
          {traits.goofy > 75 && (
            <ellipse cx="140" cy="153" rx="5.5" ry="6.5" fill="#E6776B" />
          )}
        </g>
      </g>
    </svg>
  );
}

interface PetMediaAvatarProps {
  petId: string;
  name: string;
  species: Species;
  palette: CoatPalette;
  traits: PersonalityTraits;
  locale: Locale;
  eager?: boolean;
  className?: string;
}

/**
 * Drop-in photorealistic pet media slot:
 * Renders a looping muted photorealistic portrait video (with WebP poster & reduced-motion
 * respect) when `MEDIA_ASSETS_ENABLED` is enabled and asset files exist under `web/public/media/`,
 * falling back seamlessly to `PetIllustrationSvg`.
 */
export function PetMediaAvatar({
  petId,
  name,
  species,
  palette,
  traits,
  locale,
  eager = false,
  className = "",
}: PetMediaAvatarProps) {
  const prefersReduced = usePrefersReducedMotion();
  const [videoFailed, setVideoFailed] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setVideoFailed(false);
    setImgFailed(false);
  }, [petId]);

  const slot = MEDIA_ASSETS_ENABLED ? PET_MEDIA_SLOTS[petId] : undefined;

  if (slot && !imgFailed) {
    if (prefersReduced || videoFailed) {
      return (
        <img
          src={slot.portraitUrl}
          alt={locale === "zh" ? `${name} 的实拍肖像` : `${name} portrait`}
          width={slot.width}
          height={slot.height}
          fetchPriority={eager ? "high" : undefined}
          loading={eager ? undefined : "lazy"}
          className={`pet-media-visual ${className}`}
          onError={() => setImgFailed(true)}
        />
      );
    }

    return (
      <video
        key={slot.id}
        className={`pet-media-visual ${className}`}
        width={slot.width}
        height={slot.height}
        poster={slot.portraitUrl}
        autoPlay
        loop
        muted
        playsInline
        preload={eager ? "auto" : "metadata"}
        {...(!eager ? ({ loading: "lazy" } as Record<string, string>) : {})}
        aria-label={locale === "zh" ? `${name} 的动态肖像` : `${name} living portrait`}
        onError={() => setVideoFailed(true)}
      >
        <source src={slot.loopWebmUrl} type="video/webm" />
        <source src={slot.loopMp4Url} type="video/mp4" onError={() => setVideoFailed(true)} />
      </video>
    );
  }

  return (
    <PetIllustrationSvg
      species={species}
      palette={palette}
      traits={traits}
      locale={locale}
      className={className}
    />
  );
}

interface LivePetCardProps {
  pet: PetProfile;
  locale: Locale;
  unlockedTiers: Set<TierId>;
  matchedBuddyName?: string;
  photoFrameStyle?: PhotoFrameStyle;
}

export function LivePetCard({
  pet,
  locale,
  unlockedTiers,
  matchedBuddyName,
  photoFrameStyle = "rounded",
}: LivePetCardProps) {
  const prefersReduced = usePrefersReducedMotion();
  const hasSeasonal = unlockedTiers.has("seasonal_frame");
  const hasDecor = unlockedTiers.has("cozy_decor");
  const hasGuardian = unlockedTiers.has("guardian_seal");
  const displayName = pet.name || (locale === "zh" ? "我的毛孩" : "My Companion");
  const sourceCaption = locale === "zh" ? pet.sourceLabelZh ?? pet.sourceLabel : pet.sourceLabel;
  const isLocalVideo = pet.mediaType === "video" && Boolean(pet.videoObjectUrl);
  const isLocalGif = pet.mediaType === "gif" && Boolean(pet.videoObjectUrl);

  const traitSummary =
    pet.traits.goofy >= pet.traits.shy && pet.traits.goofy >= pet.traits.cuddly
      ? locale === "zh"
        ? "元气玩乐派"
        : "Playful Spirit"
      : pet.traits.cuddly >= pet.traits.shy
      ? locale === "zh"
        ? "粘人小暖炉"
        : "Warm Cuddlebug"
      : locale === "zh"
      ? "温柔慢热派"
      : "Gentle Observer";

  return (
    <article
      className={`pawcard-sheet ${hasSeasonal ? "has-seasonal-frame" : ""}`}
      aria-label={locale === "zh" ? `${displayName} 的爪迹活体藏卡` : `${displayName} collectible PawCard`}
    >
      <div className="pawcard-header">
        <div>
          <p className="pawcard-subtitle">
            {locale === "zh" ? "爪迹活体藏卡" : "Keepsake"} · {traitSummary}
          </p>
          <h2 className="pawcard-pet-name">{displayName}</h2>
        </div>

        <div
          className="swatch-row"
          role="img"
          aria-label={locale === "zh" ? "提取的毛色色板" : "Extracted coat palette"}
        >
          <span className="swatch-dot" aria-hidden="true" style={{ backgroundColor: pet.palette.primary }} />
          <span className="swatch-dot" aria-hidden="true" style={{ backgroundColor: pet.palette.secondary }} />
          <span className="swatch-dot" aria-hidden="true" style={{ backgroundColor: pet.palette.accent }} />
        </div>
      </div>

      <div className="pawcard-stage">
        {hasSeasonal && MEDIA_ASSETS_ENABLED && ROOM_PROP_SLOTS["prop-blossom-frame"] ? (
          <img
            src={ROOM_PROP_SLOTS["prop-blossom-frame"].imageUrl}
            alt=""
            aria-hidden="true"
            width={ROOM_PROP_SLOTS["prop-blossom-frame"].width}
            height={ROOM_PROP_SLOTS["prop-blossom-frame"].height}
            className="blossom-frame-overlay"
          />
        ) : (
          hasSeasonal && (
            <div className="seasonal-petals" aria-hidden="true">
              <span className="petal petal-1" />
              <span className="petal petal-2" />
              <span className="petal petal-3" />
              <span className="petal petal-4" />
            </div>
          )
        )}

        {isLocalVideo && pet.videoObjectUrl ? (
          <div className={`pawcard-hybrid-stage is-frame-${photoFrameStyle}`}>
            <div className={`pawcard-photo-frame is-${photoFrameStyle}`}>
              {prefersReduced && pet.photoDataUrl ? (
                <img
                  src={pet.photoDataUrl}
                  alt={locale === "zh" ? `${displayName} 的本地短片首帧预览` : `${displayName} local clip still preview`}
                  className="pawcard-user-photo"
                />
              ) : (
                <video
                  key={pet.videoObjectUrl}
                  src={pet.videoObjectUrl}
                  poster={pet.photoDataUrl ?? undefined}
                  muted
                  loop
                  autoPlay
                  playsInline
                  className="pawcard-user-video"
                  aria-label={locale === "zh" ? `${displayName} 的本地实拍活体短片` : `${displayName} local live pet clip`}
                />
              )}
            </div>
          </div>
        ) : isLocalGif && pet.videoObjectUrl ? (
          <div className={`pawcard-hybrid-stage is-frame-${photoFrameStyle}`}>
            <div className={`pawcard-photo-frame is-${photoFrameStyle}`}>
              <img
                src={prefersReduced && pet.photoDataUrl ? pet.photoDataUrl : pet.videoObjectUrl}
                alt={locale === "zh" ? `${displayName} 的本地动图预览` : `${displayName} local animated preview`}
                className="pawcard-user-photo"
              />
            </div>
          </div>
        ) : pet.photoDataUrl ? (
          <div className={`pawcard-hybrid-stage is-frame-${photoFrameStyle}`}>
            <div className={`pawcard-photo-frame is-${photoFrameStyle} has-ken-burns`}>
              <img
                src={pet.photoDataUrl}
                alt={locale === "zh" ? `${displayName} 的本地照片预览` : `${displayName} local photo preview`}
                className="pawcard-user-photo is-ken-burns"
              />
              <span className="photo-shimmer-glaze" aria-hidden="true" />
            </div>
          </div>
        ) : (
          <PetMediaAvatar
            petId={pet.id}
            name={displayName}
            species={pet.species}
            palette={pet.palette}
            traits={pet.traits}
            locale={locale}
            eager
          />
        )}

        {hasDecor && matchedBuddyName && (
          <div
            className="card-paired-ribbon"
            data-testid="card-paired-badge"
            aria-label={
              locale === "zh"
                ? `专属双宠印记：${displayName} 与 ${matchedBuddyName}`
                : `Paired keepsake badge: ${displayName} & ${matchedBuddyName}`
            }
          >
            <span>
              ♥ {displayName} &amp; {matchedBuddyName}
            </span>
          </div>
        )}

        {hasGuardian && (
          <div
            className="guardian-wax-seal"
            aria-label={locale === "zh" ? "已解锁 30 天守护印章" : "30-Day Guardian Seal unlocked"}
          >
            <span>{locale === "zh" ? "30天" : "30-DAY"}</span>
            <strong>{locale === "zh" ? "守护印章" : "GUARDIAN"}</strong>
          </div>
        )}
      </div>

      <div className="pawcard-traits">
        <div className="trait-meter">
          <div className="trait-meter-head">
            <span>{locale === "zh" ? "调皮活力" : "Goofy"}</span>
            <span className="tabular-num">{pet.traits.goofy}%</span>
          </div>
          <div className="meter-track">
            <div className="meter-fill fill-coral" style={{ width: `${pet.traits.goofy}%` }} />
          </div>
        </div>
        <div className="trait-meter">
          <div className="trait-meter-head">
            <span>{locale === "zh" ? "害羞慢热" : "Shy"}</span>
            <span className="tabular-num">{pet.traits.shy}%</span>
          </div>
          <div className="meter-track">
            <div className="meter-fill fill-meadow" style={{ width: `${pet.traits.shy}%` }} />
          </div>
        </div>
        <div className="trait-meter">
          <div className="trait-meter-head">
            <span>{locale === "zh" ? "粘人贴贴" : "Cuddly"}</span>
            <span className="tabular-num">{pet.traits.cuddly}%</span>
          </div>
          <div className="meter-track">
            <div className="meter-fill fill-honey" style={{ width: `${pet.traits.cuddly}%` }} />
          </div>
        </div>
      </div>

      <footer className="pawcard-footer">
        <span>
          {matchedBuddyName
            ? locale === "zh"
              ? `同款缘分小伙伴：${matchedBuddyName}`
              : `Paired with shelter buddy ${matchedBuddyName}`
            : sourceCaption}
        </span>
        <span className="privacy-note">
          {locale === "zh" ? "本地生成 · 照片零上传" : "Crafted locally · Zero upload"}
        </span>
      </footer>
    </article>
  );
}
