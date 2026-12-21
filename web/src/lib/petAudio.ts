import { R5_SFX_READY, R5_SFX_SLOTS, R5_VOICE_SLOTS, type SfxClipId } from "../data/mediaSlots";
import type { BilingualText, Locale, RoomVoiceKey, Species } from "../types";

function selectSfxClip(scene: RoomVoiceKey, species: Species): SfxClipId {
  if (scene === "treat") {
    return species === "dog" ? "dog-pant-happy" : "cat-meow-happy";
  }
  if (scene === "pat" || scene === "rainy-off") {
    return "cat-purr";
  }
  if (scene === "play") {
    return species === "dog" ? "dog-bark-playful" : "toy-chime";
  }
  return "toy-chime";
}

export interface DialoguePair {
  a: BilingualText;
  b: BilingualText;
  sfxLabel: BilingualText;
}

/**
 * Verbatim bilingual scripts matching the pre-generated local edge-tts MP3 packs
 * under `web/public/media/voice/{zh,en}/`.
 */
export const IDLE_DIALOGUE: DialoguePair = {
  a: {
    en: "The afternoon sun feels so warm on this rug.",
    zh: "午后的阳光照在地毯上暖洋洋的，真舒服呀。",
  },
  b: {
    en: "Tap the bowl, cushion, or floor lamp whenever you want to hang out.",
    zh: "随时点点食盆、抱枕或落地灯，我们来陪你玩一会儿吧。",
  },
  sfxLabel: { en: "Peaceful afternoon ambience", zh: "宁静午后时光" },
};

export const SUNNY_RETURN_DIALOGUE: DialoguePair = {
  a: {
    en: "The rain cleared up, and the afternoon sun is back!",
    zh: "雨停啦，午后阳光又洒进客厅来喽！",
  },
  b: {
    en: "Let's stretch out on the sunny rug again!",
    zh: "太好了，我们再去地毯上晒晒太阳吧！",
  },
  sfxLabel: { en: "Sunny chime", zh: "晴朗轻响" },
};

export const PET_DIALOGUES: Record<RoomVoiceKey, DialoguePair> = {
  treat: {
    a: {
      en: "Ooh, yummy treats! Can I have the first bite?",
      zh: "好香呀，我要先尝一口小鱼干！",
    },
    b: {
      en: "So crunchy and good! Save a piece for me too!",
      zh: "哇真好吃，记得给我留一块哦！",
    },
    sfxLabel: { en: "Happy chirp & crunch", zh: "开心小叫与嚼零食声" },
  },
  pat: {
    a: {
      en: "Mmm, gentle chin scratches feel so cozy.",
      zh: "呼噜呼噜，摸下巴也太舒服啦。",
    },
    b: {
      en: "Now I am getting sleepy too. Let us curl up for a nap.",
      zh: "我也好困呀，一起窝着打个盹吧。",
    },
    sfxLabel: { en: "Soft purr & sigh", zh: "温柔呼噜声" },
  },
  play: {
    a: {
      en: "Look at that bouncy feather! Come chase it with me!",
      zh: "羽毛飘起来啦，快来一起追呀！",
    },
    b: {
      en: "Haha, I am right behind you! Watch this pounce!",
      zh: "哈哈好呀，看我一个飞扑接住它！",
    },
    sfxLabel: { en: "Playful trill & bounce", zh: "雀跃追逐声" },
  },
  rainy: {
    a: {
      en: "Listen to the soft rain tapping on the window.",
      zh: "窗外下起小雨了，滴答滴答真好听。",
    },
    b: {
      en: "The warm lamp is glowing now. Stay snug, I am right here.",
      zh: "暖灯亮起来啦，别怕，我一直陪着你。",
    },
    sfxLabel: { en: "Warm lamp click & rain chime", zh: "暖灯轻响与雨滴声" },
  },
  "rainy-off": {
    a: {
      en: "Lights out now, and the rain outside sounds so peaceful.",
      zh: "灯关上啦，窗外的雨声听起来好安静。",
    },
    b: {
      en: "Goodnight. Let's listen to the rain and drift off to sleep.",
      zh: "晚安呀，窝在一起听着雨声慢慢睡吧。",
    },
    sfxLabel: { en: "Quiet twilight purr", zh: "静谧雨夜呼噜声" },
  },
};

export interface PlayInteractionOptions {
  soundEnabled: boolean;
  speciesA?: Species;
  onSpeakerChange?: (speaker: "a" | "b" | null) => void;
}

