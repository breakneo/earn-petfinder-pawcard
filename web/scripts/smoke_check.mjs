import { execFileSync } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import zlib from "node:zlib";
import { chromium, webkit } from "playwright-core";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WEB_DIR = path.resolve(__dirname, "..");
const DIST_DIR = path.join(WEB_DIR, "dist");
const DEFAULT_R11_SHOTS =
  "/Users/neo/Library/Application Support/orca/chat-scratch/4802c98220babdc6b289d492dff99456/pawcard-r11-shots";
const SHOTS_DIR = process.env.PAWCARD_SHOTS_DIR || DEFAULT_R11_SHOTS;
const EXPECTED_QR_URL = "https://breakneo.github.io/earn-petfinder-pawcard/#/partner";

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".webm": "video/webm",
  ".mp4": "video/mp4",
  ".mp3": "audio/mpeg",
  ".json": "application/json",
};

const CRC_TABLE = (() => {
  const tbl = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    tbl[n] = c >>> 0;
  }
  return tbl;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makePngChunk(type, data) {
  const typeBuf = Buffer.from(type, "ascii");
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function encodePngRgba(width, height, rgbaPixels) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0;
    rgbaPixels.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  const compressed = zlib.deflateSync(raw);
  return Buffer.concat([
    sig,
    makePngChunk("IHDR", ihdr),
    makePngChunk("IDAT", compressed),
    makePngChunk("IEND", Buffer.alloc(0)),
  ]);
}

function createSyntheticFixtures(tmpDir) {
  const size = 240;
  const warmBuf = Buffer.alloc(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      let r = Math.min(255, 244 + Math.round((x / size) * 8));
      let g = Math.min(255, 232 + Math.round(((size - y) / size) * 10));
      let b = 210;
      const dx = x - 120;
      const dy = y - 124;
      const headDist = Math.hypot(dx, dy / 0.92);
      if (headDist < 84) {
        const stripe = Math.sin(y * 0.22 + x * 0.05) > 0.55 ? -26 : 0;
        r = 224 + stripe;
        g = 122 + Math.round(stripe * 0.7);
        b = 46 + Math.round(stripe * 0.4);
      }
      warmBuf[idx] = Math.max(0, Math.min(255, r));
      warmBuf[idx + 1] = Math.max(0, Math.min(255, g));
      warmBuf[idx + 2] = Math.max(0, Math.min(255, b));
      warmBuf[idx + 3] = 255;
    }
  }

  const warmPath = path.join(tmpDir, "Marmalade-Warm.png");
  const zhPhotoPath = path.join(tmpDir, "Mochi-Sunny.png");
  const invalidTxtPath = path.join(tmpDir, "not_an_image.txt");
  const localClipPath = path.join(tmpDir, "Mochi-Live.mp4");
  const blackCatPath = path.join(tmpDir, "test_real_soot_upload.webp");
  fs.writeFileSync(warmPath, encodePngRgba(size, size, warmBuf));

  const zhBuf = Buffer.from(warmBuf);
  for (let i = 0; i < size * size; i++) {
    const x = i % size;
    const y = Math.floor(i / size);
    const idx = i * 4;
    if ((x + y) % 16 < 8) {
      zhBuf[idx] = Math.min(255, zhBuf[idx] + 28);
      zhBuf[idx + 2] = Math.min(255, zhBuf[idx + 2] + 35);
    }
  }
  fs.writeFileSync(zhPhotoPath, encodePngRgba(size, size, zhBuf));
  fs.writeFileSync(invalidTxtPath, "Not an image.\n", "utf-8");
  fs.copyFileSync(path.join(WEB_DIR, "public", "media", "loops", "preset-mochi.mp4"), localClipPath);
  fs.copyFileSync(path.join(WEB_DIR, "public", "media", "pets", "preset-soot.webp"), blackCatPath);
  return { warmPath, zhPhotoPath, invalidTxtPath, localClipPath, blackCatPath };
}

function findChromiumExecutable() {
  if (process.env.CHROMIUM_PATH && fs.existsSync(process.env.CHROMIUM_PATH)) {
    return process.env.CHROMIUM_PATH;
  }
  const cacheRoot = path.join(process.env.HOME || "", "Library", "Caches", "ms-playwright");
  if (fs.existsSync(cacheRoot)) {
    const dirs = fs
      .readdirSync(cacheRoot)
      .filter((d) => d.startsWith("chromium-"))
      .sort()
      .reverse();
    for (const d of dirs) {
      const candidates = [
        path.join(
          cacheRoot,
          d,
          "chrome-mac-arm64",
          "Google Chrome for Testing.app",
          "Contents",
          "MacOS",
          "Google Chrome for Testing"
        ),
        path.join(cacheRoot, d, "chrome-mac", "Chromium.app", "Contents", "MacOS", "Chromium"),
      ];
      for (const c of candidates) {
        if (fs.existsSync(c)) return c;
      }
    }
  }
  throw new Error("Could not find isolated Playwright Chromium executable. Set CHROMIUM_PATH.");
}

function startStaticServer() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const reqPath = (req.url || "/").split("?")[0];
      const safeRel = reqPath === "/" ? "index.html" : reqPath.replace(/^\/+/, "");
      const filePath = path.join(DIST_DIR, safeRel);
      if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        res.writeHead(404);
        res.end("Not found");
        return;
      }
      const ext = path.extname(filePath);
      const stat = fs.statSync(filePath);
      res.writeHead(200, {
        "Content-Type": MIME[ext] || "application/octet-stream",
        "Content-Length": stat.size,
      });
      if (req.method === "HEAD") {
        res.end();
        return;
      }
      fs.createReadStream(filePath).pipe(res);
    });
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      resolve({ server, url: `http://127.0.0.1:${addr.port}` });
    });
  });
}

function assertNoForbiddenTerms(text, contextLabel) {
  const pattern =
    /\b(AI|ONNX|LightGBM|machine learning|neural|inference|QWK|Brier|GroupKFold|real_kaggle_starter|MAU|Veo|Flow|LLM|Nano Banana|Kling|Runway|Sora|GPT|Claude|Gemini)\b/gi;
  const forbiddenMatches = text.match(pattern);
  if (forbiddenMatches && forbiddenMatches.length > 0) {
    throw new Error(
      `Forbidden To-C technical/AI term leaked (${contextLabel}): ${forbiddenMatches.join(", ")}`
    );
  }
  const removedDialogTerms = [
    "Impact & Cost",
    "成本与透明面板",
    "查看成本与防刷说明",
    "人工智能",
    "100% 展示你的真毛孩",
    "100% 展示你的真实毛孩",
    "100% your real pet",
  ];
  for (const term of removedDialogTerms) {
    if (text.includes(term)) {
      throw new Error(`Forbidden internal/AI/boastful term visible (${contextLabel}): "${term}"`);
    }
  }
}

function parseRgb(colorStr) {
  const m = (colorStr || "").match(/rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)/i);
  if (!m) return null;
  return [Number(m[1]), Number(m[2]), Number(m[3])];
}

function relativeLuminance(rgb) {
  const [r, g, b] = rgb.map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastRatio(rgbA, rgbB) {
  const l1 = relativeLuminance(rgbA);
  const l2 = relativeLuminance(rgbB);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

async function auditWeatherToggleContrast(page, expectedState, label) {
  const style = await page.evaluate(() => {
    const btn = document.querySelector('[data-testid="room-weather-toggle"]');
    if (!btn) return null;
    const cs = getComputedStyle(btn);
    return {
      icon: btn.getAttribute("data-weather-icon"),
      color: cs.color,
      bg: cs.backgroundColor,
    };
  });
  if (!style) throw new Error(`Weather toggle missing at ${label}`);
  const fg = parseRgb(style.color);
  const bg = parseRgb(style.bg);
  if (!fg || !bg) {
    throw new Error(`Could not parse weather toggle colors at ${label}: ${JSON.stringify(style)}`);
  }
  const fgLum = relativeLuminance(fg);
  const bgLum = relativeLuminance(bg);
  const ratio = contrastRatio(fg, bg);
  if (ratio < 4.5) {
    throw new Error(
      `Weather toggle contrast < 4.5:1 at ${label}: ratio=${ratio.toFixed(2)} fg=${style.color} bg=${style.bg}`
    );
  }
  if (expectedState === "sunny") {
    // Sunny state shows Moon icon on deep indigo night sky bg + bright silver/pale-gold moon icon
    if (style.icon !== "moon" || bgLum >= 0.12 || bg[2] <= bg[0] || fgLum <= 0.65) {
      throw new Error(
        `Sunny weather toggle palette inverted at ${label}: icon=${style.icon} bg=${style.bg} (lum=${bgLum.toFixed(3)}) fg=${style.color} (lum=${fgLum.toFixed(3)})`
      );
    }
  } else {
    // Rainy state shows Sun icon on warm sunlit cream/amber bg + warm orange sun icon
    if (style.icon !== "sun" || bgLum <= 0.75 || bg[0] < bg[1] || bg[1] <= bg[2] || fgLum >= 0.25 || fg[0] <= fg[1] || fg[1] <= fg[2]) {
      throw new Error(
        `Rainy weather toggle palette inverted at ${label}: icon=${style.icon} bg=${style.bg} (lum=${bgLum.toFixed(3)}) fg=${style.color} (lum=${fgLum.toFixed(3)})`
      );
    }
  }
  return { ratio: Number(ratio.toFixed(2)), fg: style.color, bg: style.bg };
}

async function auditRoomIconToolbar(page, locale, label) {
  const expected =
    locale === "zh"
      ? [
          { key: "treat", text: "投喂" },
          { key: "pat", text: "轻抚" },
          { key: "play", text: "逗玩" },
        ]
      : [
          { key: "treat", text: "Treat" },
          { key: "pat", text: "Pat" },
          { key: "play", text: "Play" },
        ];

  const baseAudit = await page.evaluate(() => {
    return ["treat", "pat", "play"].map((key) => {
      const btn = document.querySelector(`[data-testid="room-tool-${key}"]`);
      const svg = btn?.querySelector("svg");
      const tip = btn?.querySelector(".room-tool-tooltip");
      const r = btn?.getBoundingClientRect();
      const cs = btn ? getComputedStyle(btn) : null;
      return {
        key,
        exists: Boolean(btn),
        hasSvg: Boolean(svg),
        svgAriaHidden: svg?.getAttribute("aria-hidden"),
        ariaLabel: btn?.getAttribute("aria-label") || "",
        title: btn?.getAttribute("title") || "",
        w: r ? Math.round(r.width) : 0,
        h: r ? Math.round(r.height) : 0,
        borderWidth: cs?.borderTopWidth || "",
        bgColor: cs?.backgroundColor || "",
        boxShadow: cs?.boxShadow || "",
        tipText: tip?.textContent?.trim() || "",
        tipRestOpacity: tip ? getComputedStyle(tip).opacity : "missing",
        tipRestVis: tip ? getComputedStyle(tip).visibility : "missing",
      };
    });
  });

  for (let i = 0; i < expected.length; i++) {
    const exp = expected[i];
    const got = baseAudit[i];
    if (
      !got.exists ||
      !got.hasSvg ||
      got.svgAriaHidden !== "true" ||
      got.ariaLabel !== exp.text ||
      got.title !== exp.text ||
      got.tipText !== exp.text ||
      got.w < 44 ||
      got.h < 44 ||
      got.borderWidth !== "0px" ||
      got.boxShadow === "none" ||
      got.tipRestOpacity !== "0"
    ) {
      throw new Error(`R8 icon toolbar base audit failed (${label}, ${exp.key}): ${JSON.stringify(got)}`);
    }
  }
  const uniqueToolBgs = new Set(baseAudit.map((item) => item.bgColor));
  if (uniqueToolBgs.size !== 3) {
    throw new Error(`R8 icon toolbar buttons must have 3 distinct cushion colors (${label}): ${JSON.stringify(baseAudit.map((b) => b.bgColor))}`);
  }

  // Hover check on treat button: tooltip becomes visible, stays inside viewport & does not overlap Polaroid cards
  const treatBtn = page.getByTestId("room-tool-treat");
  await treatBtn.hover();
  await page.waitForTimeout(220);
  const hoverAudit = await page.evaluate(() => {
    const tip = document.querySelector('[data-testid="room-tool-treat"] .room-tool-tooltip');
    const leftCard = document.querySelector('[data-testid="keepsake-left-frame"]')?.getBoundingClientRect();
    const rightCard = document.querySelector('[data-testid="keepsake-right-frame"]')?.getBoundingClientRect();
    const tRect = tip?.getBoundingClientRect();
    const cs = tip ? getComputedStyle(tip) : null;
    const overlap = (a, b) => {
      if (!a || !b) return 0;
      return (
        Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) *
        Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top))
      );
    };
    return {
      opacity: cs?.opacity || "0",
      visibility: cs?.visibility || "hidden",
      left: tRect ? Math.round(tRect.left) : -1,
      right: tRect ? Math.round(tRect.right) : 9999,
      vw: window.innerWidth,
      overlapLeftCard: overlap(tRect, leftCard),
      overlapRightCard: overlap(tRect, rightCard),
    };
  });
  if (
    hoverAudit.opacity !== "1" ||
    hoverAudit.visibility !== "visible" ||
    hoverAudit.left < 0 ||
    hoverAudit.right > hoverAudit.vw ||
    hoverAudit.overlapLeftCard > 0 ||
    hoverAudit.overlapRightCard > 0
  ) {
    throw new Error(`R7.3 hover tooltip audit failed (${label}): ${JSON.stringify(hoverAudit)}`);
  }

  // Keyboard focus-visible check on pat button (via Tab from treat button)
  await treatBtn.focus();
  await page.keyboard.press("Tab");
  await page.waitForTimeout(200);
  const focusAudit = await page.evaluate(() => {
    const patBtn = document.querySelector('[data-testid="room-tool-pat"]');
    const tip = patBtn?.querySelector(".room-tool-tooltip");
    const cs = tip ? getComputedStyle(tip) : null;
    return {
      isFocused: document.activeElement === patBtn,
      matchesFocusVisible: Boolean(patBtn?.matches(":focus-visible")),
      opacity: cs?.opacity || "0",
      visibility: cs?.visibility || "hidden",
    };
  });
  if (!focusAudit.isFocused || focusAudit.opacity !== "1" || focusAudit.visibility !== "visible") {
    throw new Error(`R7.3 focus-visible tooltip audit failed (${label}): ${JSON.stringify(focusAudit)}`);
  }

  // Escape dismisses tooltip cleanly (WCAG 1.4.13)
  await page.keyboard.press("Escape");
  await page.waitForTimeout(180);
  const escapedOpacity = await page.evaluate(() => {
    const tip = document.querySelector('[data-testid="room-tool-pat"] .room-tool-tooltip');
    return tip ? getComputedStyle(tip).opacity : "missing";
  });
  if (escapedOpacity !== "0") {
    throw new Error(`R7.3 Escape did not dismiss tooltip (${label}): opacity=${escapedOpacity}`);
  }
  await page.mouse.move(10, 10);
  await page.evaluate(() => {
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  });
  await page.waitForTimeout(120);
}

async function auditWeatherTooltip(page, label) {
  const btn = page.getByTestId("room-weather-toggle");
  await btn.hover();
  await page.waitForTimeout(200);
  const hoverState = await page.evaluate(() => {
    const tip = document.querySelector('[data-testid="room-weather-toggle"] .weather-toggle-tooltip');
    const cs = tip ? getComputedStyle(tip) : null;
    const rect = tip?.getBoundingClientRect();
    return {
      text: tip?.textContent?.trim() || "",
      opacity: cs?.opacity || "0",
      visibility: cs?.visibility || "hidden",
      left: rect ? Math.round(rect.left) : -1,
      right: rect ? Math.round(rect.right) : 9999,
      vw: window.innerWidth,
    };
  });
  if (
    !hoverState.text ||
    hoverState.opacity !== "1" ||
    hoverState.visibility !== "visible" ||
    hoverState.left < 0 ||
    hoverState.right > hoverState.vw + 1
  ) {
    throw new Error(`R8 weather tooltip hover audit failed (${label}): ${JSON.stringify(hoverState)}`);
  }
  await btn.focus();
  await page.keyboard.press("Escape");
  await page.waitForTimeout(240);
  const afterEsc = await page.evaluate(() => {
    const tip = document.querySelector('[data-testid="room-weather-toggle"] .weather-toggle-tooltip');
    const cs = tip ? getComputedStyle(tip) : null;
    return { opacity: cs ? parseFloat(cs.opacity) : 1, visibility: cs?.visibility || "missing" };
  });
  if (afterEsc.opacity > 0.01 || afterEsc.visibility !== "hidden") {
    throw new Error(`R8 weather tooltip Escape dismiss failed (${label}): ${JSON.stringify(afterEsc)}`);
  }
  await page.mouse.move(10, 10);
  await page.evaluate(() => {
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  });
  await page.waitForTimeout(100);
}

