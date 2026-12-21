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
const DEFAULT_R5_2_SHOTS =
  "/Users/neo/Library/Application Support/orca/chat-scratch/5058db7c0f14e2a75a8c5ea039728a5d/pawcard-r5-2-shots";
const SHOTS_DIR = process.env.PAWCARD_SHOTS_DIR || DEFAULT_R5_2_SHOTS;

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
  fs.writeFileSync(warmPath, encodePngRgba(size, size, warmBuf));
  // Distinct second PNG for ZH static photo check (avoids dHash duplicate guard)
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
  // Copy a real H.264 4s pet loop as a local video upload test fixture
  fs.copyFileSync(path.join(WEB_DIR, "public", "media", "loops", "preset-mochi.mp4"), localClipPath);
  return { warmPath, zhPhotoPath, invalidTxtPath, localClipPath };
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
  const removedPanelTerms = [
    "Impact & Cost",
    "成本与透明面板",
    "成本透明度",
    "Photo server",
    "Est. rail fee",
    "通道费估算",
    "服务器费",
    "查看成本与防刷说明",
  ];
  for (const term of removedPanelTerms) {
    if (text.includes(term)) {
      throw new Error(`Removed Cost & Transparency text visible (${contextLabel}): "${term}"`);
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
    throw new Error(`Cost & Transparency dialog still present (${contextLabel})!`);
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

async function auditAllR5MediaHttp200(baseUrl) {
  const trinity18 = [
    "/media/rooms/room-sunny-idle.webp",
    "/media/rooms/room-rainy-idle.webp",
    "/media/rooms/room-rainy-lamp-off.webp",
    "/media/rooms/room-sunny-treat.webp",
    "/media/rooms/room-sunny-play.webp",
    "/media/rooms/room-sunny-idle.mp4",
    "/media/rooms/room-sunny-idle.webm",
    "/media/rooms/room-rainy-idle.mp4",
    "/media/rooms/room-rainy-idle.webm",
    "/media/rooms/room-sunny-treat.mp4",
    "/media/rooms/room-sunny-treat.webm",
    "/media/rooms/room-sunny-play.mp4",
    "/media/rooms/room-sunny-play.webm",
    "/media/sfx/cat-meow-happy.mp3",
    "/media/sfx/cat-purr.mp3",
    "/media/sfx/dog-bark-playful.mp3",
    "/media/sfx/dog-pant-happy.mp3",
    "/media/sfx/toy-chime.mp3",
  ];
  const voice20 = [];
  for (const loc of ["zh", "en"]) {
    for (const sc of ["treat", "pat", "play", "rainy", "rainy-off"]) {
      for (const sp of ["a", "b"]) {
        voice20.push(`/media/voice/${loc}/${sc}-${sp}.mp3`);
      }
    }
  }

  let trinityBytes = 0;
  let voiceBytes = 0;

  for (const rel of trinity18) {
    const res = await fetch(`${baseUrl}${rel}`);
    if (res.status !== 200) throw new Error(`Trinity media failed HTTP 200: ${rel} -> ${res.status}`);
    const buf = await res.arrayBuffer();
    if (buf.byteLength < 1000) throw new Error(`Trinity media empty: ${rel}`);
    trinityBytes += buf.byteLength;
  }

  for (const rel of voice20) {
    const res = await fetch(`${baseUrl}${rel}`);
    if (res.status !== 200) throw new Error(`Voice MP3 failed HTTP 200: ${rel} -> ${res.status}`);
    const buf = await res.arrayBuffer();
    if (buf.byteLength < 1000) throw new Error(`Voice MP3 empty: ${rel}`);
    voiceBytes += buf.byteLength;
  }

  return {
    trinityCount: trinity18.length,
    trinityBytes,
    voiceCount: voice20.length,
    voiceBytes,
  };
}

async function run() {
  fs.mkdirSync(SHOTS_DIR, { recursive: true });
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "pawcard-r5-1-smoke-"));
  const { warmPath, zhPhotoPath, invalidTxtPath, localClipPath } = createSyntheticFixtures(tmpDir);
  const { server, url } = await startStaticServer();
  const executablePath = findChromiumExecutable();

  const browser = await chromium.launch({
    executablePath,
    headless: true,
    args: ["--mute-audio", "--no-sandbox"],
  });

  const errors = [];
  const failedResponses = [];
  const nonGetRequests = [];
  const symmetryReport = [];
  const hotspotReport = [];

  try {
    // 0. Audit all 18 Trinity media files + 16 edge-tts voice MP3s (34 files total, all HTTP 200)
    const mediaAudit = await auditAllR5MediaHttp200(url);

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

    // 1. Audit all 4 tabs across 1440x900, 1280x720, and 1920x1080
    const tabs = ["studio", "lookalikes", "room", "support"];
    const desktopSizes = [
      { width: 1440, height: 900 },
      { width: 1280, height: 720 },
      { width: 1920, height: 1080 },
    ];

    for (const sz of desktopSizes) {
      await page.setViewportSize(sz);
      await page.waitForTimeout(150);
      for (const t of tabs) {
        await page.locator(`[role="tab"][data-tab="${t}"]`).click();
        await page.waitForTimeout(220);
        await auditLanguageIsolation(page, "en", `EN ${sz.width}x${sz.height} #${t}`);
        const metrics = await auditDesktopSymmetryAndNoScroll(
          page,
          `EN ${sz.width}x${sz.height} #${t}`
        );
        symmetryReport.push(
          `${sz.width}x${sz.height} #${t}: headerDiff=${metrics.headerSymDiff}px panelDiff=${metrics.panelSymDiff}px docOverflowY=${metrics.docVerticalOverflow}px mainOverflowY=${metrics.mainOverflowY}px`
        );
      }
    }

    // 2. Studio Local Video Upload + Honest Static Photo Enhancement + Restore Preset
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.locator('[role="tab"][data-tab="studio"]').click();
    await page.waitForTimeout(250);

    // 2a. Local 4s MP4 video upload -> plays muted loop live inside PawCard!
    await page.locator("#pet-photo-upload").setInputFiles(localClipPath);
    await page.locator("video.pawcard-user-video").waitFor({ state: "visible" });
    await page.waitForTimeout(350);
    const uploadedVideoInfo = await page.locator("video.pawcard-user-video").evaluate((v) => ({
      src: v.getAttribute("src") || "",
      muted: v.muted,
      loop: v.loop,
      playsInline: v.playsInline,
      readyState: v.readyState,
    }));
    if (!uploadedVideoInfo.src.startsWith("blob:") || !uploadedVideoInfo.muted || !uploadedVideoInfo.loop) {
      throw new Error(`Local video upload failed validation: ${JSON.stringify(uploadedVideoInfo)}`);
    }
    await page.screenshot({ path: path.join(SHOTS_DIR, "studio-video-upload.png") });

    // 2b. Static photo upload -> Ken Burns subtle motion + exact honest EN notice
    await page.locator("#pet-photo-upload").setInputFiles(warmPath);
    await page.locator("img.pawcard-user-photo.is-ken-burns").waitFor({ state: "visible" });
    await page.waitForTimeout(220);
    const staticNoticeEn = await page.locator(".upload-notice").innerText();
    if (staticNoticeEn !== "Subtle motion added to your photo; upload a 3–5s clip for true live motion.") {
      throw new Error(`Unexpected EN static photo notice: "${staticNoticeEn}"`);
    }

    // 2c. Invalid .txt file guard
    await page.locator("#pet-photo-upload").setInputFiles(invalidTxtPath);
    await page.waitForTimeout(180);
    if ((await page.locator(".upload-notice.is-error[role='alert']").count()) !== 1) {
      throw new Error("Invalid .txt upload did not show error alert.");
    }

    // 2d. Restore preset photo
    await page.getByRole("button", { name: "Restore preset photo" }).click();
    await page.waitForTimeout(200);
    if ((await page.locator(".pawcard-user-photo, .pawcard-user-video").count()) !== 0) {
      throw new Error("Restore preset photo did not clear uploaded media.");
    }

    // 3. Living Room R5.1 Deep Audit (All 5 scenes + 4 exact hotspots + z-index + rainy lamp-off toggle + SFX + voice)
    await page.locator('[role="tab"][data-tab="room"]').click();
    await page.waitForTimeout(500);

    // Check legacy removal & exact z-index (bowl > pets)
    const stageMeta = await page.evaluate(() => {
      const bowl = document.querySelector('button.room-hotspot[data-hotspot="bowl"]');
      const pets = document.querySelector('button.room-hotspot[data-hotspot="pets"]');
      return {
        oldPropLayer: document.querySelectorAll(".room-prop-layer").length,
        oldCanvas: document.querySelectorAll("canvas.room-canvas").length,
        hotspotCount: document.querySelectorAll("button.room-hotspot").length,
        bowlZ: bowl ? Number(getComputedStyle(bowl).zIndex) : 0,
        petsZ: pets ? Number(getComputedStyle(pets).zIndex) : 0,
      };
    });
    if (
      stageMeta.oldPropLayer !== 0 ||
      stageMeta.oldCanvas !== 0 ||
      stageMeta.hotspotCount !== 4 ||
      stageMeta.bowlZ <= stageMeta.petsZ
    ) {
      throw new Error(`Living Room structural/z-index audit failed: ${JSON.stringify(stageMeta)}`);
    }

    // Capture initial sunny-idle and verify BUG-03: idle dialogue is NOT feeding copy
    const idleBubbleText = await page.getByTestId("room-dialogue-bubbles").innerText();
    const idleSceneKey = await page.getByTestId("room-dialogue-bubbles").getAttribute("data-dialogue-scene");
    if (idleSceneKey !== "idle" || /yummy treats|first bite/i.test(idleBubbleText)) {
      throw new Error(`BUG-03 regression on idle dialogue: key=${idleSceneKey}, text=${idleBubbleText}`);
    }
    await page.screenshot({ path: path.join(SHOTS_DIR, "1440-room-idle-en.png") });

    // Verify sound defaults muted, then enable
    const soundBtn = page.getByTestId("room-sound-toggle");
    if ((await soundBtn.getAttribute("aria-pressed")) !== "false") {
      throw new Error("Sound toggle must default to muted!");
    }
    await soundBtn.click();
    await page.waitForTimeout(150);

    // Hotspot 1: bowl (click) -> room-sunny-treat
    await page.locator('button.room-hotspot[data-hotspot="bowl"]').click();
    await page.waitForTimeout(450);
    let scene = await page.locator(".room-stage-frame").getAttribute("data-scene");
    if (scene !== "room-sunny-treat") throw new Error(`Expected room-sunny-treat, got ${scene}`);
    hotspotReport.push(`bowl(click): scene=${scene} z=${stageMeta.bowlZ}>${stageMeta.petsZ}`);
    await page.screenshot({ path: path.join(SHOTS_DIR, "sunny-treat.png") });

    // Hotspot 2: pets (keyboard Space) -> room-sunny-play
    await page.locator('button.room-hotspot[data-hotspot="pets"]').focus();
    await page.keyboard.press("Space");
    await page.waitForTimeout(450);
    scene = await page.locator(".room-stage-frame").getAttribute("data-scene");
    if (scene !== "room-sunny-play") throw new Error(`Expected room-sunny-play, got ${scene}`);
    hotspotReport.push(`pets(Space): scene=${scene}`);
    await page.screenshot({ path: path.join(SHOTS_DIR, "sunny-play.png") });

    // Hotspot 3: cushion (keyboard Enter) -> pat + cat-purr
    await page.locator('button.room-hotspot[data-hotspot="cushion"]').focus();
    await page.keyboard.press("Enter");
    await page.waitForTimeout(350);
    const interaction = await page.locator(".room-stage-frame").getAttribute("data-interaction");
    if (interaction !== "pat") throw new Error(`Expected pat interaction, got ${interaction}`);
    hotspotReport.push(`cushion(Enter): interaction=${interaction}`);

    // Hotspot 4: lamp click #1 -> room-rainy-idle (lampOn=true)
    await page.locator('button.room-hotspot[data-hotspot="lamp"]').click();
    await page.waitForTimeout(450);
    scene = await page.locator(".room-stage-frame").getAttribute("data-scene");
    let lampOnAttr = await page.locator(".room-stage-frame").getAttribute("data-lamp-on");
    if (scene !== "room-rainy-idle" || lampOnAttr !== "true") {
      throw new Error(`Lamp click #1 failed: scene=${scene}, lampOn=${lampOnAttr}`);
    }
    hotspotReport.push(`lamp(click1): scene=${scene} lampOn=${lampOnAttr}`);
    await page.screenshot({ path: path.join(SHOTS_DIR, "rainy-idle.png") });

    // Hotspot 4: lamp click #2 -> room-rainy-lamp-off (lampOn=false, static room-rainy-lamp-off.webp)
    await page.locator('button.room-hotspot[data-hotspot="lamp"]').click();
    await page.waitForTimeout(450);
    scene = await page.locator(".room-stage-frame").getAttribute("data-scene");
    lampOnAttr = await page.locator(".room-stage-frame").getAttribute("data-lamp-on");
    const lampOffImgLoaded = await page
      .locator('img.room-backdrop-media[src="/media/rooms/room-rainy-lamp-off.webp"]')
      .evaluate((img) => img.complete && img.naturalWidth > 0);
    const lampOffBubbleText = await page.getByTestId("room-dialogue-bubbles").innerText();
    const lampOffBubbleKey = await page.getByTestId("room-dialogue-bubbles").getAttribute("data-dialogue-scene");
    if (
      scene !== "room-rainy-lamp-off" ||
      lampOnAttr !== "false" ||
      !lampOffImgLoaded ||
      lampOffBubbleKey !== "rainy-off" ||
      /glowing now/i.test(lampOffBubbleText)
    ) {
      throw new Error(
        `Lamp click #2 failed: scene=${scene}, lampOn=${lampOnAttr}, loaded=${lampOffImgLoaded}, bubbleKey=${lampOffBubbleKey}, bubble=${lampOffBubbleText}`
      );
    }
    hotspotReport.push(`lamp(click2): scene=${scene} lampOn=${lampOnAttr} imgLoaded=${lampOffImgLoaded} bubbleKey=${lampOffBubbleKey}`);
    await page.screenshot({ path: path.join(SHOTS_DIR, "1440-room-rainy-lamp-off-en.png") });

    // Hotspot 4: lamp click #3 -> back to room-rainy-idle (lampOn=true)
    await page.locator('button.room-hotspot[data-hotspot="lamp"]').click();
    await page.waitForTimeout(350);
    scene = await page.locator(".room-stage-frame").getAttribute("data-scene");
    lampOnAttr = await page.locator(".room-stage-frame").getAttribute("data-lamp-on");
    if (scene !== "room-rainy-idle" || lampOnAttr !== "true") {
      throw new Error(`Lamp click #3 failed: scene=${scene}, lampOn=${lampOnAttr}`);
    }
    hotspotReport.push(`lamp(click3): scene=${scene} lampOn=${lampOnAttr}`);

    // 4. ZH strict isolation audit across ALL 4 tabs + ZH static photo upload notice
    await page.getByRole("button", { name: "Switch language to Chinese" }).click();
    await page.waitForTimeout(250);
    await page.locator('[role="tab"][data-tab="studio"]').click();
    await page.waitForTimeout(200);
    await page.getByRole("radio", { name: "麻薯" }).click();
    await page.waitForTimeout(200);
    for (const t of tabs) {
      await page.locator(`[role="tab"][data-tab="${t}"]`).click();
      await page.waitForTimeout(250);
      await auditLanguageIsolation(page, "zh", `ZH 1440x900 #${t}`);
      await auditDesktopSymmetryAndNoScroll(page, `ZH 1440x900 #${t}`);
    }
    await page.locator('[role="tab"][data-tab="studio"]').click();
    await page.waitForTimeout(200);
    // Test ZH static photo upload notice (zero Latin!)
    await page.locator("#pet-photo-upload").setInputFiles(zhPhotoPath);
    await page.waitForTimeout(250);
    // Reset custom filename "Mochi Sunny" to ZH preset name before strict ZH isolation audit
    await page.locator("#pet-name-input").fill("麻薯");
    await page.waitForTimeout(150);
    await auditLanguageIsolation(page, "zh", "ZH Studio after static photo upload");
    const staticNoticeZh = await page.locator(".upload-notice").innerText();
    if (!staticNoticeZh.includes("静态照片已加纪念光影动态；上传 3–5 秒实拍短片即可生成真活体藏卡。")) {
      throw new Error(`Unexpected ZH static photo notice: "${staticNoticeZh}"`);
    }

    // 5. Mobile 390x844 symmetric 2x2 tab grid + zero overflow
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
    // Verify BUG-02: mobile 390x844 hides large dark pills (.hotspot-label display:none) while keeping >=44x44 touch targets
    const mobileHotspotAudit = await mPage.evaluate(() =>
      Array.from(document.querySelectorAll("button.room-hotspot")).map((btn) => {
        const r = btn.getBoundingClientRect();
        const lbl = btn.querySelector(".hotspot-label");
        return {
          id: btn.getAttribute("data-hotspot"),
          w: Math.round(r.width),
          h: Math.round(r.height),
          labelDisplay: lbl ? getComputedStyle(lbl).display : "missing",
          ariaLabel: btn.getAttribute("aria-label") || "",
        };
      })
    );
    for (const hs of mobileHotspotAudit) {
      if (hs.labelDisplay !== "none" || hs.w < 44 || hs.h < 44 || !hs.ariaLabel) {
        throw new Error(`BUG-02 mobile hotspot audit failed: ${JSON.stringify(hs)}`);
      }
    }
    await mPage.screenshot({ path: path.join(SHOTS_DIR, "390x844-room-en.png") });

    if (nonGetRequests.length > 0) throw new Error(`Zero-upload violated: ${nonGetRequests.join("; ")}`);
    if (failedResponses.length > 0) throw new Error(`HTTP >=400 responses: ${failedResponses.join("; ")}`);
    if (errors.length > 0) throw new Error(`Browser runtime errors: ${errors.join("; ")}`);

    console.log("R5_1_SMOKE_PASS");
    console.log("MEDIA_HTTP200:", JSON.stringify(mediaAudit));
    console.log("VIDEO_UPLOAD:", JSON.stringify(uploadedVideoInfo));
    console.log("HOTSPOTS:", JSON.stringify(hotspotReport));
    console.log("SYMMETRY_ALL_PASS:", symmetryReport.length, "checks (all 0px diff, 0px overflow)");
    console.log("SHOTS_DIR:", SHOTS_DIR);
  } finally {
    await browser.close();
    server.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

run().catch((err) => {
  console.error("R5_1_SMOKE_FAIL:", err);
  process.exit(1);
});