class PetAudioEngine {
  private playToken = 0;
  private activeAudio: HTMLAudioElement | null = null;
  private activeTimerIds: number[] = [];
  private audioCtx: AudioContext | null = null;
  private activeNodes: AudioNode[] = [];

  private clearTimers() {
    for (const id of this.activeTimerIds) {
      window.clearTimeout(id);
    }
    this.activeTimerIds = [];
  }

  private stopActiveHtmlAudio() {
    if (this.activeAudio) {
      try {
        this.activeAudio.pause();
        this.activeAudio.currentTime = 0;
        this.activeAudio.removeAttribute("src");
        this.activeAudio.load();
      } catch {
        // Ignore cleanup errors in headless browsers
      }
      this.activeAudio = null;
    }
  }

  private stopActiveSynthNodes() {
    for (const node of this.activeNodes) {
      try {
        if ("stop" in node && typeof (node as OscillatorNode).stop === "function") {
          (node as OscillatorNode).stop();
        }
        node.disconnect();
      } catch {
        // Already stopped
      }
    }
    this.activeNodes = [];
  }

  /** Immediately interrupts any playing SFX, voice clip, or visual speech timer. */
  public stopAll(): void {
    this.playToken += 1;
    this.clearTimers();
    this.stopActiveHtmlAudio();
    this.stopActiveSynthNodes();
  }

  private wait(ms: number, token: number): Promise<boolean> {
    return new Promise((resolve) => {
      if (token !== this.playToken) {
        resolve(false);
        return;
      }
      const id = window.setTimeout(() => {
        resolve(token === this.playToken);
      }, ms);
      this.activeTimerIds.push(id);
    });
  }

  private getAudioContext(): AudioContext | null {
    if (typeof window === "undefined") return null;
    const Ctor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    try {
      if (!this.audioCtx) {
        this.audioCtx = new Ctor();
      }
      if (this.audioCtx.state === "suspended") {
        void this.audioCtx.resume().catch(() => {});
      }
      return this.audioCtx;
    } catch {
      return null;
    }
  }

