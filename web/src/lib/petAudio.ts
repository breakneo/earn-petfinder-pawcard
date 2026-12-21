import {
  R5_SFX_READY,
  R5_SFX_SLOTS,
  resolveSpeciesPair,
  resolveVoicePairUrls,
  type SfxClipId,
} from "../data/mediaSlots";
import type { BilingualText, Locale, RoomViewMode, RoomVoiceKey, Species, SpeciesPair } from "../types";

export function selectSfxClip(scene: RoomVoiceKey, pair: SpeciesPair, speciesA: Species): SfxClipId {
  if (pair === "dog-dog") {
    // Strictly dog SFX only — never cat meow or cat purr!
    if (scene === "play") return "dog-bark-playful";
    if (scene === "rainy") return "toy-chime";
    return "dog-pant-happy";
  }
  if (pair === "cat-cat") {
    if (scene === "treat") return "cat-meow-happy";
    if (scene === "pat" || scene === "rainy-off") return "cat-purr";
    return "toy-chime";
  }
  // cat-dog pair: follow the active initiator species
  if (scene === "treat") {
    return speciesA === "dog" ? "dog-pant-happy" : "cat-meow-happy";
  }
  if (scene === "pat" || scene === "rainy-off") {
    return speciesA === "dog" ? "dog-pant-happy" : "cat-purr";
  }
  if (scene === "play") {
    return speciesA === "dog" ? "dog-bark-playful" : "toy-chime";
  }
  return "toy-chime";
}

export interface DialoguePair {
  a: BilingualText;
  b: BilingualText;
  sfxLabel: BilingualText;
}

const IDLE_BY_PAIR: Record<SpeciesPair, DialoguePair> = {
  "cat-cat": {
    a: {
      en: "Afternoon sun feels so warm across this cozy woven rug.",
      zh: "午后阳光洒在编织地毯上暖洋洋的，真想伸个懒腰。",
    },
    b: {
      en: "Tap the bowl, cushion, or floor lamp whenever you want to visit.",
      zh: "随时点点食盆、抱枕或落地暖灯，我们来陪你玩呀。",
    },
    sfxLabel: { en: "Peaceful afternoon purr", zh: "宁静午后时光" },
  },
  "dog-dog": {
    a: {
      en: "This warm sunlit rug is the best spot for a happy afternoon.",
      zh: "地毯上晒着太阳暖烘烘的，真是发呆的好地方。",
    },
    b: {
      en: "Tap the treat bowl, cushion, or lamp whenever you want to play.",
      zh: "随时点点食盆、软垫或落地灯，我俩陪你玩一会儿！",
    },
    sfxLabel: { en: "Sunny afternoon tail wags", zh: "惬意午后摇尾" },
  },
  "cat-dog": {
    // a = Cat, b = Dog (swapped dynamically if userPet is Dog)
    a: {
      en: "Afternoon sun feels so warm here on the velvet cushion.",
      zh: "午后阳光洒在绒布抱枕上暖洋洋的，真舒服呀。",
    },
    b: {
      en: "Tap the treat bowl, companions, cushion, or lamp anytime.",
      zh: "随时点点食盆、双毛孩、抱枕或落地灯，我们来陪你玩吧。",
    },
    sfxLabel: { en: "Peaceful afternoon ambience", zh: "宁静午后时光" },
  },
};

const SUNNY_RETURN_BY_PAIR: Record<SpeciesPair, DialoguePair> = {
  "cat-cat": {
    a: {
      en: "The rain cleared up, and afternoon sunshine is back!",
      zh: "雨停啦，午后阳光又洒进客厅来喽！",
    },
    b: {
      en: "Let's stretch our paws on the sunny cushion again!",
      zh: "太好了，我们再去暖暖的抱枕上晒太阳吧！",
    },
    sfxLabel: { en: "Sunny chime", zh: "晴朗轻响" },
  },
  "dog-dog": {
    a: {
      en: "The rain cleared up, and afternoon sunshine is back!",
      zh: "雨停啦，午后的阳光又照满客厅喽！",
    },
    b: {
      en: "Woof, let's stretch out on the warm woven rug again!",
      zh: "汪！太好了，再去暖洋洋的地毯上打滚晒太阳吧！",
    },
    sfxLabel: { en: "Sunny chime", zh: "晴朗轻响" },
  },
  "cat-dog": {
    a: {
      en: "The rain cleared up, and warm window sun is back!",
      zh: "雨停啦，窗外的暖阳又照进客厅来喽！",
    },
    b: {
      en: "Let's stretch out on the sunny woven rug again!",
      zh: "太好了，我们再去暖暖的地毯上晒晒太阳吧！",
    },
    sfxLabel: { en: "Sunny chime", zh: "晴朗轻响" },
  },
};

