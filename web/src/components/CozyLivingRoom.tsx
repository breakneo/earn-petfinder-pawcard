import { useEffect, useState, type CSSProperties } from "react";
import { PET_PRESETS } from "../data/companions";
import {
  MEDIA_ASSETS_ENABLED,
  PET_MEDIA_SLOTS,
  resolveRoomHotspots,
  resolveRoomSceneMedia,
  resolveSpeciesPair,
} from "../data/mediaSlots";
import { getRoomDialogue, petAudio } from "../lib/petAudio";
import type {
  Locale,
  PetProfile,
  RoomInteractionKey,
  RoomSceneKey,
  RoomVoiceKey,
  ShelterBuddy,
  TierId,
} from "../types";
import { usePrefersReducedMotion } from "./LivePetCard";

interface CozyLivingRoomProps {
  userPet: PetProfile;
  matchedBuddy: ShelterBuddy;
  unlockedTiers: Set<TierId>;
  locale: Locale;
  isRainy: boolean;
  lampOn: boolean;
  roomScene: RoomSceneKey;
  soundEnabled: boolean;
  activeInteraction: RoomInteractionKey;
  interactionCount: number;
  isActionSettled: boolean;
  postcardSaved: boolean;
  onToggleSound: () => void;
  onTriggerInteraction: (action: RoomInteractionKey, source?: "hotspot" | "toolbar") => void;
  onPostcardSaved: () => void;
  onJumpToSupport?: () => void;
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

export function CozyLivingRoom({
  userPet,
  matchedBuddy,
  unlockedTiers,
  locale,
  isRainy,
  lampOn,
  roomScene,
  soundEnabled,
  activeInteraction,
  interactionCount,
  isActionSettled,
  postcardSaved,
  onToggleSound,
  onTriggerInteraction,
  onPostcardSaved,
  onJumpToSupport,
}: CozyLivingRoomProps) {
  const prefersReduced = usePrefersReducedMotion();
  const [backdropVideoFailed, setBackdropVideoFailed] = useState(false);
  const [activeSpeaker, setActiveSpeaker] = useState<"a" | "b" | null>(null);

  const hasDecor = unlockedTiers.has("cozy_decor");
  const hasGuardian = unlockedTiers.has("guardian_seal");

  const speciesPair = resolveSpeciesPair(userPet.species, matchedBuddy.species);
  const sceneMedia = resolveRoomSceneMedia(roomScene, speciesPair);
  const hotspots = resolveRoomHotspots(roomScene, speciesPair, isRainy);

  const isCustomUpload = Boolean(userPet.photoDataUrl || userPet.videoObjectUrl);
  const showShowcaseBadge = sceneMedia.isFallbackPreview || isCustomUpload;

  // Preserve dark rainy evening mood during treat/play/pat instead of flashing sunny daylight
  const isRainyActionOverlay =
    isRainy &&
    (roomScene === "room-sunny-treat" ||
      roomScene === "room-sunny-play" ||
      roomScene === "room-sunny-pat");
  const needsTwilightGrade =
    sceneMedia.needsTwilightGrade || (isRainyActionOverlay && !lampOn);
  const needsRainyWarmGrade = isRainyActionOverlay && lampOn;
  const showRainStreakVeil = isRainy && (needsTwilightGrade || needsRainyWarmGrade);
  const showLampDimmer = isRainy && !lampOn && sceneMedia.needsTwilightGrade;
  const showLampAura = (isRainy && lampOn) || (hasGuardian && (!isRainy || lampOn));

  useEffect(() => {
    setBackdropVideoFailed(false);
  }, [roomScene, speciesPair]);

  useEffect(() => {
    return () => {
      petAudio.stopAll();
    };
  }, []);

  const matchedPreset = PET_PRESETS.find((p) => p.id === userPet.id);
  const isPresetDefaultName =
    matchedPreset &&
    (userPet.name === matchedPreset.name || userPet.name === matchedPreset.nameZh);
  const userPetNameEn = isPresetDefaultName
    ? matchedPreset.name
    : userPet.name || "Mochi";
  const userPetNameZh = isPresetDefaultName
    ? matchedPreset.nameZh ?? matchedPreset.name
    : userPet.name || "麻薯";

  const displayUserName = locale === "zh" ? userPetNameZh : userPetNameEn;
  const displayBuddyName = locale === "zh" ? matchedBuddy.nameZh : matchedBuddy.name;

  const userAvatarSrc =
    userPet.photoDataUrl ?? PET_MEDIA_SLOTS[userPet.id]?.portraitUrl ?? null;
  const buddyAvatarSrc = PET_MEDIA_SLOTS[matchedBuddy.id]?.portraitUrl ?? null;

  const userSpeciesTag =
    userPet.species === "cat"
      ? locale === "zh"
        ? "猫咪"
        : "Cat"
      : locale === "zh"
      ? "狗狗"
      : "Dog";
  const buddySpeciesTag =
    matchedBuddy.species === "cat"
      ? locale === "zh"
        ? "猫咪"
        : "Cat"
      : locale === "zh"
      ? "狗狗"
      : "Dog";

  const dialogueStateKey = (() => {
    if (interactionCount === 0) return "idle" as const;
    if (activeInteraction === "rainy") {
      if (!isRainy) return "sunny-return" as const;
      return lampOn ? ("rainy" as const) : ("rainy-off" as const);
    }
    return activeInteraction;
  })();

  const dialogue = getRoomDialogue(dialogueStateKey, userPet.species, matchedBuddy.species);

  const isDogPair = speciesPair === "dog-dog";

  const showcaseBadgeText = (() => {
    if (isCustomUpload) {
      return locale === "zh"
        ? `示范陪伴剧场 · ${displayUserName} 与 ${displayBuddyName}`
        : `Showcase theater · ${displayUserName} & ${displayBuddyName}`;
    }
    return locale === "zh"
      ? "样片预览 · 示范陪伴剧场"
      : "Sample preview · Showcase theater";
  })();

  const momentCaption = (() => {
    if (postcardSaved) {
      return locale === "zh"
        ? "已保存此刻的高清云客厅明信片。"
        : "Saved a 16:9 postcard snapshot of your Mini Cozy Living Room.";
    }
    if (interactionCount === 0) {
      return locale === "zh"
        ? "点击画面中的食盆、毛线球、抱枕或落地暖灯，即可触发双毛孩互动与对话。"
        : "Click the treat bowl, companions, cushion, or floor lamp to start a moment.";
    }
    if (isActionSettled && activeInteraction !== "rainy") {
      if (activeInteraction === "treat") {
        return locale === "zh"
          ? `${displayUserName} 与 ${displayBuddyName} 享受完零食，又惬意地回到客厅小憩。`
          : `${displayUserName} and ${displayBuddyName} finished their treats and settled back in.`;
      }
      if (activeInteraction === "play") {
        return locale === "zh"
          ? `${displayUserName} 与 ${displayBuddyName} 追完毛线球，正趴回地毯慢慢歇口气。`
          : `${displayUserName} and ${displayBuddyName} wrapped up their yarn-ball chase and relaxed.`;
      }
      return locale === "zh"
        ? `${displayUserName} 与 ${displayBuddyName} 在轻抚安抚后进入安稳小憩状态。`
        : `${displayUserName} and ${displayBuddyName} settled into a calm post-pat rest.`;
    }
    if (activeInteraction === "rainy") {
      if (isRainy && !lampOn) {
        return locale === "zh"
          ? `落地暖灯已轻轻关上，${displayUserName} 与 ${displayBuddyName} 在幽静蓝调雨夜中安稳入睡。`
          : `The floor lamp clicked off as ${displayUserName} and ${displayBuddyName} drifted into a quiet twilight rain nap.`;
      }
      return isRainy
        ? locale === "zh"
          ? `窗外下起小雨，落地暖灯亮了起来，${displayUserName} 与 ${displayBuddyName} 一起听雨取暖。`
          : `The floor lamp clicked on as soft rain tapped the window around ${displayUserName} and ${displayBuddyName}.`
        : locale === "zh"
        ? `午后阳光重新洒满木地板，${displayUserName} 与 ${displayBuddyName} 惬意地晒着太阳。`
        : `Golden afternoon sunlight returned across the room for ${displayUserName} and ${displayBuddyName}.`;
    }
    if (activeInteraction === "treat") {
      return isDogPair
        ? locale === "zh"
          ? `食盆里添上了香喷喷的肉干与骨头饼干，${displayUserName} 和 ${displayBuddyName} 摇着尾巴一起分享。`
          : `Crunchy jerky treats landed in the bowl as ${displayUserName} and ${displayBuddyName} wagged happily.`
        : locale === "zh"
        ? `食盆里添上了香喷喷的小零食，${displayUserName} 开心得和 ${displayBuddyName} 一起分享。`
        : `Tasty treats landed in the ceramic bowl, and ${displayUserName} happily shared with ${displayBuddyName}.`;
    }
    if (activeInteraction === "pat") {
      return isDogPair
        ? locale === "zh"
          ? `轻轻挠着耳朵和下巴，${displayUserName} 和 ${displayBuddyName} 舒服得轻轻喘气犯起困。`
          : `Gentle ear rubs sent ${displayUserName} and ${displayBuddyName} into a warm, content rest.`
        : locale === "zh"
        ? `温柔轻抚抱枕旁的毛孩，${displayUserName} 和 ${displayBuddyName} 舒服地放慢呼吸准备打盹。`
        : `Soft chin scratches sent ${displayUserName} and ${displayBuddyName} into a cozy rest.`;
    }
    return locale === "zh"
      ? `圆滚滚的毛线球滚过地毯，${displayUserName} 兴奋地邀约 ${displayBuddyName} 一起扑球逗玩。`
      : `A bouncy yarn ball rolled across the room as ${displayUserName} invited ${displayBuddyName} to chase.`;
  })();

  const handleAction = (action: RoomInteractionKey, source: "hotspot" | "toolbar" = "toolbar") => {
    let voiceKey: RoomVoiceKey | null = action;
    if (action === "rainy") {
      if (source === "hotspot") {
        voiceKey = isRainy && lampOn ? "rainy-off" : "rainy";
      } else {
        voiceKey = isRainy ? null : "rainy";
      }
    }

    onTriggerInteraction(action, source);
    if (voiceKey) {
      void petAudio.playInteraction(voiceKey, locale, {
        soundEnabled,
        speciesA: userPet.species,
        speciesB: matchedBuddy.species,
        onSpeakerChange: setActiveSpeaker,
      });
    } else {
      petAudio.stopAll();
      setActiveSpeaker(null);
    }
  };

  const handleToggleSoundClick = () => {
    if (soundEnabled) {
      petAudio.stopAll();
      setActiveSpeaker(null);
    }
    onToggleSound();
  };

  const handleSnapPostcard = async () => {
    const exportW = 1920;
    const exportH = 1080;
    const out = document.createElement("canvas");
    out.width = exportW;
    out.height = exportH;
    const ctx = out.getContext("2d");
    if (!ctx) return;

    const backdropImg = await loadImage(sceneMedia.posterUrl);
    if (backdropImg) {
      const iw = backdropImg.naturalWidth || backdropImg.width;
      const ih = backdropImg.naturalHeight || backdropImg.height;
      const srcRatio = iw / ih;
      const dstRatio = exportW / exportH;
      let sx = 0;
      let sy = 0;
      let sw = iw;
      let sh = ih;
      if (srcRatio > dstRatio) {
        sw = ih * dstRatio;
        sx = (iw - sw) / 2;
      } else {
        sh = iw / dstRatio;
        sy = (ih - sh) / 2;
      }
      ctx.save();
      if (needsTwilightGrade) {
        ctx.filter = "brightness(0.54) contrast(1.12) saturate(0.72) hue-rotate(-14deg)";
      } else if (needsRainyWarmGrade) {
        ctx.filter = "brightness(0.72) contrast(1.06) saturate(0.84) hue-rotate(-6deg)";
      }
      ctx.drawImage(backdropImg, sx, sy, sw, sh, 0, 0, exportW, exportH);
      ctx.restore();
    } else {
      ctx.fillStyle = isRainy ? "#242F3B" : "#F7F5EE";
      ctx.fillRect(0, 0, exportW, exportH);
    }

    if (hasDecor) {
      const wash = ctx.createLinearGradient(0, 0, exportW * 0.72, exportH * 0.72);
      wash.addColorStop(0, "rgba(255, 224, 152, 0.28)");
      wash.addColorStop(0.5, "rgba(255, 228, 168, 0.10)");
      wash.addColorStop(1, "rgba(255, 228, 168, 0)");
      ctx.fillStyle = wash;
      ctx.fillRect(0, 0, exportW, exportH);
    }

    if (showLampAura) {
      const lx = exportW * 0.93;
      const ly = exportH * 0.29;
      const glow = ctx.createRadialGradient(lx, ly, 24, lx, ly, 280);
      glow.addColorStop(0, hasGuardian ? "rgba(255, 212, 112, 0.58)" : "rgba(255, 206, 114, 0.40)");
      glow.addColorStop(1, "rgba(255, 212, 126, 0)");
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(lx, ly, 280, 0, Math.PI * 2);
      ctx.fill();
    }

    // $3 Paired Keepsake Badge rendered onto exported room postcard
    if (hasDecor) {
      const badgeW = 430;
      const badgeH = 74;
      const bx = exportW - badgeW - 44;
      const by = exportH - 132 - badgeH - 22;
      ctx.save();
      drawRoundedRect(ctx, bx, by, badgeW, badgeH, 37);
      ctx.fillStyle = "rgba(251, 247, 236, 0.94)";
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = "#D99326";
      ctx.stroke();

      ctx.fillStyle = userPet.palette.primary;
      ctx.beginPath();
      ctx.arc(bx + 36, by + badgeH / 2, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = matchedBuddy.palette.primary;
      ctx.beginPath();
      ctx.arc(bx + 58, by + badgeH / 2, 11, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "#182A22";
      ctx.font = "700 22px 'Plus Jakarta Sans', sans-serif";
      ctx.fillText(
        `${displayUserName} ♥ ${displayBuddyName}`,
        bx + 84,
        by + 33,
        badgeW - 104
      );
      ctx.fillStyle = "#8B5A12";
      ctx.font = "600 17px 'Plus Jakarta Sans', sans-serif";
      ctx.fillText(
        locale === "zh" ? "专属双宠印记" : "Paired Keepsake Badge",
        bx + 84,
        by + 57,
        badgeW - 104
      );
      ctx.restore();
    }

    // Translucent postcard footer strip
    ctx.fillStyle = "rgba(24, 42, 34, 0.80)";
    ctx.fillRect(0, exportH - 132, exportW, 132);
    ctx.fillStyle = "#FBFBF7";
    ctx.font = "700 30px 'Fraunces', Georgia, serif";
    ctx.fillText(
      locale === "zh"
        ? `爪迹迷你云客厅 · ${userPetNameZh} 与 ${matchedBuddy.nameZh}`
        : `PawCard Cozy Living Room · ${userPetNameEn} & ${matchedBuddy.name}`,
      56,
      exportH - 76
    );
    ctx.fillStyle = "rgba(251, 251, 247, 0.9)";
    ctx.font = "500 24px 'Plus Jakarta Sans', sans-serif";
    ctx.fillText(
      `${displayUserName}: "${dialogue.a[locale]}"   ${displayBuddyName}: "${dialogue.b[locale]}"`,
      56,
      exportH - 34,
      exportW - 112
    );

    const link = document.createElement("a");
    const slug =
      (userPet.name || "pet")
        .toLowerCase()
        .replace(/[^a-z0-9\u4e00-\u9fa5]+/g, "-")
        .replace(/^-+|-+$/g, "") || "pet";
    link.download = `pawcard-cozy-room-${slug}.png`;
    link.href = out.toDataURL("image/png");
    link.click();

    onPostcardSaved();
  };

  return (
    <section id="room" className="workbench-pane room-pane" aria-labelledby="room-heading">
      <div className="pane-header room-pane-head">
        <div>
          <h1 id="room-heading" className="pane-title">
            {locale === "zh" ? "迷你云客厅" : "Mini Cozy Living Room"}
          </h1>
          <p className="pane-subtitle">
            {locale === "zh"
              ? `${displayUserName} 与同款伙伴 ${displayBuddyName} 正在客厅相伴，点击画面中的食盆、毛线球、抱枕或落地暖灯即可互动。`
              : `${displayUserName} and ${displayBuddyName} are hanging out together. Click the bowl, companions, cushion, or floor lamp to interact.`}
          </p>
        </div>

        <div className="room-head-actions">
          <button
            type="button"
            className={`sound-toggle-btn ${soundEnabled ? "is-on" : ""}`}
            aria-pressed={soundEnabled}
            data-testid="room-sound-toggle"
            onClick={handleToggleSoundClick}
          >
            <svg
              className="sound-icon"
              viewBox="0 0 24 24"
              width="18"
              height="18"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
              {soundEnabled ? (
                <>
                  <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
                  <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
                </>
              ) : (
                <>
                  <line x1="22" y1="9" x2="16" y2="15" />
                  <line x1="16" y1="9" x2="22" y2="15" />
                </>
              )}
            </svg>
            <span>
              {soundEnabled
                ? locale === "zh"
                  ? "声音：已开启"
                  : "Sound: On"
                : locale === "zh"
                ? "声音：静音"
                : "Sound: Muted"}
            </span>
          </button>

          <button
            type="button"
            className="btn-secondary compact-btn"
            onClick={() => void handleSnapPostcard()}
          >
            {locale === "zh" ? "保存客厅明信片" : "Snap room postcard"}
          </button>

          {onJumpToSupport && (
            <button
              type="button"
              className="btn-secondary compact-btn room-support-shortcut"
              onClick={onJumpToSupport}
            >
              {locale === "zh" ? "点亮装扮与守护 →" : "Unlock perks & care →"}
            </button>
          )}
        </div>
      </div>

      <div className="room-stage-shell">
        <div
          className={`room-stage-frame ${isRainy ? "is-rainy" : "is-sunny"} ${
            lampOn ? "is-lamp-on" : "is-lamp-off"
          } ${hasDecor ? "has-sunbeam-decor" : ""} ${
            hasGuardian ? "has-guardian-halo" : ""
          } ${needsTwilightGrade ? "is-twilight-graded" : ""} ${
            needsRainyWarmGrade ? "is-rainy-action-graded" : ""
          } is-interaction-${activeInteraction}`}
          data-scene={roomScene}
          data-pair={speciesPair}
          data-fallback-preview={sceneMedia.isFallbackPreview ? "true" : "false"}
          data-custom-upload={isCustomUpload ? "true" : "false"}
          data-interaction={activeInteraction}
          data-rainy={isRainy ? "true" : "false"}
          data-lamp-on={lampOn ? "true" : "false"}
          data-has-paired-badge={hasDecor ? "true" : "false"}
          data-has-lamp-aura={showLampAura ? "true" : "false"}
        >
          {/* Full-bleed 16:9 native real-scene backdrop with smooth fade-in transition */}
          {MEDIA_ASSETS_ENABLED &&
            (prefersReduced || backdropVideoFailed || !sceneMedia.hasVideo || !sceneMedia.mp4Url ? (
              <img
                key={`${roomScene}-${sceneMedia.posterUrl}`}
                src={sceneMedia.posterUrl}
                alt={
                  locale === "zh"
                    ? isRainy
                      ? lampOn
                        ? "雨夜暖灯开启时的温馨客厅实景"
                        : "雨夜落地灯关闭后的静谧客厅实景"
                      : "午后阳光洒满地毯的温馨客厅实景"
                    : isRainy
                    ? lampOn
                      ? "Cozy living room lit by the rainy evening floor lamp"
                      : "Quiet twilight living room with floor lamp switched off"
                    : "Sunlit cozy living room with woven oval rug"
                }
                width={sceneMedia.width}
                height={sceneMedia.height}
                fetchPriority="high"
                className="room-backdrop-media is-fade-in"
              />
            ) : (
              <video
                key={`${roomScene}-${sceneMedia.mp4Url}`}
                className="room-backdrop-media is-fade-in"
                width={sceneMedia.width}
                height={sceneMedia.height}
                poster={sceneMedia.posterUrl}
                autoPlay
                loop
                muted
                playsInline
                preload="auto"
                aria-hidden="true"
                onError={() => setBackdropVideoFailed(true)}
              >
                {sceneMedia.webmUrl && <source src={sceneMedia.webmUrl} type="video/webm" />}
                <source
                  src={sceneMedia.mp4Url}
                  type="video/mp4"
                  onError={() => setBackdropVideoFailed(true)}
                />
              </video>
            ))}

          {/* Rainy night soft ambient twilight wash (zero indoor diagonal rain stripes) */}
          {showRainStreakVeil && (
            <div
              className={`room-rain-veil ${needsTwilightGrade ? "is-dark-night" : "is-warm-rain"}`}
              aria-hidden="true"
            />
          )}

          {/* Soft feathered lamp-extinguish dimmer for cc/dd lamp-off so lampshade clearly turns dark */}
          {showLampDimmer && (
            <div className="room-lamp-dimmer" data-testid="room-lamp-dimmer" aria-hidden="true" />
          )}

          {/* $3 Golden Sunbeam Wash (clearly visible golden window shaft in sunny, warm hearth tint in rainy) */}
          {hasDecor && (
            <div
              className={`room-sunbeam-wash ${isRainy ? "is-rainy-tint" : ""}`}
              data-testid="room-sunbeam-wash"
              aria-hidden="true"
            />
          )}

          {/* $5 Guardian Floor Lamp Golden Aura — visible in BOTH sunny AND rainy modes! */}
          {showLampAura && (
            <div
              className={`room-lamp-aura ${hasGuardian ? "is-guardian" : ""}`}
              data-testid="room-lamp-aura"
              aria-hidden="true"
            />
          )}

          {/* Honest Showcase / Sample Preview Disclosure Badge (never pretends a golden retriever is a black cat) */}
          {showShowcaseBadge && (
            <div className="room-showcase-badge" data-testid="room-showcase-badge">
              <span className="showcase-avatars" aria-hidden="true">
                {userAvatarSrc ? (
                  <img src={userAvatarSrc} alt="" className="showcase-avatar-img" />
                ) : (
                  <span
                    className="showcase-avatar-dot"
                    style={{ backgroundColor: userPet.palette.primary }}
                  />
                )}
                {buddyAvatarSrc ? (
                  <img src={buddyAvatarSrc} alt="" className="showcase-avatar-img" />
                ) : (
                  <span
                    className="showcase-avatar-dot"
                    style={{ backgroundColor: matchedBuddy.palette.primary }}
                  />
                )}
              </span>
              <span className="showcase-badge-text">{showcaseBadgeText}</span>
            </div>
          )}

          {/* $3 Unlocked Paired Keepsake Badge rendered in Living Room DOM */}
          {hasDecor && (
            <div
              className="room-paired-badge"
              data-testid="room-paired-badge"
              aria-label={
                locale === "zh"
                  ? `专属双宠印记：${displayUserName} 与 ${displayBuddyName}`
                  : `Paired keepsake badge for ${displayUserName} and ${displayBuddyName}`
              }
            >
              <span className="paired-badge-swatches" aria-hidden="true">
                <span
                  className="paired-badge-dot"
                  style={{ backgroundColor: userPet.palette.primary }}
                />
                <span
                  className="paired-badge-dot"
                  style={{ backgroundColor: matchedBuddy.palette.primary }}
                />
              </span>
              <span className="paired-badge-copy">
                <strong>
                  {displayUserName} ♥ {displayBuddyName}
                </strong>
                <span>{locale === "zh" ? "专属双宠印记" : "Paired Keepsake"}</span>
              </span>
            </div>
          )}

          {/* Transient interactive visual effects tied to active interaction */}
          {interactionCount > 0 && !isActionSettled && activeInteraction === "treat" && (
            <div key={`treat-${interactionCount}`} className="room-fx-layer fx-treat" aria-hidden="true">
              <span className="fx-particle fx-p1">♥</span>
              <span className="fx-particle fx-p2">✦</span>
              <span className="fx-particle fx-p3">♥</span>
            </div>
          )}

          {interactionCount > 0 && !isActionSettled && activeInteraction === "pat" && (
            <div key={`pat-${interactionCount}`} className="room-fx-layer fx-pat" aria-hidden="true">
              <span className="pat-breath-halo" />
              <span className="fx-particle fx-zzz1">♡</span>
              <span className="fx-particle fx-zzz2">♡</span>
              {sceneMedia.isPatFallback && (
                <span className="pat-mood-pill" data-testid="room-pat-mood-pill">
                  {locale === "zh" ? "轻抚安抚中 · 柔和呼吸微光" : "Gentle pat · Cozy rest glow"}
                </span>
              )}
            </div>
          )}

          {interactionCount > 0 && !isActionSettled && activeInteraction === "play" && (
            <div key={`play-${interactionCount}`} className="room-fx-layer fx-play" aria-hidden="true">
              <span className="play-yarn-arc" />
              <span className="fx-particle fx-spark1">✦</span>
              <span className="fx-particle fx-spark2">✦</span>
            </div>
          )}

          {/* 4 Center-Anchored Scene Hotspots (44x44px hit target, zero PPT boxes!) */}
          <div className="room-hotspots-layer">
            {hotspots.map((spot) => {
              const isLamp = spot.id === "lamp";
              const isActive =
                (isLamp && lampOn) ||
                (!isLamp && interactionCount > 0 && !isActionSettled && activeInteraction === spot.action);
              const visibleLabel =
                isLamp && isRainy
                  ? lampOn
                    ? locale === "zh"
                      ? "关落地灯"
                      : "Lamp off"
                    : locale === "zh"
                    ? "开落地灯"
                    : "Lamp on"
                  : spot.label[locale];
              const accessibleLabel =
                isLamp && isRainy
                  ? lampOn
                    ? locale === "zh"
                      ? "关落地灯：关闭雨夜落地暖灯"
                      : "Lamp off: switch off the rainy evening floor lamp"
                    : locale === "zh"
                    ? "开落地灯：重新点亮雨夜落地暖灯"
                    : "Lamp on: switch on the rainy evening floor lamp"
                  : spot.ariaLabel[locale];
              return (
                <button
                  key={spot.id}
                  type="button"
                  className={`room-hotspot hotspot-${spot.id} ${
                    spot.tooltipAlign === "left" ? "tooltip-left" : "tooltip-top"
                  } ${isActive ? "is-active" : ""}`}
                  style={
                    {
                      "--cx": `${spot.cxPct}%`,
                      "--cy": `${spot.cyPct}%`,
                      zIndex: spot.zIndex,
                    } as CSSProperties
                  }
                  aria-label={accessibleLabel}
                  aria-pressed={isLamp ? lampOn : undefined}
                  data-hotspot={spot.id}
                  data-action={spot.action}
                  data-cx={spot.cxPct}
                  data-cy={spot.cyPct}
                  onClick={() => handleAction(spot.action, "hotspot")}
                >
                  <span className="hotspot-beacon" aria-hidden="true" />
                  <span className="hotspot-label">{visibleLabel}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Dual Companion Dialogue Overlay with Pet Avatars & Clear Species Attribution */}
        <div
          className="room-dialogue-overlay"
          aria-live="polite"
          data-dialogue-scene={dialogueStateKey}
          data-dialogue-pair={speciesPair}
          data-testid="room-dialogue-bubbles"
        >
          <div className={`dialogue-bubble is-speaker-a ${activeSpeaker === "a" ? "is-speaking" : ""}`}>
            <span className="speaker-name">
              {userAvatarSrc ? (
                <img src={userAvatarSrc} alt="" aria-hidden="true" className="speaker-avatar" />
              ) : (
                <span className="speaker-dot dot-coral" aria-hidden="true" />
              )}
              <span className="speaker-title">{displayUserName}</span>
              <span className="speaker-role-chip">{userSpeciesTag}</span>
              {activeSpeaker === "a" && <span className="speaker-wave" aria-hidden="true" />}
            </span>
            <p className="speaker-line">{dialogue.a[locale]}</p>
          </div>
          <div className={`dialogue-bubble is-speaker-b ${activeSpeaker === "b" ? "is-speaking" : ""}`}>
            <span className="speaker-name">
              {buddyAvatarSrc ? (
                <img src={buddyAvatarSrc} alt="" aria-hidden="true" className="speaker-avatar" />
              ) : (
                <span className="speaker-dot dot-meadow" aria-hidden="true" />
              )}
              <span className="speaker-title">{displayBuddyName}</span>
              <span className="speaker-role-chip">{buddySpeciesTag}</span>
              {activeSpeaker === "b" && <span className="speaker-wave" aria-hidden="true" />}
            </span>
            <p className="speaker-line">{dialogue.b[locale]}</p>
          </div>
        </div>

        {/* Compact Bottom Action Toolbar + Single-line Moment Status */}
        <div className="room-bottom-bar">
          <div
            className="room-toolbar"
            role="toolbar"
            aria-label={locale === "zh" ? "客厅互动操作" : "Living room actions"}
          >
            <button
              type="button"
              className={`room-tool-btn ${
                activeInteraction === "treat" && interactionCount > 0 && !isActionSettled ? "is-recent" : ""
              }`}
              onClick={() => handleAction("treat", "toolbar")}
            >
              {locale === "zh" ? "投喂小零食" : "Offer treat"}
            </button>
            <button
              type="button"
              className={`room-tool-btn ${
                activeInteraction === "pat" && interactionCount > 0 && !isActionSettled ? "is-recent" : ""
              }`}
              onClick={() => handleAction("pat", "toolbar")}
            >
              {locale === "zh" ? "轻抚安睡" : "Gentle pat"}
            </button>
            <button
              type="button"
              className={`room-tool-btn ${
                activeInteraction === "play" && interactionCount > 0 && !isActionSettled ? "is-recent" : ""
              }`}
              onClick={() => handleAction("play", "toolbar")}
            >
              {locale === "zh" ? "毛线球逗玩" : "Roll yarn ball"}
            </button>
            <button
              type="button"
              className={`room-tool-btn ${isRainy ? "is-toggled" : ""}`}
              aria-pressed={isRainy}
              onClick={() => handleAction("rainy", "toolbar")}
            >
              {isRainy
                ? locale === "zh"
                  ? "切换午后阳光"
                  : "Sunny afternoon"
                : locale === "zh"
                ? "切换雨夜暖灯"
                : "Rainy evening lamp"}
            </button>
          </div>

          <p className="room-moment-caption" aria-live="polite">
            {momentCaption}
          </p>
        </div>
      </div>
    </section>
  );
}