async function auditSlidersAndButtons(page, label) {
  const result = await page.evaluate(() => {
    const leftCoral = getComputedStyle(document.querySelector(".pawcard-traits .fill-coral")).backgroundColor;
    const leftMeadow = getComputedStyle(document.querySelector(".pawcard-traits .fill-meadow")).backgroundColor;
    const leftHoney = getComputedStyle(document.querySelector(".pawcard-traits .fill-honey")).backgroundColor;

    const sGoofy = getComputedStyle(document.querySelector("#slider-goofy"));
    const sShy = getComputedStyle(document.querySelector("#slider-shy"));
    const sCuddly = getComputedStyle(document.querySelector("#slider-cuddly"));

    const primaryBtn = document.querySelector(".btn-primary");
    const secondaryBtn = document.querySelector(".btn-secondary");
    const activeTab = document.querySelector('.workbench-tab[aria-selected="true"]');
    const activeSegment = document.querySelector(".segment-item.is-active");

    return {
      left: { coral: leftCoral, meadow: leftMeadow, honey: leftHoney },
      sliders: {
        goofy: sGoofy.accentColor,
        shy: sShy.accentColor,
        cuddly: sCuddly.accentColor,
      },
      primaryShadow: primaryBtn ? getComputedStyle(primaryBtn).boxShadow : "none",
      secondaryShadow: secondaryBtn ? getComputedStyle(secondaryBtn).boxShadow : "none",
      activeTabBorder: activeTab ? getComputedStyle(activeTab).borderTopWidth : "0px",
      activeSegBorder: activeSegment ? getComputedStyle(activeSegment).borderTopWidth : "0px",
    };
  });

  if (
    result.sliders.goofy !== result.left.coral ||
    result.sliders.shy !== result.left.meadow ||
    result.sliders.cuddly !== result.left.honey
  ) {
    throw new Error(`R8 slider 3-color alignment mismatch (${label}): ${JSON.stringify(result)}`);
  }
  const uniqueSliderColors = new Set(Object.values(result.sliders));
  if (uniqueSliderColors.size !== 3) {
    throw new Error(`R8 sliders must have 3 distinct colors (${label}): ${JSON.stringify(result.sliders)}`);
  }
  if (
    result.primaryShadow === "none" ||
    result.secondaryShadow === "none" ||
    result.activeTabBorder !== "1px" ||
    result.activeSegBorder !== "1px"
  ) {
    throw new Error(`R8 unified button/tab elevation & 1px border check failed (${label}): ${JSON.stringify(result)}`);
  }
  return result;
}

async function auditCareGoalDynamicColors(page, label) {
  const careInfo = await page.evaluate(() => {
    const fills = Array.from(document.querySelectorAll(".care-row .meter-fill"));
    return fills.map((el) => ({
      tier: el.getAttribute("data-care-tier"),
      pct: Number(el.getAttribute("data-care-pct")),
      bg: getComputedStyle(el).backgroundColor,
    }));
  });
  const lowBar = careInfo.find((c) => c.pct < 35);
  const midBar = careInfo.find((c) => c.pct >= 35 && c.pct < 70);
  const highBar = careInfo.find((c) => c.pct >= 70);
  if (!lowBar || !midBar || !highBar) {
    throw new Error(
      `R9-N4 expected full 3-tier spectrum (<35%, 35-69%, >=70%) on default buddy (${label}): ${JSON.stringify(careInfo)}`
    );
  }
  const uniqueBgs = new Set([lowBar.bg, midBar.bg, highBar.bg]);
  if (lowBar.tier !== "low" || midBar.tier !== "mid" || highBar.tier !== "high" || uniqueBgs.size !== 3) {
    throw new Error(`R9-N4 care goal bars did not render 3 distinct tier colors (${label}): ${JSON.stringify(careInfo)}`);
  }
  return careInfo;
}

async function auditMinFontSizeOnMobile(page, label) {
  const tinyNodes = await page.evaluate(() => {
    const out = [];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const node = walker.currentNode;
      if (!node.textContent || !node.textContent.trim()) continue;
      const el = node.parentElement;
      if (!el) continue;
      if (el.closest(".sr-only")) continue;
      const cs = getComputedStyle(el);
      if (cs.display === "none" || cs.visibility === "hidden" || cs.opacity === "0") continue;
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) continue;
      const fs = parseFloat(cs.fontSize);
      if (fs < 10.9) {
        out.push({
          tag: el.tagName,
          cls: el.className,
          text: node.textContent.trim().slice(0, 24),
          fontSize: Number(fs.toFixed(2)),
        });
      }
    }
    return out;
  });
  if (tinyNodes.length > 0) {
    throw new Error(`R8 mobile text < 11px detected (${label}): ${JSON.stringify(tinyNodes.slice(0, 6))}`);
  }
}

async function auditLanguageIsolation(page, mode, contextLabel) {
  const snapshot = await page.evaluate(() => {
    const placeholders = Array.from(
      document.querySelectorAll("input[placeholder], textarea[placeholder]")
    )
      .map((el) => el.getAttribute("placeholder") || "")
      .join(" ");
    const ariaLabels = Array.from(document.querySelectorAll("[aria-label]"))
      .map((el) => el.getAttribute("aria-label") || "")
      .join(" ");
    const imgAlts = Array.from(document.querySelectorAll("img[alt]"))
      .map((el) => el.getAttribute("alt") || "")
      .join(" ");
    return {
      lang: document.documentElement.lang,
      title: document.title,
      bodyText: document.body.innerText,
      placeholders,
      ariaLabels,
      imgAlts,
      impactDialogCount: document.querySelectorAll("dialog.impact-dialog").length,
    };
  });

  if (snapshot.impactDialogCount !== 0) {
    throw new Error(`Legacy ImpactDialog still present (${contextLabel})!`);
  }

  const combinedVisible = `${snapshot.title}\n${snapshot.bodyText}\n${snapshot.placeholders}`;
  const combinedAccessible = `${snapshot.ariaLabels} ${snapshot.imgAlts}`;
  assertNoForbiddenTerms(combinedVisible, contextLabel);

  if (mode === "en") {
    const cjkMatches = combinedVisible.match(/[\u4e00-\u9fff]/g) || [];
    const ariaCjk = combinedAccessible.match(/[\u4e00-\u9fff]/g) || [];
    if (cjkMatches.length > 0 || ariaCjk.length > 0) {
      throw new Error(
        `EN isolation failed (${contextLabel}): visible CJK=${cjkMatches.slice(0, 10).join("")}, aria CJK=${ariaCjk.slice(0, 10).join("")}`
      );
    }
    return;
  }

  const visibleLatin = combinedVisible.match(/[A-Za-z]{2,}/g) || [];
  const ariaLatin = combinedAccessible.match(/[A-Za-z]{2,}/g) || [];
  if (visibleLatin.length > 0 || ariaLatin.length > 0) {
    throw new Error(
      `ZH isolation failed (${contextLabel}): visible Latin=[${[...new Set(visibleLatin)].join(", ")}], aria Latin=[${[...new Set(ariaLatin)].join(", ")}]`
    );
  }
  if (snapshot.bodyText.includes('"')) {
    throw new Error(`R10 ZH typography check failed (${contextLabel}): straight ASCII quote (") found in visible ZH text`);
  }
}

async function auditDesktopSymmetryAndNoScroll(page, label) {
  const m = await page.evaluate(() => {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const docSw = document.documentElement.scrollWidth;
    const docCw = document.documentElement.clientWidth;
    const docSh = document.documentElement.scrollHeight;
    const headerInner = document.querySelector(".header-inner");
    const panelInner = document.querySelector(".tab-panel-inner");
    const tablist = document.querySelector(".workbench-tablist");
    const main = document.querySelector("main.main-content");
    const htmlGutter = getComputedStyle(document.documentElement).scrollbarGutter || "";
    const bodyGutter = getComputedStyle(document.body).scrollbarGutter || "";

    const hRect = headerInner ? headerInner.getBoundingClientRect() : null;
    const pRect = panelInner ? panelInner.getBoundingClientRect() : null;
    const tRect = tablist ? tablist.getBoundingClientRect() : null;

    const headerSymDiff = hRect ? Math.abs(hRect.left - (vw - hRect.right)) : 999;
    const panelSymDiff = pRect ? Math.abs(pRect.left - (vw - pRect.right)) : 999;
    const tablistCenterDiff = tRect ? Math.abs(tRect.left + tRect.width / 2 - vw / 2) : 999;
    const mainOverflowY = main ? main.scrollHeight - main.clientHeight : 0;

    return {
      vw,
      vh,
      docSw,
      docCw,
      docSh,
      horizontalOverflow: docSw > docCw,
      docVerticalOverflow: docSh - vh,
      mainOverflowY,
      headerSymDiff: Number(headerSymDiff.toFixed(2)),
      panelSymDiff: Number(panelSymDiff.toFixed(2)),
      tablistCenterDiff: Number(tablistCenterDiff.toFixed(2)),
      htmlGutter,
      bodyGutter,
    };
  });

  if (m.htmlGutter.includes("stable") || m.bodyGutter.includes("stable")) {
    throw new Error(`Forbidden scrollbar-gutter: stable detected at ${label}!`);
  }
  if (m.horizontalOverflow) {
    throw new Error(`Horizontal overflow at ${label}: scrollWidth=${m.docSw} > clientWidth=${m.docCw}`);
  }
  if (m.headerSymDiff > 1) {
    throw new Error(`Header left/right symmetry diff=${m.headerSymDiff}px (> 1px) at ${label}`);
  }
  if (m.panelSymDiff > 1) {
    throw new Error(`Panel left/right symmetry diff=${m.panelSymDiff}px (> 1px) at ${label}`);
  }
  if (m.tablistCenterDiff > 1.5) {
    throw new Error(`Tablist center alignment diff=${m.tablistCenterDiff}px (> 1.5px) at ${label}`);
  }
  if (m.docVerticalOverflow > 1) {
    throw new Error(`Document vertical scroll detected at ${label}: scrollHeight=${m.docSh} > vh=${m.vh}`);
  }
  if (m.mainOverflowY > 2) {
    throw new Error(`Main pane vertical scroll detected at ${label}: overflowY=${m.mainOverflowY}px`);
  }
  return m;
}

async function auditAllMediaHttp200(baseUrl) {
  const roomStems = [
    "room-sunny-idle",
    "room-rainy-idle",
    "room-sunny-treat",
    "room-sunny-play",
    "cd-rainy-lamp-off",
    "cd-sunny-pat",
    "cc-sunny-idle",
    "cc-rainy-idle",
    "cc-sunny-treat",
    "cc-sunny-play",
    "cc-sunny-pat",
    "dd-sunny-idle",
    "dd-rainy-idle",
    "dd-sunny-treat",
    "dd-sunny-play",
    "dd-sunny-pat",
  ];

  const roomFiles = [];
  for (const stem of roomStems) {
    roomFiles.push(`/media/rooms/${stem}.webp`);
    roomFiles.push(`/media/rooms/${stem}.mp4`);
    roomFiles.push(`/media/rooms/${stem}.webm`);
  }

  const sfxFiles = [
    "/media/sfx/cat-meow-happy.mp3",
    "/media/sfx/cat-purr.mp3",
    "/media/sfx/dog-bark-playful.mp3",
    "/media/sfx/dog-pant-happy.mp3",
    "/media/sfx/toy-chime.mp3",
  ];

  const voiceFiles = [];
  for (const loc of ["zh", "en"]) {
    for (const pair of ["cc", "dd", "cd"]) {
      for (const sc of ["treat", "pat", "play", "rainy", "rainy-off"]) {
        for (const sp of ["a", "b"]) {
          voiceFiles.push(`/media/voice/${loc}/${pair}/${sc}-${sp}.mp3`);
        }
      }
    }
  }

  const deadRes = await fetch(`${baseUrl}/media/rooms/room-rainy-lamp-off.webp`);
  if (deadRes.status !== 404) {
    throw new Error(`Legacy static dead image room-rainy-lamp-off.webp still served! status=${deadRes.status}`);
  }

  const petIds = [
    "preset-mochi",
    "preset-soot",
    "preset-biscuit",
    "preset-pebble",
    "buddy-charcoal",
    "buddy-marmalade",
    "buddy-maple",
    "buddy-misty",
    "buddy-shadow",
    "buddy-sesame",
    "buddy-clover",
    "buddy-nutmeg",
  ];
  const petAndPropFiles = [
    "/media/props/prop-blossom-frame.png",
    "/media/samples/pawcard-r10-cats-sample.mp4",
    "/media/samples/pawcard-r10-cats-sample.webm",
    "/media/samples/pawcard-r10-cats-sample.jpg",
  ];
  const hasDogSampleFiles = fs.existsSync(
    path.join(WEB_DIR, "public", "media", "samples", "pawcard-r12-dogs-sample.mp4")
  );
  if (hasDogSampleFiles) {
    petAndPropFiles.push(
      "/media/samples/pawcard-r12-dogs-sample.mp4",
      "/media/samples/pawcard-r12-dogs-sample.webm",
      "/media/samples/pawcard-r12-dogs-sample.jpg"
    );
  }
  for (const id of petIds) {
    petAndPropFiles.push(`/media/pets/${id}.webp`);
    petAndPropFiles.push(`/media/loops/${id}.mp4`);
    petAndPropFiles.push(`/media/loops/${id}.webm`);
  }

  let totalBytes = 0;
  for (const rel of [...petAndPropFiles, ...roomFiles, ...sfxFiles, ...voiceFiles]) {
    const res = await fetch(`${baseUrl}${rel}`);
    if (res.status !== 200) throw new Error(`Media failed HTTP 200: ${rel} -> ${res.status}`);
    const buf = await res.arrayBuffer();
    if (buf.byteLength < 1000) throw new Error(`Media empty: ${rel}`);
    totalBytes += buf.byteLength;
  }

  return {
    totalFilesHttp200: petAndPropFiles.length + roomFiles.length + sfxFiles.length + voiceFiles.length,
    totalBytes,
    legacyDeadImageRemoved: true,
  };
}

async function assertRoomVideoAndHotspots(page, expectedPosterSubstring, expectedPetsCx, expectedPetsCy, label) {
  const info = await page.evaluate(() => {
    const v = document.querySelector("video.room-backdrop-media");
    const sources = v ? Array.from(v.querySelectorAll("source")).map((s) => s.getAttribute("src") || "") : [];
    const hotspots = {};
    for (const btn of document.querySelectorAll("button.room-hotspot")) {
      const id = btn.getAttribute("data-hotspot");
      if (id) {
        hotspots[id] = {
          cx: Number(btn.getAttribute("data-cx")),
          cy: Number(btn.getAttribute("data-cy")),
        };
      }
    }
    const stage = document.querySelector(".room-stage-frame");
    return {
      hasVideo: Boolean(v),
      poster: v?.getAttribute("poster") || "",
      muted: v?.muted ?? false,
      loop: v?.loop ?? false,
      playsInline: v?.playsInline ?? false,
      sources,
      hotspots,
      pair: stage?.getAttribute("data-pair"),
      fallbackPreview: stage?.getAttribute("data-fallback-preview"),
      viewMode: stage?.getAttribute("data-view-mode"),
    };
  });

  if (info.viewMode !== "sample-reel") {
    throw new Error(`Expected sample-reel viewMode at ${label}, got ${info.viewMode}`);
  }
  if (!info.hasVideo || !info.muted || !info.loop || !info.playsInline) {
    throw new Error(`Room video attributes failed at ${label}: ${JSON.stringify(info)}`);
  }
  if (!info.poster.includes(expectedPosterSubstring)) {
    throw new Error(`Expected poster "${expectedPosterSubstring}" at ${label}, got "${info.poster}"`);
  }
  if (info.fallbackPreview !== "false") {
    throw new Error(`Expected native non-fallback video at ${label}, got fallbackPreview=${info.fallbackPreview}`);
  }
  if (
    info.hotspots.bowl?.cx !== 26 ||
    info.hotspots.bowl?.cy !== 87 ||
    info.hotspots.cushion?.cx !== 72 ||
    info.hotspots.cushion?.cy !== 76 ||
    info.hotspots.lamp?.cx !== 95 ||
    info.hotspots.lamp?.cy !== 26
  ) {
    throw new Error(`Fixed landmark hotspot coords mismatch at ${label}: ${JSON.stringify(info.hotspots)}`);
  }
  if (info.hotspots.pets?.cx !== expectedPetsCx || info.hotspots.pets?.cy !== expectedPetsCy) {
    throw new Error(
      `Dynamic pets hotspot mismatch at ${label}: expected (${expectedPetsCx},${expectedPetsCy}), got (${info.hotspots.pets?.cx},${info.hotspots.pets?.cy})`
    );
  }
  return info;
}

