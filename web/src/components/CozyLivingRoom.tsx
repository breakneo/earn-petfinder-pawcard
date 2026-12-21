import { useEffect, useState } from "react";
import { PET_PRESETS } from "../data/companions";
import {
  MEDIA_ASSETS_ENABLED,
  R5_ROOM_HOTSPOTS,
  resolveRoomSceneMedia,
} from "../data/mediaSlots";
import {
  IDLE_DIALOGUE,
  PET_DIALOGUES,
  SUNNY_RETURN_DIALOGUE,
  petAudio,
} from "../lib/petAudio";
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
  postcardSaved: boolean;
  onToggleSound: () => void;
  onTriggerInteraction: (action: RoomInteractionKey, source?: "hotspot" | "toolbar") => void;
  onPostcardSaved: () => void;
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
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
  postcardSaved,
  onToggleSound,
  onTriggerInteraction,
  onPostcardSaved,
}: CozyLivingRoomProps) {
  const prefersReduced = usePrefersReducedMotion();
  const [backdropVideoFailed, setBackdropVideoFailed] = useState(false);
  const [activeSpeaker, setActiveSpeaker] = useState<"a" | "b" | null>(null);

  const hasDecor = unlockedTiers.has("cozy_decor");
  const hasGuardian = unlockedTiers.has("guardian_seal");

  const sceneMedia = resolveRoomSceneMedia(roomScene);

  useEffect(() => {
    setBackdropVideoFailed(false);
  }, [roomScene]);

  // Stop audio cleanly if component unmounts (e.g., user switches tabs)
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

  const dialogueStateKey = (() => {
    if (interactionCount === 0) return "idle";
    if (activeInteraction === "rainy") {
      if (!isRainy) return "sunny-return";
      return lampOn ? "rainy" : "rainy-off";
    }
    return activeInteraction;
  })();

  const dialogue = (() => {
    if (dialogueStateKey === "idle") return IDLE_DIALOGUE;
    if (dialogueStateKey === "sunny-return") return SUNNY_RETURN_DIALOGUE;
    return PET_DIALOGUES[dialogueStateKey];
  })();

  const momentCaption = (() => {
    if (postcardSaved) {
      return locale === "zh"
        ? "已保存此刻的高清云客厅明信片。"
        : "Saved a 16:9 postcard snapshot of your Mini Cozy Living Room.";
    }
    if (interactionCount === 0) {
      return locale === "zh"
        ? "点击画面中的食盆、抱枕、落地暖灯或地毯，即可触发双毛孩互动与对话。"
        : "Click the bowl, cushion, floor lamp, or rug inside the room to start a voice moment.";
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
        : `Golden afternoon sunlight returned across the rug for ${displayUserName} and ${displayBuddyName}.`;
    }
    if (activeInteraction === "treat") {
      return locale === "zh"
        ? `食盆里添上了香喷喷的小零食，${displayUserName} 开心得和 ${displayBuddyName} 抢着分享。`
        : `Warm treats landed by the ceramic bowl, and ${displayUserName} happily shared with ${displayBuddyName}.`;
    }
    if (activeInteraction === "pat") {
      return locale === "zh"
        ? `轻轻抚摸沙发抱枕旁的毛孩，${displayUserName} 和 ${displayBuddyName} 一起呼噜噜犯起了困。`
        : `Soft chin scratches by the sofa cushions sent ${displayUserName} and ${displayBuddyName} into a cozy purr nap.`;
    }
    return locale === "zh"
      ? `逗猫羽毛在地毯上轻盈飞过，${displayUserName} 兴奋地邀约 ${displayBuddyName} 一起追逐玩耍。`
      : `A bouncy feather arced across the rug as ${displayUserName} invited ${displayBuddyName} to chase.`;
  })();

  const handleAction = (action: RoomInteractionKey, source: "hotspot" | "toolbar" = "toolbar") => {
    // Predict next voice clip key accurately for rainy lamp ON/OFF and sunny return
    let voiceKey: RoomVoiceKey | null = action;
    if (action === "rainy") {
      if (source === "hotspot") {
        // Sunny -> Rainy Lamp ON ("rainy"); Rainy Lamp ON -> Lamp OFF ("rainy-off"); Rainy Lamp OFF -> Lamp ON ("rainy")
        voiceKey = isRainy && lampOn ? "rainy-off" : "rainy";
      } else {
        // Toolbar: Sunny -> Rainy ("rainy"); Rainy -> Sunny (no rainy voice, quiet visual chime/dialogue)
        voiceKey = isRainy ? null : "rainy";
      }
    }

    onTriggerInteraction(action, source);
    if (voiceKey) {
      void petAudio.playInteraction(voiceKey, locale, {
        soundEnabled,
        speciesA: userPet.species,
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
      ctx.drawImage(backdropImg, sx, sy, sw, sh, 0, 0, exportW, exportH);
    } else {
      ctx.fillStyle = isRainy ? "#2D3840" : "#F7F5EE";
      ctx.fillRect(0, 0, exportW, exportH);
    }

    if (hasGuardian) {
      const lx = exportW * 0.92;
      const ly = exportH * 0.3;
      const glow = ctx.createRadialGradient(lx, ly, 24, lx, ly, 260);
      glow.addColorStop(0, "rgba(255, 212, 126, 0.42)");
      glow.addColorStop(1, "rgba(255, 212, 126, 0)");
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(lx, ly, 260, 0, Math.PI * 2);
      ctx.fill();
    }

    // Tasteful translucent postcard footer strip with dual dialogue
    ctx.fillStyle = "rgba(24, 42, 34, 0.78)";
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
    ctx.fillStyle = "rgba(251, 251, 247, 0.88)";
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
              ? `${displayUserName} 与同款伙伴 ${displayBuddyName} 正在客厅小憩，点击画面中的食盆、抱枕、落地暖灯或地毯即可互动。`
              : `${displayUserName} and ${displayBuddyName} are relaxing together. Click the bowl, cushion, floor lamp, or rug to interact.`}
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
        </div>
      </div>

      <div className="room-stage-shell">
        <div
          className={`room-stage-frame ${isRainy ? "is-rainy" : "is-sunny"} ${
            lampOn ? "is-lamp-on" : "is-lamp-off"
          } ${hasDecor ? "has-sunbeam-decor" : ""} ${
            hasGuardian ? "has-guardian-halo" : ""
          } is-interaction-${activeInteraction}`}
          data-scene={roomScene}
          data-interaction={activeInteraction}
          data-rainy={isRainy ? "true" : "false"}
          data-lamp-on={lampOn ? "true" : "false"}
        >
          {/* Full-bleed 16:9 native real-scene backdrop (zero pasted PNG props, zero bouncing photo circles) */}
          {MEDIA_ASSETS_ENABLED &&
            (prefersReduced || backdropVideoFailed || !sceneMedia.hasVideo || !sceneMedia.mp4Url ? (
              <img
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
                className="room-backdrop-media"
              />
            ) : (
              <video
                key={`${roomScene}-${sceneMedia.mp4Url}`}
                className="room-backdrop-media"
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

          {/* Native atmospheric lighting enhancements (pure CSS light, zero PNG贴片) */}
          {hasDecor && !isRainy && <div className="room-sunbeam-wash" aria-hidden="true" />}
          {lampOn && (isRainy || hasGuardian) && <div className="room-lamp-aura" aria-hidden="true" />}

          {/* Transient interactive visual effects tied to the active interaction */}
          {interactionCount > 0 && activeInteraction === "treat" && (
            <div key={`treat-${interactionCount}`} className="room-fx-layer fx-treat" aria-hidden="true">
              <span className="fx-particle fx-p1">♥</span>
              <span className="fx-particle fx-p2">✦</span>
              <span className="fx-particle fx-p3">♥</span>
              <span className="fx-particle fx-p4">•</span>
              <span className="fx-particle fx-p5">•</span>
            </div>
          )}

          {interactionCount > 0 && activeInteraction === "pat" && (
            <div key={`pat-${interactionCount}`} className="room-fx-layer fx-pat" aria-hidden="true">
              <span className="pat-breath-halo" />
              <span className="fx-particle fx-zzz1">♡</span>
              <span className="fx-particle fx-zzz2">♡</span>
            </div>
          )}

          {interactionCount > 0 && activeInteraction === "play" && (
            <div key={`play-${interactionCount}`} className="room-fx-layer fx-play" aria-hidden="true">
              <span className="play-feather-arc" />
              <span className="fx-particle fx-spark1">✦</span>
              <span className="fx-particle fx-spark2">✦</span>
            </div>
          )}

          {/* 4 True Interactive Scene Hotspots (native <button>, >=44px target, Tab/Enter/Space) */}
          <div className="room-hotspots-layer">
            {R5_ROOM_HOTSPOTS.map((spot) => {
              const isLamp = spot.id === "lamp";
              const isActive =
                (isLamp && lampOn) || (!isLamp && interactionCount > 0 && activeInteraction === spot.action);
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
                  className={`room-hotspot hotspot-${spot.id} ${isActive ? "is-active" : ""}`}
                  style={{
                    left: `${spot.leftPct}%`,
                    top: `${spot.topPct}%`,
                    width: `${spot.widthPct}%`,
                    height: `${spot.heightPct}%`,
                    zIndex: spot.zIndex,
                  }}
                  aria-label={accessibleLabel}
                  aria-pressed={isLamp ? lampOn : undefined}
                  data-hotspot={spot.id}
                  data-action={spot.action}
                  onClick={() => handleAction(spot.action, "hotspot")}
                >
                  <span className="hotspot-beacon" aria-hidden="true" />
                  <span className="hotspot-label">{visibleLabel}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Dual Companion Dialogue Overlay (floats over upper-left wall on desktop, flows cleanly below stage on mobile) */}
        <div
          className="room-dialogue-overlay"
          aria-live="polite"
          data-dialogue-scene={dialogueStateKey}
          data-testid="room-dialogue-bubbles"
        >
          <div className={`dialogue-bubble is-speaker-a ${activeSpeaker === "a" ? "is-speaking" : ""}`}>
            <span className="speaker-name">
              <span className="speaker-dot dot-coral" aria-hidden="true" />
              {displayUserName}
            </span>
            <p className="speaker-line">{dialogue.a[locale]}</p>
          </div>
          <div className={`dialogue-bubble is-speaker-b ${activeSpeaker === "b" ? "is-speaking" : ""}`}>
            <span className="speaker-name">
              <span className="speaker-dot dot-meadow" aria-hidden="true" />
              {displayBuddyName}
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
              className={`room-tool-btn ${activeInteraction === "treat" && interactionCount > 0 ? "is-recent" : ""}`}
              onClick={() => handleAction("treat", "toolbar")}
            >
              {locale === "zh" ? "投喂小零食" : "Offer treat"}
            </button>
            <button
              type="button"
              className={`room-tool-btn ${activeInteraction === "pat" && interactionCount > 0 ? "is-recent" : ""}`}
              onClick={() => handleAction("pat", "toolbar")}
            >
              {locale === "zh" ? "轻抚午睡" : "Gentle pat"}
            </button>
            <button
              type="button"
              className={`room-tool-btn ${activeInteraction === "play" && interactionCount > 0 ? "is-recent" : ""}`}
              onClick={() => handleAction("play", "toolbar")}
            >
              {locale === "zh" ? "毛孩逗玩" : "Play together"}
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