/**
 * Verbatim bilingual scripts matching pre-generated local edge-tts MP3 packs
 * under `web/public/media/voice/{zh,en}/{cc,dd,cd}/`.
 * Note: For `cat-dog`, `a` is written for the Cat and `b` for the Dog; `getRoomDialogue`
 * automatically maps each line to the matching species side!
 */
export const PET_DIALOGUES_BY_PAIR: Record<SpeciesPair, Record<RoomVoiceKey, DialoguePair>> = {
  "cat-cat": {
    treat: {
      a: {
        en: "Ooh, crispy dried fish treats! Can I nibble the first bite?",
        zh: "喵呜，好香的小鱼干呀！让我先尝第一口！",
      },
      b: {
        en: "Save a crunchy fish bite for me—my whiskers are twitching!",
        zh: "太香啦，记得给我留一条小鱼干，胡须都翘起来啦！",
      },
      sfxLabel: { en: "Happy meow & crunch", zh: "开心轻喵与嚼小鱼干" },
    },
    pat: {
      a: {
        en: "Purr, purr... gentle chin scratches feel like pure sunshine.",
        zh: "呼噜呼噜，轻挠下巴也太舒服啦，眼睛都要眯起来了。",
      },
      b: {
        en: "Now I'm purring too. Let's curl into two warm loaves.",
        zh: "我也跟着呼噜起来啦，一起蜷成两只暖暖的小面包吧。",
      },
      sfxLabel: { en: "Soft double purr", zh: "温柔双猫呼噜声" },
    },
    play: {
      a: {
        en: "Look at that rolling yarn ball! Come bat it with me!",
        zh: "圆滚滚的毛线球滚过来啦，快来一起扑它呀！",
      },
      b: {
        en: "Hehe, right behind you! Watch my soft-paw yarn pounce!",
        zh: "嘻嘻我来啦，看我一个轻巧飞扑抱住毛线球！",
      },
      sfxLabel: { en: "Playful yarn ball chime", zh: "欢快毛线球逗玩声" },
    },
    rainy: {
      a: {
        en: "Listen to the gentle rain tapping on the window glass.",
        zh: "听，窗外下起温柔的小雨了，滴答滴答真好听。",
      },
      b: {
        en: "The warm lamp is glowing softly. Curl up right beside me.",
        zh: "落地暖灯亮起来啦，蜷到我身边来一起听雨吧。",
      },
      sfxLabel: { en: "Warm lamp click & rain chime", zh: "暖灯轻响与雨滴声" },
    },
    "rainy-off": {
      a: {
        en: "Lamp off now, and the twilight rain sounds so peaceful.",
        zh: "暖灯关上啦，蓝调雨夜里只有轻轻的雨声。",
      },
      b: {
        en: "Goodnight. Let's purr softly and drift off to sleep.",
        zh: "晚安呀，一起轻轻呼噜着听雨入梦吧。",
      },
      sfxLabel: { en: "Quiet twilight purr", zh: "静谧雨夜呼噜声" },
    },
  },
  "dog-dog": {
    treat: {
      a: {
        en: "Ooh, crunchy jerky bites! Can I have the first bone biscuit?",
        zh: "哇，香喷喷的肉干和小骨头饼干，我先尝一口！",
      },
      b: {
        en: "Save a meaty chew for me—my tail won't stop wagging!",
        zh: "太香啦，快给我留一块肉干，尾巴都要摇成风扇了！",
      },
      sfxLabel: { en: "Happy pant & biscuit crunch", zh: "开心轻喘与嚼肉干声" },
    },
    pat: {
      a: {
        en: "Mmm, gentle ear rubs feel amazing—happy little sigh.",
        zh: "唔，轻轻挠耳朵和下巴好舒服呀，开心得轻轻喘气。",
      },
      b: {
        en: "I'm getting sleepy too. Let's curl up right side by side.",
        zh: "我也舒服得想打盹了，咱俩挨在一起安心睡会儿吧。",
      },
      sfxLabel: { en: "Content sigh & ear rub", zh: "满足轻喘与安抚声" },
    },
    play: {
      a: {
        en: "That bouncy yarn ball is rolling away! Race you to it!",
        zh: "毛线球滚起来啦！汪，看谁先扑到它！",
      },
      b: {
        en: "Woof, right behind you! Watch me nudge the yarn ball!",
        zh: "哈哈我紧跟在后头，看我用鼻子顶住毛线球！",
      },
      sfxLabel: { en: "Playful bark & yarn chase", zh: "轻汪与毛线球追逐声" },
    },
    rainy: {
      a: {
        en: "Soft rain is tapping the window—time to snuggle in warm.",
        zh: "窗外下起淅淅沥沥的小雨啦，刚好一起窝着取暖。",
      },
      b: {
        en: "The warm floor lamp is glowing now. Stay close, buddy.",
        zh: "落地暖灯亮起来啦，靠着我别怕，雨夜也很安心。",
      },
      sfxLabel: { en: "Warm lamp click & soft rain", zh: "暖灯轻响与雨滴声" },
    },
    "rainy-off": {
      a: {
        en: "Lights out now, and the evening rain sounds so calm.",
        zh: "灯关上啦，听着窗外轻轻的雨声真安静。",
      },
      b: {
        en: "Goodnight, pal. Let's rest right here until sunrise.",
        zh: "晚安好伙伴，一起趴着听雨慢慢睡吧。",
      },
      sfxLabel: { en: "Quiet twilight sigh", zh: "静谧雨夜安睡声" },
    },
  },
  "cat-dog": {
    treat: {
      a: {
        en: "Ooh, crispy fish bites in the bowl—first nibble!",
        zh: "喵，食盆里有香喷喷的小鱼干，我先尝一口！",
      },
      b: {
        en: "And crunchy jerky treats for me! Best snack time ever!",
        zh: "汪，这边还有我的脆脆肉干！一起分享最开心啦！",
      },
      sfxLabel: { en: "Happy snack sharing", zh: "猫狗分享零食声" },
    },
    pat: {
      a: {
        en: "Purr... gentle chin scratches make me so cozy and sleepy.",
        zh: "呼噜呼噜，轻挠下巴舒服得眼睛都要眯上啦。",
      },
      b: {
        en: "Mmm, soft ear rubs feel amazing—let's nap together.",
        zh: "唔，挠耳朵也太享受了，咱俩靠着一起打个盹吧。",
      },
      sfxLabel: { en: "Cozy purr & warm sigh", zh: "温柔安抚与小憩声" },
    },
    play: {
      a: {
        en: "Look at that rolling yarn ball! Watch my quick paw swipe!",
        zh: "毛线球滚过来啦，看我一巴掌拍住它！",
      },
      b: {
        en: "Woof, roll the yarn ball over here—let's chase it together!",
        zh: "汪哈哈，把毛线球拨过来，咱俩一起追着玩！",
      },
      sfxLabel: { en: "Playful yarn ball chase", zh: "猫狗追逐毛线球声" },
    },
    rainy: {
      a: {
        en: "Raindrops are tapping the window—good thing we're warm inside.",
        zh: "雨滴敲在玻璃上滴答响，还是客厅里最暖和呀。",
      },
      b: {
        en: "The warm floor lamp is glowing now. Lean right against me.",
        zh: "落地暖灯亮起来啦，靠在我身旁听雨最安心。",
      },
      sfxLabel: { en: "Warm lamp click & rain chime", zh: "暖灯轻响与雨滴声" },
    },
    "rainy-off": {
      a: {
        en: "Lights out—curling up in the quiet rain feels so calm.",
        zh: "关灯啦，安静的雨夜里蜷成一团好踏实。",
      },
      b: {
        en: "Goodnight, little friend. Sweet dreams in the gentle rain.",
        zh: "晚安小伙伴，听着温柔雨声睡个好觉吧。",
      },
      sfxLabel: { en: "Quiet twilight rest", zh: "静谧雨夜安睡声" },
    },
  },
};