  /**
   * Gentle, low-volume synthesized pet sound cue used when optional `/media/sfx/*.mp3`
   * assets are not yet present (guarantees zero 404 network errors).
   */
  private playSynthSfx(
    scene: RoomVoiceKey,
    species: Species,
    token: number
  ): Promise<boolean> {
    const ctx = this.getAudioContext();
    if (!ctx || token !== this.playToken) {
      return this.wait(120, token);
    }

    try {
      const now = ctx.currentTime;
      const master = ctx.createGain();
      master.gain.setValueAtTime(0.001, now);
      master.connect(ctx.destination);
      this.activeNodes.push(master);

      if (scene === "treat") {
        // Playful two-note chirp (higher for cat, warmer for dog)
        const base = species === "cat" ? 560 : 340;
        const osc = ctx.createOscillator();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(base, now);
        osc.frequency.exponentialRampToValueAtTime(base * 1.38, now + 0.11);
        osc.frequency.exponentialRampToValueAtTime(base * 1.15, now + 0.24);
        master.gain.linearRampToValueAtTime(0.08, now + 0.03);
        master.gain.exponentialRampToValueAtTime(0.001, now + 0.27);
        osc.connect(master);
        osc.start(now);
        osc.stop(now + 0.28);
        this.activeNodes.push(osc);
        return this.wait(280, token);
      }

      if (scene === "pat") {
        // Soft warm purr / content hum
        const osc = ctx.createOscillator();
        const lfo = ctx.createOscillator();
        const lfoGain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(species === "cat" ? 118 : 96, now);
        lfo.frequency.setValueAtTime(22, now);
        lfoGain.gain.setValueAtTime(0.025, now);
        lfo.connect(lfoGain);
        lfoGain.connect(master.gain);
        master.gain.linearRampToValueAtTime(0.06, now + 0.08);
        master.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
        osc.connect(master);
        osc.start(now);
        lfo.start(now);
        osc.stop(now + 0.38);
        lfo.stop(now + 0.38);
        this.activeNodes.push(osc, lfo, lfoGain);
        return this.wait(360, token);
      }

      if (scene === "play") {
        // Bouncy rising trill
        const notes = species === "cat" ? [523, 659, 784] : [330, 440, 523];
        notes.forEach((freq, idx) => {
          const osc = ctx.createOscillator();
          const g = ctx.createGain();
          const t0 = now + idx * 0.075;
          osc.type = "sine";
          osc.frequency.setValueAtTime(freq, t0);
          g.gain.setValueAtTime(0.001, t0);
          g.gain.linearRampToValueAtTime(0.07, t0 + 0.02);
          g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.1);
          osc.connect(g);
          g.connect(ctx.destination);
          osc.start(t0);
          osc.stop(t0 + 0.11);
          this.activeNodes.push(osc, g);
        });
        return this.wait(270, token);
      }

      // Rainy evening warm lamp click + soft chime
      const notes = [440, 554.37];
      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        const t0 = now + idx * 0.11;
        osc.type = "sine";
        osc.frequency.setValueAtTime(freq, t0);
        g.gain.setValueAtTime(0.001, t0);
        g.gain.linearRampToValueAtTime(0.055, t0 + 0.025);
        g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.24);
        osc.connect(g);
        g.connect(ctx.destination);
        osc.start(t0);
        osc.stop(t0 + 0.26);
        this.activeNodes.push(osc, g);
      });
      return this.wait(310, token);
    } catch {
      return this.wait(120, token);
    }
  }

  private playUrlClip(
    url: string,
    token: number,
    fallbackDurationMs: number,
    volume = 0.85
  ): Promise<boolean> {
    return new Promise((resolve) => {
      if (token !== this.playToken || typeof Audio === "undefined") {
        resolve(false);
        return;
      }

      this.stopActiveHtmlAudio();
      const audio = new Audio();
      audio.preload = "auto";
      audio.volume = volume;
      audio.src = url;
      this.activeAudio = audio;

      let settled = false;
      const finish = (ok: boolean) => {
        if (settled) return;
        settled = true;
        if (this.activeAudio === audio) {
          this.activeAudio = null;
        }
        resolve(ok && token === this.playToken);
      };

      const safetyTimer = window.setTimeout(() => finish(true), fallbackDurationMs + 2800);
      this.activeTimerIds.push(safetyTimer);

      audio.addEventListener("ended", () => finish(true), { once: true });
      audio.addEventListener("error", () => {
        const id = window.setTimeout(() => finish(true), fallbackDurationMs);
        this.activeTimerIds.push(id);
      }, { once: true });

      const playPromise = audio.play();
      if (playPromise && typeof playPromise.catch === "function") {
        playPromise.catch(() => {
          // Graceful fallback if browser autoplay policy or headless mute blocks audio.play()
          const id = window.setTimeout(() => finish(true), fallbackDurationMs);
          this.activeTimerIds.push(id);
        });
      }
    });
  }

  /**
   * Plays an interaction sequence:
   * 1. Interrupts any previous interaction cleanly (rapid clicks never overlap).
   * 2. If `soundEnabled` is true: plays optional SFX (real MP3 when ready, gentle WebAudio cue otherwise),
   *    then plays pre-generated dual-voice clips A -> B synced with `onSpeakerChange`.
   * 3. If `soundEnabled` is false (default): keeps silent and paces bubble highlights cleanly A -> B.
   */
  public async playInteraction(
    scene: RoomVoiceKey,
    locale: Locale,
    options: PlayInteractionOptions
  ): Promise<void> {
    this.stopAll();
    const token = this.playToken;
    const { soundEnabled, speciesA = "cat", onSpeakerChange } = options;

    if (!soundEnabled) {
      onSpeakerChange?.("a");
      const okA = await this.wait(1750, token);
      if (!okA) return;
      onSpeakerChange?.("b");
      const okB = await this.wait(1900, token);
      if (!okB) return;
      onSpeakerChange?.(null);
      return;
    }

    // 1. Real CC0 pet SFX cue (falls back to gentle WebAudio cue if disabled/unavailable)
    if (R5_SFX_READY) {
      const sfxId = selectSfxClip(scene, speciesA);
      const okSfx = await this.playUrlClip(R5_SFX_SLOTS[sfxId], token, 800, 0.52);
      if (!okSfx) return;
    } else {
      const okSfx = await this.playSynthSfx(scene, speciesA, token);
      if (!okSfx) return;
    }

    // 2. Speaker A pre-generated voice clip
    const voicePair = R5_VOICE_SLOTS[locale][scene];
    onSpeakerChange?.("a");
    const okA = await this.playUrlClip(voicePair.a, token, 1800);
    if (!okA) return;

    // Brief conversational pause between Speaker A and Speaker B
    const okGap = await this.wait(140, token);
    if (!okGap) return;

    // 3. Speaker B pre-generated voice clip
    onSpeakerChange?.("b");
    const okB = await this.playUrlClip(voicePair.b, token, 1900);
    if (!okB) return;

    onSpeakerChange?.(null);
  }
}

export const petAudio = new PetAudioEngine();
