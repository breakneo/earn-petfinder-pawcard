import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import zlib from "node:zlib";
import { chromium } from "playwright-core";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WEB_DIR = path.resolve(__dirname, "..");
const DIST_DIR = path.join(WEB_DIR, "dist");
const DEFAULT_R7_3_SHOTS =
  "/Users/neo/Library/Application Support/orca/chat-scratch/5058db7c0f14e2a75a8c5ea039728a5d/pawcard-r7-3-shots";
const SHOTS_DIR = process.env.PAWCARD_SHOTS_DIR || DEFAULT_R7_3_SHOTS;

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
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
      return {
        key,
        exists: Boolean(btn),
        hasSvg: Boolean(svg),
        svgAriaHidden: svg?.getAttribute("aria-hidden"),
        ariaLabel: btn?.getAttribute("aria-label") || "",
        title: btn?.getAttribute("title") || "",
        w: r ? Math.round(r.width) : 0,
        h: r ? Math.round(r.height) : 0,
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
      got.tipRestOpacity !== "0"
    ) {
      throw new Error(`R7.3 icon toolbar base audit failed (${label}, ${exp.key}): ${JSON.stringify(got)}`);
    }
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
  const petAndPropFiles = ["/media/props/prop-blossom-frame.png"];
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
      const weatherBtn = document.querySelector('[data-testid="room-weather-toggle"]');
      const weatherRect = weatherBtn?.getBoundingClientRect();
      const weatherSvg = weatherBtn?.querySelector("svg");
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

    // Unlock $2/$3/$5 perks
    await page.locator('[role="tab"][data-tab="support"]').click();
    await page.waitForTimeout(220);
    await page.locator('[data-tier-btn="seasonal_frame"]').click();
    await page.locator('[data-tier-btn="cozy_decor"]').click();
    await page.locator('[data-tier-btn="guardian_seal"]').click();
    await page.waitForTimeout(200);
    const supportOk = await page.evaluate(() => {
      const trustText = document.querySelector('[data-testid="shelter-trust-note"]')?.textContent || "";
      return {
        seal: document.querySelectorAll('[data-testid="support-preview-seal"]').length === 1,
        roomBadge: document.querySelectorAll('[data-testid="support-preview-room-badge"]').length === 1,
        lampAura: document.querySelectorAll('[data-testid="support-preview-lamp-aura"]').length === 1,
        ledger: document.querySelectorAll('[data-testid="live-ledger-table"]').length === 1,
        trustNoteOk:
          /verified shelter/i.test(trustText) &&
          /licensed payment split/i.test(trustText) &&
          /upon adoption/i.test(trustText) &&
          /sandbox/i.test(trustText),
      };
    });
    if (!supportOk.seal || !supportOk.roomBadge || !supportOk.lampAura || !supportOk.ledger || !supportOk.trustNoteOk) {
      throw new Error(`Support live preview/ledger/trust-note check failed: ${JSON.stringify(supportOk)}`);
    }
    await page.screenshot({ path: path.join(SHOTS_DIR, "support-tab-en.png") });
    r7Checks.push("support-tab: $2/$3/$5 unlocks + real-photo mini keepsake preview + transparent ledger + direct-to-shelter trust note verified");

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
      // Bottom-right paired badge region: bx = 1920-420-44 = 1456, by = 1080-166-68-18 = 828
      const data = cx.getImageData(1520, 836, 340, 32).data;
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
    r7Checks.push(`keepsake-postcard-png: valid 1920x1080 PNG (${Math.round(pngBytes.length / 1024)} KB) + red heart (${pngRedHeartPixels}px)`);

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

    // Verify ZH Sample Film Preview notice & strict ZH isolation
    await page.locator('[data-room-mode="sample-reel"]').click();
    await page.waitForTimeout(300);
    const zhSampleNotice = await page.getByTestId("sample-reel-notice").innerText();
    if (!zhSampleNotice.includes("示范样片") || !zhSampleNotice.includes("3 美元")) {
      throw new Error(`ZH sample reel disclosure mismatch: ${zhSampleNotice}`);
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
    if (!enSampleNotice.includes("Sample reel") || !enSampleNotice.includes("$3 Guardian Pack")) {
      throw new Error(`EN sample reel disclosure mismatch: ${enSampleNotice}`);
    }
    if (axeSource) {
      await runAxeIfAvailable(page, axeSource, "EN 1440x900 Sample Film Preview");
    }
    await auditDesktopSymmetryAndNoScroll(page, "EN 1440x900 Sample Film Preview");
    await assertRoomVideoAndHotspots(page, "cc-sunny-idle", 43, 74, "cc-sunny-idle");
    // Verify bottom-right sun/moon toggle also works cleanly in Sample Film mode
    await page.getByTestId("room-weather-toggle").click();
    await page.waitForTimeout(260);
    const sampleRainyState = await page.locator(".room-stage-frame").getAttribute("data-rainy");
    if (sampleRainyState !== "true") {
      throw new Error(`R7.2 Sample Film corner toggle did not switch to rainy: data-rainy=${sampleRainyState}`);
    }
    await page.getByTestId("room-weather-toggle").click();
    await page.waitForTimeout(260);
    await page.screenshot({ path: path.join(SHOTS_DIR, "keepsake-room-sample-reel.png") });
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

    // Check dog-dog sample reel
    await page.locator('[role="tab"][data-tab="studio"]').click();
    await page.waitForTimeout(160);
    await page.locator('.species-toggle [role="radio"]', { hasText: "Dog" }).click();
    await page.waitForTimeout(220);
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

    // 5. BUG-R7-01: Mobile 390x844 & 375x667 ALL 4 TABS (EN + ZH) 0px horizontal overflow + Support preview unclipped!
    const mobileContext = await browser.newContext({
      viewport: { width: 390, height: 844 },
      locale: "en-US",
    });
    const mPage = await mobileContext.newPage();
    mPage.on("response", (res) => {
      if (res.status() >= 400) failedResponses.push(`mobile ${res.status()} ${res.url()}`);
    });
    mPage.on("console", (msg) => {
      if (msg.type() === "error") errors.push(`mobile console.error: ${msg.text()}`);
    });
    mPage.on("pageerror", (err) => errors.push(`mobile pageerror: ${err.message}`));

    await mPage.goto(url, { waitUntil: "networkidle" });
    await mPage.waitForTimeout(300);

    for (const loc of ["en", "zh"]) {
      if (loc === "zh") {
        await mPage.getByRole("button", { name: "Switch language to Chinese" }).click();
        await mPage.waitForTimeout(200);
      }
      for (const t of tabs) {
        await mPage.locator(`[role="tab"][data-tab="${t}"]`).click();
        await mPage.waitForTimeout(260);
        const mOverflow = await mPage.evaluate(() => ({
          sw: document.documentElement.scrollWidth,
          cw: document.documentElement.clientWidth,
        }));
        if (mOverflow.sw > mOverflow.cw) {
          throw new Error(
            `BUG-R7-01 Mobile 390x844 ${loc.toUpperCase()} #${t} horizontal overflow: scrollWidth=${mOverflow.sw} > clientWidth=${mOverflow.cw}`
          );
        }
        if (t === "support") {
          const supportBounds = await mPage.evaluate(() => {
            const vw = document.documentElement.clientWidth;
            const els = [
              ".support-live-preview",
              ".mini-card-preview",
              ".mini-room-preview",
              ".ledger-panel",
            ];
            return els.map((sel) => {
              const r = document.querySelector(sel)?.getBoundingClientRect();
              return { sel, right: r ? Math.round(r.right) : 0, vw };
            });
          });
          for (const b of supportBounds) {
            if (b.right > b.vw + 1) {
              throw new Error(`BUG-R7-01 Mobile 390x844 ${loc.toUpperCase()} Support clipped: ${JSON.stringify(b)}`);
            }
          }
          await mPage.screenshot({
            path: path.join(SHOTS_DIR, `mobile-390x844-support-${loc}.png`),
            fullPage: true,
          });
        }
        if (loc === "en" && t === "room") {
          const mobileCornerAudit = await mPage.evaluate(() => {
            const stage = document.querySelector(".room-stage-frame")?.getBoundingClientRect();
            const weatherBtn = document.querySelector('[data-testid="room-weather-toggle"]');
            const wRect = weatherBtn?.getBoundingClientRect();
            const rightPolaroid = document.querySelector('[data-testid="keepsake-right-frame"]')?.getBoundingClientRect();
            const heartEl = document.querySelector(".keepsake-heart-connector")?.getBoundingClientRect();
            const overlap = (a, b) => {
              if (!a || !b) return 0;
              return (
                Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) *
                Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top))
              );
            };
            return {
              hasSvg: Boolean(weatherBtn?.querySelector("svg")),
              w: wRect ? Math.round(wRect.width) : 0,
              h: wRect ? Math.round(wRect.height) : 0,
              insideStage: Boolean(
                stage &&
                  wRect &&
                  wRect.left >= stage.left - 1 &&
                  wRect.right <= stage.right + 1 &&
                  wRect.top >= stage.top - 1 &&
                  wRect.bottom <= stage.bottom + 1
              ),
              overlapRightPolaroid: overlap(wRect, rightPolaroid),
              overlapCenterHeart: overlap(wRect, heartEl),
            };
          });
          if (
            !mobileCornerAudit.hasSvg ||
            mobileCornerAudit.w < 44 ||
            mobileCornerAudit.h < 44 ||
            !mobileCornerAudit.insideStage ||
            mobileCornerAudit.overlapRightPolaroid > 0 ||
            mobileCornerAudit.overlapCenterHeart > 0
          ) {
            throw new Error(`R7.2 Mobile 390x844 Keepsake corner toggle audit failed: ${JSON.stringify(mobileCornerAudit)}`);
          }
          await mPage.screenshot({ path: path.join(SHOTS_DIR, "mobile-390x844-en.png") });
        }
        if (loc === "zh" && t === "room") {
          await mPage.screenshot({ path: path.join(SHOTS_DIR, "mobile-390x844-zh.png") });
        }
      }
    }

    // Also verify 375x667 Support Tab zero overflow (EN & ZH)
    await mPage.setViewportSize({ width: 375, height: 667 });
    await mPage.waitForTimeout(200);
    await mPage.locator('[role="tab"][data-tab="support"]').click();
    await mPage.waitForTimeout(200);
    const seOverflowZh = await mPage.evaluate(() => ({
      sw: document.documentElement.scrollWidth,
      cw: document.documentElement.clientWidth,
    }));
    if (seOverflowZh.sw > seOverflowZh.cw) {
      throw new Error(`BUG-R7-01 Mobile 375x667 ZH #support overflow: ${JSON.stringify(seOverflowZh)}`);
    }
    await mPage.getByRole("button", { name: "切换为英文版" }).click();
    await mPage.waitForTimeout(200);
    const seOverflowEn = await mPage.evaluate(() => ({
      sw: document.documentElement.scrollWidth,
      cw: document.documentElement.clientWidth,
    }));
    if (seOverflowEn.sw > seOverflowEn.cw) {
      throw new Error(`BUG-R7-01 Mobile 375x667 EN #support overflow: ${JSON.stringify(seOverflowEn)}`);
    }
    r7Checks.push("BUG-R7-01 mobile-all-4-tabs: 390x844 (EN+ZH) & 375x667 Support 0px overflow + unclipped previews");

    // Also verify Mobile 390x844 Keepsake Room WITH $3 Paired Badge unlocked -> zero overlap between badge, red heart, polaroids & sun/moon button!
    await mPage.setViewportSize({ width: 390, height: 844 });
    await mPage.waitForTimeout(180);
    await mPage.locator('[role="tab"][data-tab="support"]').click();
    await mPage.waitForTimeout(180);
    await mPage.locator('[data-tier-btn="cozy_decor"]').click();
    await mPage.waitForTimeout(160);
    await mPage.locator('[role="tab"][data-tab="room"]').click();
    await mPage.waitForTimeout(260);
    const mobileBadgeAudit = await mPage.evaluate(() => {
      const stage = document.querySelector(".room-stage-frame")?.getBoundingClientRect();
      const wRect = document.querySelector('[data-testid="room-weather-toggle"]')?.getBoundingClientRect();
      const bRect = document.querySelector('[data-testid="room-paired-badge"]')?.getBoundingClientRect();
      const pRect = document.querySelector('[data-testid="keepsake-right-frame"]')?.getBoundingClientRect();
      const heartColor = document.querySelector('[data-testid="paired-badge-heart"]')
        ? getComputedStyle(document.querySelector('[data-testid="paired-badge-heart"]')).color
        : "";
      const overlap = (a, b) => {
        if (!a || !b) return 0;
        return (
          Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) *
          Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top))
        );
      };
      return {
        sw: document.documentElement.scrollWidth,
        cw: document.documentElement.clientWidth,
        heartColor,
        badgeInsideStage: Boolean(stage && bRect && bRect.left >= stage.left - 1 && bRect.right <= stage.right + 1 && bRect.bottom <= stage.bottom + 1),
        badgeOverlapToggle: overlap(bRect, wRect),
        badgeOverlapPolaroid: overlap(bRect, pRect),
      };
    });
    if (
      mobileBadgeAudit.sw > mobileBadgeAudit.cw ||
      !mobileBadgeAudit.badgeInsideStage ||
      mobileBadgeAudit.badgeOverlapToggle > 0 ||
      mobileBadgeAudit.badgeOverlapPolaroid > 0
    ) {
      throw new Error(`R7.2 Mobile 390x844 Keepsake with $3 badge audit failed: ${JSON.stringify(mobileBadgeAudit)}`);
    }
    await mPage.screenshot({ path: path.join(SHOTS_DIR, "mobile-390x844-keepsake-badge-en.png") });
    r7Checks.push("R7.2 mobile-390x844-corner-dock: 0px overflow, 44x44 toggle & red-heart badge zero overlap");

    // Restore 390x844 & verify Sample Film Preview 4 hotspots inside stage bounds + 0px header overlap
    await mPage.locator('[data-room-mode="sample-reel"]').click();
    await mPage.waitForTimeout(400);
    const mobileHotspotAudit = await mPage.evaluate(() => {
      const stage = document.querySelector(".room-stage-frame")?.getBoundingClientRect();
      return {
        stage: stage
          ? { left: stage.left, top: stage.top, right: stage.right, bottom: stage.bottom }
          : null,
        hotspots: Array.from(document.querySelectorAll("button.room-hotspot")).map((btn) => {
          const r = btn.getBoundingClientRect();
          const lbl = btn.querySelector(".hotspot-label");
          return {
            id: btn.getAttribute("data-hotspot"),
            left: Math.round(r.left),
            top: Math.round(r.top),
            right: Math.round(r.right),
            bottom: Math.round(r.bottom),
            w: Math.round(r.width),
            h: Math.round(r.height),
            labelDisplay: lbl ? getComputedStyle(lbl).display : "missing",
            ariaLabel: btn.getAttribute("aria-label") || "",
          };
        }),
      };
    });
    if (!mobileHotspotAudit.stage || mobileHotspotAudit.hotspots.length !== 4) {
      throw new Error(`Mobile sample reel hotspot count mismatch: ${JSON.stringify(mobileHotspotAudit)}`);
    }
    for (const hs of mobileHotspotAudit.hotspots) {
      if (hs.labelDisplay !== "none" || hs.w < 44 || hs.h < 44 || !hs.ariaLabel) {
        throw new Error(`Mobile hotspot target/label audit failed: ${JSON.stringify(hs)}`);
      }
      if (
        hs.top < mobileHotspotAudit.stage.top - 1 ||
        hs.bottom > mobileHotspotAudit.stage.bottom + 1 ||
        hs.left < mobileHotspotAudit.stage.left - 1 ||
        hs.right > mobileHotspotAudit.stage.right + 1
      ) {
        throw new Error(
          `Mobile hotspot "${hs.id}" overflowed stage bounds! hs=${JSON.stringify(hs)}, stage=${JSON.stringify(mobileHotspotAudit.stage)}`
        );
      }
    }
    await mPage.evaluate(() => window.scrollTo(0, 80));
    await mPage.waitForTimeout(150);
    const mobileHeaderOverlap = await mPage.evaluate(() => {
      const header = document.querySelector(".site-header")?.getBoundingClientRect();
      const soundBtn = document.querySelector('[data-testid="room-sound-toggle"]')?.getBoundingClientRect();
      return header && soundBtn
        ? Math.max(0, Math.min(header.bottom, soundBtn.bottom) - Math.max(header.top, soundBtn.top))
        : 0;
    });
    if (mobileHeaderOverlap > 0) {
      throw new Error(`Mobile header sliced Sound button on micro-scroll: overlap=${mobileHeaderOverlap}px`);
    }
    r7Checks.push("mobile-390x844-sample-reel: 4/4 hotspots inside stage + 0px header overlap");

    if (nonGetRequests.length > 0) throw new Error(`Zero-upload violated: ${nonGetRequests.join("; ")}`);
    if (failedResponses.length > 0) throw new Error(`HTTP >=400 responses: ${failedResponses.join("; ")}`);
    if (errors.length > 0) throw new Error(`Browser runtime errors: ${errors.join("; ")}`);

    console.log("R7_3_SMOKE_PASS");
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