const KEEPSAKE_IDLE_BY_PAIR: Record<SpeciesPair, DialoguePair> = {
  "cat-cat": {
    a: {
      en: "So cozy sharing this sunlit keepsake frame with my shelter twin.",
      zh: "和你并排定格在暖阳相框里，心里一下子暖呼呼的。",
    },
    b: {
      en: "Share our keepsake postcard so more people can spot me waiting for home.",
      zh: "把我们的寻亲明信片发给朋友吧，让正在等家的我被更多人看见。",
    },
    sfxLabel: { en: "Peaceful keepsake moment", zh: "温暖同框时刻" },
  },
  "dog-dog": {
    a: {
      en: "Best twin portrait ever—we look ready for a sunny walk together!",
      zh: "这张双汪同框合影太棒啦，好想和你一起去晒太阳散步！",
    },
    b: {
      en: "Send our keepsake postcard out so my future family can find me soon.",
      zh: "导出我们的寻亲明信片分享出去吧，帮我早点遇见未来的家人！",
    },
    sfxLabel: { en: "Sunny twin portrait", zh: "暖心双汪合影" },
  },
  "cat-dog": {
    // a = Cat, b = Dog (swapped dynamically if userPet is Dog)
    a: {
      en: "Warm light and a kind new friend right beside me in our keepsake frame.",
      zh: "暖洋洋的光影里，很高兴在同框相框里遇见温柔的新朋友。",
    },
    b: {
      en: "Share our paired postcard to help waiting shelter companions find loving homes!",
      zh: "把我们的同框明信片分享出去，让更多等待中的伙伴找到温暖的家吧！",
    },
    sfxLabel: { en: "Warm paired keepsake", zh: "温暖双宠同框" },
  },
};

