import { useEffect, useRef, useState } from "react";
import { ILLUSTRATIVE_SHELTER_BUDDIES, PET_PRESETS } from "../data/companions";
import type {
  BilingualText,
  CoatPalette,
  Locale,
  PersonalityTraits,
  PetProfile,
  ShelterBuddy,
  Species,
  TierId,
} from "../types";

interface CozyLivingRoomProps {
  userPet: PetProfile;
  matchedBuddy: ShelterBuddy;
  unlockedTiers: Set<TierId>;
  locale: Locale;
}

type PetActionState = "wander" | "greet" | "chase_toy" | "nap" | "snack" | "window_watch";

type CollarStyle =
  | "coral_bell"
  | "meadow_bowtie"
  | "honey_ribbon"
  | "slate_bandana"
  | "terracotta_scarf"
  | "none";

type EarStyle = "pointed" | "tufted_tall" | "soft_folded" | "floppy_long" | "perky_dog";

type CoatMarking =
  | "white_mittens"
  | "chest_locket"
  | "tuxedo_bib"
  | "tabby_stripes"
  | "elder_brows"
  | "spotted_ear"
  | "none";

type TailStyle = "sleek_curl" | "fluffy_plume" | "bob_curl" | "happy_wag";

interface PetAppearance {
  collar: CollarStyle;
  earStyle: EarStyle;
  marking: CoatMarking;
  tailStyle: TailStyle;
  eyeIris?: string;
}

interface RoomPet {
  id: string;
  sourceId: string;
  name: string;
  species: Species;
  palette: CoatPalette;
  traits: PersonalityTraits;
  appearance: PetAppearance;
  isUser: boolean;
  isMatched: boolean;
  x: number;
  y: number;
  targetX: number;
  targetY: number;
  facing: number; // 1 right, -1 left
  state: PetActionState;
  stateTimer: number;
  bubble: BilingualText | null;
  bubbleTimer: number;
  bobPhase: number;
}

interface RoomToy {
  x: number;
  y: number;
  vx: number;
  vy: number;
  ttl: number;
  trail: Array<{ x: number; y: number }>;
}

interface RoomTreat {
  x: number;
  y: number;
  ttl: number;
}

interface HeartParticle {
  x: number;
  y: number;
  vy: number;
  life: number;
}

const LOGICAL_W = 960;
const LOGICAL_H = 480;

function resolvePetAppearance(
  sourceId: string,
  species: Species,
  palette: CoatPalette,
  isUser: boolean,
  isMatched: boolean
): PetAppearance {
  const avgLum =
    0.299 * palette.rgbNormalized[0] +
    0.587 * palette.rgbNormalized[1] +
    0.114 * palette.rgbNormalized[2];

  if (isUser) {
    if (sourceId === "preset-soot") {
      return {
        collar: "coral_bell",
        earStyle: "pointed",
        marking: "white_mittens",
        tailStyle: "sleek_curl",
        eyeIris: "#F2C15A",
      };
    }
    if (sourceId === "preset-mochi") {
      return {
        collar: "coral_bell",
        earStyle: "pointed",
        marking: "tabby_stripes",
        tailStyle: "sleek_curl",
      };
    }
    if (sourceId === "preset-biscuit") {
      return {
        collar: "coral_bell",
        earStyle: "perky_dog",
        marking: "chest_locket",
        tailStyle: "happy_wag",
      };
    }
    if (sourceId === "preset-pebble") {
      return {
        collar: "coral_bell",
        earStyle: "soft_folded",
        marking: "tabby_stripes",
        tailStyle: "fluffy_plume",
      };
    }
    // Uploaded custom photo pet
    return {
      collar: "coral_bell",
      earStyle: species === "cat" ? "pointed" : "perky_dog",
      marking: "chest_locket",
      tailStyle: species === "cat" ? "sleek_curl" : "happy_wag",
      eyeIris: avgLum < 0.3 ? "#F2C15A" : undefined,
    };
  }

  switch (sourceId) {
    case "buddy-charcoal":
      return {
        collar: "meadow_bowtie",
        earStyle: "tufted_tall",
        marking: "elder_brows",
        tailStyle: "fluffy_plume",
        eyeIris: "#9AD1A8",
      };
    case "buddy-marmalade":
      return {
        collar: isMatched ? "meadow_bowtie" : "honey_ribbon",
        earStyle: "pointed",
        marking: "tabby_stripes",
        tailStyle: "sleek_curl",
      };
    case "buddy-maple":
      return {
        collar: isMatched ? "meadow_bowtie" : "terracotta_scarf",
        earStyle: "floppy_long",
        marking: "white_mittens",
        tailStyle: "happy_wag",
      };
    case "buddy-misty":
      return {
        collar: isMatched ? "meadow_bowtie" : "slate_bandana",
        earStyle: "soft_folded",
        marking: "tabby_stripes",
        tailStyle: "fluffy_plume",
      };
    case "buddy-shadow":
      return {
        collar: isMatched ? "meadow_bowtie" : "slate_bandana",
        earStyle: "floppy_long",
        marking: "elder_brows",
        tailStyle: "bob_curl",
        eyeIris: "#E5B769",
      };
    case "buddy-sesame":
      return {
        collar: isMatched ? "meadow_bowtie" : "honey_ribbon",
        earStyle: "tufted_tall",
        marking: "tuxedo_bib",
        tailStyle: "bob_curl",
        eyeIris: "#F2C15A",
      };
    case "buddy-clover":
      return {
        collar: isMatched ? "meadow_bowtie" : "honey_ribbon",
        earStyle: "floppy_long",
        marking: "spotted_ear",
        tailStyle: "happy_wag",
      };
    case "buddy-nutmeg":
      return {
        collar: isMatched ? "meadow_bowtie" : "terracotta_scarf",
        earStyle: "floppy_long",
        marking: "elder_brows",
        tailStyle: "bob_curl",
      };
    default:
      return {
        collar: isMatched ? "meadow_bowtie" : "none",
        earStyle: species === "cat" ? "pointed" : "floppy_long",
        marking: "chest_locket",
        tailStyle: species === "cat" ? "sleek_curl" : "happy_wag",
      };
  }
}