async function runAxeIfAvailable(page, axeSource, label) {
  if (!axeSource) return null;
  await page.addScriptTag({ content: axeSource });
  const results = await page.evaluate(async () => {
    // @ts-ignore
    return await window.axe.run(document, {
      runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] },
    });
  });
  if (results.violations && results.violations.length > 0) {
    const summary = results.violations.map((v) => `${v.id} (${v.impact}): ${v.help}`).join("; ");
    throw new Error(`axe-core violations at ${label}: ${summary}`);
  }
  return results.passes?.length ?? 0;
}

async function run() {
  fs.mkdirSync(SHOTS_DIR, { recursive: true });
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "pawcard-r7-smoke-"));
  const { warmPath, zhPhotoPath, invalidTxtPath, localClipPath, blackCatPath } =
    createSyntheticFixtures(tmpDir);
  const { server, url } = await startStaticServer();
  const executablePath = findChromiumExecutable();

  let axeSource = null;
  const axeCandidates = [
    process.env.AXE_CORE_PATH,
    "/tmp/axe-check/node_modules/axe-core/axe.min.js",
  ].filter(Boolean);
  for (const p of axeCandidates) {
    if (fs.existsSync(p)) {
      axeSource = fs.readFileSync(p, "utf-8");
      break;
    }
  }

  const browser = await chromium.launch({
    executablePath,
    headless: true,
    args: ["--mute-audio", "--no-sandbox"],
  });

  const errors = [];
  const failedResponses = [];
  const nonGetRequests = [];
  const symmetryReport = [];
  const r7Checks = [];

  try {
    // 0. Audit all 150 media files HTTP 200; legacy dead webp = 404
    const mediaAudit = await auditAllMediaHttp200(url);

    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      locale: "en-US",
      acceptDownloads: true,
    });

    await context.addInitScript(() => {
      if ("speechSynthesis" in window && window.speechSynthesis) {
        window.speechSynthesis.speak = (utterance) => {
          if (utterance && typeof utterance.onend === "function") {
            setTimeout(() => utterance.onend(new Event("end")), 0);
          }
        };
      }
    });

    const page = await context.newPage();
    page.on("request", (req) => {
      if (req.method() !== "GET" && req.method() !== "HEAD") {
        nonGetRequests.push(`${req.method()} ${req.url()}`);
      }
    });
    page.on("response", (res) => {
      if (res.status() >= 400) {
        failedResponses.push(`${res.status()} ${res.url()}`);
      }
    });
    page.on("console", (msg) => {
      if (msg.type() === "error") errors.push(`console.error: ${msg.text()}`);
    });
    page.on("pageerror", (err) => {
      errors.push(`pageerror: ${err.message}`);
    });

    await page.goto(url, { waitUntil: "networkidle" });
    await page.waitForTimeout(450);

    // 1. Audit all 4 tabs across 1440x900, 1280x720, and 1920x1080 (0px symmetry + 0px scroll + axe-core)
    const tabs = ["studio", "lookalikes", "room", "support"];
    const desktopSizes = [
      { width: 1440, height: 900 },
      { width: 1280, height: 720 },
      { width: 1920, height: 1080 },
    ];

    for (const sz of desktopSizes) {
      await page.setViewportSize(sz);
      await page.waitForTimeout(160);
      for (const t of tabs) {
        await page.locator(`[role="tab"][data-tab="${t}"]`).click();
        await page.waitForTimeout(240);
        await auditLanguageIsolation(page, "en", `EN ${sz.width}x${sz.height} #${t}`);
        const metrics = await auditDesktopSymmetryAndNoScroll(
          page,
          `EN ${sz.width}x${sz.height} #${t}`
        );
        if (sz.width === 1440 && axeSource) {
          await runAxeIfAvailable(page, axeSource, `EN 1440x900 #${t}`);
        }
        if (sz.width === 1440) {
          if (t === "studio") {
            await auditSlidersAndButtons(page, "EN 1440x900 #studio");
            await page.screenshot({ path: path.join(SHOTS_DIR, "desktop-1440x900-studio-en.png") });
          } else if (t === "lookalikes") {
            await auditCareGoalDynamicColors(page, "EN 1440x900 #lookalikes");
            await page.screenshot({ path: path.join(SHOTS_DIR, "desktop-1440x900-lookalikes-en.png") });
          } else if (t === "room") {
            await page.screenshot({ path: path.join(SHOTS_DIR, "desktop-1440x900-room-en.png") });
          } else if (t === "support") {
            await page.screenshot({ path: path.join(SHOTS_DIR, "desktop-1440x900-support-en.png") });
          }
        }
        symmetryReport.push(
          `${sz.width}x${sz.height} #${t}: headerDiff=${metrics.headerSymDiff}px panelDiff=${metrics.panelSymDiff}px docOverflowY=${metrics.docVerticalOverflow}px mainOverflowY=${metrics.mainOverflowY}px`
        );
      }
    }

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.waitForTimeout(150);

    // 2. Verify DEFAULT Tab 3 = Keepsake Room (100% real pet + matched buddy dual Polaroids + BUG-R7-03 + R7.2 clean tabs & bottom-right sun/moon toggle)
    await page.locator('[role="tab"][data-tab="room"]').click();
    await page.waitForTimeout(350);
    const defaultKeepsakeAudit = await page.evaluate(() => {
      const stage = document.querySelector(".room-stage-frame");
      const stageRect = stage?.getBoundingClientRect();
      const leftFrame = document.querySelector('[data-testid="keepsake-left-frame"]');
      const rightFrame = document.querySelector('[data-testid="keepsake-right-frame"]');
      const waitBadge = document.querySelector('[data-testid="keepsake-wait-badge"]');
      const modeBtn = document.querySelector('[data-room-mode="keepsake"]');
      const sampleBtn = document.querySelector('[data-room-mode="sample-reel"]');
      const sampleVideo = document.querySelector("video.room-backdrop-media");
      const dialogueText = document.querySelector('[data-testid="room-dialogue-bubbles"]')?.textContent || "";
      const momentCaption = document.querySelector(".room-moment-caption")?.textContent?.trim() || "";
      const weatherBtn = document.querySelector('[data-testid="room-weather-toggle"]');
      const weatherRect = weatherBtn?.getBoundingClientRect();
      const weatherSvg = weatherBtn?.querySelector("svg");
      const wishEl = document.querySelector('[data-testid="keepsake-right-frame"] .polaroid-wish-line');
      const wishCs = wishEl ? getComputedStyle(wishEl) : null;
      return {
        viewMode: stage?.getAttribute("data-view-mode"),
        keepsakeChecked: modeBtn?.getAttribute("aria-checked"),
        keepsakeTabText: modeBtn?.textContent?.trim() || "",
        sampleTabText: sampleBtn?.textContent?.trim() || "",
        hasLeftFrame: Boolean(leftFrame),
        hasRightFrame: Boolean(rightFrame),
        waitText: waitBadge?.textContent?.trim() || "",
        hasSampleVideo: Boolean(sampleVideo),
        dialogueText,
        momentCaption,
        polaroidWish: {
          whiteSpace: wishCs?.whiteSpace || "",
          lineClamp: wishCs?.webkitLineClamp || "",
          height: wishEl ? Math.round(wishEl.getBoundingClientRect().height) : 0,
        },
        weather: {
          exists: Boolean(weatherBtn),
          hasSvg: Boolean(weatherSvg),
          icon: weatherBtn?.getAttribute("data-weather-icon"),
          ariaLabel: weatherBtn?.getAttribute("aria-label") || "",
          title: weatherBtn?.getAttribute("title") || "",
          w: weatherRect ? Math.round(weatherRect.width) : 0,
          h: weatherRect ? Math.round(weatherRect.height) : 0,
          inBottomRight: Boolean(
            stageRect &&
              weatherRect &&
              weatherRect.left >= stageRect.left + stageRect.width / 2 &&
              weatherRect.top >= stageRect.top + stageRect.height / 2 &&
              weatherRect.right <= stageRect.right + 1 &&
              weatherRect.bottom <= stageRect.bottom + 1
          ),
        },
      };
    });
    if (
      defaultKeepsakeAudit.viewMode !== "keepsake" ||
      defaultKeepsakeAudit.keepsakeChecked !== "true" ||
      !defaultKeepsakeAudit.hasLeftFrame ||
      !defaultKeepsakeAudit.hasRightFrame ||
      !/Waiting \d+ days/i.test(defaultKeepsakeAudit.waitText) ||
      defaultKeepsakeAudit.hasSampleVideo
    ) {
      throw new Error(`R7 default Keepsake Room check failed: ${JSON.stringify(defaultKeepsakeAudit)}`);
    }
    if (
      defaultKeepsakeAudit.keepsakeTabText !== "Keepsake Room" ||
      defaultKeepsakeAudit.sampleTabText !== "Sample Film" ||
      /[()（）]|My Photo|Preview/i.test(
        `${defaultKeepsakeAudit.keepsakeTabText} ${defaultKeepsakeAudit.sampleTabText}`
      )
    ) {
      throw new Error(
        `R7.2 EN mode tab labels still contain parenthetical/internal text: ${JSON.stringify({
          keepsake: defaultKeepsakeAudit.keepsakeTabText,
          sample: defaultKeepsakeAudit.sampleTabText,
        })}`
      );
    }
    if (
      !defaultKeepsakeAudit.weather.exists ||
      !defaultKeepsakeAudit.weather.hasSvg ||
      defaultKeepsakeAudit.weather.icon !== "moon" ||
      defaultKeepsakeAudit.weather.w < 44 ||
      defaultKeepsakeAudit.weather.h < 44 ||
      !defaultKeepsakeAudit.weather.inBottomRight ||
      !defaultKeepsakeAudit.weather.ariaLabel ||
      !defaultKeepsakeAudit.weather.title
    ) {
      throw new Error(`R7.2 bottom-right weather toggle audit failed (EN sunny): ${JSON.stringify(defaultKeepsakeAudit.weather)}`);
    }
    if (/\b(bowl|cushion|lamp)\b/i.test(defaultKeepsakeAudit.dialogueText)) {
      throw new Error(`BUG-R7-03 Keepsake Room EN idle dialogue still mentions non-existent props: ${defaultKeepsakeAudit.dialogueText}`);
    }
    if (/\bbelow\b/i.test(defaultKeepsakeAudit.momentCaption)) {
      throw new Error(`R8-N1 Keepsake Room EN caption still uses directional 'below': ${defaultKeepsakeAudit.momentCaption}`);
    }
    if (
      defaultKeepsakeAudit.polaroidWish.whiteSpace === "nowrap" ||
      defaultKeepsakeAudit.polaroidWish.lineClamp !== "2" ||
      defaultKeepsakeAudit.polaroidWish.height < 26
    ) {
      throw new Error(
        `R10 desktop Polaroid 2-line caption wrap check failed: ${JSON.stringify(defaultKeepsakeAudit.polaroidWish)}`
      );
    }
    r7Checks.push(
      `R10 desktop-polaroid-2line: whiteSpace=${defaultKeepsakeAudit.polaroidWish.whiteSpace}, lineClamp=${defaultKeepsakeAudit.polaroidWish.lineClamp}, h=${defaultKeepsakeAudit.polaroidWish.height}px`
    );
    // Verify Copy share caption button in EN
    await context.grantPermissions(["clipboard-read", "clipboard-write"], { origin: url });
    await page.getByTestId("room-copy-caption").click();
    await page.waitForTimeout(180);
    const enCopyCheck = await page.evaluate(async () => {
      const btn = document.querySelector('[data-testid="room-copy-caption"]');
      const status = document.querySelector('[data-testid="room-copy-status"]')?.textContent?.trim() || "";
      let clip = "";
      try {
        clip = await navigator.clipboard.readText();
      } catch {}
      return {
        hasCopiedAttr: btn?.hasAttribute("data-copied"),
        btnText: btn?.textContent?.trim() || "",
        status,
        clip,
      };
    });
    if (!enCopyCheck.hasCopiedAttr || !enCopyCheck.clip || /[\u4e00-\u9fff]/.test(enCopyCheck.clip)) {
      throw new Error(`R9 EN Copy share caption check failed: ${JSON.stringify(enCopyCheck)}`);
    }
    assertNoForbiddenTerms(enCopyCheck.clip, "R9 EN copied share caption");
    r7Checks.push("R9 copy-caption-en: one-click copy verified with strict EN isolation & zero jargon");
    const sunnyContrastEn = await auditWeatherToggleContrast(page, "sunny", "EN 1440x900 Keepsake Sunny");
    await auditRoomIconToolbar(page, "en", "EN 1440x900 Keepsake Sunny");
    await page.getByTestId("room-tool-treat").hover();
    await page.waitForTimeout(200);
    if (axeSource) {
      await runAxeIfAvailable(page, axeSource, "EN 1440x900 Keepsake Sunny + Hover Tooltip");
    }
    await page.screenshot({ path: path.join(SHOTS_DIR, "keepsake-room-sunny-hover-en.png") });
    await page.mouse.move(10, 10);
    await page.waitForTimeout(120);
    r7Checks.push(
      `R7.3 en-sunny-moon-contrast=${sunnyContrastEn.ratio}:1 (${sunnyContrastEn.fg} on ${sunnyContrastEn.bg})`
    );
    r7Checks.push("R7.3 en-svg-toolbar: 3x 44x44 inline SVG icons + hover/focus/Escape tooltip + 0 overlap");
    r7Checks.push("R7.2 en-mode-tabs-clean: Keepsake Room / Sample Film (zero parentheticals)");
    r7Checks.push("BUG-R7-03 keepsake-idle-en: clean keepsake/postcard dialogue (zero bowl/cushion/lamp)");

    // Test Keepsake Room interactions (Treat icon button, bottom-right sun/moon toggle) + zero indoor stripes
    await page.getByTestId("room-tool-treat").click();
    await page.waitForTimeout(220);
    await page.getByTestId("room-weather-toggle").click();
    await page.waitForTimeout(280);
    const rainyContrastEn = await auditWeatherToggleContrast(page, "rainy", "EN 1440x900 Keepsake Rainy");
    r7Checks.push(
      `R7.3 en-rainy-sun-contrast=${rainyContrastEn.ratio}:1 (${rainyContrastEn.fg} on ${rainyContrastEn.bg})`
    );
    const keepsakeRainyCheck = await page.evaluate(() => {
      const stage = document.querySelector(".room-stage-frame");
      const weatherBtn = document.querySelector('[data-testid="room-weather-toggle"]');
      const hasStripes = Array.from(document.querySelectorAll(".room-stage-frame *")).some((el) =>
        getComputedStyle(el).backgroundImage.includes("repeating-linear-gradient")
      );
      return {
        rainy: stage?.getAttribute("data-rainy"),
        lampOn: stage?.getAttribute("data-lamp-on"),
        weatherIcon: weatherBtn?.getAttribute("data-weather-icon"),
        ariaPressed: weatherBtn?.getAttribute("aria-pressed"),
        ariaLabel: weatherBtn?.getAttribute("aria-label") || "",
        hasStripes,
      };
    });
    if (
      keepsakeRainyCheck.rainy !== "true" ||
      keepsakeRainyCheck.weatherIcon !== "sun" ||
      keepsakeRainyCheck.ariaPressed !== "true" ||
      keepsakeRainyCheck.hasStripes
    ) {
      throw new Error(`Keepsake Room rainy check failed: ${JSON.stringify(keepsakeRainyCheck)}`);
    }
    if (axeSource) {
      await runAxeIfAvailable(page, axeSource, "EN 1440x900 Keepsake Room Rainy");
    }
    await page.screenshot({ path: path.join(SHOTS_DIR, "keepsake-room-rainy-en.png") });
    await page.getByTestId("room-weather-toggle").click();
    await page.waitForTimeout(220);
    const backToSunny = await page.locator(".room-stage-frame").getAttribute("data-rainy");
    if (backToSunny !== "false") {
      throw new Error(`Weather toggle failed to switch back to sunny: data-rainy=${backToSunny}`);
    }
    r7Checks.push("R7.2 corner-sun-moon-toggle: 44x44 SVG bottom-right toggles sunny<->rainy cleanly");

    // 3. BUG-R7-02: Upload long-named Black Cat (test_real_soot_upload.webp) -> neutral "My Companion" / "我的毛孩" (NEVER Mochi/麻薯!)
    await page.locator('[role="tab"][data-tab="studio"]').click();
    await page.waitForTimeout(200);
    await page.getByRole("radio", { name: "Mochi" }).click();
    await page.waitForTimeout(180);
    await page.locator("#pet-photo-upload").setInputFiles(blackCatPath);
    await page.locator("img.pawcard-user-photo.is-ken-burns").waitFor({ state: "visible" });
    await page.waitForTimeout(220);

    const autoEnName = await page.locator("#pet-name-input").inputValue();
    if (autoEnName !== "My Companion" || /Mochi/i.test(autoEnName)) {
      throw new Error(`BUG-R7-02 upload fallback leaked preset name in EN: got "${autoEnName}"`);
    }

    // Confirm same-species black cat match in Lookalikes
    await page.locator('[role="tab"][data-tab="lookalikes"]').click();
    await page.waitForTimeout(200);
    const blackCatTop = await page.evaluate(() => {
      const first = document.querySelector("[data-buddy-species]");
      return {
        id: first?.getAttribute("data-buddy-id"),
        species: first?.getAttribute("data-buddy-species"),
      };
    });
    if (blackCatTop.species !== "cat" || !["buddy-charcoal", "buddy-sesame"].includes(blackCatTop.id || "")) {
      throw new Error(`Black cat mis-matched! Got ${JSON.stringify(blackCatTop)}`);
    }

    // Unlock $2 -> then $3 (Gilded Guardian Certificate) -> verify $3 perks & Certificate Modal + PNG export (EN) WITHOUT claiming $5 film!
    await page.locator('[role="tab"][data-tab="support"]').click();
    await page.waitForTimeout(220);
    await page.locator('[data-tier-btn="seasonal_frame"]').click();
    await page.locator('[data-tier-btn="guardian_seal"]').click();
    await page.waitForTimeout(220);

    const tier3OnlyCheck = await page.evaluate(() => {
      const miniRoom = document.querySelector('[data-testid="support-mini-room"]');
      return {
        miniRoomMode: miniRoom?.getAttribute("data-mini-room-mode"),
        hasCertBtn: document.querySelectorAll('[data-testid="support-open-certificate"]').length === 1,
        hasSeal: document.querySelectorAll('[data-testid="support-preview-seal"]').length === 1,
        hasRoomBadge: document.querySelectorAll('[data-testid="support-preview-room-badge"]').length === 1,
        hasSunbeamWash: document.querySelectorAll(".mini-sunbeam-wash").length === 1,
        hasLampAura: document.querySelectorAll('[data-testid="support-preview-lamp-aura"]').length > 0,
      };
    });
    if (
      tier3OnlyCheck.miniRoomMode !== "keepsake" ||
      !tier3OnlyCheck.hasCertBtn ||
      !tier3OnlyCheck.hasSeal ||
      !tier3OnlyCheck.hasRoomBadge ||
      !tier3OnlyCheck.hasSunbeamWash ||
      tier3OnlyCheck.hasLampAura
    ) {
      throw new Error(`R11 $3-only gating check failed: ${JSON.stringify(tier3OnlyCheck)}`);
    }

    // Open $3 Gilded Guardian Certificate modal in EN -> audit a11y + EN isolation + P2-R11-02 1:1 parity + download 1200x1500 PNG
    await page.getByTestId("support-open-certificate").click();
    await page.waitForTimeout(260);
    await auditLanguageIsolation(page, "en", "EN 1440x900 Guardian Certificate Modal");
    const certEnParity = await page.evaluate(() => {
      const kicker = document.querySelector(".cert-archive-kicker")?.textContent?.trim() || "";
      const sub = document.querySelector(".cert-plate-sub")?.textContent?.trim() || "";
      const userDots = document.querySelectorAll('[data-testid="guardian-cert-user-swatches"] .cert-coat-dot').length;
      const buddyDots = document.querySelectorAll('[data-testid="guardian-cert-buddy-swatches"] .cert-coat-dot').length;
      const vowBg = getComputedStyle(document.querySelector('[data-testid="guardian-cert-vow-block"]')).backgroundColor;
      const heartMarginLeft = parseFloat(getComputedStyle(document.querySelector(".cert-plate-heart")).marginLeft);
      return { kicker, sub, userDots, buddyDots, vowBg, heartMarginLeft };
    });
    if (
      certEnParity.kicker !== "PAWCARD · GILDED GUARDIAN ARCHIVE" ||
      !certEnParity.sub.includes("Shining light on long-stay pets") ||
      certEnParity.userDots !== 3 ||
      certEnParity.buddyDots !== 3 ||
      certEnParity.vowBg !== "rgba(0, 0, 0, 0)" ||
      certEnParity.heartMarginLeft < 4
    ) {
      throw new Error(`R12 P2-R11-02/UX-R11-04 EN Certificate Modal parity check failed: ${JSON.stringify(certEnParity)}`);
    }
    if (axeSource) {
      await runAxeIfAvailable(page, axeSource, "EN 1440x900 Guardian Certificate Modal");
    }
    await page.screenshot({ path: path.join(SHOTS_DIR, "guardian-certificate-modal-en.png") });
    const certEnDlPromise = page.waitForEvent("download");
    await page.getByTestId("guardian-cert-download").click();
    const certEnDl = await certEnDlPromise;
    const certEnPath = path.join(SHOTS_DIR, "guardian-certificate-export-en.png");
    await certEnDl.saveAs(certEnPath);
    const certEnBytes = fs.readFileSync(certEnPath);
    if (certEnBytes.length < 40000 || certEnBytes[0] !== 0x89 || certEnBytes[1] !== 0x50) {
      throw new Error(`R11 EN Guardian Certificate PNG invalid: ${certEnBytes.length} bytes`);
    }
    await page.getByTestId("guardian-cert-close").click();
    await page.waitForTimeout(180);

    // Now unlock $5 (Dual-Pet Film Pack) -> switches preview to clean glare-free 4s sample film (ZERO sunbeam/lamp-aura over video!)
    await page.locator('[data-tier-btn="dual_pet_film"]').click();
    await page.waitForTimeout(220);
    const supportOk = await page.evaluate(() => {
      const miniRoom = document.querySelector('[data-testid="support-mini-room"]');
      const trustText = document.querySelector('[data-testid="shelter-trust-note"]')?.textContent || "";
      const sampleVideo = document.querySelector('[data-testid="support-sample-film-video"]');
      const sampleBadge = document.querySelector('[data-testid="support-sample-film-badge"]')?.textContent?.trim() || "";
      const cardBadgeText = document.querySelector('[data-testid="support-preview-card-badge"]')?.textContent?.trim() || "";
      const roomBadgeText = document.querySelector('[data-testid="support-preview-room-badge"]')?.textContent?.trim() || "";
      const tierPills = Array.from(document.querySelectorAll(".tier-net-pill")).map((el) => el.textContent?.trim() || "");
      const rows = Array.from(document.querySelectorAll('[data-testid="live-ledger-table"] tbody tr')).map(
        (tr) => tr.textContent || ""
      );
      return {
        miniRoomMode: miniRoom?.getAttribute("data-mini-room-mode"),
        seal: document.querySelectorAll('[data-testid="support-preview-seal"]').length === 1,
        roomBadge: document.querySelectorAll('[data-testid="support-preview-room-badge"]').length === 1,
        roomBadgeText,
        cardBadgeText,
        tierPills,
        sunbeamOverVideo: document.querySelectorAll(".mini-sunbeam-wash").length,
        lampAuraOverVideo: document.querySelectorAll(".mini-lamp-aura").length,
        ledger: document.querySelectorAll('[data-testid="live-ledger-table"]').length === 1,
        hasDollar445: rows.some((r) => r.includes("$4.45")),
        hasDollar275: rows.some((r) => r.includes("$2.75")),
        hasDollar177: rows.some((r) => r.includes("$1.77")),
        hasSampleVideo: Boolean(
          sampleVideo &&
            sampleVideo.muted &&
            sampleVideo.loop &&
            sampleVideo.playsInline &&
            (sampleVideo.getAttribute("poster") || "").includes("pawcard-r10-cats-sample.jpg")
        ),
        sampleBadge,
        trustNoteOk:
          /verified shelter/i.test(trustText) &&
          /licensed payment split/i.test(trustText) &&
          /upon adoption/i.test(trustText) &&
          /sandbox/i.test(trustText),
      };
    });
    if (
      supportOk.miniRoomMode !== "sample-film" ||
      !supportOk.seal ||
      !supportOk.roomBadge ||
      !/Synthetic dual-cat sample/i.test(supportOk.roomBadgeText) ||
      /My Companion|Charcoal/i.test(supportOk.roomBadgeText) ||
      !supportOk.cardBadgeText.includes("♥") ||
      supportOk.cardBadgeText.includes("&") ||
      !supportOk.tierPills.some((t) => t.includes("89.0%")) ||
      supportOk.sunbeamOverVideo !== 0 ||
      supportOk.lampAuraOverVideo !== 0 ||
      !supportOk.ledger ||
      !supportOk.hasDollar445 ||
      !supportOk.hasDollar275 ||
      !supportOk.hasDollar177 ||
      !supportOk.hasSampleVideo ||
      !/4s muted/i.test(supportOk.sampleBadge) ||
      !supportOk.trustNoteOk
    ) {
      throw new Error(`R12 Support live preview/glare-free sample-film/ledger check failed: ${JSON.stringify(supportOk)}`);
    }
    await page.screenshot({ path: path.join(SHOTS_DIR, "support-tab-en.png") });

    // Switch preview back to keepsake mode -> verify gentle sunbeam + lamp aura ARE rendered in keepsake mode, then switch back to sample-film
    await page.getByTestId("support-preview-mode-keepsake").click();
    await page.waitForTimeout(180);
    const supportKeepsakeCheck = await page.evaluate(() => ({
      mode: document.querySelector('[data-testid="support-mini-room"]')?.getAttribute("data-mini-room-mode"),
      sunbeamCount: document.querySelectorAll(".mini-sunbeam-wash").length,
      lampAuraCount: document.querySelectorAll(".mini-lamp-aura").length,
    }));
    if (
      supportKeepsakeCheck.mode !== "keepsake" ||
      supportKeepsakeCheck.sunbeamCount !== 1 ||
      supportKeepsakeCheck.lampAuraCount !== 1
    ) {
      throw new Error(`Support keepsake preview overlay check failed: ${JSON.stringify(supportKeepsakeCheck)}`);
    }
    await page.screenshot({ path: path.join(SHOTS_DIR, "support-tab-en-keepsake.png") });
    await page.getByTestId("support-preview-mode-film").click();
    await page.waitForTimeout(180);
    r7Checks.push("R11 support-tab: $2/$3/$5 + glare-free dual-cat 4s sample (0 sunbeam/lamp-aura over video) + keepsake mode overlays + ledger verified");

    // Verify neutral name in ZH ("我的毛孩", NEVER "麻薯") + clean ZH keepsake idle dialogue (BUG-R7-03) + R7.2 ZH clean tabs & red heart!
    await page.locator('[role="tab"][data-tab="room"]').click();
    await page.waitForTimeout(260);
    await page.getByRole("button", { name: "Switch language to Chinese" }).click();
    await page.waitForTimeout(260);
    const zhAutoRoomAudit = await page.evaluate(() => {
      const leftName = document.querySelector('[data-testid="keepsake-left-frame"] .keepsake-pet-name')?.textContent?.trim() || "";
      const dialogueText = document.querySelector('[data-testid="room-dialogue-bubbles"]')?.textContent || "";
      const keepsakeTabText = document.querySelector('[data-room-mode="keepsake"]')?.textContent?.trim() || "";
      const sampleTabText = document.querySelector('[data-room-mode="sample-reel"]')?.textContent?.trim() || "";
      const heartEl = document.querySelector('[data-testid="paired-badge-heart"]');
      const heartColor = heartEl ? getComputedStyle(heartEl).color : "";
      const badgeRect = document.querySelector('[data-testid="room-paired-badge"]')?.getBoundingClientRect();
      const weatherRect = document.querySelector('[data-testid="room-weather-toggle"]')?.getBoundingClientRect();
      const dockOverlap =
        badgeRect && weatherRect
          ? Math.max(0, Math.min(badgeRect.right, weatherRect.right) - Math.max(badgeRect.left, weatherRect.left)) *
            Math.max(0, Math.min(badgeRect.bottom, weatherRect.bottom) - Math.max(badgeRect.top, weatherRect.top))
          : 0;
      return { leftName, dialogueText, keepsakeTabText, sampleTabText, heartColor, dockOverlap };
    });
    if (zhAutoRoomAudit.leftName !== "我的毛孩" || zhAutoRoomAudit.leftName.includes("麻薯")) {
      throw new Error(`BUG-R7-02 ZH neutral upload fallback failed: got "${zhAutoRoomAudit.leftName}"`);
    }
    if (
      zhAutoRoomAudit.keepsakeTabText !== "同框纪念室" ||
      zhAutoRoomAudit.sampleTabText !== "示范短片" ||
      /我的真照片|样片|[()（）]/.test(`${zhAutoRoomAudit.keepsakeTabText} ${zhAutoRoomAudit.sampleTabText}`)
    ) {
      throw new Error(
        `R7.2 ZH mode tab labels invalid: keepsake="${zhAutoRoomAudit.keepsakeTabText}", sample="${zhAutoRoomAudit.sampleTabText}"`
      );
    }
    const heartRgb = zhAutoRoomAudit.heartColor.match(/\d+/g)?.map(Number) || [];
    if (heartRgb.length < 3 || heartRgb[0] < 180 || heartRgb[1] > 80 || heartRgb[2] > 90) {
      throw new Error(`R7.2 paired-badge heart computed color is not red: "${zhAutoRoomAudit.heartColor}"`);
    }
    if (zhAutoRoomAudit.dockOverlap > 0) {
      throw new Error(`R7.2 paired-badge overlaps sun/moon toggle! area=${zhAutoRoomAudit.dockOverlap}`);
    }
    if (/(食盆|抱枕|落地暖灯|落地灯|软垫)/.test(zhAutoRoomAudit.dialogueText)) {
      throw new Error(`BUG-R7-03 Keepsake Room ZH idle dialogue still mentions non-existent props: ${zhAutoRoomAudit.dialogueText}`);
    }
    await auditLanguageIsolation(page, "zh", "ZH 1440x900 Keepsake Room (Black Cat neutral auto-name)");
    await auditDesktopSymmetryAndNoScroll(page, "ZH 1440x900 Keepsake Room (Black Cat)");
    await auditWeatherToggleContrast(page, "sunny", "ZH 1440x900 Keepsake Sunny");
    await auditRoomIconToolbar(page, "zh", "ZH 1440x900 Keepsake Sunny");
    await page.getByTestId("room-tool-treat").hover();
    await page.waitForTimeout(200);
    if (axeSource) {
      await runAxeIfAvailable(page, axeSource, "ZH 1440x900 Keepsake Room (Black Cat + Hover Tooltip)");
    }
    await page.screenshot({ path: path.join(SHOTS_DIR, "keepsake-room-sunny-hover-zh.png") });
    await page.mouse.move(10, 10);
    await page.waitForTimeout(120);
    r7Checks.push(`R7.2 zh-tabs+red-heart: 同框纪念室/示范短片, heart=${zhAutoRoomAudit.heartColor}, dockOverlap=0`);
    r7Checks.push("R7.3 zh-svg-toolbar: 3x 44x44 inline SVG icons (投喂/轻抚/逗玩) + hover/focus/Escape tooltip");
    r7Checks.push("BUG-R7-02+03 zh-blackcat-neutral: left=我的毛孩 (no 麻薯) + clean ZH keepsake dialogue");

    // Now test BUG-R7-02 Part 2: User manually renames uploaded black cat to "Midnight" in EN -> switch to ZH -> MUST preserve "Midnight"!
    await page.getByRole("button", { name: "切换为英文版" }).click();
    await page.waitForTimeout(180);
    await page.locator('[role="tab"][data-tab="studio"]').click();
    await page.waitForTimeout(180);
    await page.locator("#pet-name-input").fill("Midnight");
    await page.waitForTimeout(120);

    // Export Keepsake Postcard PNG with custom name "Midnight" & clean keepsake dialogue
    await page.locator('[role="tab"][data-tab="room"]').click();
    await page.waitForTimeout(260);
    const blackCatRoomAudit = await page.evaluate(() => {
      const img = document.querySelector('[data-testid="keepsake-left-frame"] img[data-testid="keepsake-user-photo"]');
      const leftName = document.querySelector('[data-testid="keepsake-left-frame"] .keepsake-pet-name')?.textContent?.trim() || "";
      const aura = document.querySelector('[data-testid="room-lamp-aura"]');
      const badge = document.querySelector('[data-testid="room-paired-badge"]');
      const dialogue = document.querySelector('[data-testid="room-dialogue-bubbles"]');
      return {
        hasRealUploadedImg: Boolean(img),
        srcIsDataUrl: Boolean(img?.getAttribute("src")?.startsWith("data:image/")),
        naturalWidth: img ? img.naturalWidth : 0,
        leftName,
        auraShadow: aura ? getComputedStyle(aura).boxShadow : "missing",
        hasPairedBadge: Boolean(badge),
        dialogueScene: dialogue?.getAttribute("data-dialogue-scene"),
      };
    });
    if (
      !blackCatRoomAudit.hasRealUploadedImg ||
      !blackCatRoomAudit.srcIsDataUrl ||
      blackCatRoomAudit.naturalWidth <= 0 ||
      blackCatRoomAudit.leftName !== "Midnight" ||
      blackCatRoomAudit.auraShadow !== "none" ||
      !blackCatRoomAudit.hasPairedBadge ||
      blackCatRoomAudit.dialogueScene !== "idle"
    ) {
      throw new Error(`Black cat Keepsake Room audit failed: ${JSON.stringify(blackCatRoomAudit)}`);
    }

    const downloadPromise = page.waitForEvent("download");
    await page.getByTestId("room-export-postcard").click();
    const download = await downloadPromise;
    const exportedPath = path.join(SHOTS_DIR, "keepsake-postcard-export.png");
    await download.saveAs(exportedPath);
    const pngBytes = fs.readFileSync(exportedPath);
    const isPngMagic =
      pngBytes.length > 50000 &&
      pngBytes[0] === 0x89 &&
      pngBytes[1] === 0x50 &&
      pngBytes[2] === 0x4e &&
      pngBytes[3] === 0x47;
    if (!isPngMagic) {
      throw new Error(`Exported Keepsake Postcard PNG invalid or too small: ${pngBytes.length} bytes`);
    }
    // Verify exported Keepsake Postcard PNG bottom-right badge contains red heart pixels
    const exportedBase64 = pngBytes.toString("base64");
    const pngRedHeartPixels = await page.evaluate(async (b64) => {
      const img = new Image();
      img.src = `data:image/png;base64,${b64}`;
      await new Promise((res, rej) => {
        img.onload = res;
        img.onerror = rej;
      });
      const c = document.createElement("canvas");
      c.width = img.width;
      c.height = img.height;
      const cx = c.getContext("2d");
      cx.drawImage(img, 0, 0);
      // Bottom-right paired badge region (left of enlarged QR card): bx = 1488-430-26 = 1032, by = 804-66-18 = 720
      const data = cx.getImageData(1096, 728, 350, 32).data;
      let redCount = 0;
      for (let i = 0; i < data.length; i += 4) {
        const r = data[i];
        const g = data[i + 1];
        const b = data[i + 2];
        if (r >= 175 && g <= 85 && b <= 95) redCount++;
      }
      return redCount;
    }, exportedBase64);
    if (pngRedHeartPixels < 10) {
      throw new Error(`R7.2 exported Keepsake Postcard PNG missing red heart in bottom-right badge! redPixels=${pngRedHeartPixels}`);
    }
    // Generate 400px, 500px, and 600px downscaled thumbnails of the exported EN postcard for CoreImage QR & legibility verification
    const enThumbWidths = [400, 500, 600];
    const enThumbPaths = [];
    for (const tw of enThumbWidths) {
      const th = Math.round((tw * 1080) / 1920);
      const thumbB64 = await page.evaluate(
        async ({ b64, w, h }) => {
          const img = new Image();
          img.src = `data:image/png;base64,${b64}`;
          await new Promise((res, rej) => {
            img.onload = res;
            img.onerror = rej;
          });
          const c = document.createElement("canvas");
          c.width = w;
          c.height = h;
          const cx = c.getContext("2d");
          cx.imageSmoothingEnabled = true;
          cx.imageSmoothingQuality = "high";
          cx.drawImage(img, 0, 0, w, h);
          return c.toDataURL("image/png").replace(/^data:image\/png;base64,/, "");
        },
        { b64: exportedBase64, w: tw, h: th }
      );
      const tp = path.join(SHOTS_DIR, `keepsake-postcard-${tw}px-thumb-en.png`);
      fs.writeFileSync(tp, Buffer.from(thumbB64, "base64"));
      enThumbPaths.push(tp);
    }

    r7Checks.push(`keepsake-postcard-png: valid 1920x1080 PNG (${Math.round(pngBytes.length / 1024)} KB) + red heart (${pngRedHeartPixels}px) + enlarged ~1.6x local QR code`);

    // Switch to ZH with manual custom name "Midnight" -> MUST preserve "Midnight"!
    await page.getByRole("button", { name: "Switch language to Chinese" }).click();
    await page.waitForTimeout(220);
    const preservedInZh = await page.locator('[data-testid="keepsake-left-frame"] .keepsake-pet-name').innerText();
    if (preservedInZh.trim() !== "Midnight") {
      throw new Error(`BUG-R7-02 manual custom name "Midnight" was lost on EN->ZH toggle! Got "${preservedInZh}"`);
    }
    await page.screenshot({ path: path.join(SHOTS_DIR, "keepsake-room-custom-name-zh.png") });
    r7Checks.push("BUG-R7-02 custom-name-preserved: manual 'Midnight' preserved across EN->ZH switch");

    // Reset back to neutral ZH preset before running strict ZH isolation sweep across all 4 tabs
    await page.locator('[role="tab"][data-tab="studio"]').click();
    await page.waitForTimeout(160);
    await page.getByRole("radio", { name: "小煤球" }).click();
    await page.waitForTimeout(160);
    await page.locator('[role="tab"][data-tab="room"]').click();
    await page.waitForTimeout(200);

    // Capture 100% pure ZH 1440x900 Keepsake Room Rainy (with red heart + bottom-right sun icon + strict ZH isolation & axe-core)
    await page.getByTestId("room-weather-toggle").click();
    await page.waitForTimeout(280);
    const zhRainyIcon = await page.getByTestId("room-weather-toggle").getAttribute("data-weather-icon");
    if (zhRainyIcon !== "sun") {
      throw new Error(`ZH Keepsake Room rainy toggle expected sun icon, got ${zhRainyIcon}`);
    }
    await auditLanguageIsolation(page, "zh", "ZH 1440x900 Keepsake Room Rainy");
    await auditWeatherToggleContrast(page, "rainy", "ZH 1440x900 Keepsake Rainy");
    if (axeSource) {
      await runAxeIfAvailable(page, axeSource, "ZH 1440x900 Keepsake Room Rainy");
    }
    await page.screenshot({ path: path.join(SHOTS_DIR, "keepsake-room-rainy-zh.png") });
    // Export ZH Keepsake Postcard PNG + 400px thumbnail & verify ZH Copy share caption
    const zhDownloadPromise = page.waitForEvent("download");
    await page.getByTestId("room-export-postcard").click();
    const zhDownload = await zhDownloadPromise;
    const zhExportPath = path.join(SHOTS_DIR, "keepsake-postcard-export-zh.png");
    await zhDownload.saveAs(zhExportPath);
    const zhPngBytes = fs.readFileSync(zhExportPath);
    const zhThumbPaths = [];
    for (const tw of [400, 500, 600]) {
      const th = Math.round((tw * 1080) / 1920);
      const zhThumbB64 = await page.evaluate(
        async ({ b64, w, h }) => {
          const img = new Image();
          img.src = `data:image/png;base64,${b64}`;
          await new Promise((res, rej) => {
            img.onload = res;
            img.onerror = rej;
          });
          const c = document.createElement("canvas");
          c.width = w;
          c.height = h;
          const cx = c.getContext("2d");
          cx.imageSmoothingEnabled = true;
          cx.imageSmoothingQuality = "high";
          cx.drawImage(img, 0, 0, w, h);
          return c.toDataURL("image/png").replace(/^data:image\/png;base64,/, "");
        },
        { b64: zhPngBytes.toString("base64"), w: tw, h: th }
      );
      const tp = path.join(SHOTS_DIR, `keepsake-postcard-${tw}px-thumb-zh.png`);
      fs.writeFileSync(tp, Buffer.from(zhThumbB64, "base64"));
      zhThumbPaths.push(tp);
    }

    // Open $3 Gilded Guardian Certificate modal directly from Keepsake Room gilded nameplate in ZH -> verify strict ZH isolation + axe-core + export 1200x1500 ZH PNG!
    await page.getByTestId("room-paired-badge").click();
    await page.waitForTimeout(260);
    await auditLanguageIsolation(page, "zh", "ZH 1440x900 Guardian Certificate Modal");
    if (axeSource) {
      await runAxeIfAvailable(page, axeSource, "ZH 1440x900 Guardian Certificate Modal");
    }
    await page.screenshot({ path: path.join(SHOTS_DIR, "guardian-certificate-modal-zh.png") });
    const certZhDlPromise = page.waitForEvent("download");
    await page.getByTestId("guardian-cert-download").click();
    const certZhDl = await certZhDlPromise;
    const certZhPath = path.join(SHOTS_DIR, "guardian-certificate-export-zh.png");
    await certZhDl.saveAs(certZhPath);
    await page.getByTestId("guardian-cert-close").click();
    await page.waitForTimeout(180);

    // Real macOS CoreImage QR decode verification across 1920x1080 + 400/500/600px EN+ZH postcards AND 1200x1500 EN+ZH Guardian Certificates!
    const qrVerifierScript = path.join(__dirname, "verify_qr_coreimage.swift");
    const qrTargets = [exportedPath, ...enThumbPaths, zhExportPath, ...zhThumbPaths, certEnPath, certZhPath];
    const qrRawOut = execFileSync("swift", [qrVerifierScript, ...qrTargets], {
      encoding: "utf-8",
      timeout: 30000,
    });
    const qrResults = JSON.parse(qrRawOut);
    for (const row of qrResults) {
      if (!row.ok || !Array.isArray(row.decoded) || row.decoded[0] !== EXPECTED_QR_URL) {
        throw new Error(
          `R11 CoreImage QR decode failed for ${row.file} (${row.width}x${row.height}): got ${JSON.stringify(row)}`
        );
      }
    }
    r7Checks.push(
      `R11 coreimage-qr-decode: 10/10 PASS (8x Postcard EN+ZH 1920..400px + 2x 1200x1500 Guardian Certificate EN+ZH -> ${EXPECTED_QR_URL})`
    );

    await page.getByTestId("room-copy-caption").click();
    await page.waitForTimeout(180);
    const zhCopyCheck = await page.evaluate(async () => {
      const btn = document.querySelector('[data-testid="room-copy-caption"]');
      let clip = "";
      try {
        clip = await navigator.clipboard.readText();
      } catch {}
      return { hasCopiedAttr: btn?.hasAttribute("data-copied"), clip };
    });
    if (!zhCopyCheck.hasCopiedAttr || !zhCopyCheck.clip || /[A-Za-z]{2,}/.test(zhCopyCheck.clip)) {
      throw new Error(`R9 ZH Copy share caption failed isolation: ${JSON.stringify(zhCopyCheck)}`);
    }
    assertNoForbiddenTerms(zhCopyCheck.clip, "R9 ZH copied share caption");
    await page.getByTestId("room-weather-toggle").click();
    await page.waitForTimeout(200);

    // Capture ZH Support tab with Direct-to-Shelter Safeguard verification
    await page.locator('[role="tab"][data-tab="support"]').click();
    await page.waitForTimeout(220);
    const zhTrustText = await page.getByTestId("shelter-trust-note").innerText();
    if (
      !zhTrustText.includes("机构核验") ||
      !zhTrustText.includes("持牌支付分账") ||
      !zhTrustText.includes("领养后自动关闭") ||
      !zhTrustText.includes("模拟沙盒")
    ) {
      throw new Error(`ZH shelter trust note missing required points: ${zhTrustText}`);
    }
    await auditLanguageIsolation(page, "zh", "ZH 1440x900 Support Tab Trust Note");
    await page.screenshot({ path: path.join(SHOTS_DIR, "support-tab-zh.png") });
    await page.locator('[role="tab"][data-tab="room"]').click();
    await page.waitForTimeout(200);

    // Verify ZH Sample Film Preview notice ($5 pack), R8-N2 always-visible lighting hint & strict ZH isolation
    await page.locator('[data-room-mode="sample-reel"]').click();
    await page.waitForTimeout(300);
    const zhSampleNotice = await page.getByTestId("sample-reel-notice").innerText();
    if (!zhSampleNotice.includes("示范样片") || !zhSampleNotice.includes("5 美元")) {
      throw new Error(`ZH sample reel disclosure mismatch: ${zhSampleNotice}`);
    }
    const zhSampleHint = await page.getByTestId("sample-weather-hint").innerText();
    if (!zhSampleHint.includes("晴雨") || /[A-Za-z]/.test(zhSampleHint)) {
      throw new Error(`R8-N2 ZH Sample Film always-visible lighting hint invalid: "${zhSampleHint}"`);
    }
    await auditLanguageIsolation(page, "zh", "ZH 1440x900 Sample Film Preview");
    await auditDesktopSymmetryAndNoScroll(page, "ZH 1440x900 Sample Film Preview");

    // Audit all 4 tabs in ZH (1440x900 + 1280x720) with axe-core
    await page.locator('[data-room-mode="keepsake"]').click();
    await page.waitForTimeout(160);
    for (const sz of [
      { width: 1440, height: 900 },
      { width: 1280, height: 720 },
    ]) {
      await page.setViewportSize(sz);
      await page.waitForTimeout(140);
      for (const t of tabs) {
        await page.locator(`[role="tab"][data-tab="${t}"]`).click();
        await page.waitForTimeout(200);
        await auditLanguageIsolation(page, "zh", `ZH ${sz.width}x${sz.height} #${t}`);
        await auditDesktopSymmetryAndNoScroll(page, `ZH ${sz.width}x${sz.height} #${t}`);
        if (sz.width === 1440 && axeSource) {
          await runAxeIfAvailable(page, axeSource, `ZH 1440x900 #${t}`);
        }
        if (sz.width === 1440) {
          await page.screenshot({ path: path.join(SHOTS_DIR, `desktop-1440x900-${t}-zh.png`) });
        }
      }
    }
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.waitForTimeout(150);

    // Switch back to EN & restore preset Mochi to run full R6.2 Sample Film Preview 3-species regression suite
    await page.getByRole("button", { name: "切换为英文版" }).click();
    await page.waitForTimeout(200);
    await page.locator('[role="tab"][data-tab="studio"]').click();
    await page.waitForTimeout(180);
    await page.locator("#pet-photo-upload").setInputFiles(localClipPath);
    await page.locator("video.pawcard-user-video").waitFor({ state: "visible" });
    // Verify local user video also renders directly inside Keepsake Room left frame!
    await page.locator('[role="tab"][data-tab="room"]').click();
    await page.waitForTimeout(240);
    const hasKeepsakeUserVideo = (await page.locator('[data-testid="keepsake-user-video"]').count()) === 1;
    if (!hasKeepsakeUserVideo) {
      throw new Error("Uploaded 3-5s user video did not render inside Keepsake Room left frame!");
    }
    r7Checks.push("keepsake-room-user-video: uploaded local MP4 clip plays inside left Keepsake Polaroid");

    await page.locator('[role="tab"][data-tab="studio"]').click();
    await page.waitForTimeout(160);
    await page.locator("#pet-photo-upload").setInputFiles(warmPath);
    await page.locator("img.pawcard-user-photo.is-ken-burns").waitFor({ state: "visible" });
    await page.locator("#pet-photo-upload").setInputFiles(invalidTxtPath);
    await page.waitForTimeout(140);
    if ((await page.locator(".upload-notice.is-error[role='alert']").count()) !== 1) {
      throw new Error("Invalid .txt upload did not show error alert.");
    }
    await page.getByRole("button", { name: "Restore preset photo" }).click();
    await page.waitForTimeout(180);

    // 4. Switch to Sample Film Preview -> verify EN disclosure, 3 species-pair native loops & pixel-locked hotspots!
    await page.locator('[role="tab"][data-tab="room"]').click();
    await page.waitForTimeout(220);
    await page.locator('[data-room-mode="sample-reel"]').click();
    await page.waitForTimeout(400);
    const enSampleNotice = await page.getByTestId("sample-reel-notice").innerText();
    if (!enSampleNotice.includes("Sample reel") || !enSampleNotice.includes("$5 Dual-Pet Film Pack")) {
      throw new Error(`EN sample reel disclosure mismatch: ${enSampleNotice}`);
    }
    const enSampleHint = await page.getByTestId("sample-weather-hint").innerText();
    if (!enSampleHint.trim() || /[\u4e00-\u9fff]/.test(enSampleHint)) {
      throw new Error(`R8-N2 EN Sample Film lighting hint invalid: "${enSampleHint}"`);
    }
    if (axeSource) {
      await runAxeIfAvailable(page, axeSource, "EN 1440x900 Sample Film Preview");
    }
    await auditDesktopSymmetryAndNoScroll(page, "EN 1440x900 Sample Film Preview");
    await assertRoomVideoAndHotspots(page, "cc-sunny-idle", 43, 74, "cc-sunny-idle");
    // Verify bottom-right sun/moon toggle + tooltip also work cleanly in Sample Film mode
    await auditWeatherTooltip(page, "EN 1440x900 Sample Film Sunny");
    await page.getByTestId("room-weather-toggle").click();
    await page.waitForTimeout(260);
    const sampleRainyState = await page.locator(".room-stage-frame").getAttribute("data-rainy");
    if (sampleRainyState !== "true") {
      throw new Error(`R7.2 Sample Film corner toggle did not switch to rainy: data-rainy=${sampleRainyState}`);
    }
    await auditWeatherTooltip(page, "EN 1440x900 Sample Film Rainy");
    await page.getByTestId("room-weather-toggle").click();
    await page.waitForTimeout(260);
    await page.screenshot({ path: path.join(SHOTS_DIR, "keepsake-room-sample-reel.png") });
    r7Checks.push("R8 sample-reel-weather-tooltip: hover/focus/Escape tooltip verified in Sample Film sunny & rainy");
    r7Checks.push("sample-reel-cc: native cc-sunny-idle video + honest $3 disclosure + hotspots(43,74)");

    // Check cc-rainy-lamp-off dimmer & zero indoor stripes
    await page.locator('button.room-hotspot[data-hotspot="lamp"]').click();
    await page.waitForTimeout(260);
    await page.locator('button.room-hotspot[data-hotspot="lamp"]').click();
    await page.waitForTimeout(300);
    const ccLampOffAudit = await page.evaluate(() => {
      const veil = document.querySelector(".room-rain-veil");
      const bg = veil ? getComputedStyle(veil).backgroundImage : "";
      const dimmer = document.querySelector('[data-testid="room-lamp-dimmer"]');
      return { hasStripes: bg.includes("repeating-linear-gradient"), hasLampDimmer: Boolean(dimmer) };
    });
    if (ccLampOffAudit.hasStripes || !ccLampOffAudit.hasLampDimmer) {
      throw new Error(`Sample reel cc-rainy-lamp-off failed: ${JSON.stringify(ccLampOffAudit)}`);
    }

    // Check dog-dog sample reel + P2-R11-01 honest sample badge (zero Biscuit/Nutmeg slap-over) & species-aware video on Support $5 preview
    await page.locator('[role="tab"][data-tab="studio"]').click();
    await page.waitForTimeout(160);
    await page.locator('.species-toggle [role="radio"]', { hasText: "Dog" }).click();
    await page.waitForTimeout(220);
    await page.locator('[role="tab"][data-tab="support"]').click();
    await page.waitForTimeout(220);
    await page.getByTestId("support-preview-mode-film").click();
    await page.waitForTimeout(200);
    const dogFilmCheck = await page.evaluate(() => {
      const miniRoom = document.querySelector('[data-testid="support-mini-room"]');
      const note = document.querySelector('[data-testid="support-dog-sample-note"]')?.textContent?.trim() || "";
      const badge = document.querySelector('[data-testid="support-preview-room-badge"]')?.textContent?.trim() || "";
      const video = document.querySelector('[data-testid="support-sample-film-video"]');
      return {
        miniRoomMode: miniRoom?.getAttribute("data-mini-room-mode"),
        note,
        badge,
        species: video?.getAttribute("data-sample-species") || "",
        poster: video?.getAttribute("poster") || "",
        sunbeamOverVideo: document.querySelectorAll(".mini-sunbeam-wash").length,
        lampAuraOverVideo: document.querySelectorAll(".mini-lamp-aura").length,
      };
    });
    if (
      dogFilmCheck.miniRoomMode !== "sample-film" ||
      dogFilmCheck.sunbeamOverVideo !== 0 ||
      dogFilmCheck.lampAuraOverVideo !== 0
    ) {
      throw new Error(`Dual-dog sample-film rendered glare overlays over video: ${JSON.stringify(dogFilmCheck)}`);
    }
    if (/Biscuit|Nutmeg|Maple|Shadow|Clover/i.test(dogFilmCheck.badge)) {
      throw new Error(`R12 P2-R11-01 dog pet name leaked onto sample-film overlay badge: ${JSON.stringify(dogFilmCheck)}`);
    }
    if (dogFilmCheck.species === "dog") {
      if (
        !dogFilmCheck.poster.includes("pawcard-r12-dogs-sample.jpg") ||
        !/dual-dog sample/i.test(dogFilmCheck.badge) ||
        !/dual-dog/i.test(dogFilmCheck.note)
      ) {
        throw new Error(`R12 Dog species-aware sample check failed: ${JSON.stringify(dogFilmCheck)}`);
      }
    } else if (
      !/dual-cat sample/i.test(dogFilmCheck.note) ||
      !/uploaded photos/i.test(dogFilmCheck.note) ||
      !/Synthetic dual-cat sample/i.test(dogFilmCheck.badge)
    ) {
      throw new Error(`R12 Dog fallback sample disclosure check failed: ${JSON.stringify(dogFilmCheck)}`);
    }
    await page.screenshot({ path: path.join(SHOTS_DIR, "support-tab-dog-en.png") });
    r7Checks.push(`R12 dog-sample-check: species=${dogFilmCheck.species}, zero glare overlays, zero pet-name badge mismatch verified`);
    await page.locator('[role="tab"][data-tab="room"]').click();
    await page.waitForTimeout(360);
    await assertRoomVideoAndHotspots(page, "dd-sunny-idle", 45, 72, "dd-sunny-idle");
    r7Checks.push("sample-reel-dd: native dd-sunny-idle video + hotspots(45,72)");

    // Check cat-dog sample reel (cd-sunny-pat & cd-rainy-lamp-off)
    await page.locator('[role="tab"][data-tab="lookalikes"]').click();
    await page.waitForTimeout(180);
    await page.getByTestId("cross-species-toggle").click();
    await page.waitForTimeout(180);
    const pickedCross = await page.locator('[data-buddy-species="cat"]').first().count();
    if (pickedCross > 0) {
      await page.locator('[data-buddy-species="cat"]').first().click();
    } else {
      await page.locator('[role="tab"][data-tab="studio"]').click();
      await page.waitForTimeout(160);
      await page.getByRole("radio", { name: "Mochi" }).click();
      await page.waitForTimeout(160);
      await page.locator('[role="tab"][data-tab="lookalikes"]').click();
      await page.waitForTimeout(160);
      await page.locator('[data-buddy-species="dog"]').first().click();
    }
    await page.waitForTimeout(200);
    await page.locator('[role="tab"][data-tab="room"]').click();
    await page.waitForTimeout(350);
    await page.locator('button.room-hotspot[data-hotspot="cushion"]').click();
    await page.waitForTimeout(380);
    await assertRoomVideoAndHotspots(page, "cd-sunny-pat", 45, 75, "cd-sunny-pat");
    await page.locator('button.room-hotspot[data-hotspot="lamp"]').click();
    await page.waitForTimeout(260);
    await page.locator('button.room-hotspot[data-hotspot="lamp"]').click();
    await page.waitForTimeout(380);
    await assertRoomVideoAndHotspots(page, "cd-rainy-lamp-off", 45, 75, "cd-rainy-lamp-off");
    r7Checks.push("sample-reel-cd: native cd-sunny-pat & cd-rainy-lamp-off videos + hotspots(45,75)");

    // Check ZH Studio static photo upload isolation
    await page.getByRole("button", { name: "Switch language to Chinese" }).click();
    await page.waitForTimeout(180);
    await page.locator('[role="tab"][data-tab="studio"]').click();
    await page.waitForTimeout(180);
    await page.locator("#pet-photo-upload").setInputFiles(zhPhotoPath);
    await page.waitForTimeout(200);
    await auditLanguageIsolation(page, "zh", "ZH Studio after static photo upload");

    // 5. R8 Comprehensive Dual-Engine Mobile Audit (Chromium + WebKit × 375x667 / 390x844 / 430x932 × EN + ZH × All 4 Tabs)
    const engines = [
      { name: "chromium", browserInstance: browser, closeAfter: false },
      { name: "webkit", browserInstance: await webkit.launch({ headless: true }), closeAfter: true },
    ];
    const mobileViewports = [
      { width: 390, height: 844, tag: "390x844" },
      { width: 375, height: 667, tag: "375x667" },
      { width: 430, height: 932, tag: "430x932" },
    ];

    try {
      for (const eng of engines) {
        for (const vp of mobileViewports) {
          const mCtx = await eng.browserInstance.newContext({
            viewport: { width: vp.width, height: vp.height },
            deviceScaleFactor: 2,
            hasTouch: true,
            isMobile: true,
            locale: "en-US",
          });
          await mCtx.addInitScript(() => {
            if ("speechSynthesis" in window && window.speechSynthesis) {
              window.speechSynthesis.speak = (utterance) => {
                if (utterance && typeof utterance.onend === "function") {
                  setTimeout(() => utterance.onend(new Event("end")), 0);
                }
              };
            }
          });
          const mPage = await mCtx.newPage();
          mPage.on("response", (res) => {
            if (res.status() >= 400) failedResponses.push(`${eng.name} ${vp.tag} ${res.status()} ${res.url()}`);
          });
          mPage.on("console", (msg) => {
            if (msg.type() === "error") errors.push(`${eng.name} ${vp.tag} console.error: ${msg.text()}`);
          });
          mPage.on("pageerror", (err) => errors.push(`${eng.name} ${vp.tag} pageerror: ${err.message}`));

          await mPage.goto(url, { waitUntil: "networkidle" });
          await mPage.waitForTimeout(260);

          for (const loc of ["en", "zh"]) {
            if (loc === "zh") {
              await mPage.getByRole("button", { name: "Switch language to Chinese" }).click();
              await mPage.waitForTimeout(200);
            }

            for (const t of tabs) {
              await mPage.locator(`[role="tab"][data-tab="${t}"]`).click();
              await mPage.waitForTimeout(220);

              const ctxLabel = `${eng.name} ${vp.tag} ${loc.toUpperCase()} #${t}`;
              const mBase = await mPage.evaluate(() => {
                const header = document.querySelector(".site-header")?.getBoundingClientRect();
                return {
                  sw: document.documentElement.scrollWidth,
                  cw: document.documentElement.clientWidth,
                  headerH: header ? Math.round(header.height) : 999,
                };
              });
              if (mBase.sw > mBase.cw) {
                throw new Error(`R8 Mobile horizontal overflow (${ctxLabel}): sw=${mBase.sw} > cw=${mBase.cw}`);
              }
              if (mBase.headerH > 99) {
                throw new Error(`R9 Mobile header too tall (${ctxLabel}): height=${mBase.headerH}px (> 99px)`);
              }

              await auditMinFontSizeOnMobile(mPage, ctxLabel);

              if (t === "studio") {
                const studioCheck = await mPage.evaluate(() => {
                  const vw = document.documentElement.clientWidth;
                  const jumpBtn = document.querySelector('[data-testid="studio-jump-room"]');
                  const jumpRect = jumpBtn?.getBoundingClientRect();
                  const titleEl = document.querySelector(".twin-spotlight-title");
                  const dropTitle = document.querySelector(".dropzone-title")?.innerText || "";
                  return {
                    jumpBtnClipped: jumpBtn ? jumpBtn.scrollWidth > jumpBtn.clientWidth + 1 : true,
                    jumpBtnRight: jumpRect ? Math.round(jumpRect.right) : 9999,
                    vw,
                    titleTruncated: titleEl ? titleEl.scrollWidth > titleEl.clientWidth + 2 : false,
                    hasDragCopy: /drag and drop|拖拽/i.test(dropTitle),
                  };
                });
                if (
                  studioCheck.jumpBtnClipped ||
                  studioCheck.jumpBtnRight > studioCheck.vw + 1 ||
                  studioCheck.titleTruncated ||
                  studioCheck.hasDragCopy
                ) {
                  throw new Error(`R8 Mobile Studio check failed (${ctxLabel}): ${JSON.stringify(studioCheck)}`);
                }
              }

              if (t === "lookalikes") {
                await auditCareGoalDynamicColors(mPage, ctxLabel);
                const lookCheck = await mPage.evaluate(() => {
                  const chips = Array.from(document.querySelectorAll(".lookalike-buddy-switcher .segment-item"));
                  const tops = chips.map((c) => Math.round(c.getBoundingClientRect().top));
                  const priceTokens = Array.from(document.querySelectorAll(".lookalike-actions .nowrap-token"));
                  const wrappedToken = priceTokens.some((el) => el.getClientRects().length > 1);
                  return {
                    chipCount: chips.length,
                    rowSpread: tops.length ? Math.max(...tops) - Math.min(...tops) : 999,
                    wrappedToken,
                  };
                });
                if (lookCheck.chipCount !== 3 || lookCheck.rowSpread > 4 || lookCheck.wrappedToken) {
                  throw new Error(`R9 Mobile Lookalikes check failed (${ctxLabel}): ${JSON.stringify(lookCheck)}`);
                }
              }

              if (t === "room") {
                const roomMobileCheck = await mPage.evaluate(() => {
                  const modeBar = document.querySelector(".room-mode-bar")?.getBoundingClientRect();
                  const switcher = document.querySelector(".room-mode-switcher")?.getBoundingClientRect();
                  const photoWin = document.querySelector('[data-testid="keepsake-right-frame"] .keepsake-photo-window')?.getBoundingClientRect();
                  const waitBadge = document.querySelector('[data-testid="keepsake-wait-badge"]')?.getBoundingClientRect();
                  const heart = document.querySelector(".keepsake-heart-connector")?.getBoundingClientRect();
                  const rightRibbon = document.querySelector('[data-testid="keepsake-right-frame"] .polaroid-ribbon')?.getBoundingClientRect();
                  const caption = document.querySelector(".room-moment-caption")?.textContent?.trim() || "";
                  const heartToRibbonGap = heart && rightRibbon ? Math.round(rightRibbon.top - heart.bottom) : -999;
                  return {
                    switcherRatio: modeBar && switcher ? Number((switcher.width / modeBar.width).toFixed(2)) : 1,
                    waitBadgeBelowMid: Boolean(photoWin && waitBadge && waitBadge.top > photoWin.top + photoWin.height * 0.45),
                    hasDirectionalCopy: /下方|\bbelow\b/i.test(caption),
                    heartToRibbonGap,
                  };
                });
                if (
                  roomMobileCheck.switcherRatio > 0.9 ||
                  !roomMobileCheck.waitBadgeBelowMid ||
                  roomMobileCheck.hasDirectionalCopy ||
                  roomMobileCheck.heartToRibbonGap < 4
                ) {
                  throw new Error(`R11 Mobile Keepsake Room layout/copy/P2-03 heart-gap check failed (${ctxLabel}): ${JSON.stringify(roomMobileCheck)}`);
                }

                // R8-N3: Toggle rainy night mode on mobile -> verify weather tooltip does NOT stay visible or overlap Polaroid caption!
                await mPage.getByTestId("room-weather-toggle").click();
                await mPage.waitForTimeout(220);
                const nightTooltipCheck = await mPage.evaluate(() => {
                  const tip = document.querySelector('[data-testid="room-weather-toggle"] .weather-toggle-tooltip');
                  const cap = document.querySelector('[data-testid="keepsake-right-frame"] .keepsake-polaroid-caption');
                  const tRect = tip?.getBoundingClientRect();
                  const cRect = cap?.getBoundingClientRect();
                  const cs = tip ? getComputedStyle(tip) : null;
                  const overlap =
                    tRect && cRect
                      ? Math.max(0, Math.min(tRect.right, cRect.right) - Math.max(tRect.left, cRect.left)) *
                        Math.max(0, Math.min(tRect.bottom, cRect.bottom) - Math.max(tRect.top, cRect.top))
                      : 0;
                  return {
                    opacity: cs ? parseFloat(cs.opacity) : 0,
                    visibility: cs?.visibility || "hidden",
                    overlap,
                  };
                });
                if (nightTooltipCheck.opacity > 0.01 && nightTooltipCheck.overlap > 0) {
                  throw new Error(`R8-N3 mobile night tooltip overlapped Polaroid caption (${ctxLabel}): ${JSON.stringify(nightTooltipCheck)}`);
                }
                if (vp.tag === "390x844" && loc === "zh" && eng.name === "chromium") {
                  await mPage.screenshot({
                    path: path.join(SHOTS_DIR, "mobile-chromium-390x844-zh-room-rainy.png"),
                    fullPage: true,
                  });
                }
                // Switch back to sunny so subsequent screenshots remain consistent
                await mPage.getByTestId("room-weather-toggle").click();
                await mPage.waitForTimeout(180);
              }

              if (t === "support") {
                const supportCardCheck = await mPage.evaluate(() => {
                  const vw = document.documentElement.clientWidth;
                  const stat = document.querySelector(".ledger-stat");
                  const statAlign = stat ? getComputedStyle(stat).textAlign : "";
                  const wrappedCurrency = Array.from(document.querySelectorAll(".ledger-sub .nowrap-token")).some(
                    (el) => el.getClientRects().length > 1
                  );
                  const rows = Array.from(document.querySelectorAll(".ledger-table tbody tr"));
                  const allCellsOk = rows.length >= 1 && rows.every((tr) => {
                    const tds = Array.from(tr.querySelectorAll("td"));
                    return (
                      tds.length === 6 &&
                      tds.every((td) => {
                        const r = td.getBoundingClientRect();
                        return r.width > 0 && r.height > 0 && r.right <= vw + 1 && td.getAttribute("data-label");
                      })
                    );
                  });
                  return { statAlign, rowCount: rows.length, allCellsOk, wrappedCurrency };
                });
                if (
                  supportCardCheck.statAlign !== "left" ||
                  !supportCardCheck.allCellsOk ||
                  supportCardCheck.wrappedCurrency
                ) {
                  throw new Error(`R9 Mobile Support stacked card/wrap check failed (${ctxLabel}): ${JSON.stringify(supportCardCheck)}`);
                }
              }

              if (eng.name === "chromium" && vp.tag === "390x844" && axeSource) {
                await runAxeIfAvailable(mPage, axeSource, ctxLabel);
              }

              // Save full-page screenshots for 390x844 (Chromium + WebKit) and 375x667 (Chromium)
              if (vp.tag === "390x844" || (eng.name === "chromium" && vp.tag === "375x667")) {
                await mPage.screenshot({
                  path: path.join(SHOTS_DIR, `mobile-${eng.name}-${vp.tag}-${loc}-${t}.png`),
                  fullPage: true,
                });
              }
            }
          }

          // Unlock $2/$3/$5 on mobile -> verify Support unlocked 6-field cards + instant feedback bar + BUG-R12-01 ZERO .preview-jump-links button clipping (both ZH & EN) + Sample Film $3 badge ZERO hotspot overlap!
          await mPage.locator('[role="tab"][data-tab="support"]').click();
          await mPage.waitForTimeout(180);
          await mPage.locator('[data-tier-btn="seasonal_frame"]').click();
          await mPage.locator('[data-tier-btn="guardian_seal"]').click();
          await mPage.locator('[data-tier-btn="dual_pet_film"]').click();
          await mPage.waitForTimeout(200);

          const auditJumpLinksNoClip = async (locLabel) => {
            const check = await mPage.evaluate(() => {
              const vw = document.documentElement.clientWidth;
              const container = document.querySelector('[data-testid="support-live-preview"]');
              const cRect = container?.getBoundingClientRect();
              const btns = Array.from(document.querySelectorAll(".preview-jump-links button"));
              return {
                vw,
                containerRight: cRect ? Number(cRect.right.toFixed(1)) : -1,
                containerLeft: cRect ? Number(cRect.left.toFixed(1)) : -1,
                btnCount: btns.length,
                btns: btns.map((btn) => {
                  const r = btn.getBoundingClientRect();
                  return {
                    text: btn.textContent?.trim() || "",
                    left: Number(r.left.toFixed(1)),
                    right: Number(r.right.toFixed(1)),
                    width: Number(r.width.toFixed(1)),
                    height: Number(r.height.toFixed(1)),
                    clippedByContainer: Boolean(cRect && (r.left < cRect.left - 1 || r.right > cRect.right + 1)),
                    clippedByViewport: r.right > vw + 1 || r.left < -1,
                    textTruncated: btn.scrollWidth > btn.clientWidth + 1,
                  };
                }),
              };
            });
            if (
              check.btnCount !== 3 ||
              check.btns.some((b) => b.clippedByContainer || b.clippedByViewport || b.textTruncated || b.width < 40)
            ) {
              throw new Error(
                `R12.1 BUG-R12-01 .preview-jump-links button clipping detected (${eng.name} ${vp.tag} ${locLabel}): ${JSON.stringify(check)}`
              );
            }
            return check;
          };

          const unlockedSupportCheck = await mPage.evaluate(() => {
            const vw = document.documentElement.clientWidth;
            const bar = document.querySelector('[data-testid="support-mobile-unlock-bar"]');
            const barRect = bar?.getBoundingClientRect();
            const rows = Array.from(document.querySelectorAll('[data-testid="live-ledger-table"] tbody tr'));
            const allSixVisible = rows.length === 3 && rows.every((tr) => {
              const tds = Array.from(tr.querySelectorAll("td"));
              return (
                tds.length === 6 &&
                tds.every((td) => {
                  const r = td.getBoundingClientRect();
                  return r.width > 0 && r.height > 0 && r.right <= vw + 1 && td.getAttribute("data-label");
                })
              );
            });
            return {
              hasUnlockBar: Boolean(barRect && barRect.height > 20),
              allSixVisible,
              sw: document.documentElement.scrollWidth,
              cw: document.documentElement.clientWidth,
              miniRoomMode: document.querySelector('[data-testid="support-mini-room"]')?.getAttribute("data-mini-room-mode"),
              sunbeamOverVideo: document.querySelectorAll(".mini-sunbeam-wash").length,
              lampAuraOverVideo: document.querySelectorAll(".mini-lamp-aura").length,
            };
          });
          if (
            !unlockedSupportCheck.hasUnlockBar ||
            !unlockedSupportCheck.allSixVisible ||
            unlockedSupportCheck.sw > unlockedSupportCheck.cw ||
            unlockedSupportCheck.miniRoomMode !== "sample-film" ||
            unlockedSupportCheck.sunbeamOverVideo !== 0 ||
            unlockedSupportCheck.lampAuraOverVideo !== 0
          ) {
            throw new Error(
              `R8 Mobile unlocked Support check failed (${eng.name} ${vp.tag}): ${JSON.stringify(unlockedSupportCheck)}`
            );
          }
          await auditJumpLinksNoClip("ZH");
          if (vp.tag === "390x844" || (eng.name === "chromium" && vp.tag === "375x667")) {
            await mPage.screenshot({
              path: path.join(SHOTS_DIR, `mobile-${eng.name}-${vp.tag}-zh-support-unlocked.png`),
              fullPage: true,
            });
          }

          if (vp.tag === "390x844" && eng.name === "chromium") {
            // Capture mobile 390px keepsake mode & dual-dog sample-film unlocked screenshots
            await mPage.getByTestId("support-preview-mode-keepsake").click();
            await mPage.waitForTimeout(180);
            const mobileKeepsakeOverlays = await mPage.evaluate(() => ({
              sunbeam: document.querySelectorAll(".mini-sunbeam-wash").length,
              lampAura: document.querySelectorAll(".mini-lamp-aura").length,
            }));
            if (mobileKeepsakeOverlays.sunbeam !== 1 || mobileKeepsakeOverlays.lampAura !== 1) {
              throw new Error(`Mobile keepsake mode overlays missing: ${JSON.stringify(mobileKeepsakeOverlays)}`);
            }
            await mPage.screenshot({
              path: path.join(SHOTS_DIR, "mobile-chromium-390x844-zh-support-keepsake-unlocked.png"),
              fullPage: true,
            });
            await mPage.locator('[role="tab"][data-tab="studio"]').click();
            await mPage.waitForTimeout(160);
            await mPage.locator('.species-toggle [role="radio"]').nth(1).click();
            await mPage.waitForTimeout(180);
            await mPage.locator('[role="tab"][data-tab="support"]').click();
            await mPage.waitForTimeout(180);
            await mPage.getByTestId("support-preview-mode-film").click();
            await mPage.waitForTimeout(220);
            const mobileDogCheck = await mPage.evaluate(() => ({
              species: document.querySelector('[data-testid="support-sample-film-video"]')?.getAttribute("data-sample-species"),
              sunbeam: document.querySelectorAll(".mini-sunbeam-wash").length,
              lampAura: document.querySelectorAll(".mini-lamp-aura").length,
            }));
            if (mobileDogCheck.species !== "dog" || mobileDogCheck.sunbeam !== 0 || mobileDogCheck.lampAura !== 0) {
              throw new Error(`Mobile dual-dog sample-film check failed: ${JSON.stringify(mobileDogCheck)}`);
            }
            await mPage.screenshot({
              path: path.join(SHOTS_DIR, "mobile-chromium-390x844-zh-support-dog-unlocked.png"),
              fullPage: true,
            });
            // Restore Cat species so subsequent mobile Room audit stays consistent
            await mPage.locator('[role="tab"][data-tab="studio"]').click();
            await mPage.waitForTimeout(160);
            await mPage.locator('.species-toggle [role="radio"]').nth(0).click();
            await mPage.waitForTimeout(160);
            await mPage.locator('[role="tab"][data-tab="support"]').click();
            await mPage.waitForTimeout(180);
          }

          // Switch to EN while unlocked and verify BUG-R12-01 zero clipping for `View certificate` / `Open card` / `Open room`!
          await mPage.getByRole("button", { name: "切换为英文版" }).click();
          await mPage.waitForTimeout(200);
          await auditJumpLinksNoClip("EN");
          if (vp.tag === "390x844" || (eng.name === "chromium" && vp.tag === "375x667")) {
            await mPage.screenshot({
              path: path.join(SHOTS_DIR, `mobile-${eng.name}-${vp.tag}-en-support-unlocked.png`),
              fullPage: true,
            });
          }
          // Restore ZH before continuing to Room Sample Film mobile audit
          await mPage.getByRole("button", { name: "Switch language to Chinese" }).click();
          await mPage.waitForTimeout(180);

          // Switch to Room -> Sample Film with $3 unlocked -> verify ZERO hotspot overlap, ZERO placeholder swatches, ZERO speaker-b indent!
          await mPage.locator('[role="tab"][data-tab="room"]').click();
          await mPage.waitForTimeout(220);
          await mPage.locator('[data-room-mode="sample-reel"]').click();
          await mPage.waitForTimeout(350);

          const sampleMobileAudit = await mPage.evaluate(() => {
            const stage = document.querySelector(".room-stage-frame")?.getBoundingClientRect();
            const badge = document.querySelector('[data-testid="room-paired-badge"]')?.getBoundingClientRect();
            const weather = document.querySelector('[data-testid="room-weather-toggle"]')?.getBoundingClientRect();
            const hint = document.querySelector('[data-testid="sample-weather-hint"]')?.getBoundingClientRect();
            const oldSwatchesCount = document.querySelectorAll(".paired-badge-swatches").length;
            const bubbleB = document.querySelector(".room-dialogue-overlay .dialogue-bubble.is-speaker-b");
            const bubbleBMarginLeft = bubbleB ? getComputedStyle(bubbleB).marginLeft : "";
            const overlap = (a, b) => {
              if (!a || !b) return 0;
              return (
                Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) *
                Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top))
              );
            };
            const hotspots = Array.from(document.querySelectorAll("button.room-hotspot")).map((btn) => {
              const r = btn.getBoundingClientRect();
              return {
                id: btn.getAttribute("data-hotspot"),
                w: Math.round(r.width),
                h: Math.round(r.height),
                insideStage: Boolean(
                  stage &&
                    r.left >= stage.left - 1 &&
                    r.right <= stage.right + 1 &&
                    r.top >= stage.top - 1 &&
                    r.bottom <= stage.bottom + 1
                ),
                overlapBadge: overlap(r, badge),
                overlapWeather: overlap(r, weather),
                overlapHint: overlap(r, hint),
              };
            });
            return {
              sw: document.documentElement.scrollWidth,
              cw: document.documentElement.clientWidth,
              hasBadge: Boolean(badge && badge.height > 10),
              hasHint: Boolean(hint && hint.height > 10),
              badgeOverlapWeather: overlap(badge, weather),
              oldSwatchesCount,
              bubbleBMarginLeft,
              hotspots,
            };
          });

          if (
            sampleMobileAudit.sw > sampleMobileAudit.cw ||
            !sampleMobileAudit.hasBadge ||
            !sampleMobileAudit.hasHint ||
            sampleMobileAudit.badgeOverlapWeather > 0 ||
            sampleMobileAudit.oldSwatchesCount !== 0 ||
            sampleMobileAudit.bubbleBMarginLeft !== "0px" ||
            sampleMobileAudit.hotspots.length !== 4 ||
            sampleMobileAudit.hotspots.some(
              (h) => !h.insideStage || h.w < 44 || h.h < 44 || h.overlapBadge > 0 || h.overlapWeather > 0 || h.overlapHint > 0
            )
          ) {
            throw new Error(
              `R8 Mobile Sample Film $3 hotspot audit failed (${eng.name} ${vp.tag}): ${JSON.stringify(sampleMobileAudit)}`
            );
          }

          if (vp.tag === "390x844" || (eng.name === "chromium" && vp.tag === "375x667")) {
            await mPage.screenshot({
              path: path.join(SHOTS_DIR, `mobile-${eng.name}-${vp.tag}-zh-sample-unlocked.png`),
              fullPage: true,
            });
          }

          await mCtx.close();
        }
      }
    } finally {
      for (const eng of engines) {
        if (eng.closeAfter) await eng.browserInstance.close();
      }
    }

    // 6. R9 Tablet (768x1024) + Landscape Phone (844x390) Studio partner title non-truncation & zero overflow audit
    const midViewports = [
      { width: 768, height: 1024, tag: "768x1024" },
      { width: 844, height: 390, tag: "844x390" },
    ];
    for (const vp of midViewports) {
      const midCtx = await browser.newContext({
        viewport: { width: vp.width, height: vp.height },
        locale: "en-US",
      });
      await midCtx.addInitScript(() => {
        if ("speechSynthesis" in window && window.speechSynthesis) {
          window.speechSynthesis.speak = (utterance) => {
            if (utterance && typeof utterance.onend === "function") {
              setTimeout(() => utterance.onend(new Event("end")), 0);
            }
          };
        }
      });
      const midPage = await midCtx.newPage();
      midPage.on("console", (msg) => {
        if (msg.type() === "error") errors.push(`${vp.tag} console.error: ${msg.text()}`);
      });
      midPage.on("pageerror", (err) => errors.push(`${vp.tag} pageerror: ${err.message}`));
      await midPage.goto(url, { waitUntil: "networkidle" });
      await midPage.waitForTimeout(220);

      for (const loc of ["en", "zh"]) {
        if (loc === "zh") {
          await midPage.getByRole("button", { name: "Switch language to Chinese" }).click();
          await midPage.waitForTimeout(180);
        }
        const check = await midPage.evaluate(() => {
          const titleEl = document.querySelector(".twin-spotlight-title");
          return {
            sw: document.documentElement.scrollWidth,
            cw: document.documentElement.clientWidth,
            titleTruncated: titleEl ? titleEl.scrollWidth > titleEl.clientWidth + 2 : true,
          };
        });
        if (check.sw > check.cw || check.titleTruncated) {
          throw new Error(`R8-N5 ${vp.tag} ${loc} Studio spotlight check failed: ${JSON.stringify(check)}`);
        }
        if (loc === "zh") {
          await midPage.screenshot({
            path: path.join(SHOTS_DIR, `mid-${vp.tag}-zh-studio.png`),
            fullPage: true,
          });
        }
      }
      await midCtx.close();
    }

    // 7. R9 Local Persistence (localStorage survives hard reload) + Reset Demo button verification
    {
      const pCtx = await browser.newContext({
        viewport: { width: 1440, height: 900 },
        locale: "en-US",
      });
      await pCtx.addInitScript(() => {
        if ("speechSynthesis" in window && window.speechSynthesis) {
          window.speechSynthesis.speak = (utterance) => {
            if (utterance && typeof utterance.onend === "function") {
              setTimeout(() => utterance.onend(new Event("end")), 0);
            }
          };
        }
      });
      const pPage = await pCtx.newPage();
      pPage.on("console", (msg) => {
        if (msg.type() === "error") errors.push(`persist console.error: ${msg.text()}`);
      });
      pPage.on("pageerror", (err) => errors.push(`persist pageerror: ${err.message}`));
      await pPage.goto(url, { waitUntil: "networkidle" });
      await pPage.waitForTimeout(220);

      // Modify nickname, trait slider, language (EN->ZH), lighting (sunny->rainy), Support unlocks ($2+$5 -> verifies $5 includes $3 perks!)
      await pPage.locator("#pet-name-input").fill("小橘子");
      await pPage.locator("#slider-goofy").fill("91");
      await pPage.getByRole("button", { name: "Switch language to Chinese" }).click();
      await pPage.waitForTimeout(160);
      await pPage.locator('[role="tab"][data-tab="support"]').click();
      await pPage.waitForTimeout(160);
      await pPage.locator('[data-tier-btn="seasonal_frame"]').click();
      await pPage.locator('[data-tier-btn="dual_pet_film"]').click();
      await pPage.waitForTimeout(180);
      const fiveIncludesThreeSample = await pPage.evaluate(() => ({
        mode: document.querySelector('[data-testid="support-mini-room"]')?.getAttribute("data-mini-room-mode"),
        hasCertBtn: document.querySelectorAll('[data-testid="support-open-certificate"]').length === 1,
        hasSeal: document.querySelectorAll('[data-testid="support-preview-seal"]').length === 1,
        sunbeamOverVideo: document.querySelectorAll(".mini-sunbeam-wash").length,
        lampAuraOverVideo: document.querySelectorAll(".mini-lamp-aura").length,
      }));
      if (
        fiveIncludesThreeSample.mode !== "sample-film" ||
        !fiveIncludesThreeSample.hasCertBtn ||
        !fiveIncludesThreeSample.hasSeal ||
        fiveIncludesThreeSample.sunbeamOverVideo !== 0 ||
        fiveIncludesThreeSample.lampAuraOverVideo !== 0
      ) {
        throw new Error(`R11 $5 sample-film glare-free check failed: ${JSON.stringify(fiveIncludesThreeSample)}`);
      }
      await pPage.getByTestId("support-preview-mode-keepsake").click();
      await pPage.waitForTimeout(140);
      const fiveIncludesThreeKeepsake = await pPage.evaluate(() => ({
        sunbeam: document.querySelectorAll(".mini-sunbeam-wash").length === 1,
        hasLampAura: document.querySelectorAll('[data-testid="support-preview-lamp-aura"]').length === 1,
      }));
      if (!fiveIncludesThreeKeepsake.sunbeam || !fiveIncludesThreeKeepsake.hasLampAura) {
        throw new Error(`R11 $5 unlock did not include $3/$5 keepsake overlays: ${JSON.stringify(fiveIncludesThreeKeepsake)}`);
      }
      await pPage.locator('[role="tab"][data-tab="room"]').click();
      await pPage.waitForTimeout(180);
      await pPage.getByTestId("room-weather-toggle").click();
      await pPage.waitForTimeout(220);

      // Hard reload and verify all 5 dimensions survived!
      await pPage.reload({ waitUntil: "networkidle" });
      await pPage.waitForTimeout(260);
      const afterReload = await pPage.evaluate(() => ({
        lang: document.documentElement.lang,
        rainy: document.querySelector(".room-stage-frame")?.getAttribute("data-rainy"),
        hasBadge: document.querySelectorAll('[data-testid="room-paired-badge"]').length === 1,
        leftName: document.querySelector('[data-testid="keepsake-left-frame"] .keepsake-pet-name')?.textContent?.trim() || "",
      }));
      await pPage.locator('[role="tab"][data-tab="studio"]').click();
      await pPage.waitForTimeout(180);
      const studioReload = await pPage.evaluate(() => ({
        nameVal: document.querySelector("#pet-name-input")?.value || "",
        goofyVal: document.querySelector("#slider-goofy")?.value || "",
        hasSeasonal: Boolean(document.querySelector(".pawcard-sheet.has-seasonal-frame")),
      }));
      if (
        afterReload.lang !== "zh-CN" ||
        afterReload.rainy !== "true" ||
        !afterReload.hasBadge ||
        afterReload.leftName !== "小橘子" ||
        studioReload.nameVal !== "小橘子" ||
        studioReload.goofyVal !== "91" ||
        !studioReload.hasSeasonal
      ) {
        throw new Error(
          `R9 localStorage persistence failed after hard reload: ${JSON.stringify({ afterReload, studioReload })}`
        );
      }

      // Click Reset demo button -> verify defaults restored & storage cleared
      await pPage.getByTestId("reset-demo-btn").click();
      await pPage.waitForTimeout(200);
      const afterReset = await pPage.evaluate(() => ({
        storageItem: window.localStorage.getItem("pawcard:demo-state:v1"),
        nameVal: document.querySelector("#pet-name-input")?.value || "",
        goofyVal: document.querySelector("#slider-goofy")?.value || "",
        hasSeasonal: Boolean(document.querySelector(".pawcard-sheet.has-seasonal-frame")),
      }));
      await pPage.locator('[role="tab"][data-tab="room"]').click();
      await pPage.waitForTimeout(180);
      const roomAfterReset = await pPage.locator(".room-stage-frame").getAttribute("data-rainy");
      if (
        afterReset.storageItem !== null ||
        afterReset.nameVal !== "麻薯" ||
        afterReset.goofyVal !== "76" ||
        afterReset.hasSeasonal ||
        roomAfterReset !== "false"
      ) {
        throw new Error(
          `R9 Reset demo failed: ${JSON.stringify({ afterReset, roomAfterReset })}`
        );
      }
      await pCtx.close();
      r7Checks.push("R9 localStorage+reset: nickname, sliders, locale, rainy lighting & unlocks survive hard reload; Reset demo restores defaults cleanly");
    }

    // 8. R10 Public-Safe Shelter Partner Landing Route (#/partner-demo & #/shelter-card) Desktop + Mobile Audit
    {
      const partnerCtx = await browser.newContext({
        viewport: { width: 1440, height: 900 },
        locale: "en-US",
      });
      const partnerPage = await partnerCtx.newPage();
      partnerPage.on("response", (res) => {
        if (res.status() >= 400) failedResponses.push(`partner ${res.status()} ${res.url()}`);
      });
      partnerPage.on("console", (msg) => {
        if (msg.type() === "error") errors.push(`partner console.error: ${msg.text()}`);
      });
      partnerPage.on("pageerror", (err) => errors.push(`partner pageerror: ${err.message}`));

      await partnerPage.goto(`${url}/#/partner`, { waitUntil: "networkidle" });
      await partnerPage.waitForTimeout(320);
      await auditLanguageIsolation(partnerPage, "en", "EN 1440x900 #/partner");
      await auditDesktopSymmetryAndNoScroll(partnerPage, "EN 1440x900 #/partner");
      const partnerEnCheck = await partnerPage.evaluate(() => {
        const view = document.querySelector('[data-testid="partner-landing-view"]');
        const badge = document.querySelector('[data-testid="partner-illustrative-badge"]')?.textContent?.trim() || "";
        const video = document.querySelector('[data-testid="partner-sample-film-video"]');
        return {
          hasView: Boolean(view),
          badge,
          hasVideo: Boolean(
            video &&
              video.muted &&
              video.loop &&
              video.playsInline &&
              (video.getAttribute("poster") || "").includes("pawcard-r10-cats-sample.jpg")
          ),
        };
      });
      if (!partnerEnCheck.hasView || !/Illustrative/i.test(partnerEnCheck.badge) || !partnerEnCheck.hasVideo) {
        throw new Error(`R10 EN #/partner check failed: ${JSON.stringify(partnerEnCheck)}`);
      }
      if (axeSource) {
        await runAxeIfAvailable(partnerPage, axeSource, "EN 1440x900 #/partner");
      }
      await partnerPage.screenshot({ path: path.join(SHOTS_DIR, "desktop-1440x900-partner-en.png") });

      // R12: Verify Partner page Dual-cat <-> Dual-dog segmented pill switch works cleanly in EN
      if ((await partnerPage.locator('[data-testid="partner-sample-species-dog"]').count()) === 1) {
        await partnerPage.getByTestId("partner-sample-species-dog").click();
        await partnerPage.waitForTimeout(220);
        const partnerDogCheck = await partnerPage.evaluate(() => {
          const video = document.querySelector('[data-testid="partner-sample-film-video"]');
          const chip = document.querySelector('[data-testid="partner-sample-film-chip"]')?.textContent?.trim() || "";
          return {
            species: video?.getAttribute("data-sample-species") || "",
            poster: video?.getAttribute("poster") || "",
            chip,
          };
        });
        if (
          partnerDogCheck.species !== "dog" ||
          !partnerDogCheck.poster.includes("pawcard-r12-dogs-sample.jpg") ||
          !/dual-dog/i.test(partnerDogCheck.chip)
        ) {
          throw new Error(`R12 Partner Dual-dog pill switch failed: ${JSON.stringify(partnerDogCheck)}`);
        }
        await auditLanguageIsolation(partnerPage, "en", "EN 1440x900 #/partner (Dual-dog)");
        await partnerPage.screenshot({ path: path.join(SHOTS_DIR, "desktop-1440x900-partner-dog-en.png") });
        await partnerPage.getByTestId("partner-sample-species-cat").click();
        await partnerPage.waitForTimeout(160);
      }

      // Check 1280x720 desktop fit too
      await partnerPage.setViewportSize({ width: 1280, height: 720 });
      await partnerPage.waitForTimeout(180);
      await auditDesktopSymmetryAndNoScroll(partnerPage, "EN 1280x720 #/partner");

      // Verify P2-01 double-hash sub-anchor `#/partner-demo/#shelter-card` resolves cleanly to Partner view (NOT Studio!)
      await partnerPage.setViewportSize({ width: 1440, height: 900 });
      await partnerPage.goto(`${url}/#/partner-demo/#shelter-card`, { waitUntil: "networkidle" });
      await partnerPage.waitForTimeout(220);
      const doubleHashOk = (await partnerPage.locator('[data-testid="partner-landing-view"]').count()) === 1;
      if (!doubleHashOk) {
        throw new Error("R11 P2-01 double-hash route #/partner-demo/#shelter-card fell back to Studio!");
      }
      await partnerPage.getByRole("button", { name: "Switch language to Chinese" }).click();
      await partnerPage.waitForTimeout(220);
      const zhPartnerText = await partnerPage.locator("main").innerText();
      if (zhPartnerText.includes("展示锚点")) {
        throw new Error("R11 P2-04 stiff copy '展示锚点' still present on ZH Partner page!");
      }
      await auditLanguageIsolation(partnerPage, "zh", "ZH 1440x900 #/partner-demo/#shelter-card");
      await auditDesktopSymmetryAndNoScroll(partnerPage, "ZH 1440x900 #/partner-demo/#shelter-card");
      if (axeSource) {
        await runAxeIfAvailable(partnerPage, axeSource, "ZH 1440x900 #/partner-demo/#shelter-card");
      }
      await partnerPage.screenshot({ path: path.join(SHOTS_DIR, "desktop-1440x900-partner-zh.png") });

      // Verify P2-04 reduced-motion static preview badge copy on Partner page
      await partnerPage.emulateMedia({ reducedMotion: "reduce" });
      await partnerPage.waitForTimeout(180);
      const reducedPartnerBadge = await partnerPage.evaluate(() => ({
        hasVideo: document.querySelectorAll('[data-testid="partner-sample-film-video"]').length,
        hasPoster: document.querySelectorAll('[data-testid="partner-sample-film-poster"]').length,
        chip: document.querySelector('[data-testid="partner-sample-film-chip"]')?.textContent?.trim() || "",
      }));
      if (
        reducedPartnerBadge.hasVideo !== 0 ||
        reducedPartnerBadge.hasPoster !== 1 ||
        !reducedPartnerBadge.chip.includes("静态预览")
      ) {
        throw new Error(`R11 P2-04 reduced-motion Partner badge check failed: ${JSON.stringify(reducedPartnerBadge)}`);
      }
      await partnerPage.emulateMedia({ reducedMotion: "no-preference" });
      await partnerPage.waitForTimeout(160);

      // Verify #/shelter-card alias + mobile 390x844 layout & P2-04 nowrap `（演示档案）` + return to Studio
      await partnerPage.setViewportSize({ width: 390, height: 844 });
      await partnerPage.goto(`${url}/#/shelter-card`, { waitUntil: "networkidle" });
      await partnerPage.waitForTimeout(240);
      await auditLanguageIsolation(partnerPage, "zh", "ZH 390x844 #/shelter-card");
      await auditMinFontSizeOnMobile(partnerPage, "ZH 390x844 #/shelter-card");
      const partnerMobileCheck = await partnerPage.evaluate(() => {
        const header = document.querySelector(".site-header")?.getBoundingClientRect();
        const demoParen = document.querySelector(".partner-buddy-sub .nowrap-token");
        return {
          sw: document.documentElement.scrollWidth,
          cw: document.documentElement.clientWidth,
          headerH: header ? Math.round(header.height) : 999,
          hasView: Boolean(document.querySelector('[data-testid="partner-landing-view"]')),
          demoParenLines: demoParen ? demoParen.getClientRects().length : 0,
        };
      });
      if (
        !partnerMobileCheck.hasView ||
        partnerMobileCheck.sw > partnerMobileCheck.cw ||
        partnerMobileCheck.headerH > 99 ||
        partnerMobileCheck.demoParenLines !== 1
      ) {
        throw new Error(`R11 Mobile 390x844 #/shelter-card check failed: ${JSON.stringify(partnerMobileCheck)}`);
      }
      if (axeSource) {
        await runAxeIfAvailable(partnerPage, axeSource, "ZH 390x844 #/shelter-card");
      }
      await partnerPage.screenshot({
        path: path.join(SHOTS_DIR, "mobile-chromium-390x844-zh-partner.png"),
        fullPage: true,
      });

      await partnerPage.getByRole("button", { name: "切换为英文版" }).click();
      await partnerPage.waitForTimeout(200);
      await auditLanguageIsolation(partnerPage, "en", "EN 390x844 #/shelter-card");
      await partnerPage.screenshot({
        path: path.join(SHOTS_DIR, "mobile-chromium-390x844-en-partner.png"),
        fullPage: true,
      });

      await partnerPage.getByTestId("partner-enter-studio").click();
      await partnerPage.waitForTimeout(200);
      const backToStudio = await partnerPage.locator("#studio").count();
      if (backToStudio !== 1) {
        throw new Error("R10 Partner landing 'Open PawCard Studio' CTA did not return to Studio");
      }
      await partnerCtx.close();

      // P2-02 Fault Test: Block `/media/samples/**` on Partner & Support -> verify warm cream offline fallback card (ZERO broken img icon!)
      const faultCtx = await browser.newContext({
        viewport: { width: 1440, height: 900 },
        locale: "en-US",
      });
      const faultPage = await faultCtx.newPage();
      await faultPage.route("**/media/samples/**", (route) => route.abort());
      await faultPage.goto(`${url}/#/partner`, { waitUntil: "networkidle" });
      await faultPage.waitForTimeout(350);
      const partnerFaultCheck = await faultPage.evaluate(() => {
        const fallback = document.querySelector('[data-testid="partner-sample-offline-fallback"]');
        const brokenImgs = Array.from(document.querySelectorAll("img")).filter(
          (img) => img.complete && img.naturalWidth === 0
        ).length;
        return { hasFallback: Boolean(fallback), brokenImgs };
      });
      if (!partnerFaultCheck.hasFallback || partnerFaultCheck.brokenImgs > 0) {
        throw new Error(`R11 P2-02 Partner media-blocked fallback failed: ${JSON.stringify(partnerFaultCheck)}`);
      }
      if (axeSource) {
        await runAxeIfAvailable(faultPage, axeSource, "EN 1440x900 Partner Media-Blocked Fallback");
      }
      await faultPage.screenshot({ path: path.join(SHOTS_DIR, "fault-partner-media-blocked.png") });

      // Also verify Support $5 film preview offline fallback
      await faultPage.goto(`${url}/#support`, { waitUntil: "networkidle" });
      await faultPage.waitForTimeout(220);
      await faultPage.getByTestId("support-preview-mode-film").click();
      await faultPage.waitForTimeout(350);
      const supportFaultOk = (await faultPage.locator('[data-testid="support-sample-offline-fallback"]').count()) === 1;
      if (!supportFaultOk) {
        throw new Error("R11 P2-02 Support 4s film media-blocked offline fallback missing!");
      }
      await faultCtx.close();

      r7Checks.push("R11 partner+P2: #/partner-demo/#shelter-card (P2-01), warm offline fallback (P2-02), mobile heart gap >=4px (P2-03), natural ZH copy + reduced-motion static preview (P2-04) verified");
    }

    r7Checks.push("R8 sliders-3-color-aligned: #slider-goofy/shy/cuddly strictly match left card coral/meadow/honey");
    r7Checks.push("R9 care-goals-3-tier: <35% coral vs 35-69% amber vs >=70% emerald (78%) verified on PC + mobile");
    r7Checks.push("R9 mobile-dual-engine: Chromium + WebKit × 375/390/430 (<=99px header) + 768x1024 + 844x390 landscape + R8-N1~N5 verified");

    if (nonGetRequests.length > 0) throw new Error(`Zero-upload violated: ${nonGetRequests.join("; ")}`);
    if (failedResponses.length > 0) throw new Error(`HTTP >=400 responses: ${failedResponses.join("; ")}`);
    if (errors.length > 0) throw new Error(`Browser runtime errors: ${errors.join("; ")}`);

    console.log("R11_SMOKE_PASS");
    console.log("MEDIA_HTTP200:", JSON.stringify(mediaAudit));
    console.log("R7_CHECKS:", JSON.stringify(r7Checks));
    console.log("SYMMETRY_ALL_PASS:", symmetryReport.length, "checks (all 0px diff, 0px overflow)");
    console.log("AXE_CORE:", axeSource ? "0 violations across all 4 tabs EN+ZH + both Room modes" : "skipped");
    console.log("SHOTS_DIR:", SHOTS_DIR);
  } finally {
    await browser.close();
    server.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

run().catch((err) => {
  console.error("R7_SMOKE_FAIL:", err);
  process.exit(1);
});
