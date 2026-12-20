import { useEffect, useRef, useState } from "react";
import { ILLUSTRATIVE_SHELTER_BUDDIES } from "../data/companions";
import type { CoatPalette, Locale, PersonalityTraits, PetProfile, ShelterBuddy, Species, TierId } from "../types";

interface CozyLivingRoomProps {
  userPet: PetProfile;
  matchedBuddy: ShelterBuddy;
  unlockedTiers: Set<TierId>;
  locale: Locale;
}

type PetActionState = "wander" | "greet" | "chase_toy" | "nap" | "snack" | "window_watch";

interface RoomPet {
  id: string;
  name: string;
  species: Species;
  palette: CoatPalette;
  traits: PersonalityTraits;
  isUser: boolean;
  isMatched: boolean;
  x: number;
  y: number;
  targetX: number;
  targetY: number;
  facing: number; // 1 right, -1 left
  state: PetActionState;
  stateTimer: number;
  bubble: string | null;
  bubbleTimer: number;
  bobPhase: number;
}

interface RoomToy {
  x: number;
  y: number;
  vx: number;
  vy: number;
  ttl: number;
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
      x: 560 + ((i * 37) % 240),
      y: 45 + ((i * 23) % 150),
      speed: 120 + (i % 5) * 28,
    }))
  );

  const [isRainy, setIsRainy] = useState(false);
  const isRainyRef = useRef(isRainy);
  isRainyRef.current = isRainy;

  const unlockedRef = useRef(unlockedTiers);
  unlockedRef.current = unlockedTiers;

  const [moments, setMoments] = useState<string[]>([
    locale === "zh"
      ? `${userPet.name || "Mochi"} 刚搬进迷你云客厅，正和 ${matchedBuddy.nameZh} 互相嗅嗅打招呼。`
      : `${userPet.name || "Mochi"} stepped into the cozy living room to say hello to ${matchedBuddy.name}.`,
  ]);

  const pushMoment = (msg: string) => {
    setMoments((prev) => [msg, ...prev].slice(0, 4));
  };

  // Sync pets whenever userPet or matchedBuddy changes
  useEffect(() => {
    const roommates = ILLUSTRATIVE_SHELTER_BUDDIES.filter(
      (b) => b.id !== matchedBuddy.id
    ).slice(0, 2);

    const existing = new Map(petsRef.current.map((p) => [p.id, p]));
    const buildPet = (
      id: string,
      name: string,
      species: Species,
      palette: CoatPalette,
      traits: PersonalityTraits,
      isUser: boolean,
      isMatched: boolean,
      defaultX: number,
      defaultY: number
    ): RoomPet => {
      const prev = existing.get(id);
      if (prev) {
        return { ...prev, name, species, palette, traits, isUser, isMatched };
      }
      return {
        id,
        name,
        species,
        palette,
        traits,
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
        userPet.name || "Mochi",
        userPet.species,
        userPet.palette,
        userPet.traits,
        true,
        false,
        300,
        355
      ),
      buildPet(
        "matched-buddy",
        locale === "zh" ? matchedBuddy.nameZh : matchedBuddy.name,
        matchedBuddy.species,
        matchedBuddy.palette,
        matchedBuddy.traits,
        false,
        true,
        490,
        345
      ),
      ...roommates.map((rm, idx) =>
        buildPet(
          rm.id,
          locale === "zh" ? rm.nameZh : rm.name,
          rm.species,
          rm.palette,
          rm.traits,
          false,
          false,
          idx === 0 ? 690 : 185,
          idx === 0 ? 372 : 395
        )
      ),
    ];
  }, [userPet, matchedBuddy, locale]);

  // Interactive visitor triggers
  const handleOfferTreat = () => {
    const tx = 360 + Math.random() * 240;
    const ty = 345 + Math.random() * 65;
    treatsRef.current.push({ x: tx, y: ty, ttl: 9 });
    petsRef.current.forEach((p, idx) => {
      if (p.state !== "nap" || p.traits.goofy > 40) {
        p.state = "snack";
        const angle = (idx / Math.max(1, petsRef.current.length)) * Math.PI * 2;
        p.targetX = Math.max(130, Math.min(820, tx + Math.cos(angle) * 78));
        p.targetY = Math.max(305, Math.min(425, ty + Math.sin(angle) * 32));
        p.stateTimer = 4.2;
        p.bubble = locale === "zh" ? "小鱼干！" : "Yum!";
        p.bubbleTimer = 2.6;
      }
    });
    pushMoment(
      locale === "zh"
        ? `你撒下一把香喷喷的小零食，${userPet.name || "Mochi"} 和 ${matchedBuddy.nameZh} 迈着小碎步凑了过来。`
        : `You placed warm treats on the rug, and ${userPet.name || "Mochi"} trotted over with ${matchedBuddy.name}.`
    );
  };

  const handleGentlePat = () => {
    petsRef.current.forEach((p, idx) => {
      if (idx < 2) {
        heartsRef.current.push({ x: p.x, y: p.y - 46, vy: -28, life: 1.8 });
        heartsRef.current.push({ x: p.x + 14, y: p.y - 38, vy: -34, life: 1.5 });
        p.bubble = p.species === "cat" ? "Purrr ♡" : "Woof ♡";
        p.bubbleTimer = 2.8;
      }
    });
    pushMoment(
      locale === "zh"
        ? `轻柔摸了摸头，${matchedBuddy.nameZh} 开心得眯起了眼睛。`
        : `Gentle chin scratches! ${matchedBuddy.name} blinked slowly with pure cozy bliss.`
    );
  };

  const handleTossToy = () => {
    toyRef.current = {
      x: 240,
      y: 350,
      vx: 190 + Math.random() * 70,
      vy: -85,
      ttl: 10,
    };
    petsRef.current.forEach((p) => {
      if (p.traits.goofy >= 35) {
        p.state = "chase_toy";
        p.stateTimer = 6.5;
        p.bubble = locale === "zh" ? "接住它！" : "Got it!";
        p.bubbleTimer = 2.2;
      }
    });
    pushMoment(
      locale === "zh"
        ? `羽毛逗猫球弹过地毯，活泼的小伙伴立刻开启追逐赛！`
        : `A bouncy feather toy skittered across the rug, and playful paws gave chase immediately.`
    );
  };

  const handleToggleWeather = () => {
    const next = !isRainy;
    setIsRainy(next);
    if (next) {
      petsRef.current.forEach((p) => {
        if (p.traits.cuddly > 60 || p.traits.shy > 55) {
          p.state = "nap";
          p.stateTimer = 7;
          p.bubble = "zZz";
          p.bubbleTimer = 3.5;
        }
      });
      pushMoment(
        locale === "zh"
          ? `窗外飘起温柔小雨，落地暖灯亮了起来，大家窝在地毯上打起盹。`
          : `Soft rain began tapping the window; the warm floor lamp clicked on as everyone curled up.`
      );
    } else {
      pushMoment(
        locale === "zh"
          ? `午后阳光重新洒满木地板，窗台边暖洋洋的。`
          : `Golden afternoon sunlight returned across the wooden floorboards.`
      );
    }
  };

  const handleSnapPostcard = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const link = document.createElement("a");
    link.download = `pawcard-cozy-room-${(userPet.name || "pet").toLowerCase().replace(/[^a-z0-9]+/g, "-")}.png`;
    link.href = canvas.toDataURL("image/png");
    link.click();
    pushMoment(
      locale === "zh"
        ? `已保存此刻的云客厅合照！`
        : `Saved a live postcard snapshot of your Mini Cozy Living Room!`
    );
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
      const bob = reducedMotion ? 0 : moving ? Math.abs(Math.sin(timeSec * 8 + p.bobPhase)) * 5 : Math.sin(timeSec * 2.2 + p.bobPhase) * 1.6;
      const px = p.x;
      const py = p.y - bob;

      // Ground shadow
      c.fillStyle = "rgba(24, 42, 34, 0.14)";
      c.beginPath();
      c.ellipse(p.x, p.y + 18, 30, 10, 0, 0, Math.PI * 2);
      c.fill();

      // Draw flipped horizontally based on facing direction
      c.save();
      c.translate(px, py);
      c.scale(p.facing, 1);

      // Tail
      const tailWag = reducedMotion ? 0 : Math.sin(timeSec * (4 + p.traits.goofy / 20) + p.bobPhase) * 6;
      c.strokeStyle = p.palette.primary;
      c.lineWidth = 7;
      c.lineCap = "round";
      c.beginPath();
      c.moveTo(-22, 4);
      c.quadraticCurveTo(-36, -6 + tailWag, -32, -20 + tailWag);
      c.stroke();

      // Body (curled oval when napping)
      c.fillStyle = p.palette.primary;
      c.beginPath();
      c.ellipse(0, p.state === "nap" ? 6 : 2, p.state === "nap" ? 30 : 26, p.state === "nap" ? 16 : 19, 0, 0, Math.PI * 2);
      c.fill();

      c.fillStyle = p.palette.secondary;
      c.beginPath();
      c.ellipse(6, p.state === "nap" ? 9 : 6, 14, 11, 0, 0, Math.PI * 2);
      c.fill();

      // Head
      const hx = p.state === "nap" ? 16 : 18;
      const hy = p.state === "nap" ? 2 : -14;
      c.fillStyle = p.palette.primary;
      if (p.species === "cat") {
        c.beginPath();
        c.moveTo(hx - 12, hy - 10);
        c.lineTo(hx - 8, hy - 28);
        c.lineTo(hx + 2, hy - 14);
        c.closePath();
        c.fill();
        c.beginPath();
        c.moveTo(hx + 12, hy - 10);
        c.lineTo(hx + 10, hy - 28);
        c.lineTo(hx - 2, hy - 14);
        c.closePath();
        c.fill();
      } else {
        c.fillStyle = p.palette.accent;
        c.beginPath();
        c.ellipse(hx - 14, hy + 2, 7, 15, 0.2, 0, Math.PI * 2);
        c.ellipse(hx + 14, hy + 2, 7, 15, -0.2, 0, Math.PI * 2);
        c.fill();
      }

      c.fillStyle = p.palette.primary;
      c.beginPath();
      c.arc(hx, hy, 18, 0, Math.PI * 2);
      c.fill();

      c.fillStyle = p.palette.secondary;
      c.beginPath();
      c.ellipse(hx + 4, hy + 5, 9, 7, 0, 0, Math.PI * 2);
      c.fill();

      // Eyes (closed curve if napping)
      c.strokeStyle = "#182A22";
      c.fillStyle = "#182A22";
      c.lineWidth = 2;
      if (p.state === "nap") {
        c.beginPath();
        c.arc(hx - 3, hy - 2, 3.2, 0, Math.PI);
        c.stroke();
        c.beginPath();
        c.arc(hx + 8, hy - 2, 3.2, 0, Math.PI);
        c.stroke();
      } else {
        c.beginPath();
        c.arc(hx - 3, hy - 3, 2.7, 0, Math.PI * 2);
        c.arc(hx + 8, hy - 3, 2.7, 0, Math.PI * 2);
        c.fill();
      }

      // Nose
      c.fillStyle = p.palette.accent;
      c.beginPath();
      c.arc(hx + 4, hy + 3, 2.5, 0, Math.PI * 2);
      c.fill();

      c.restore();

      // Subtle name caption underneath
      c.font = p.isUser || p.isMatched ? "700 13px 'Plus Jakarta Sans', sans-serif" : "600 12px 'Plus Jakarta Sans', sans-serif";
      c.textAlign = "center";
      const label = p.isUser ? `${p.name} ★` : p.name;
      const metrics = c.measureText(label);
      const pillW = metrics.width + 16;
      c.fillStyle = p.isUser ? "rgba(217, 91, 56, 0.92)" : p.isMatched ? "rgba(47, 122, 84, 0.92)" : "rgba(24, 42, 34, 0.72)";
      c.beginPath();
      c.roundRect(p.x - pillW / 2, p.y + 24, pillW, 20, 10);
      c.fill();
      c.fillStyle = "#FFFFFF";
      c.fillText(label, p.x, p.y + 38);

      // Floating speech bubble
      if (p.bubble && p.bubbleTimer > 0) {
        c.font = "600 13px 'Plus Jakarta Sans', sans-serif";
        const bw = c.measureText(p.bubble).width + 20;
        const bx = p.x - bw / 2;
        const by = py - 66;
        c.fillStyle = "#FFFFFF";
        c.strokeStyle = "#DCE5DD";
        c.lineWidth = 1.5;
        c.beginPath();
        c.roundRect(bx, by, bw, 28, 12);
        c.fill();
        c.stroke();
        c.fillStyle = "#182A22";
        c.fillText(p.bubble, p.x, by + 18);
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

      // 2. Wide Window (Sunny vs Rainy Evening)
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(545, 36, 270, 172, 14);
      ctx.clip();
      ctx.fillStyle = rainy ? "#354A59" : "#BEE2EE";
      ctx.fillRect(545, 36, 270, 172);

      if (rainy) {
        // Soft raindrops outside
        ctx.strokeStyle = "rgba(218, 236, 245, 0.55)";
        ctx.lineWidth = 1.6;
        for (const drop of rainDropsRef.current) {
          if (!reducedMotion) {
            drop.y += drop.speed * dt;
            drop.x -= 22 * dt;
            if (drop.y > 210) {
              drop.y = 36;
              drop.x = 560 + Math.random() * 255;
            }
          }
          ctx.beginPath();
          ctx.moveTo(drop.x, drop.y);
          ctx.lineTo(drop.x - 4, drop.y + 12);
          ctx.stroke();
        }
      } else {
        // Warm sun + soft cloud
        ctx.fillStyle = "#FFE699";
        ctx.beginPath();
        ctx.arc(755, 84, 28, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "rgba(255, 255, 255, 0.85)";
        ctx.beginPath();
        ctx.ellipse(635, 92, 42, 18, 0, 0, Math.PI * 2);
        ctx.ellipse(668, 86, 28, 16, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      // Distant green hill
      ctx.fillStyle = rainy ? "#263C38" : "#7CB286";
      ctx.beginPath();
      ctx.ellipse(680, 215, 195, 48, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Window frame & mullions
      ctx.strokeStyle = "#FFFFFF";
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.roundRect(545, 36, 270, 172, 14);
      ctx.stroke();
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(680, 36);
      ctx.lineTo(680, 208);
      ctx.moveTo(545, 122);
      ctx.lineTo(815, 122);
      ctx.stroke();

      // Sunbeam cast on floor when sunny
      if (!rainy) {
        ctx.fillStyle = "rgba(255, 245, 204, 0.25)";
        ctx.beginPath();
        ctx.moveTo(545, 265);
        ctx.lineTo(815, 265);
        ctx.lineTo(750, 445);
        ctx.lineTo(445, 445);
        ctx.closePath();
        ctx.fill();
      }

      // 3. Wall Art / Unlocked $3 Dual-Pet Portrait
      ctx.save();
      ctx.fillStyle = "#FFFFFF";
      ctx.strokeStyle = hasDecor ? "#D99326" : "#C5D2C7";
      ctx.lineWidth = hasDecor ? 5 : 3;
      ctx.beginPath();
      ctx.roundRect(210, 56, 176, 122, 10);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "#F1F5F0";
      ctx.fillRect(222, 68, 152, 98);
      if (hasDecor) {
        // Dual portrait silhouette of user pet + matched buddy!
        ctx.fillStyle = userPet.palette.primary;
        ctx.beginPath();
        ctx.arc(270, 122, 22, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = matchedBuddy.palette.primary;
        ctx.beginPath();
        ctx.arc(326, 122, 22, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#D95B38";
        ctx.font = "700 18px sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("♡", 298, 98);
      } else {
        // Simple botanical leaf print
        ctx.strokeStyle = "#2F7A54";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(298, 150);
        ctx.quadraticCurveTo(296, 105, 314, 86);
        ctx.stroke();
        ctx.fillStyle = "#6CA681";
        ctx.beginPath();
        ctx.ellipse(285, 118, 16, 8, -0.5, 0, Math.PI * 2);
        ctx.ellipse(314, 108, 16, 8, 0.4, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // 4. Potted Monstera Plant (left corner)
      ctx.fillStyle = "#C97553";
      ctx.beginPath();
      ctx.moveTo(74, 240);
      ctx.lineTo(132, 240);
      ctx.lineTo(122, 294);
      ctx.lineTo(84, 294);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "#2F7A54";
      ctx.beginPath();
      ctx.ellipse(80, 206, 26, 15, -0.6, 0, Math.PI * 2);
      ctx.ellipse(126, 200, 28, 15, 0.5, 0, Math.PI * 2);
      ctx.ellipse(104, 178, 22, 32, 0, 0, Math.PI * 2);
      ctx.fill();

      // 5. Standing Floor Lamp (right corner, glows warm when rainy or $5 lantern unlocked)
      ctx.strokeStyle = "#4A5D53";
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(868, 130);
      ctx.lineTo(868, 298);
      ctx.stroke();
      ctx.fillStyle = "#4A5D53";
      ctx.beginPath();
      ctx.ellipse(868, 298, 24, 7, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = rainy || hasLantern ? "#FCE1A6" : "#EFE9DD";
      ctx.beginPath();
      ctx.moveTo(842, 134);
      ctx.lineTo(894, 134);
      ctx.lineTo(884, 92);
      ctx.lineTo(852, 92);
      ctx.closePath();
      ctx.fill();

      if (rainy || hasLantern) {
        const glow = ctx.createRadialGradient(868, 134, 12, 868, 160, 175);
        glow.addColorStop(0, "rgba(255, 214, 122, 0.45)");
        glow.addColorStop(1, "rgba(255, 214, 122, 0)");
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(868, 160, 175, 0, Math.PI * 2);
        ctx.fill();
      }

      // Unlocked $5 Guardian Hanging Lantern
      if (hasLantern) {
        ctx.strokeStyle = "#D99326";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(468, 0);
        ctx.lineTo(468, 52);
        ctx.stroke();
        ctx.fillStyle = "#F5B841";
        ctx.beginPath();
        ctx.ellipse(468, 72, 18, 22, 0, 0, Math.PI * 2);
        ctx.fill();
        const lGlow = ctx.createRadialGradient(468, 72, 8, 468, 72, 92);
        lGlow.addColorStop(0, "rgba(245, 184, 65, 0.42)");
        lGlow.addColorStop(1, "rgba(245, 184, 65, 0)");
        ctx.fillStyle = lGlow;
        ctx.beginPath();
        ctx.arc(468, 72, 92, 0, Math.PI * 2);
        ctx.fill();
      }

      // 6. Cozy Woven Rug
      ctx.fillStyle = "#F1F5F0";
      ctx.strokeStyle = "#C9D8CC";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(475, 376, 275, 76, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Unlocked $3 Plush Velvet Cushion on Rug
      if (hasDecor) {
        ctx.fillStyle = "#D95B38";
        ctx.beginPath();
        ctx.ellipse(660, 355, 48, 22, -0.08, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#F7D9B4";
        ctx.beginPath();
        ctx.ellipse(660, 352, 34, 13, -0.08, 0, Math.PI * 2);
        ctx.fill();
      }

      // Ceramic Snack Bowl
      ctx.fillStyle = "#FFFFFF";
      ctx.strokeStyle = "#4A5D53";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(158, 340, 24, 10, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#C98D4F";
      ctx.beginPath();
      ctx.ellipse(158, 338, 16, 5, 0, 0, Math.PI * 2);
      ctx.fill();

      // 7. Update & Draw Treats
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

      // 8. Update & Draw Bouncing Feather Toy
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
        }
        ctx.fillStyle = "#D95B38";
        ctx.beginPath();
        ctx.arc(toy.x, toy.y, 9, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "#F5B841";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(toy.x, toy.y - 6);
        ctx.quadraticCurveTo(toy.x - 10, toy.y - 22, toy.x - 18, toy.y - 16);
        ctx.stroke();
        if (toy.ttl <= 0) toyRef.current = null;
      }

      // 9. Update Autonomous Pet State Machines & Draw Depth-Sorted Pets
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
            p.bubble = "zZz";
            p.bubbleTimer = 2.6;
          } else if (r < napChance + greetChance && pets.length > 1) {
            const friend = pets.find((other) => other.id !== p.id) ?? pets[0];
            p.state = "greet";
            p.targetX = Math.max(130, Math.min(820, friend.x + (p.x < friend.x ? -58 : 58)));
            p.targetY = Math.max(305, Math.min(425, friend.y));
            p.stateTimer = 3.6;
            p.bubble = "Hi! ♡";
            p.bubbleTimer = 2.2;
          } else if (r < 0.85) {
            p.state = "wander";
            p.targetX = 140 + Math.random() * 670;
            p.targetY = 305 + Math.random() * 118;
            p.stateTimer = 3.0 + Math.random() * 3.0;
          } else {
            p.state = "window_watch";
            p.targetX = 610 + Math.random() * 130;
            p.targetY = 300;
            p.stateTimer = 4.0;
            p.bubble = rainy ? "Rain..." : "Sunbeam!";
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
          const minDist = 96;
          if (dist < minDist) {
            const push = ((minDist - dist) * 0.5) * Math.min(1, dt * 6);
            const ux = dx / dist;
            const uy = dy / dist;
            a.x = Math.max(110, Math.min(850, a.x - ux * push));
            b.x = Math.max(110, Math.min(850, b.x + ux * push));
            a.y = Math.max(300, Math.min(430, a.y - uy * push * 0.45));
            b.y = Math.max(300, Math.min(430, b.y + uy * push * 0.45));
          }
        }
      }

      const sortedPets = [...pets].sort((a, b) => a.y - b.y);
      for (const p of sortedPets) {
        drawPet(ctx, p, timeSec);
      }

      // 10. Floating Heart Particles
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
    <section id="room" className="content-section" aria-labelledby="room-heading">
      <div className="section-head">
        <div>
          <h2 id="room-heading" className="section-title">
            {locale === "zh"
              ? "迷你云客厅：和你家毛孩及同款小伙伴一起发呆"
              : "Mini Cozy Living Room"}
          </h2>
          <p className="section-desc">
            {locale === "zh"
              ? "你的毛孩分身已经和同款流浪小伙伴搬进同一间阳光客厅。试着投喂、摸头、丢逗猫球，或点亮雨夜暖灯。"
              : "Your pet avatar hangs out right alongside your matched shelter buddy and roommates. Offer treats, toss a toy, or switch to a rainy evening."}
          </p>
        </div>

        <button type="button" className="btn-secondary" onClick={handleSnapPostcard}>
          {locale === "zh" ? "保存客厅合照 PNG" : "Snap room postcard"}
        </button>
      </div>

      <div className="room-stage-shell">
        <canvas
          ref={canvasRef}
          className="room-canvas"
          aria-label="Interactive Mini Cozy Living Room with pet avatars"
        />

        <div className="room-toolbar" role="toolbar" aria-label="Living room actions">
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
                : "Switch to sunny afternoon"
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
              <li key={idx}>{m}</li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