export function CozyLivingRoom({
  userPet,
  matchedBuddy,
  unlockedTiers,
  locale,
}: CozyLivingRoomProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const petsRef = useRef<RoomPet[]>([]);
  const toyRef = useRef<RoomToy | null>(null);
  const treatsRef = useRef<RoomTreat[]>([]);
  const heartsRef = useRef<HeartParticle[]>([]);
  const rainDropsRef = useRef<Array<{ x: number; y: number; speed: number }>>(
    Array.from({ length: 28 }, (_, i) => ({
      x: 565 + ((i * 37) % 245),
      y: 45 + ((i * 23) % 150),
      speed: 120 + (i % 5) * 28,
    }))
  );

  const [isRainy, setIsRainy] = useState(false);
  const isRainyRef = useRef(isRainy);
  isRainyRef.current = isRainy;

  const localeRef = useRef<Locale>(locale);
  localeRef.current = locale;

  const unlockedRef = useRef(unlockedTiers);
  unlockedRef.current = unlockedTiers;

  const portraitMetaRef = useRef({ userPet, matchedBuddy });
  portraitMetaRef.current = { userPet, matchedBuddy };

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

  const [moments, setMoments] = useState<BilingualText[]>([
    {
      en: `${userPetNameEn} stepped into the cozy living room to say hello to ${matchedBuddy.name}.`,
      zh: `${userPetNameZh} 刚搬进迷你云客厅，正和 ${matchedBuddy.nameZh} 互相嗅嗅打招呼。`,
    },
  ]);

  useEffect(() => {
    setMoments((prev) => {
      const greeting: BilingualText = {
        en: `${userPetNameEn} stepped into the cozy living room to say hello to ${matchedBuddy.name}.`,
        zh: `${userPetNameZh} 刚搬进迷你云客厅，正和 ${matchedBuddy.nameZh} 互相嗅嗅打招呼。`,
      };
      if (prev.length <= 1) return [greeting];
      return [prev[0], ...prev.slice(1, 3)];
    });
  }, [userPetNameEn, userPetNameZh, matchedBuddy.name, matchedBuddy.nameZh]);

  const pushMoment = (msg: BilingualText) => {
    setMoments((prev) => [msg, ...prev].slice(0, 3));
  };

  // Sync pets whenever userPet, matchedBuddy, or locale changes
  useEffect(() => {
    const roommates = ILLUSTRATIVE_SHELTER_BUDDIES.filter(
      (b) => b.id !== matchedBuddy.id
    ).slice(0, 2);

    const existing = new Map(petsRef.current.map((p) => [p.id, p]));
    const buildPet = (
      id: string,
      sourceId: string,
      name: string,
      species: Species,
      palette: CoatPalette,
      traits: PersonalityTraits,
      isUser: boolean,
      isMatched: boolean,
      defaultX: number,
      defaultY: number
    ): RoomPet => {
      const appearance = resolvePetAppearance(sourceId, species, palette, isUser, isMatched);
      const prev = existing.get(id);
      if (prev) {
        return {
          ...prev,
          sourceId,
          name,
          species,
          palette,
          traits,
          appearance,
          isUser,
          isMatched,
        };
      }
      return {
        id,
        sourceId,
        name,
        species,
        palette,
        traits,
        appearance,
        isUser,
        isMatched,
        x: defaultX,
        y: defaultY,
        targetX: defaultX,
        targetY: defaultY,
        facing: defaultX > LOGICAL_W / 2 ? -1 : 1,
        state: "wander",
        stateTimer: 1.5 + Math.random() * 2.5,
        bubble: null,
        bubbleTimer: 0,
        bobPhase: Math.random() * Math.PI * 2,
      };
    };

    petsRef.current = [
      buildPet(
        "user-pet",
        userPet.id,
        userPet.name || (locale === "zh" ? "麻薯" : "Mochi"),
        userPet.species,
        userPet.palette,
        userPet.traits,
        true,
        false,
        320,
        362
      ),
      buildPet(
        "matched-buddy",
        matchedBuddy.id,
        locale === "zh" ? matchedBuddy.nameZh : matchedBuddy.name,
        matchedBuddy.species,
        matchedBuddy.palette,
        matchedBuddy.traits,
        false,
        true,
        515,
        352
      ),
      ...roommates.map((rm, idx) =>
        buildPet(
          rm.id,
          rm.id,
          locale === "zh" ? rm.nameZh : rm.name,
          rm.species,
          rm.palette,
          rm.traits,
          false,
          false,
          idx === 0 ? 700 : 190,
          idx === 0 ? 378 : 396
        )
      ),
    ];
  }, [userPet, matchedBuddy, locale]);

  // Interactive visitor triggers
  const handleOfferTreat = () => {
    const tx = 385 + Math.random() * 175;
    const ty = 344 + Math.random() * 28;
    treatsRef.current.push({ x: tx, y: ty, ttl: 9 });
    // Position pets beside or slightly below the treat so name pills (y + 24..44) never cover treats
    const snackOffsets: Array<[number, number]> = [
      [-92, 6],
      [92, 6],
      [-62, 32],
      [62, 32],
    ];
    petsRef.current.forEach((p, idx) => {
      if (p.state !== "nap" || p.traits.goofy > 40) {
        p.state = "snack";
        const [ox, oy] = snackOffsets[idx % snackOffsets.length];
        p.targetX = Math.max(130, Math.min(820, tx + ox));
        p.targetY = Math.max(316, Math.min(426, ty + oy));
        p.stateTimer = 4.2;
        p.bubble = { en: "Yum!", zh: "小鱼干！" };
        p.bubbleTimer = 2.6;
      }
    });
    pushMoment({
      en: `You placed warm treats on the rug, and ${userPetNameEn} trotted over with ${matchedBuddy.name}.`,
      zh: `你撒下一把香喷喷的小零食，${userPetNameZh} 和 ${matchedBuddy.nameZh} 迈着小碎步凑了过来。`,
    });
  };

  const handleGentlePat = () => {
    petsRef.current.forEach((p, idx) => {
      if (idx < 2) {
        heartsRef.current.push({ x: p.x, y: p.y - 46, vy: -28, life: 1.8 });
        heartsRef.current.push({ x: p.x + 14, y: p.y - 38, vy: -34, life: 1.5 });
        p.bubble =
          p.species === "cat"
            ? { en: "Purrr ♡", zh: "呼噜噜 ♡" }
            : { en: "Woof ♡", zh: "摇尾巴 ♡" };
        p.bubbleTimer = 2.8;
      }
    });
    pushMoment({
      en: `Gentle chin scratches! ${matchedBuddy.name} blinked slowly with pure cozy bliss.`,
      zh: `轻柔摸了摸下巴，${matchedBuddy.nameZh} 开心得眯起了眼睛。`,
    });
  };

  const handleTossToy = () => {
    toyRef.current = {
      x: 240,
      y: 342,
      vx: 195 + Math.random() * 65,
      vy: -105,
      ttl: 10,
      trail: [{ x: 240, y: 342 }],
    };
    const chaseBubbles: BilingualText[] = [
      { en: "Got it!", zh: "接住它！" },
      { en: "So fluttery!", zh: "羽毛飘呀飘~" },
      { en: "Pounce!", zh: "看我一扑！" },
    ];
    petsRef.current.forEach((p, idx) => {
      if (p.traits.goofy >= 35) {
        p.state = "chase_toy";
        p.stateTimer = 6.5;
        p.bubble = chaseBubbles[idx % chaseBubbles.length];
        p.bubbleTimer = 2.5;
      }
    });
    pushMoment({
      en: "A bouncy feather toy arced across the rug, leaving a light flutter trail as playful paws gave chase.",
      zh: "羽毛逗猫球划出轻盈弧线弹过地毯，活泼的小伙伴立刻追着羽毛跑了起来！",
    });
  };

  const handleToggleWeather = () => {
    const next = !isRainy;
    setIsRainy(next);
    if (next) {
      petsRef.current.forEach((p) => {
        if (p.traits.cuddly > 60 || p.traits.shy > 55) {
          p.state = "nap";
          p.stateTimer = 7;
          p.bubble = { en: "zZz", zh: "打个盹~" };
          p.bubbleTimer = 3.5;
        }
      });
      pushMoment({
        en: "Soft rain began tapping the window; the warm floor lamp clicked on as everyone curled up.",
        zh: "窗外飘起温柔小雨，落地暖灯亮了起来，大家窝在地毯上打起盹。",
      });
    } else {
      pushMoment({
        en: "Golden afternoon sunlight returned across the wooden floorboards.",
        zh: "午后阳光重新洒满木地板，窗台边的小绿植暖洋洋的。",
      });
    }
  };

  const handleSnapPostcard = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const link = document.createElement("a");
    const slug = (userPet.name || "pet")
      .toLowerCase()
      .replace(/[^a-z0-9\u4e00-\u9fa5]+/g, "-")
      .replace(/^-+|-+$/g, "") || "pet";
    link.download = `pawcard-cozy-room-${slug}.png`;
    link.href = canvas.toDataURL("image/png");
    link.click();
    pushMoment({
      en: "Saved a live postcard snapshot of your Mini Cozy Living Room!",
      zh: "已保存此刻的云客厅合照！",
    });
  };

  // Main Canvas animation & autonomous FSM loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let rafId = 0;
    let lastTs = performance.now();

    const drawPet = (c: CanvasRenderingContext2D, p: RoomPet, timeSec: number) => {
      c.save();
      const moving = Math.hypot(p.targetX - p.x, p.targetY - p.y) > 4 && p.state !== "nap";
      const bob = reducedMotion
        ? 0
        : moving
        ? Math.abs(Math.sin(timeSec * 8 + p.bobPhase)) * 5
        : Math.sin(timeSec * 2.2 + p.bobPhase) * 1.6;
      const px = p.x;
      const py = p.y - bob;
      const app = p.appearance;

      // Ground shadow
      c.fillStyle = "rgba(24, 42, 34, 0.14)";
      c.beginPath();
      c.ellipse(p.x, p.y + 18, 31, 10, 0, 0, Math.PI * 2);
      c.fill();

      // Draw flipped horizontally based on facing direction
      c.save();
      c.translate(px, py);
      c.scale(p.facing, 1);

      // 1. Tail (4 distinct morphologies)
      const tailWag = reducedMotion
        ? 0
        : Math.sin(timeSec * (4 + p.traits.goofy / 20) + p.bobPhase) * 6;
      c.strokeStyle = p.palette.primary;
      c.lineCap = "round";
      if (app.tailStyle === "fluffy_plume") {
        c.lineWidth = 11;
        c.beginPath();
        c.moveTo(-20, 4);
        c.quadraticCurveTo(-39, -10 + tailWag * 0.7, -30, -24 + tailWag * 0.6);
        c.stroke();
        // Soft pale tip on fluffy plume tail
        c.fillStyle = p.palette.secondary;
        c.beginPath();
        c.arc(-30, -24 + tailWag * 0.6, 5.5, 0, Math.PI * 2);
        c.fill();
      } else if (app.tailStyle === "bob_curl") {
        c.fillStyle = p.palette.primary;
        c.beginPath();
        c.arc(-26, -2 + tailWag * 0.35, 8.5, 0, Math.PI * 2);
        c.fill();
        c.fillStyle = p.palette.secondary;
        c.beginPath();
        c.arc(-28, -4 + tailWag * 0.35, 3.8, 0, Math.PI * 2);
        c.fill();
      } else if (app.tailStyle === "happy_wag") {
        c.lineWidth = 8;
        c.beginPath();
        c.moveTo(-21, 2);
        c.quadraticCurveTo(-33, -12 + tailWag * 1.15, -24, -24 + tailWag);
        c.stroke();
      } else {
        // sleek_curl
        c.lineWidth = 6.5;
        c.beginPath();
        c.moveTo(-22, 4);
        c.quadraticCurveTo(-38, -5 + tailWag, -32, -22 + tailWag);
        c.stroke();
      }

      // 2. Body (curled oval when napping)
      c.fillStyle = p.palette.primary;
      c.beginPath();
      c.ellipse(
        0,
        p.state === "nap" ? 6 : 2,
        p.state === "nap" ? 30 : 26,
        p.state === "nap" ? 16 : 19,
        0,
        0,
        Math.PI * 2
      );
      c.fill();

      // Back stripes for tabby pets
      if (app.marking === "tabby_stripes") {
        c.strokeStyle = p.palette.accent;
        c.lineWidth = 2.6;
        c.globalAlpha = 0.55;
        for (const sx of [-11, -3, 5]) {
          c.beginPath();
          c.moveTo(sx, p.state === "nap" ? -6 : -14);
          c.quadraticCurveTo(sx - 2, p.state === "nap" ? 1 : -5, sx + 1, p.state === "nap" ? 6 : 2);
          c.stroke();
        }
        c.globalAlpha = 1;
      }

      // Chest / belly marking
      if (app.marking === "tuxedo_bib") {
        c.fillStyle = "#F8F7F2";
        c.beginPath();
        c.ellipse(9, p.state === "nap" ? 8 : 5, 13, 13, 0, 0, Math.PI * 2);
        c.fill();
      } else if (app.marking === "chest_locket" || app.marking === "elder_brows") {
        c.fillStyle = "#F7F3E8";
        c.beginPath();
        c.ellipse(10, p.state === "nap" ? 9 : 6, 9, 8, 0, 0, Math.PI * 2);
        c.fill();
      } else {
        c.fillStyle = p.palette.secondary;
        c.beginPath();
        c.ellipse(6, p.state === "nap" ? 9 : 6, 13, 10, 0, 0, Math.PI * 2);
        c.fill();
      }

      // Cute paws (white mittens for marked pets)
      const pawY = p.state === "nap" ? 17 : 18;
      if (app.marking === "white_mittens" || app.marking === "tuxedo_bib") {
        c.fillStyle = "#FAF8F2";
        c.beginPath();
        c.ellipse(-10, pawY, 6.5, 4.2, 0, 0, Math.PI * 2);
        c.ellipse(10, pawY, 6.5, 4.2, 0, 0, Math.PI * 2);
        c.fill();
      } else {
        c.fillStyle = p.palette.secondary;
        c.beginPath();
        c.ellipse(-10, pawY, 5.5, 3.6, 0, 0, Math.PI * 2);
        c.ellipse(10, pawY, 5.5, 3.6, 0, 0, Math.PI * 2);
        c.fill();
      }

      // 3. Collar / Bowtie / Scarf around neck
      const neckX = p.state === "nap" ? 13 : 14;
      const neckY = p.state === "nap" ? 8 : -1;
      if (app.collar === "coral_bell") {
        c.strokeStyle = "#D95B38";
        c.lineWidth = 4.5;
        c.beginPath();
        c.moveTo(neckX - 10, neckY - 2);
        c.quadraticCurveTo(neckX + 1, neckY + 5, neckX + 10, neckY);
        c.stroke();
        // Little golden bell
        c.fillStyle = "#F5C04F";
        c.beginPath();
        c.arc(neckX + 4, neckY + 6, 4.2, 0, Math.PI * 2);
        c.fill();
        c.strokeStyle = "#A46B17";
        c.lineWidth = 1;
        c.stroke();
      } else if (app.collar === "meadow_bowtie") {
        c.strokeStyle = "#2F7A54";
        c.lineWidth = 4;
        c.beginPath();
        c.moveTo(neckX - 10, neckY - 2);
        c.quadraticCurveTo(neckX + 1, neckY + 4, neckX + 10, neckY);
        c.stroke();
        // Crisp meadow bowtie
        c.fillStyle = "#3E9669";
        c.beginPath();
        c.moveTo(neckX + 3, neckY + 5);
        c.lineTo(neckX - 4, neckY + 1);
        c.lineTo(neckX - 4, neckY + 9);
        c.closePath();
        c.fill();
        c.beginPath();
        c.moveTo(neckX + 3, neckY + 5);
        c.lineTo(neckX + 10, neckY + 1);
        c.lineTo(neckX + 10, neckY + 9);
        c.closePath();
        c.fill();
        c.fillStyle = "#E8F4EC";
        c.beginPath();
        c.arc(neckX + 3, neckY + 5, 2.3, 0, Math.PI * 2);
        c.fill();
      } else if (app.collar === "honey_ribbon") {
        c.strokeStyle = "#E29D33";
        c.lineWidth = 4;
        c.beginPath();
        c.moveTo(neckX - 9, neckY - 1);
        c.quadraticCurveTo(neckX + 1, neckY + 4, neckX + 9, neckY);
        c.stroke();
        c.fillStyle = "#F6C96E";
        c.beginPath();
        c.arc(neckX + 3, neckY + 4, 3.2, 0, Math.PI * 2);
        c.fill();
      } else if (app.collar === "slate_bandana" || app.collar === "terracotta_scarf") {
        c.fillStyle = app.collar === "slate_bandana" ? "#5A768C" : "#C96A4B";
        c.beginPath();
        c.moveTo(neckX - 8, neckY - 1);
        c.lineTo(neckX + 11, neckY);
        c.lineTo(neckX + 4, neckY + 11);
        c.closePath();
        c.fill();
      }

      // 4. Head + Distinct Ear Morphologies
      const hx = p.state === "nap" ? 16 : 18;
      const hy = p.state === "nap" ? 2 : -14;
      c.fillStyle = p.palette.primary;

      if (app.earStyle === "pointed") {
        // Sharp perky cat ears
        c.beginPath();
        c.moveTo(hx - 12, hy - 9);
        c.lineTo(hx - 9, hy - 29);
        c.lineTo(hx + 2, hy - 14);
        c.closePath();
        c.fill();
        c.beginPath();
        c.moveTo(hx + 12, hy - 9);
        c.lineTo(hx + 11, hy - 29);
        c.lineTo(hx - 1, hy - 14);
        c.closePath();
        c.fill();
        // Inner ear blush
        c.fillStyle = "#F0B6A8";
        c.beginPath();
        c.moveTo(hx - 9, hy - 12);
        c.lineTo(hx - 8, hy - 22);
        c.lineTo(hx - 2, hy - 14);
        c.closePath();
        c.fill();
        c.beginPath();
        c.moveTo(hx + 9, hy - 12);
        c.lineTo(hx + 9, hy - 22);
        c.lineTo(hx + 2, hy - 14);
        c.closePath();
        c.fill();
      } else if (app.earStyle === "tufted_tall") {
        // Slightly wider rounded-tip lynx/senior ears with silver/pale tufts
        c.beginPath();
        c.moveTo(hx - 13, hy - 8);
        c.quadraticCurveTo(hx - 14, hy - 31, hx - 6, hy - 26);
        c.lineTo(hx + 1, hy - 14);
        c.closePath();
        c.fill();
        c.beginPath();
        c.moveTo(hx + 13, hy - 8);
        c.quadraticCurveTo(hx + 15, hy - 31, hx + 7, hy - 26);
        c.lineTo(hx - 1, hy - 14);
        c.closePath();
        c.fill();
        // Little silver/cream ear tuft tips
        c.strokeStyle = "#DDE3E8";
        c.lineWidth = 2;
        c.beginPath();
        c.moveTo(hx - 10, hy - 27);
        c.lineTo(hx - 12, hy - 31);
        c.moveTo(hx + 11, hy - 27);
        c.lineTo(hx + 13, hy - 31);
        c.stroke();
      } else if (app.earStyle === "soft_folded") {
        // Adorable folded cat ear tips
        c.beginPath();
        c.ellipse(hx - 11, hy - 14, 7, 5, -0.5, 0, Math.PI * 2);
        c.ellipse(hx + 11, hy - 14, 7, 5, 0.5, 0, Math.PI * 2);
        c.fill();
      } else if (app.earStyle === "perky_dog") {
        // Semi-perky triangle-rounded pup ears
        c.fillStyle = p.palette.accent;
        c.beginPath();
        c.ellipse(hx - 13, hy - 8, 6.5, 13, -0.38, 0, Math.PI * 2);
        c.ellipse(hx + 13, hy - 8, 6.5, 13, 0.38, 0, Math.PI * 2);
        c.fill();
      } else {
        // floppy_long dog ears
        c.fillStyle = app.marking === "spotted_ear" ? "#A67C52" : p.palette.accent;
        c.beginPath();
        c.ellipse(hx - 15, hy + 3, 7, 16, 0.22, 0, Math.PI * 2);
        c.fill();
        c.fillStyle = p.palette.accent;
        c.beginPath();
        c.ellipse(hx + 15, hy + 3, 7, 16, -0.22, 0, Math.PI * 2);
        c.fill();
      }

      // Face circle
      c.fillStyle = p.palette.primary;
      c.beginPath();
      c.arc(hx, hy, 18, 0, Math.PI * 2);
      c.fill();

      // Forehead tabby mark
      if (app.marking === "tabby_stripes") {
        c.strokeStyle = p.palette.accent;
        c.lineWidth = 2;
        c.globalAlpha = 0.6;
        c.beginPath();
        c.moveTo(hx - 3, hy - 15);
        c.lineTo(hx - 1, hy - 10);
        c.moveTo(hx + 2, hy - 16);
        c.lineTo(hx + 2, hy - 10);
        c.moveTo(hx + 7, hy - 15);
        c.lineTo(hx + 5, hy - 10);
        c.stroke();
        c.globalAlpha = 1;
      }

      // Muzzle
      c.fillStyle = app.marking === "tuxedo_bib" ? "#F8F7F2" : p.palette.secondary;
      c.beginPath();
      c.ellipse(hx + 4, hy + 5, 9, 7, 0, 0, Math.PI * 2);
      c.fill();

      // Senior silver eyebrows for elder companions (Charcoal, Shadow, Nutmeg)
      if (app.marking === "elder_brows") {
        c.strokeStyle = "#E6E9EC";
        c.lineWidth = 2.1;
        c.lineCap = "round";
        c.beginPath();
        c.moveTo(hx - 7, hy - 9);
        c.lineTo(hx - 1, hy - 8);
        c.moveTo(hx + 5, hy - 8);
        c.lineTo(hx + 11, hy - 9);
        c.stroke();
      }

      // Eyes (closed curve if napping; luminous iris glint for dark pets)
      c.strokeStyle = "#182A22";
      c.lineWidth = 2;
      if (p.state === "nap") {
        c.strokeStyle = app.eyeIris ? "#DDE5DD" : "#182A22";
        c.beginPath();
        c.arc(hx - 3, hy - 2, 3.2, 0, Math.PI);
        c.stroke();
        c.beginPath();
        c.arc(hx + 8, hy - 2, 3.2, 0, Math.PI);
        c.stroke();
      } else {
        if (app.eyeIris) {
          c.fillStyle = app.eyeIris;
          c.beginPath();
          c.arc(hx - 3, hy - 3, 3.5, 0, Math.PI * 2);
          c.arc(hx + 8, hy - 3, 3.5, 0, Math.PI * 2);
          c.fill();
          c.fillStyle = "#182A22";
          c.beginPath();
          c.arc(hx - 2.6, hy - 3, 1.8, 0, Math.PI * 2);
          c.arc(hx + 8.4, hy - 3, 1.8, 0, Math.PI * 2);
          c.fill();
        } else {
          c.fillStyle = "#182A22";
          c.beginPath();
          c.arc(hx - 3, hy - 3, 2.7, 0, Math.PI * 2);
          c.arc(hx + 8, hy - 3, 2.7, 0, Math.PI * 2);
          c.fill();
        }
        // Tiny eye highlight
        c.fillStyle = "#FFFFFF";
        c.beginPath();
        c.arc(hx - 2.1, hy - 4, 1, 0, Math.PI * 2);
        c.arc(hx + 8.9, hy - 4, 1, 0, Math.PI * 2);
        c.fill();
      }

      // Nose
      c.fillStyle = p.palette.accent;
      c.beginPath();
      c.arc(hx + 4, hy + 3, 2.5, 0, Math.PI * 2);
      c.fill();

      c.restore();

      // Subtle name caption underneath
      c.font =
        p.isUser || p.isMatched
          ? "700 13px 'Plus Jakarta Sans', sans-serif"
          : "600 12px 'Plus Jakarta Sans', sans-serif";
      c.textAlign = "center";
      const label = p.isUser ? `${p.name} ★` : p.name;
      const metrics = c.measureText(label);
      const pillW = metrics.width + 16;
      c.fillStyle = p.isUser
        ? "rgba(217, 91, 56, 0.92)"
        : p.isMatched
        ? "rgba(47, 122, 84, 0.92)"
        : "rgba(24, 42, 34, 0.72)";
      c.beginPath();
      c.roundRect(p.x - pillW / 2, p.y + 24, pillW, 20, 10);
      c.fill();
      c.fillStyle = "#FFFFFF";
      c.fillText(label, p.x, p.y + 38);

      // Floating speech bubble (localized live)
      if (p.bubble && p.bubbleTimer > 0) {
        const bubbleText = p.bubble[localeRef.current];
        c.font = "600 13px 'Plus Jakarta Sans', sans-serif";
        const bw = c.measureText(bubbleText).width + 20;
        const bx = p.x - bw / 2;
        const by = py - 68;
        c.fillStyle = "#FFFFFF";
        c.strokeStyle = "#DCE5DD";
        c.lineWidth = 1.5;
        c.beginPath();
        c.roundRect(bx, by, bw, 28, 12);
        c.fill();
        c.stroke();
        c.fillStyle = "#182A22";
        c.fillText(bubbleText, p.x, by + 18);
      }

      c.restore();
    };

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - lastTs) / 1000);
      lastTs = now;
      const timeSec = now / 1000;
      const rainy = isRainyRef.current;
      const tiers = unlockedRef.current;
      const hasDecor = tiers.has("cozy_decor");
      const hasLantern = tiers.has("guardian_seal");

      // High-DPI scaling
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (canvas.width !== LOGICAL_W * dpr || canvas.height !== LOGICAL_H * dpr) {
        canvas.width = LOGICAL_W * dpr;
        canvas.height = LOGICAL_H * dpr;
      }
      ctx.save();
      ctx.scale(dpr, dpr);

      // 1. Wall & Floorboards
      ctx.fillStyle = rainy ? "#E5EAE6" : "#F7F5EE";
      ctx.fillRect(0, 0, LOGICAL_W, 265);

      ctx.fillStyle = rainy ? "#D4BE9E" : "#E6D2B5";
      ctx.fillRect(0, 265, LOGICAL_W, LOGICAL_H - 265);

      // Subtle floorboard seams
      ctx.strokeStyle = "rgba(122, 85, 48, 0.14)";
      ctx.lineWidth = 1;
      for (let y = 300; y < LOGICAL_H; y += 36) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(LOGICAL_W, y);
        ctx.stroke();
      }
      // Baseboard trim
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(0, 255, LOGICAL_W, 12);

      // 2. Low Wooden Bookshelf with pastel books & top cozy cushion (left-center wall)
      ctx.save();
      // Shelf frame
      ctx.fillStyle = "#C79C71";
      ctx.strokeStyle = "#A4784E";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(156, 196, 122, 70, 6);
      ctx.fill();
      ctx.stroke();
      // Inner shelf recess
      ctx.fillStyle = "#E8D7C0";
      ctx.fillRect(164, 206, 106, 23);
      ctx.fillRect(164, 235, 106, 23);
      // Pastel book spines on top shelf
      const topBooks: Array<[number, number, string]> = [
        [168, 12, "#D97F5A"],
        [182, 10, "#5E9677"],
        [194, 14, "#E6B964"],
        [210, 11, "#7F98AD"],
        [223, 13, "#C9857E"],
      ];
      for (const [bx, bw, col] of topBooks) {
        ctx.fillStyle = col;
        ctx.fillRect(bx, 210, bw, 19);
      }
      // Tiny cozy mug on top shelf right
      ctx.fillStyle = "#FFFFFF";
      ctx.beginPath();
      ctx.roundRect(248, 217, 13, 12, 3);
      ctx.fill();
      // Lower shelf folded blanket & books
      ctx.fillStyle = "#F1F5F0";
      ctx.beginPath();
      ctx.roundRect(168, 241, 44, 15, 4);
      ctx.fill();
      ctx.fillStyle = "#8FAF99";
      ctx.fillRect(222, 239, 12, 19);
      ctx.fillStyle = "#D99326";
      ctx.fillRect(236, 241, 10, 17);
      ctx.fillStyle = "#6F887A";
      ctx.fillRect(248, 239, 13, 19);
      // Soft cream cat perch pad atop bookshelf
      ctx.fillStyle = "#FBF8F0";
      ctx.strokeStyle = "#DCE5DD";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(166, 186, 102, 12, 6);
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      // 3. Compact Sisal Cat Tree & Dangling Pom-Pom (center-back, behind rug)
      ctx.save();
      // Base pad
      ctx.fillStyle = "#D6B792";
      ctx.beginPath();
      ctx.roundRect(450, 256, 72, 12, 5);
      ctx.fill();
      // Sisal scratching post
      ctx.fillStyle = "#DEC297";
      ctx.fillRect(479, 190, 14, 68);
      ctx.strokeStyle = "rgba(143, 108, 66, 0.35)";
      ctx.lineWidth = 1.5;
      for (let sy = 196; sy < 255; sy += 7) {
        ctx.beginPath();
        ctx.moveTo(479, sy);
        ctx.lineTo(493, sy + 2);
        ctx.stroke();
      }
      // Upper wooden perch & soft cushion
      ctx.fillStyle = "#C79C71";
      ctx.beginPath();
      ctx.roundRect(456, 182, 60, 10, 5);
      ctx.fill();
      ctx.fillStyle = "#F5EFE3";
      ctx.beginPath();
      ctx.roundRect(460, 176, 52, 8, 4);
      ctx.fill();
      // Gently swaying dangling pom-pom
      const sway = reducedMotion ? 0 : Math.sin(timeSec * 2.1) * 4;
      ctx.strokeStyle = "#A4784E";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(506, 192);
      ctx.lineTo(506 + sway, 215);
      ctx.stroke();
      ctx.fillStyle = "#E08B6B";
      ctx.beginPath();
      ctx.arc(506 + sway, 218, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // 4. Wide Window (Sunny vs Rainy Evening)
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(556, 36, 260, 172, 14);
      ctx.clip();
      ctx.fillStyle = rainy ? "#354A59" : "#BEE2EE";
      ctx.fillRect(556, 36, 260, 172);

      if (rainy) {
        ctx.strokeStyle = "rgba(218, 236, 245, 0.55)";
        ctx.lineWidth = 1.6;
        for (const drop of rainDropsRef.current) {
          if (!reducedMotion) {
            drop.y += drop.speed * dt;
            drop.x -= 22 * dt;
            if (drop.y > 210) {
              drop.y = 36;
              drop.x = 568 + Math.random() * 245;
            }
          }
          ctx.beginPath();
          ctx.moveTo(drop.x, drop.y);
          ctx.lineTo(drop.x - 4, drop.y + 12);
          ctx.stroke();
        }
      } else {
        ctx.fillStyle = "#FFE699";
        ctx.beginPath();
        ctx.arc(760, 84, 27, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "rgba(255, 255, 255, 0.88)";
        ctx.beginPath();
        ctx.ellipse(642, 92, 40, 17, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.ellipse(674, 86, 26, 15, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = rainy ? "#263C38" : "#7CB286";
      ctx.beginPath();
      ctx.ellipse(686, 215, 190, 48, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Window frame, mullions & sill ledge
      ctx.strokeStyle = "#FFFFFF";
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.roundRect(556, 36, 260, 172, 14);
      ctx.stroke();
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(686, 36);
      ctx.lineTo(686, 208);
      ctx.moveTo(556, 122);
      ctx.lineTo(816, 122);
      ctx.stroke();
      // Crisp white windowsill ledge
      ctx.fillStyle = "#FFFFFF";
      ctx.beginPath();
      ctx.roundRect(546, 204, 280, 10, 4);
      ctx.fill();

      // Windowsill small potted succulent plant (independent non-overlapping leaf paths)
      ctx.save();
      ctx.fillStyle = "#D1825C";
      ctx.beginPath();
      ctx.moveTo(576, 188);
      ctx.lineTo(600, 188);
      ctx.lineTo(596, 205);
      ctx.lineTo(580, 205);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "#41865D";
      ctx.beginPath();
      ctx.ellipse(582, 181, 8, 5, -0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(594, 181, 8, 5, 0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#4E9469";
      ctx.beginPath();
      ctx.ellipse(588, 176, 6, 9, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Sunbeam cast on floor when sunny
      if (!rainy) {
        ctx.fillStyle = "rgba(255, 245, 204, 0.25)";
        ctx.beginPath();
        ctx.moveTo(556, 265);
        ctx.lineTo(816, 265);
        ctx.lineTo(752, 445);
        ctx.lineTo(456, 445);
        ctx.closePath();
        ctx.fill();
      }

      // 5. Wall Art / Unlocked $3 Dual-Pet Portrait (above bookshelf/center-left)
      ctx.save();
      ctx.fillStyle = "#FFFFFF";
      ctx.strokeStyle = hasDecor ? "#D99326" : "#C5D2C7";
      ctx.lineWidth = hasDecor ? 5 : 3;
      ctx.beginPath();
      ctx.roundRect(228, 48, 168, 114, 10);
      ctx.fill();
      ctx.stroke();

      ctx.save();
      ctx.beginPath();
      ctx.rect(240, 60, 144, 90);
      ctx.clip();

      if (hasDecor) {
        const { userPet: uPet, matchedBuddy: mBuddy } = portraitMetaRef.current;
        const uApp = resolvePetAppearance(uPet.id, uPet.species, uPet.palette, true, false);
        const mApp = resolvePetAppearance(mBuddy.id, mBuddy.species, mBuddy.palette, false, true);

        // Warm stationery mat backdrop
        ctx.fillStyle = "#FBF5EA";
        ctx.fillRect(240, 60, 144, 90);
        // Subtle inner passepartout border
        ctx.strokeStyle = "rgba(217, 147, 38, 0.35)";
        ctx.lineWidth = 1.5;
        ctx.strokeRect(243, 63, 138, 84);

        const drawWallPortraitPet = (
          px: number,
          py: number,
          species: Species,
          palette: CoatPalette,
          app: PetAppearance,
          isPrimaryUser: boolean
        ) => {
          // Soft halo behind bust
          ctx.fillStyle = palette.secondary;
          ctx.globalAlpha = 0.42;
          ctx.beginPath();
          ctx.arc(px, py + 2, 23, 0, Math.PI * 2);
          ctx.fill();
          ctx.globalAlpha = 1;

          // Little shoulders peeking up from frame bottom
          ctx.fillStyle = palette.primary;
          ctx.beginPath();
          ctx.ellipse(px, py + 27, 20, 16, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = palette.secondary;
          ctx.beginPath();
          ctx.ellipse(px, py + 28, 9, 10, 0, 0, Math.PI * 2);
          ctx.fill();

          // Tiny collar / bowtie accent
          if (isPrimaryUser) {
            ctx.strokeStyle = "#D95B38";
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.moveTo(px - 10, py + 16);
            ctx.quadraticCurveTo(px, py + 21, px + 10, py + 16);
            ctx.stroke();
            ctx.fillStyle = "#F5C04F";
            ctx.beginPath();
            ctx.arc(px, py + 20, 2.8, 0, Math.PI * 2);
            ctx.fill();
          } else {
            ctx.fillStyle = "#3E9669";
            ctx.beginPath();
            ctx.moveTo(px, py + 19);
            ctx.lineTo(px - 6, py + 16);
            ctx.lineTo(px - 6, py + 22);
            ctx.closePath();
            ctx.fill();
            ctx.beginPath();
            ctx.moveTo(px, py + 19);
            ctx.lineTo(px + 6, py + 16);
            ctx.lineTo(px + 6, py + 22);
            ctx.closePath();
            ctx.fill();
            ctx.fillStyle = "#E8F4EC";
            ctx.beginPath();
            ctx.arc(px, py + 19, 1.8, 0, Math.PI * 2);
            ctx.fill();
          }

          // Ears (cat pointed/folded vs dog floppy)
          if (species === "cat") {
            ctx.fillStyle = palette.primary;
            ctx.beginPath();
            ctx.moveTo(px - 14, py - 5);
            ctx.lineTo(px - 11, py - 24);
            ctx.lineTo(px - 1, py - 12);
            ctx.closePath();
            ctx.fill();
            ctx.beginPath();
            ctx.moveTo(px + 14, py - 5);
            ctx.lineTo(px + 11, py - 24);
            ctx.lineTo(px + 1, py - 12);
            ctx.closePath();
            ctx.fill();
            // Inner ear blush
            ctx.fillStyle = "#F0B6A8";
            ctx.beginPath();
            ctx.moveTo(px - 11, py - 8);
            ctx.lineTo(px - 10, py - 18);
            ctx.lineTo(px - 4, py - 11);
            ctx.closePath();
            ctx.fill();
            ctx.beginPath();
            ctx.moveTo(px + 11, py - 8);
            ctx.lineTo(px + 10, py - 18);
            ctx.lineTo(px + 4, py - 11);
            ctx.closePath();
            ctx.fill();
          } else {
            ctx.fillStyle = palette.accent;
            ctx.beginPath();
            ctx.ellipse(px - 15, py + 1, 6, 13, 0.25, 0, Math.PI * 2);
            ctx.fill();
            ctx.beginPath();
            ctx.ellipse(px + 15, py + 1, 6, 13, -0.25, 0, Math.PI * 2);
            ctx.fill();
          }

          // Head
          ctx.fillStyle = palette.primary;
          ctx.beginPath();
          ctx.ellipse(px, py, 16, 14.5, 0, 0, Math.PI * 2);
          ctx.fill();

          // Muzzle
          ctx.fillStyle = palette.secondary;
          ctx.beginPath();
          ctx.ellipse(px, py + 5, 8.5, 6, 0, 0, Math.PI * 2);
          ctx.fill();

          // Rosy cheeks
          ctx.fillStyle = "rgba(217, 91, 56, 0.26)";
          ctx.beginPath();
          ctx.ellipse(px - 10, py + 2.5, 3.4, 2.2, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.beginPath();
          ctx.ellipse(px + 10, py + 2.5, 3.4, 2.2, 0, 0, Math.PI * 2);
          ctx.fill();

          // Senior silver eyebrows if applicable
          if (app.marking === "elder_brows") {
            ctx.strokeStyle = "#E6E9EC";
            ctx.lineWidth = 1.6;
            ctx.lineCap = "round";
            ctx.beginPath();
            ctx.moveTo(px - 8.5, py - 7);
            ctx.lineTo(px - 3.5, py - 6);
            ctx.moveTo(px + 3.5, py - 6);
            ctx.lineTo(px + 8.5, py - 7);
            ctx.stroke();
          }

          // Expressive eyes (luminous iris for dark coats + crisp sparkle)
          if (app.eyeIris) {
            ctx.fillStyle = app.eyeIris;
            ctx.beginPath();
            ctx.arc(px - 6, py - 2.2, 3.1, 0, Math.PI * 2);
            ctx.fill();
            ctx.beginPath();
            ctx.arc(px + 6, py - 2.2, 3.1, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = "#182A22";
            ctx.beginPath();
            ctx.arc(px - 6, py - 2.2, 1.7, 0, Math.PI * 2);
            ctx.fill();
            ctx.beginPath();
            ctx.arc(px + 6, py - 2.2, 1.7, 0, Math.PI * 2);
            ctx.fill();
          } else {
            ctx.fillStyle = "#182A22";
            ctx.beginPath();
            ctx.arc(px - 6, py - 2.2, 2.4, 0, Math.PI * 2);
            ctx.fill();
            ctx.beginPath();
            ctx.arc(px + 6, py - 2.2, 2.4, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.fillStyle = "#FFFFFF";
          ctx.beginPath();
          ctx.arc(px - 5.2, py - 3, 0.9, 0, Math.PI * 2);
          ctx.fill();
          ctx.beginPath();
          ctx.arc(px + 6.8, py - 3, 0.9, 0, Math.PI * 2);
          ctx.fill();

          // Nose & smile
          ctx.fillStyle = palette.accent;
          ctx.beginPath();
          ctx.ellipse(px, py + 2.8, 2.5, 1.8, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = palette.accent;
          ctx.lineWidth = 1.4;
          ctx.lineCap = "round";
          ctx.beginPath();
          ctx.moveTo(px - 3.6, py + 5.8);
          ctx.quadraticCurveTo(px - 1.8, py + 8, px, py + 5.8);
          ctx.quadraticCurveTo(px + 1.8, py + 8, px + 3.6, py + 5.8);
          ctx.stroke();
        };

        drawWallPortraitPet(280, 114, uPet.species, uPet.palette, uApp, true);
        drawWallPortraitPet(344, 114, mBuddy.species, mBuddy.palette, mApp, false);

        // Crisp vector heart centered gently between both companions
        const hx = 312;
        const hy = 78;
        ctx.fillStyle = "#D95B38";
        ctx.beginPath();
        ctx.moveTo(hx, hy + 7);
        ctx.bezierCurveTo(hx - 10, hy - 1, hx - 9, hy - 9, hx - 4, hy - 9);
        ctx.bezierCurveTo(hx - 1, hy - 9, hx, hy - 6, hx, hy - 5);
        ctx.bezierCurveTo(hx, hy - 6, hx + 1, hy - 9, hx + 4, hy - 9);
        ctx.bezierCurveTo(hx + 9, hy - 9, hx + 10, hy - 1, hx, hy + 7);
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.fillStyle = "#F1F5F0";
        ctx.fillRect(240, 60, 144, 90);
        ctx.strokeStyle = "#2F7A54";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(312, 136);
        ctx.quadraticCurveTo(310, 94, 326, 76);
        ctx.stroke();
        ctx.fillStyle = "#6CA681";
        ctx.beginPath();
        ctx.ellipse(299, 106, 15, 7.5, -0.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.ellipse(326, 97, 15, 7.5, 0.4, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
      ctx.restore();

      // 6. Potted Monstera Plant (far left corner — separate non-self-intersecting leaf paths)
      ctx.save();
      // Stems
      ctx.strokeStyle = "#245E41";
      ctx.lineWidth = 3;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(86, 240);
      ctx.quadraticCurveTo(75, 222, 66, 208);
      ctx.moveTo(88, 240);
      ctx.quadraticCurveTo(100, 220, 110, 202);
      ctx.moveTo(87, 240);
      ctx.lineTo(88, 186);
      ctx.stroke();

      // Left leaf (independent path)
      ctx.fillStyle = "#2A6E4C";
      ctx.beginPath();
      ctx.ellipse(64, 206, 25, 14, -0.58, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "rgba(218, 238, 224, 0.45)";
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(79, 216);
      ctx.lineTo(48, 196);
      ctx.stroke();

      // Right leaf (independent path)
      ctx.fillStyle = "#36855B";
      ctx.beginPath();
      ctx.ellipse(110, 200, 26, 14, 0.48, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "rgba(218, 238, 224, 0.45)";
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(94, 209);
      ctx.lineTo(126, 192);
      ctx.stroke();

      // Center tall leaf (independent path drawn on top)
      ctx.fillStyle = "#2F7A54";
      ctx.beginPath();
      ctx.ellipse(88, 178, 21, 31, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "rgba(218, 238, 224, 0.5)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(88, 204);
      ctx.lineTo(88, 155);
      ctx.stroke();

      // Terracotta pot with subtle rim
      ctx.fillStyle = "#C97553";
      ctx.beginPath();
      ctx.moveTo(58, 240);
      ctx.lineTo(116, 240);
      ctx.lineTo(106, 294);
      ctx.lineTo(68, 294);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "#D88563";
      ctx.beginPath();
      ctx.roundRect(54, 234, 66, 10, 4);
      ctx.fill();
      ctx.restore();

      // 7. Standing Floor Lamp (right corner, glows warm when rainy or $5 lantern unlocked)
      ctx.strokeStyle = "#4A5D53";
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(876, 130);
      ctx.lineTo(876, 298);
      ctx.stroke();
      ctx.fillStyle = "#4A5D53";
      ctx.beginPath();
      ctx.ellipse(876, 298, 24, 7, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = rainy || hasLantern ? "#FCE1A6" : "#EFE9DD";
      ctx.beginPath();
      ctx.moveTo(850, 134);
      ctx.lineTo(902, 134);
      ctx.lineTo(892, 92);
      ctx.lineTo(860, 92);
      ctx.closePath();
      ctx.fill();

      if (rainy || hasLantern) {
        const glow = ctx.createRadialGradient(876, 134, 12, 876, 160, 175);
        glow.addColorStop(0, "rgba(255, 214, 122, 0.45)");
        glow.addColorStop(1, "rgba(255, 214, 122, 0)");
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(876, 160, 175, 0, Math.PI * 2);
        ctx.fill();
      }

      // Unlocked $5 Guardian Hanging Lantern
      if (hasLantern) {
        ctx.strokeStyle = "#D99326";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(476, 0);
        ctx.lineTo(476, 52);
        ctx.stroke();
        ctx.fillStyle = "#F5B841";
        ctx.beginPath();
        ctx.ellipse(476, 72, 18, 22, 0, 0, Math.PI * 2);
        ctx.fill();
        const lGlow = ctx.createRadialGradient(476, 72, 8, 476, 72, 92);
        lGlow.addColorStop(0, "rgba(245, 184, 65, 0.42)");
        lGlow.addColorStop(1, "rgba(245, 184, 65, 0)");
        ctx.fillStyle = lGlow;
        ctx.beginPath();
        ctx.arc(476, 72, 92, 0, Math.PI * 2);
        ctx.fill();
      }

      // 8. Cozy Woven Rug + Soft Linen Throw Cushion
      ctx.fillStyle = "#F1F5F0";
      ctx.strokeStyle = "#C9D8CC";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(480, 378, 282, 76, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Subtle inner stitched rug ring
      ctx.strokeStyle = "rgba(185, 201, 188, 0.55)";
      ctx.lineWidth = 1.5;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.ellipse(480, 378, 256, 62, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      // Always-present soft oatmeal throw pillow on back-left edge of rug
      ctx.save();
      ctx.fillStyle = "#E8DFCF";
      ctx.strokeStyle = "#CBBCA3";
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.ellipse(294, 330, 34, 15, 0.14, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#FAF6EE";
      ctx.beginPath();
      ctx.ellipse(294, 328, 20, 7, 0.14, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Unlocked $3 Plush Tufted Pet Cushion on Rug (soft shadow, piping seam & tuft pleats)
      if (hasDecor) {
        ctx.save();
        ctx.translate(672, 355);
        ctx.rotate(-0.07);

        // Soft cast shadow on rug
        ctx.fillStyle = "rgba(24, 42, 34, 0.14)";
        ctx.beginPath();
        ctx.ellipse(2, 7, 50, 22, 0, 0, Math.PI * 2);
        ctx.fill();

        // Plump velvet cushion body with gentle sunlit highlight gradient
        const cushGrad = ctx.createRadialGradient(-10, -8, 6, 0, 0, 52);
        cushGrad.addColorStop(0, "#EA8360");
        cushGrad.addColorStop(0.65, "#D95F3B");
        cushGrad.addColorStop(1, "#BA4828");
        ctx.fillStyle = cushGrad;
        ctx.strokeStyle = "#A73F22";
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.ellipse(0, 0, 48, 22, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Warm stitched cream piping seam along perimeter
        ctx.strokeStyle = "rgba(249, 228, 198, 0.78)";
        ctx.lineWidth = 1.5;
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        ctx.ellipse(0, -1, 41, 17, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);

        // Soft radiating tuft creases from center button
        ctx.strokeStyle = "rgba(138, 46, 22, 0.28)";
        ctx.lineWidth = 1.4;
        ctx.lineCap = "round";
        for (const [fx, fy] of [
          [-24, -6],
          [24, -6],
          [-26, 7],
          [26, 7],
          [0, -13],
          [0, 12],
        ]) {
          ctx.beginPath();
          ctx.moveTo(0, -1);
          ctx.quadraticCurveTo(fx * 0.5, fy * 0.65, fx, fy);
          ctx.stroke();
        }

        // Tufted center fabric button
        ctx.fillStyle = "rgba(122, 39, 18, 0.25)";
        ctx.beginPath();
        ctx.ellipse(0, 0, 9.5, 5.2, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#F7DFBE";
        ctx.strokeStyle = "#C68353";
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.ellipse(0, -1.2, 7.2, 4, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.restore();
      }

      // Ceramic Snack Bowl
      ctx.fillStyle = "#FFFFFF";
      ctx.strokeStyle = "#4A5D53";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(148, 342, 24, 10, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#C98D4F";
      ctx.beginPath();
      ctx.ellipse(148, 340, 16, 5, 0, 0, Math.PI * 2);
      ctx.fill();

      // 9. Update & Draw Treats
      treatsRef.current = treatsRef.current.filter((t) => {
        t.ttl -= dt;
        ctx.fillStyle = "#A45B2A";
        ctx.beginPath();
        ctx.arc(t.x, t.y, 5, 0, Math.PI * 2);
        ctx.arc(t.x + 10, t.y + 3, 4.5, 0, Math.PI * 2);
        ctx.arc(t.x - 8, t.y + 4, 4, 0, Math.PI * 2);
        ctx.fill();
        return t.ttl > 0;
      });

      // 10. Update & Draw Bouncing Feather Toy + Airy Arc Trail
      const toy = toyRef.current;
      if (toy) {
        toy.ttl -= dt;
        if (!reducedMotion) {
          toy.x += toy.vx * dt;
          toy.y += toy.vy * dt;
          toy.vy += 260 * dt;
          if (toy.y > 410) {
            toy.y = 410;
            toy.vy = -Math.abs(toy.vy) * 0.65;
            toy.vx *= 0.88;
          }
          if (toy.x < 120 || toy.x > 840) {
            toy.vx = -toy.vx * 0.85;
            toy.x = Math.max(120, Math.min(840, toy.x));
          }
          const lastPt = toy.trail[toy.trail.length - 1];
          if (!lastPt || Math.hypot(toy.x - lastPt.x, toy.y - lastPt.y) > 10) {
            toy.trail.push({ x: toy.x, y: toy.y });
            if (toy.trail.length > 18) toy.trail.shift();
          }
        }

        // Delicate airy dotted trajectory arc behind feather toy
        if (toy.trail.length > 1) {
          ctx.save();
          for (let i = 0; i < toy.trail.length; i++) {
            const pt = toy.trail[i];
            const ratio = (i + 1) / toy.trail.length;
            ctx.fillStyle = `rgba(217, 91, 56, ${(ratio * 0.34).toFixed(2)})`;
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, 1.8 + ratio * 2.2, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();
        }

        // Feather plumes + coral ball
        ctx.save();
        ctx.strokeStyle = "#F5B841";
        ctx.lineWidth = 3;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(toy.x, toy.y - 6);
        ctx.quadraticCurveTo(toy.x - 10, toy.y - 24, toy.x - 20, toy.y - 16);
        ctx.stroke();
        ctx.strokeStyle = "#E8927C";
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(toy.x + 2, toy.y - 7);
        ctx.quadraticCurveTo(toy.x - 2, toy.y - 25, toy.x - 11, toy.y - 23);
        ctx.stroke();
        ctx.fillStyle = "#D95B38";
        ctx.beginPath();
        ctx.arc(toy.x, toy.y, 8.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        if (toy.ttl <= 0) toyRef.current = null;
      }

      // 11. Update Autonomous Pet State Machines & Draw Depth-Sorted Pets
      const pets = petsRef.current;
      for (const p of pets) {
        p.stateTimer -= dt;
        if (p.bubbleTimer > 0) p.bubbleTimer -= dt;

        if (p.state === "chase_toy" && toyRef.current) {
          p.targetX = toyRef.current.x;
          p.targetY = Math.max(305, Math.min(425, toyRef.current.y));
        }

        if (p.stateTimer <= 0) {
          const r = Math.random();
          const napChance = rainy ? 0.48 : p.traits.shy > 60 ? 0.34 : 0.2;
          const greetChance = 0.28 + (p.traits.cuddly / 100) * 0.22;

          if (r < napChance) {
            p.state = "nap";
            p.stateTimer = 4.5 + Math.random() * 3.5;
            p.bubble = { en: "zZz", zh: "打盹中~" };
            p.bubbleTimer = 2.6;
          } else if (r < napChance + greetChance && pets.length > 1) {
            const friend = pets.find((other) => other.id !== p.id) ?? pets[0];
            p.state = "greet";
            p.targetX = Math.max(130, Math.min(820, friend.x + (p.x < friend.x ? -64 : 64)));
            p.targetY = Math.max(308, Math.min(425, friend.y));
            p.stateTimer = 3.6;
            p.bubble = { en: "Hi! ♡", zh: "你好呀 ♡" };
            p.bubbleTimer = 2.2;
          } else if (r < 0.85) {
            p.state = "wander";
            p.targetX = 140 + Math.random() * 670;
            p.targetY = 308 + Math.random() * 116;
            p.stateTimer = 3.0 + Math.random() * 3.0;
          } else {
            p.state = "window_watch";
            p.targetX = 610 + Math.random() * 130;
            p.targetY = 302;
            p.stateTimer = 4.0;
            p.bubble = rainy
              ? { en: "Rain...", zh: "听雨中..." }
              : { en: "Sunbeam!", zh: "晒太阳！" };
            p.bubbleTimer = 2.2;
          }
        }

        if (!reducedMotion && p.state !== "nap") {
          const dx = p.targetX - p.x;
          const dy = p.targetY - p.y;
          const dist = Math.hypot(dx, dy);
          if (dist > 3) {
            const speed = p.state === "chase_toy" ? 135 : 42 + (p.traits.goofy / 100) * 32;
            p.x += (dx / dist) * Math.min(dist, speed * dt);
            p.y += (dy / dist) * Math.min(dist, speed * dt);
            if (Math.abs(dx) > 2) p.facing = dx > 0 ? 1 : -1;
          }
        }
      }

      // Gentle pairwise spacing so pet name badges never overlap
      for (let i = 0; i < pets.length; i++) {
        for (let j = i + 1; j < pets.length; j++) {
          const a = pets[i];
          const b = pets[j];
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const dist = Math.hypot(dx, dy) || 0.01;
          const minDist = 102;
          if (dist < minDist) {
            const push = (minDist - dist) * 0.5 * Math.min(1, dt * 6);
            const ux = dx / dist;
            const uy = dy / dist;
            a.x = Math.max(110, Math.min(850, a.x - ux * push));
            b.x = Math.max(110, Math.min(850, b.x + ux * push));
            a.y = Math.max(304, Math.min(430, a.y - uy * push * 0.45));
            b.y = Math.max(304, Math.min(430, b.y + uy * push * 0.45));
          }
        }
      }

      // Keep pet name pills (p.y + 24..44) slightly clear of ground treats so labels never occlude kibble
      for (const p of pets) {
        for (const tr of treatsRef.current) {
          const pillCenterY = p.y + 34;
          const dx = p.x - tr.x;
          const dy = pillCenterY - tr.y;
          if (Math.abs(dx) < 46 && Math.abs(dy) < 20) {
            const pushX = dx >= 0 ? 1 : -1;
            p.x = Math.max(110, Math.min(850, p.x + pushX * (46 - Math.abs(dx)) * 0.35));
            p.y = Math.max(304, Math.min(428, p.y + (dy >= 0 ? 1 : -1) * (20 - Math.abs(dy)) * 0.25));
          }
        }
      }

      const sortedPets = [...pets].sort((a, b) => a.y - b.y);
      for (const p of sortedPets) {
        drawPet(ctx, p, timeSec);
      }

      // 12. Floating Heart Particles
      heartsRef.current = heartsRef.current.filter((h) => {
        h.life -= dt;
        h.y += h.vy * dt;
        ctx.fillStyle = `rgba(217, 91, 56, ${Math.max(0, h.life / 1.8)})`;
        ctx.font = "700 18px sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("♥", h.x, h.y);
        return h.life > 0;
      });

      // Rainy cozy ambient tint overlay
      if (rainy) {
        ctx.fillStyle = "rgba(30, 48, 62, 0.08)";
        ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);
      }

      ctx.restore();
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [userPet.palette.primary, matchedBuddy.palette.primary]);

  return (
    <section id="room" className="room-pane" aria-labelledby="room-heading">
      <div className="room-pane-head">
        <div>
          <h2 id="room-heading" className="room-pane-title">
            {locale === "zh"
              ? "迷你云客厅"
              : "Mini Cozy Living Room"}
          </h2>
          <p className="room-pane-desc">
            {locale === "zh"
              ? `你家毛孩正和同款伙伴 ${matchedBuddy.nameZh} 住在一起，试试投喂、摸头、丢逗猫球或切换雨夜暖灯。`
              : `Your pet hangs out live with matched buddy ${matchedBuddy.name}. Offer treats, toss a toy, or switch on the rainy evening lamp.`}
          </p>
        </div>

        <button type="button" className="btn-secondary compact-btn" onClick={handleSnapPostcard}>
          {locale === "zh" ? "保存客厅合照" : "Snap room postcard"}
        </button>
      </div>

      <div className="room-stage-shell">
        <canvas
          ref={canvasRef}
          className="room-canvas"
          aria-label={
            locale === "zh"
              ? "互动迷你云客厅，展示你的毛孩分身与同款收容所小伙伴"
              : "Interactive Mini Cozy Living Room with pet avatars"
          }
        />

        <div
          className="room-toolbar"
          role="toolbar"
          aria-label={locale === "zh" ? "客厅互动操作" : "Living room actions"}
        >
          <button type="button" className="room-tool-btn" onClick={handleOfferTreat}>
            {locale === "zh" ? "投喂小零食" : "Offer treat"}
          </button>
          <button type="button" className="room-tool-btn" onClick={handleGentlePat}>
            {locale === "zh" ? "轻柔摸摸头" : "Gentle pat"}
          </button>
          <button type="button" className="room-tool-btn" onClick={handleTossToy}>
            {locale === "zh" ? "丢出逗猫球" : "Toss feather toy"}
          </button>
          <button
            type="button"
            className={`room-tool-btn ${isRainy ? "is-toggled" : ""}`}
            aria-pressed={isRainy}
            onClick={handleToggleWeather}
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

        <div className="room-moments" aria-live="polite">
          <h3 className="moments-heading">
            {locale === "zh" ? "客厅小剧场日志" : "Living room moments"}
          </h3>
          <ul className="moments-list">
            {moments.map((m, idx) => (
              <li key={idx}>{m[locale]}</li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