export function getRoomDialogue(
  stateKey: "idle" | "sunny-return" | RoomVoiceKey,
  speciesA: Species,
  speciesB: Species,
  viewMode: RoomViewMode = "sample-reel"
): DialoguePair {
  const pair = resolveSpeciesPair(speciesA, speciesB);
  const raw =
    stateKey === "idle"
      ? viewMode === "keepsake"
        ? KEEPSAKE_IDLE_BY_PAIR[pair]
        : IDLE_BY_PAIR[pair]
      : stateKey === "sunny-return"
      ? SUNNY_RETURN_BY_PAIR[pair]
      : PET_DIALOGUES_BY_PAIR[pair][stateKey];

  // For cat-dog, raw.a is always the Cat line and raw.b is always the Dog line.
  // If Speaker A (user's pet) is a Dog and Speaker B is a Cat, swap so each pet speaks its own species line!
  if (pair === "cat-dog" && speciesA === "dog" && speciesB === "cat") {
    return {
      a: raw.b,
      b: raw.a,
      sfxLabel: raw.sfxLabel,
    };
  }
  return raw;
}

export interface PlayInteractionOptions {
  soundEnabled: boolean;
  speciesA?: Species;
  speciesB?: Species;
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

      const base = species === "cat" ? 560 : 340;
      const osc = ctx.createOscillator();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(base, now);
      osc.frequency.exponentialRampToValueAtTime(
        scene === "pat" ? base * 0.85 : base * 1.32,
        now + 0.16
      );
      master.gain.linearRampToValueAtTime(0.07, now + 0.03);
      master.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
      osc.connect(master);
      osc.start(now);
      osc.stop(now + 0.26);
      this.activeNodes.push(osc);
      return this.wait(260, token);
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
      audio.addEventListener(
        "error",
        () => {
          const id = window.setTimeout(() => finish(true), fallbackDurationMs);
          this.activeTimerIds.push(id);
        },
        { once: true }
      );

      const playPromise = audio.play();
      if (playPromise && typeof playPromise.catch === "function") {
        playPromise.catch(() => {
          const id = window.setTimeout(() => finish(true), fallbackDurationMs);
          this.activeTimerIds.push(id);
        });
      }
    });
  }

  public async playInteraction(
    scene: RoomVoiceKey,
    locale: Locale,
    options: PlayInteractionOptions
  ): Promise<void> {
    this.stopAll();
    const token = this.playToken;
    const { soundEnabled, speciesA = "cat", speciesB = "cat", onSpeakerChange } = options;
    const pair = resolveSpeciesPair(speciesA, speciesB);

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

    // 1. Species-accurate CC0 pet SFX cue
    if (R5_SFX_READY) {
      const sfxId = selectSfxClip(scene, pair, speciesA);
      const okSfx = await this.playUrlClip(R5_SFX_SLOTS[sfxId], token, 800, 0.52);
      if (!okSfx) return;
    } else {
      const okSfx = await this.playSynthSfx(scene, speciesA, token);
      if (!okSfx) return;
    }

    // 2. Species-pair voice clips (swap cat/dog clips when userPet is Dog and buddy is Cat)
    const rawVoice = resolveVoicePairUrls(locale, scene, pair);
    const swapRoles = pair === "cat-dog" && speciesA === "dog" && speciesB === "cat";
    const clipA = swapRoles ? rawVoice.b : rawVoice.a;
    const clipB = swapRoles ? rawVoice.a : rawVoice.b;

    onSpeakerChange?.("a");
    const okA = await this.playUrlClip(clipA, token, 1800);
    if (!okA) return;

    const okGap = await this.wait(140, token);
    if (!okGap) return;

    onSpeakerChange?.("b");
    const okB = await this.playUrlClip(clipB, token, 1900);
    if (!okB) return;

    onSpeakerChange?.(null);
  }
}

export const petAudio = new PetAudioEngine();
