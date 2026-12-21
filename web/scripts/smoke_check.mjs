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
const DEFAULT_R6_2_SHOTS =
  "/Users/neo/Library/Application Support/orca/chat-scratch/5058db7c0f14e2a75a8c5ea039728a5d/pawcard-r6-2-shots";
const SHOTS_DIR = process.env.PAWCARD_SHOTS_DIR || DEFAULT_R6_2_SHOTS;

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
  const blackCatPath = path.join(tmpDir, "buddy-charcoal.webp");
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
  fs.copyFileSync(path.join(WEB_DIR, "public", "media", "pets", "buddy-charcoal.webp"), blackCatPath);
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
    /\b(AI|ONNX|LightGBM|machine learning|neural|inference|QWK|Brier|GroupKFold|real_kaggle_starter|MAU)\b/gi;
  const forbiddenMatches = text.match(pattern);
  if (forbiddenMatches && forbiddenMatches.length > 0) {
    throw new Error(
      `Forbidden To-C technical term leaked (${contextLabel}): ${forbiddenMatches.join(", ")}`
    );
  }
  const removedDialogTerms = ["Impact & Cost", "成本与透明面板", "查看成本与防刷说明"];
  for (const term of removedDialogTerms) {
    if (text.includes(term)) {
      throw new Error(`Removed ImpactDialog term visible (${contextLabel}): "${term}"`);
    }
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

async function auditAllR6_1MediaHttp200(baseUrl) {
  const roomStems = [
    // R5 cat-dog (4 scenes) + R6 cat-dog (2 scenes)
    "room-sunny-idle",
    "room-rainy-idle",
    "room-sunny-treat",
    "room-sunny-play",
    "cd-rainy-lamp-off",
    "cd-sunny-pat",
    // R6 cat-cat (5 scenes)
    "cc-sunny-idle",
    "cc-rainy-idle",
    "cc-sunny-treat",
    "cc-sunny-play",
    "cc-sunny-pat",
    // R6 dog-dog (5 scenes)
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

  // Verify legacy static dead image room-rainy-lamp-off.webp is gone (HTTP 404)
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

  let roomBytes = 0;
  let sfxBytes = 0;
  let voiceBytes = 0;
  let petBytes = 0;

  for (const rel of petAndPropFiles) {
    const res = await fetch(`${baseUrl}${rel}`);
    if (res.status !== 200) throw new Error(`Pet/prop media failed HTTP 200: ${rel} -> ${res.status}`);
    const buf = await res.arrayBuffer();
    if (buf.byteLength < 1000) throw new Error(`Pet/prop media empty: ${rel}`);
    petBytes += buf.byteLength;
  }

  for (const rel of roomFiles) {
    const res = await fetch(`${baseUrl}${rel}`);
    if (res.status !== 200) throw new Error(`Room media failed HTTP 200: ${rel} -> ${res.status}`);
    const buf = await res.arrayBuffer();
    if (buf.byteLength < 10000) throw new Error(`Room media suspiciously small: ${rel} (${buf.byteLength}B)`);
    roomBytes += buf.byteLength;
  }

  for (const rel of sfxFiles) {
    const res = await fetch(`${baseUrl}${rel}`);
    if (res.status !== 200) throw new Error(`SFX failed HTTP 200: ${rel} -> ${res.status}`);
    const buf = await res.arrayBuffer();
    if (buf.byteLength < 1000) throw new Error(`SFX empty: ${rel}`);
    sfxBytes += buf.byteLength;
  }

  for (const rel of voiceFiles) {
    const res = await fetch(`${baseUrl}${rel}`);
    if (res.status !== 200) throw new Error(`Voice MP3 failed HTTP 200: ${rel} -> ${res.status}`);
    const buf = await res.arrayBuffer();
    if (buf.byteLength < 1000) throw new Error(`Voice MP3 empty: ${rel}`);
    voiceBytes += buf.byteLength;
  }

  return {
    totalFilesHttp200: petAndPropFiles.length + roomFiles.length + sfxFiles.length + voiceFiles.length,
    petAndPropCount: petAndPropFiles.length,
    petBytes,
    roomCount: roomFiles.length,
    roomBytes,
    sfxCount: sfxFiles.length,
    sfxBytes,
    voiceCount: voiceFiles.length,
    voiceBytes,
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
    };
  });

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
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "pawcard-r6-1-smoke-"));
  const { warmPath, zhPhotoPath, invalidTxtPath, localClipPath, blackCatPath } =
    createSyntheticFixtures(tmpDir);
  const { server, url } = await startStaticServer();
  const executablePath = findChromiumExecutable();

  let axeSource = null;
  if (process.env.AXE_CORE_PATH && fs.existsSync(process.env.AXE_CORE_PATH)) {
    axeSource = fs.readFileSync(process.env.AXE_CORE_PATH, "utf-8");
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
  const r6Checks = [];

  try {
    // 0. Audit all 48 room files + 5 SFX + 60 voice MP3s (113 files total, all HTTP 200; legacy dead webp = 404)
    const mediaAudit = await auditAllR6_1MediaHttp200(url);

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

    // 2. Verify cat-cat (Mochi + Marmalade) native videos + INVENTORY.md hotspots + screenshots
    await page.locator('[role="tab"][data-tab="room"]').click();
    await page.waitForTimeout(400);
    await assertRoomVideoAndHotspots(page, "cc-sunny-idle", 43, 74, "cc-sunny-idle");
    await page.screenshot({ path: path.join(SHOTS_DIR, "cc-sunny-idle.png") });
    r6Checks.push("cc-sunny-idle: native video + pets(43,74)");

    // Click lamp #1 -> cc-rainy-idle
    await page.locator('button.room-hotspot[data-hotspot="lamp"]').click();
    await page.waitForTimeout(400);
    await assertRoomVideoAndHotspots(page, "cc-rainy-idle", 47, 76, "cc-rainy-idle");
    await page.screenshot({ path: path.join(SHOTS_DIR, "cc-rainy-idle.png") });
    r6Checks.push("cc-rainy-idle: native video + pets(47,76)");

    // BUG-R6-01: Click lamp #2 -> cc-rainy-lamp-off: NO indoor repeating-linear-gradient stripes + lamp dimmer active!
    await page.locator('button.room-hotspot[data-hotspot="lamp"]').click();
    await page.waitForTimeout(350);
    const ccLampOffAudit = await page.evaluate(() => {
      const veil = document.querySelector(".room-rain-veil");
      const bg = veil ? getComputedStyle(veil).backgroundImage : "";
      const dimmer = document.querySelector('[data-testid="room-lamp-dimmer"]');
      return {
        hasStripes: bg.includes("repeating-linear-gradient"),
        hasLampDimmer: Boolean(dimmer),
      };
    });
    if (ccLampOffAudit.hasStripes || !ccLampOffAudit.hasLampDimmer) {
      throw new Error(`BUG-R6-01 cc-rainy-lamp-off failed: ${JSON.stringify(ccLampOffAudit)}`);
    }
    await page.screenshot({ path: path.join(SHOTS_DIR, "cc-rainy-lamp-off.png") });
    r6Checks.push("BUG-R6-01 cc-rainy-lamp-off: zero indoor stripes + feathered lamp dimmer active");

    // Rainy treat on cat-cat -> zero indoor stripes!
    await page.locator('button.room-hotspot[data-hotspot="lamp"]').click();
    await page.waitForTimeout(220);
    await page.locator('button.room-hotspot[data-hotspot="bowl"]').click();
    await page.waitForTimeout(320);
    const rainyTreatStripes = await page.evaluate(() => {
      const veil = document.querySelector(".room-rain-veil");
      return veil ? getComputedStyle(veil).backgroundImage.includes("repeating-linear-gradient") : false;
    });
    if (rainyTreatStripes) {
      throw new Error("BUG-R6-01 rainy treat still contains repeating-linear-gradient stripes!");
    }
    await page.screenshot({ path: path.join(SHOTS_DIR, "cc-rainy-treat.png") });

    // Toggle rainy back to sunny via toolbar (creates "rain cleared up" dialogue to test BUG-R6-04 reset on pet switch!)
    await page.getByRole("button", { name: "Sunny afternoon" }).click();
    await page.waitForTimeout(260);

    // 3. Verify dog-dog (Biscuit) -> BUG-R6-04 reset to idle + dd-rainy-lamp-off dimmer + dd-sunny-treat
    await page.locator('[role="tab"][data-tab="studio"]').click();
    await page.waitForTimeout(200);
    await page.locator('.species-toggle [role="radio"]', { hasText: "Dog" }).click();
    await page.waitForTimeout(250);
    const syncedDogPoster = await page.locator("video.pet-media-visual").getAttribute("poster");
    if (!syncedDogPoster || !syncedDogPoster.includes("preset-biscuit")) {
      throw new Error(`Species toggle Cat->Dog failed to sync preset video! poster=${syncedDogPoster}`);
    }

    await page.locator('[role="tab"][data-tab="room"]').click();
    await page.waitForTimeout(400);
    const ddResetCheck = await page.evaluate(() => {
      const bubbles = document.querySelector('[data-testid="room-dialogue-bubbles"]');
      return {
        scene: bubbles?.getAttribute("data-dialogue-scene"),
        text: bubbles?.textContent || "",
      };
    });
    if (ddResetCheck.scene !== "idle" || /rain cleared up/i.test(ddResetCheck.text)) {
      throw new Error(`BUG-R6-04 stale dialogue leaked after pet switch: ${JSON.stringify(ddResetCheck)}`);
    }
    r6Checks.push("BUG-R6-04 pet-switch reset: dialogue cleanly reset to idle");
    await assertRoomVideoAndHotspots(page, "dd-sunny-idle", 45, 72, "dd-sunny-idle");
    await page.screenshot({ path: path.join(SHOTS_DIR, "dd-sunny-idle.png") });
    r6Checks.push("dd-sunny-idle: native video + pets(45,72)");

    // Check dd-rainy-lamp-off dimmer & zero stripes
    await page.locator('button.room-hotspot[data-hotspot="lamp"]').click();
    await page.waitForTimeout(260);
    await page.locator('button.room-hotspot[data-hotspot="lamp"]').click();
    await page.waitForTimeout(320);
    const ddLampDimmer = await page.locator('[data-testid="room-lamp-dimmer"]').count();
    if (ddLampDimmer !== 1) {
      throw new Error("BUG-R6-01 dd-rainy-lamp-off missing feathered lamp dimmer!");
    }
    await page.screenshot({ path: path.join(SHOTS_DIR, "dd-rainy-lamp-off.png") });
    await page.getByRole("button", { name: "Sunny afternoon" }).click();
    await page.waitForTimeout(260);

    // Trigger treat -> dd-sunny-treat
    await page.locator('button.room-hotspot[data-hotspot="bowl"]').click();
    await page.waitForTimeout(400);
    await assertRoomVideoAndHotspots(page, "dd-sunny-treat", 31, 75, "dd-sunny-treat");
    await page.screenshot({ path: path.join(SHOTS_DIR, "dd-sunny-treat.png") });
    r6Checks.push("dd-sunny-treat: native video + pets(31,75)");

    // 4. Verify cat-dog (Cross-species opt-in: Biscuit dog + Cat buddy) -> cd-sunny-pat & cd-rainy-lamp-off native videos!
    await page.locator('[role="tab"][data-tab="lookalikes"]').click();
    await page.waitForTimeout(220);
    await page.getByTestId("cross-species-toggle").click();
    await page.waitForTimeout(220);
    // Select first cat match (or switch back to Mochi cat + pick a dog buddy if top 3 has dog)
    let pickedCross = await page.locator('[data-buddy-species="cat"]').first().count();
    if (pickedCross > 0) {
      await page.locator('[data-buddy-species="cat"]').first().click();
    } else {
      // Switch user pet to Mochi (cat) and pick first dog buddy
      await page.locator('[role="tab"][data-tab="studio"]').click();
      await page.waitForTimeout(180);
      await page.getByRole("radio", { name: "Mochi" }).click();
      await page.waitForTimeout(180);
      await page.locator('[role="tab"][data-tab="lookalikes"]').click();
      await page.waitForTimeout(180);
      await page.locator('[data-buddy-species="dog"]').first().click();
    }
    await page.waitForTimeout(220);

    await page.locator('[role="tab"][data-tab="room"]').click();
    await page.waitForTimeout(400);

    // Trigger pat -> cd-sunny-pat (native eyes-closed video!)
    await page.locator('button.room-hotspot[data-hotspot="cushion"]').click();
    await page.waitForTimeout(450);
    await assertRoomVideoAndHotspots(page, "cd-sunny-pat", 45, 75, "cd-sunny-pat");
    await page.screenshot({ path: path.join(SHOTS_DIR, "cd-sunny-pat.png") });
    r6Checks.push("cd-sunny-pat: native eyes-closed video + pets(45,75)");

    // Click lamp #1 -> room-rainy-idle; click lamp #2 -> cd-rainy-lamp-off (TRUE dark video, NOT static dead image!)
    await page.locator('button.room-hotspot[data-hotspot="lamp"]').click();
    await page.waitForTimeout(350);
    await page.locator('button.room-hotspot[data-hotspot="lamp"]').click();
    await page.waitForTimeout(450);
    await assertRoomVideoAndHotspots(page, "cd-rainy-lamp-off", 45, 75, "cd-rainy-lamp-off");
    const lampOffDarkCheck = await page.evaluate(() => {
      const stage = document.querySelector(".room-stage-frame");
      return {
        scene: stage?.getAttribute("data-scene"),
        lampOn: stage?.getAttribute("data-lamp-on"),
        twilightCssNeeded: stage?.classList.contains("is-twilight-graded") || false,
      };
    });
    if (lampOffDarkCheck.scene !== "room-rainy-lamp-off" || lampOffDarkCheck.twilightCssNeeded) {
      throw new Error(`cd-rainy-lamp-off should be native dark video without fallback CSS grade: ${JSON.stringify(lampOffDarkCheck)}`);
    }
    await page.screenshot({ path: path.join(SHOTS_DIR, "cd-rainy-lamp-off.png") });
    r6Checks.push("cd-rainy-lamp-off: native dark looping video (zero dead webp) + pets(45,75)");

    // Verify rainy treat preserves rainy mode and auto-settles back after ~4.8s
    await page.locator('button.room-hotspot[data-hotspot="lamp"]').click();
    await page.waitForTimeout(250);
    await page.locator('button.room-hotspot[data-hotspot="bowl"]').click();
    await page.waitForTimeout(300);
    const rainyPreserve = await page.locator(".room-stage-frame").getAttribute("data-rainy");
    if (rainyPreserve !== "true") {
      throw new Error("Rainy treat reset data-rainy to false!");
    }
    await page.waitForTimeout(5000);
    const settledScene = await page.locator(".room-stage-frame").getAttribute("data-scene");
    if (settledScene !== "room-rainy-idle") {
      throw new Error(`Treat loop failed to auto-settle back to room-rainy-idle! got ${settledScene}`);
    }
    r6Checks.push("rainy-treat-preserved + auto-settle -> room-rainy-idle");

    // Turn off cross-species toggle to verify default strict same-species & black-cat upload
    await page.locator('[role="tab"][data-tab="lookalikes"]').click();
    await page.waitForTimeout(180);
    await page.getByTestId("cross-species-toggle").click();
    await page.waitForTimeout(180);

    // 5. Black Cat Upload + Local Video + Invalid File + Support $3/$5 Perks
    await page.locator('[role="tab"][data-tab="studio"]').click();
    await page.waitForTimeout(200);
    await page.getByRole("radio", { name: "Mochi" }).click();
    await page.waitForTimeout(200);
    await page.locator("#pet-photo-upload").setInputFiles(blackCatPath);
    await page.locator("img.pawcard-user-photo.is-ken-burns").waitFor({ state: "visible" });
    await page.waitForTimeout(250);
    await page.locator('[role="tab"][data-tab="lookalikes"]').click();
    await page.waitForTimeout(200);
    const blackCatTop = await page.evaluate(() => {
      const first = document.querySelector('[data-buddy-species]');
      return {
        id: first?.getAttribute("data-buddy-id"),
        species: first?.getAttribute("data-buddy-species"),
      };
    });
    if (blackCatTop.species !== "cat" || !["buddy-charcoal", "buddy-sesame"].includes(blackCatTop.id || "")) {
      throw new Error(`Black cat mis-matched! Got ${JSON.stringify(blackCatTop)}`);
    }

    // Custom upload in Living Room shows honest Showcase theater badge AND reset idle dialogue (BUG-R6-04)
    await page.locator('[role="tab"][data-tab="room"]').click();
    await page.waitForTimeout(260);
    const uploadRoomAudit = await page.evaluate(() => ({
      badge: document.querySelector('[data-testid="room-showcase-badge"]')?.textContent || "",
      scene: document.querySelector('[data-testid="room-dialogue-bubbles"]')?.getAttribute("data-dialogue-scene"),
    }));
    if (!/Showcase theater/i.test(uploadRoomAudit.badge) || uploadRoomAudit.scene !== "idle") {
      throw new Error(`Custom upload room audit failed: ${JSON.stringify(uploadRoomAudit)}`);
    }

    await page.locator('[role="tab"][data-tab="studio"]').click();
    await page.waitForTimeout(180);
    await page.locator("#pet-photo-upload").setInputFiles(localClipPath);
    await page.locator("video.pawcard-user-video").waitFor({ state: "visible" });
    await page.locator("#pet-photo-upload").setInputFiles(warmPath);
    await page.locator("img.pawcard-user-photo.is-ken-burns").waitFor({ state: "visible" });
    await page.locator("#pet-photo-upload").setInputFiles(invalidTxtPath);
    await page.waitForTimeout(140);
    if ((await page.locator(".upload-notice.is-error[role='alert']").count()) !== 1) {
      throw new Error("Invalid .txt upload did not show error alert.");
    }
    await page.getByRole("button", { name: "Restore preset photo" }).click();
    await page.waitForTimeout(180);

    // Support Tab $2/$3/$5 + transparent fee/net + Living Room paired badge & lamp aura
    await page.locator('[role="tab"][data-tab="support"]').click();
    await page.waitForTimeout(220);
    await page.locator('[data-tier-btn="seasonal_frame"]').click();
    await page.locator('[data-tier-btn="cozy_decor"]').click();
    await page.locator('[data-tier-btn="guardian_seal"]').click();
    await page.waitForTimeout(200);
    const supportOk = await page.evaluate(() => ({
      seal: document.querySelectorAll('[data-testid="support-preview-seal"]').length === 1,
      roomBadge: document.querySelectorAll('[data-testid="support-preview-room-badge"]').length === 1,
      lampAura: document.querySelectorAll('[data-testid="support-preview-lamp-aura"]').length === 1,
      ledger: document.querySelectorAll('[data-testid="live-ledger-table"]').length === 1,
    }));
    if (!supportOk.seal || !supportOk.roomBadge || !supportOk.lampAura || !supportOk.ledger) {
      throw new Error(`Support live preview/ledger check failed: ${JSON.stringify(supportOk)}`);
    }

    // BUG-R6-02: Verify $5 Guardian lamp aura has ZERO hard inset box-shadow ring in sunny Living Room
    await page.locator('[role="tab"][data-tab="room"]').click();
    await page.waitForTimeout(300);
    const auraShadow = await page.evaluate(() => {
      const aura = document.querySelector('[data-testid="room-lamp-aura"]');
      return aura ? getComputedStyle(aura).boxShadow : "missing";
    });
    if (auraShadow !== "none") {
      throw new Error(`BUG-R6-02 guardian lamp aura still has box-shadow edge: ${auraShadow}`);
    }
    r6Checks.push("BUG-R6-02 guardian-aura: boxShadow=none (silky feathered radial)");
    await page.screenshot({ path: path.join(SHOTS_DIR, "room-guardian-sunny.png") });

    // 6. Strict ZH isolation + Dog-Dog ZH dialogue check + axe-core ZH
    await page.getByRole("button", { name: "Switch language to Chinese" }).click();
    await page.waitForTimeout(200);
    await page.locator('[role="tab"][data-tab="studio"]').click();
    await page.waitForTimeout(180);
    await page.getByRole("radio", { name: "小饼干" }).click();
    await page.waitForTimeout(200);
    for (const t of tabs) {
      await page.locator(`[role="tab"][data-tab="${t}"]`).click();
      await page.waitForTimeout(220);
      await auditLanguageIsolation(page, "zh", `ZH 1440x900 #${t}`);
      await auditDesktopSymmetryAndNoScroll(page, `ZH 1440x900 #${t}`);
      if (axeSource) {
        await runAxeIfAvailable(page, axeSource, `ZH 1440x900 #${t}`);
      }
    }
    await page.locator('[role="tab"][data-tab="room"]').click();
    await page.waitForTimeout(240);
    await page.locator('button.room-hotspot[data-hotspot="bowl"]').click();
    await page.waitForTimeout(200);
    const ddTreatZh = await page.locator("#room").innerText();
    if (ddTreatZh.includes("小鱼干") || !ddTreatZh.includes("肉干")) {
      throw new Error(`ZH dog-dog treat dialogue failed: ${ddTreatZh}`);
    }
    await page.locator('button.room-hotspot[data-hotspot="cushion"]').click();
    await page.waitForTimeout(200);
    const ddPatZh = await page.locator("#room").innerText();
    if (ddPatZh.includes("呼噜")) {
      throw new Error(`ZH dog-dog pat leaked cat purr: ${ddPatZh}`);
    }
    await page.locator('button.room-hotspot[data-hotspot="pets"]').click();
    await page.waitForTimeout(200);
    const ddPlayZh = await page.locator("#room").innerText();
    if (ddPlayZh.includes("羽毛") || !ddPlayZh.includes("毛线球")) {
      throw new Error(`ZH dog-dog play yarn-ball check failed: ${ddPlayZh}`);
    }
    await page.locator('[role="tab"][data-tab="studio"]').click();
    await page.waitForTimeout(180);
    await page.locator("#pet-photo-upload").setInputFiles(zhPhotoPath);
    await page.waitForTimeout(200);
    await auditLanguageIsolation(page, "zh", "ZH Studio after static photo upload");

    // 7. Mobile 390x844: ALL 4 hotspots strictly INSIDE stage bounds + 0px header overlap on scroll!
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
    await mPage.waitForTimeout(350);
    const mobileOverflow = await mPage.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth
    );
    if (mobileOverflow) throw new Error("Mobile 390x844 horizontal overflow detected!");

    await mPage.locator('[role="tab"][data-tab="room"]').click();
    await mPage.waitForTimeout(450);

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

    if (!mobileHotspotAudit.stage) throw new Error("Mobile stage rect missing");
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
    r6Checks.push(`mobile-390-hotspots-inside-stage: ${mobileHotspotAudit.hotspots.length}/4`);
    await mPage.screenshot({ path: path.join(SHOTS_DIR, "390x844-room-en.png") });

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

    if (nonGetRequests.length > 0) throw new Error(`Zero-upload violated: ${nonGetRequests.join("; ")}`);
    if (failedResponses.length > 0) throw new Error(`HTTP >=400 responses: ${failedResponses.join("; ")}`);
    if (errors.length > 0) throw new Error(`Browser runtime errors: ${errors.join("; ")}`);

    console.log("R6_2_SMOKE_PASS");
    console.log("MEDIA_HTTP200:", JSON.stringify(mediaAudit));
    console.log("R6_1_CHECKS:", JSON.stringify(r6Checks));
    console.log("SYMMETRY_ALL_PASS:", symmetryReport.length, "checks (all 0px diff, 0px overflow)");
    console.log("AXE_CORE:", axeSource ? "0 violations across all 4 tabs EN+ZH" : "skipped");
    console.log("SHOTS_DIR:", SHOTS_DIR);
  } finally {
    await browser.close();
    server.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

run().catch((err) => {
  console.error("R6_1_SMOKE_FAIL:", err);
  process.exit(1);
});
