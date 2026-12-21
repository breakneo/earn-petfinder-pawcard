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
const SHOTS_DIR = process.env.PAWCARD_SHOTS_DIR || path.resolve(WEB_DIR, "..", "docs", "screenshots");

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".webp": "image/webp",
  ".webm": "video/webm",
  ".mp4": "video/mp4",
  ".json": "application/json",
};

// Pure-Node minimal PNG encoder (RGBA 8-bit) so smoke tests have zero extra dependencies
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

  // Fixture 1: Warm ginger-white cat-like portrait on sunlit cream backdrop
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
      const inLeftEar = y >= 24 && y <= 92 && x >= 44 && x <= 104 && x + y > 118 && y - x < 42;
      const inRightEar = y >= 24 && y <= 92 && x >= 136 && x <= 196 && (240 - x) + y > 118 && y - (240 - x) < 42;

      if (headDist < 84 || inLeftEar || inRightEar) {
        const stripe = Math.sin(y * 0.22 + x * 0.05) > 0.55 ? -26 : 0;
        r = 224 + stripe;
        g = 122 + Math.round(stripe * 0.7);
        b = 46 + Math.round(stripe * 0.4);
      }
      if (Math.hypot(dx, (y - 152) / 0.78) < 24) {
        r = 248;
        g = 224;
        b = 188;
      }
      if (Math.hypot(x - 95, y - 118) < 8 || Math.hypot(x - 145, y - 118) < 8) {
        r = 28;
        g = 42;
        b = 34;
      }
      if (Math.hypot(x - 120, y - 138) < 6) {
        r = 148;
        g = 76;
        b = 46;
      }

      warmBuf[idx] = Math.max(0, Math.min(255, r));
      warmBuf[idx + 1] = Math.max(0, Math.min(255, g));
      warmBuf[idx + 2] = Math.max(0, Math.min(255, b));
      warmBuf[idx + 3] = 255;
    }
  }

  // Fixture 2: Low-key dark charcoal pet silhouette
  const darkBuf = Buffer.alloc(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      let r = 34 + Math.round(((size - x) / size) * 26);
      let g = 40 + Math.round(((size - x) / size) * 24);
      let b = 50 + Math.round((y / size) * 20);

      const headDist = Math.hypot(x - 108, (y - 124) / 0.92);
      if (headDist < 74) {
        r = 26;
        g = 30;
        b = 38;
      }
      if (Math.hypot(x - 86, y - 116) < 7 || Math.hypot(x - 130, y - 116) < 7) {
        r = 228;
        g = 182;
        b = 84;
      }

      darkBuf[idx] = Math.max(0, Math.min(255, r));
      darkBuf[idx + 1] = Math.max(0, Math.min(255, g));
      darkBuf[idx + 2] = Math.max(0, Math.min(255, b));
      darkBuf[idx + 3] = 255;
    }
  }

  // Fixture 3: Transparent-background white-fur pup cutout
  const transparentWhiteBuf = Buffer.alloc(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const dx = x - 120;
      const dy = y - 122;
      const inHead = Math.hypot(dx, dy / 0.92) < 62;
      const inLeftEar = Math.hypot((x - 62) / 0.65, (y - 128) / 1.35) < 26;
      const inRightEar = Math.hypot((x - 178) / 0.65, (y - 128) / 1.35) < 26;
      if (inHead || inLeftEar || inRightEar) {
        let r = 247;
        let g = 244;
        let b = 238;
        if (inLeftEar || inRightEar) {
          r = 236;
          g = 228;
          b = 216;
        }
        if (Math.hypot(x - 100, y - 116) < 6 || Math.hypot(x - 140, y - 116) < 6) {
          r = 32;
          g = 40;
          b = 36;
        }
        if (Math.hypot(x - 120, y - 132) < 5) {
          r = 68;
          g = 56;
          b = 50;
        }
        transparentWhiteBuf[idx] = r;
        transparentWhiteBuf[idx + 1] = g;
        transparentWhiteBuf[idx + 2] = b;
        transparentWhiteBuf[idx + 3] = 255;
      } else {
        transparentWhiteBuf[idx] = 0;
        transparentWhiteBuf[idx + 1] = 0;
        transparentWhiteBuf[idx + 2] = 0;
        transparentWhiteBuf[idx + 3] = 0;
      }
    }
  }

  const warmPath = path.join(tmpDir, "Marmalade-Warm.png");
  const darkPath = path.join(tmpDir, "Midnight-Soot.png");
  const transparentWhitePath = path.join(tmpDir, "Snowball-Cutout.png");
  const invalidTxtPath = path.join(tmpDir, "not_an_image.txt");
  fs.writeFileSync(warmPath, encodePngRgba(size, size, warmBuf));
  fs.writeFileSync(darkPath, encodePngRgba(size, size, darkBuf));
  fs.writeFileSync(transparentWhitePath, encodePngRgba(size, size, transparentWhiteBuf));
  fs.writeFileSync(invalidTxtPath, "This is plain text, not a pet image.\n", "utf-8");
  return { warmPath, darkPath, transparentWhitePath, invalidTxtPath };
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
        path.join(cacheRoot, d, "chrome-mac-arm64", "Google Chrome for Testing.app", "Contents", "MacOS", "Google Chrome for Testing"),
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
      res.writeHead(200, { "Content-Type": MIME[ext] || "application/octet-stream" });
      fs.createReadStream(filePath).pipe(res);
    });
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      resolve({ server, url: `http://127.0.0.1:${addr.port}` });
    });
  });
}

function assertNoForbiddenTerms(text, contextLabel) {
  const pattern = /\b(AI|ONNX|LightGBM|machine learning|neural|inference|QWK|Brier|GroupKFold|real_kaggle_starter|MAU)\b/gi;
  const forbiddenMatches = text.match(pattern);
  if (forbiddenMatches && forbiddenMatches.length > 0) {
    throw new Error(`Forbidden To-C technical/judge term leaked (${contextLabel}): ${forbiddenMatches.join(", ")}`);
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
      throw new Error(`Removed Cost & Transparency panel text still visible (${contextLabel}): "${term}"`);
    }
  }
}

async function auditLanguageIsolation(page, mode, contextLabel) {
  const snapshot = await page.evaluate(() => {
    const placeholders = Array.from(document.querySelectorAll("input[placeholder], textarea[placeholder]"))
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
    throw new Error(`Cost & Transparency dialog still present in DOM (${contextLabel})!`);
  }

  const combinedVisible = `${snapshot.title}\n${snapshot.bodyText}\n${snapshot.placeholders}`;
  const combinedAccessible = `${snapshot.ariaLabels} ${snapshot.imgAlts}`;
  assertNoForbiddenTerms(combinedVisible, contextLabel);

  if (mode === "en") {
    const cjkMatches = combinedVisible.match(/[\u4e00-\u9fff]/g) || [];
    const ariaCjk = combinedAccessible.match(/[\u4e00-\u9fff]/g) || [];
    if (cjkMatches.length > 0 || ariaCjk.length > 0) {
      throw new Error(
        `EN bilingual isolation failed (${contextLabel}): found ${cjkMatches.length} visible CJK chars (${cjkMatches.slice(0, 10).join("")}) and ${ariaCjk.length} aria/alt CJK chars.`
      );
    }
    return { cjkCount: 0, latinWordCount: null };
  }

  // ZH mode: zero stray Latin words (/[A-Za-z]{2,}/) across title, bodyText, placeholders, ariaLabels, and img alt
  const visibleLatin = combinedVisible.match(/[A-Za-z]{2,}/g) || [];
  const ariaLatin = combinedAccessible.match(/[A-Za-z]{2,}/g) || [];
  if (visibleLatin.length > 0 || ariaLatin.length > 0) {
    throw new Error(
      `ZH bilingual isolation failed (${contextLabel}): found ${visibleLatin.length} visible Latin words [${[...new Set(visibleLatin)].join(", ")}] and ${ariaLatin.length} aria/alt Latin words [${[...new Set(ariaLatin)].join(", ")}].`
    );
  }
  return { cjkCount: null, latinWordCount: 0 };
}

async function auditPhotorealisticMedia(page, label, { expectReducedMotion = false } = {}) {
  // Ensure below-the-fold lazy media has scrolled into view before asserting load state
  const report = await page.evaluate(async () => {
    const imgs = Array.from(document.querySelectorAll("img"));
    const videos = Array.from(document.querySelectorAll("video"));
    const imgResults = imgs.map((img) => ({
      src: img.getAttribute("src") || "",
      complete: img.complete,
      naturalWidth: img.naturalWidth,
      naturalHeight: img.naturalHeight,
    }));
    const videoResults = videos.map((v) => ({
      poster: v.getAttribute("poster") || "",
      sources: Array.from(v.querySelectorAll("source")).map((s) => s.getAttribute("src") || ""),
      muted: v.muted,
      loop: v.loop,
      playsInline: v.playsInline,
      readyState: v.readyState,
      errorCode: v.error ? v.error.code : null,
      videoWidth: v.videoWidth,
      videoHeight: v.videoHeight,
    }));
    return { imgResults, videoResults };
  });

  const brokenImgs = report.imgResults.filter((i) => !i.complete || i.naturalWidth <= 0);
  if (brokenImgs.length > 0) {
    throw new Error(
      `Broken <img> detected (${label}): ${brokenImgs.map((b) => `${b.src} (complete=${b.complete}, w=${b.naturalWidth})`).join(", ")}`
    );
  }

  if (expectReducedMotion) {
    if (report.videoResults.length !== 0) {
      throw new Error(`Expected 0 <video> elements under prefers-reduced-motion (${label}), got ${report.videoResults.length}`);
    }
    if (report.imgResults.length < 5) {
      throw new Error(`Expected photorealistic static <img> fallbacks under prefers-reduced-motion (${label}), got ${report.imgResults.length}`);
    }
    return report;
  }

  if (report.videoResults.length < 2) {
    throw new Error(`Expected at least 2 looping <video> elements (${label}), got ${report.videoResults.length}`);
  }
  for (const v of report.videoResults) {
    if (v.errorCode !== null) {
      throw new Error(`Video playback error (${label}): poster=${v.poster} errorCode=${v.errorCode}`);
    }
    if (!v.muted || !v.loop || !v.playsInline) {
      throw new Error(`Video missing muted/loop/playsInline (${label}): poster=${v.poster}`);
    }
    if (v.readyState < 1) {
      throw new Error(`Video did not load metadata/frame (${label}): poster=${v.poster} readyState=${v.readyState}`);
    }
  }
  return report;
}

async function auditLayoutMetrics(page, label, expectFullWidthDesktop) {
  const m = await page.evaluate(() => {
    const vw = window.innerWidth;
    const cw = document.documentElement.clientWidth;
    const vh = window.innerHeight;
    const sw = document.documentElement.scrollWidth;
    const main = document.querySelector("main.main-content");
    const workbench = document.querySelector(".workbench-grid");
    const card = document.querySelector(".pawcard-sheet");
    const room = document.querySelector(".room-canvas");
    return {
      vw,
      cw,
      vh,
      sw,
      overflow: sw > cw,
      mainWidth: main ? Math.round(main.getBoundingClientRect().width) : 0,
      workbenchWidth: workbench ? Math.round(workbench.getBoundingClientRect().width) : 0,
      cardRect: card ? card.getBoundingClientRect().toJSON() : null,
      roomRect: room ? room.getBoundingClientRect().toJSON() : null,
    };
  });

  if (m.overflow) {
    throw new Error(`Horizontal overflow detected at ${label}: scrollWidth=${m.sw} > clientWidth=${m.cw}`);
  }
  if (expectFullWidthDesktop) {
    // Edge-to-edge fluid width: main fills 100% layout width and workbench spans >= cw - 72px (modest <= 32px padding each side)
    if (m.mainWidth < m.cw - 2) {
      throw new Error(`Narrow side gutters detected at ${label}: mainWidth=${m.mainWidth} vs clientWidth=${m.cw}`);
    }
    if (m.workbenchWidth < m.cw - 72) {
      throw new Error(`Workbench container capped too narrowly at ${label}: workbenchWidth=${m.workbenchWidth} vs clientWidth=${m.cw}`);
    }
    // At >=1280px, PawCard and Cozy Living Room must sit side-by-side in the single-screen workbench
    if (m.vw >= 1280 && m.cardRect && m.roomRect) {
      if (m.roomRect.left < m.cardRect.right - 5) {
        throw new Error(
          `Expected single-screen side-by-side desktop layout at ${label}, but room.left (${Math.round(m.roomRect.left)}) < card.right (${Math.round(m.cardRect.right)}).`
        );
      }
      if (m.vh >= 900 && (m.cardRect.top >= m.vh || m.roomRect.top >= m.vh || m.roomRect.bottom > m.vh + 40)) {
        throw new Error(
          `Expected PawCard and Cozy Room visible simultaneously at ${label}, got card.bottom=${Math.round(m.cardRect.bottom)}, room.bottom=${Math.round(m.roomRect.bottom)} vs vh=${m.vh}.`
        );
      }
    }
  }
  return m;
}

async function run() {
  fs.mkdirSync(SHOTS_DIR, { recursive: true });
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "pawcard-smoke-"));
  const { warmPath, darkPath, transparentWhitePath, invalidTxtPath } = createSyntheticFixtures(tmpDir);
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
  const viewportSummary = [];
  const mediaSummary = [];

  try {
    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      locale: "en-US",
      acceptDownloads: true,
    });
    // Mandatory TTS silence patch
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
      if (req.method() !== "GET") {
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
    await page.waitForTimeout(600);

    // Scroll once to Lookalike so lazy media initializes, then return to top
    await page.locator("#lookalike").scrollIntoViewIfNeeded();
    await page.waitForTimeout(450);
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(300);

    const sunnyMedia = await auditPhotorealisticMedia(page, "Desktop EN Sunny 1440x900");
    mediaSummary.push(`Sunny EN: imgs=${sunnyMedia.imgResults.length} videos=${sunnyMedia.videoResults.length}`);

    // 1. Desktop EN audits across 1440x900 & 1280x720
    await auditLanguageIsolation(page, "en", "EN 1440x900");
    const en1440 = await auditLayoutMetrics(page, "EN 1440x900", true);
    viewportSummary.push(`EN 1440x900: main=${en1440.mainWidth}px workbench=${en1440.workbenchWidth}px overflow=${en1440.overflow}`);
    await page.screenshot({ path: path.join(SHOTS_DIR, "desktop-studio.png") });

    await page.setViewportSize({ width: 1280, height: 720 });
    await page.waitForTimeout(200);
    await auditLanguageIsolation(page, "en", "EN 1280x720");
    const en1280 = await auditLayoutMetrics(page, "EN 1280x720", true);
    viewportSummary.push(`EN 1280x720: main=${en1280.mainWidth}px workbench=${en1280.workbenchWidth}px overflow=${en1280.overflow}`);

    // 2. Desktop ZH audits across 1440x900, 1280x720, and 1920x1080
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.getByRole("button", { name: "Switch language to Chinese" }).click();
    await page.waitForTimeout(300);

    await auditLanguageIsolation(page, "zh", "ZH 1440x900");
    const zh1440 = await auditLayoutMetrics(page, "ZH 1440x900", true);
    viewportSummary.push(`ZH 1440x900: main=${zh1440.mainWidth}px workbench=${zh1440.workbenchWidth}px overflow=${zh1440.overflow}`);
    await page.screenshot({ path: path.join(SHOTS_DIR, "desktop-zh.png") });

    // Also test ZH PNG export directly
    const [zhCardDl] = await Promise.all([
      page.waitForEvent("download"),
      page.getByRole("button", { name: "保存高清纪念卡" }).click(),
    ]);
    const zhCardPath = path.join(tmpDir, "export-card-zh.png");
    await zhCardDl.saveAs(zhCardPath);
    if (fs.statSync(zhCardPath).size < 10_000) {
      throw new Error("Exported ZH keepsake PNG was unexpectedly small.");
    }

    await page.setViewportSize({ width: 1280, height: 720 });
    await page.waitForTimeout(200);
    await auditLanguageIsolation(page, "zh", "ZH 1280x720");
    const zh1280 = await auditLayoutMetrics(page, "ZH 1280x720", true);
    viewportSummary.push(`ZH 1280x720: main=${zh1280.mainWidth}px workbench=${zh1280.workbenchWidth}px overflow=${zh1280.overflow}`);

    await page.setViewportSize({ width: 1920, height: 1080 });
    await page.waitForTimeout(200);
    await auditLanguageIsolation(page, "zh", "ZH 1920x1080");
    const zh1920 = await auditLayoutMetrics(page, "ZH 1920x1080", true);
    viewportSummary.push(`ZH 1920x1080: main=${zh1920.mainWidth}px workbench=${zh1920.workbenchWidth}px overflow=${zh1920.overflow}`);

    // Switch back to EN at 1440x900 for full core functional regression
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.getByRole("button", { name: "切换为英文版" }).click();
    await page.waitForTimeout(250);
    await auditLanguageIsolation(page, "en", "EN after toggle back");

    // 3. Real local file upload E2E + framing toggle + dHash duplicate guard + dark-photo + transparent PNG + invalid .txt
    const fileInput = page.locator("#pet-photo-upload");

    // 3a. Upload warm ginger-white PNG #1
    await fileInput.setInputFiles(warmPath);
    await page.locator(".pawcard-user-photo").waitFor({ state: "visible" });
    await page.waitForTimeout(250);

    const warmPhotoLoaded = await page.locator(".pawcard-user-photo").evaluate((img) => img.naturalWidth > 0);
    if (!warmPhotoLoaded) {
      throw new Error("Uploaded warm PNG did not render inside PawCard preview.");
    }
    const warmPrimaryColor = await page.locator(".swatch-dot").first().evaluate((el) => getComputedStyle(el).backgroundColor);
    const warmNotice = await page.locator(".upload-notice").innerText();
    if (!/0 bytes uploaded/i.test(warmNotice)) {
      throw new Error(`Expected local zero-upload notice after warm PNG upload, got: ${warmNotice}`);
    }

    // Toggle to circular portrait frame and verify ZERO cartoon medallion SVG on uploaded photo
    await page.getByRole("radio", { name: "Circle portrait" }).click();
    await page.waitForTimeout(200);
    if ((await page.locator(".pawcard-photo-frame.is-circle").count()) !== 1) {
      throw new Error("Circle portrait frame toggle did not activate .is-circle class.");
    }
    if ((await page.locator(".pawcard-avatar-medallion, .pet-avatar-svg").count()) !== 0) {
      throw new Error("Cartoon SVG avatar or medallion still present after local photo upload!");
    }
    await page.screenshot({ path: path.join(SHOTS_DIR, "desktop-uploaded-photo.png") });

    // Capture exported PNG keepsake card with uploaded circular photo
    const [circleCardDl] = await Promise.all([
      page.waitForEvent("download"),
      page.getByRole("button", { name: "Save PNG keepsake card" }).click(),
    ]);
    const circleCardPath = path.join(SHOTS_DIR, "export-card-circle-photo.png");
    await circleCardDl.saveAs(circleCardPath);
    if (fs.statSync(circleCardPath).size < 10_000) {
      throw new Error("Exported circular-photo keepsake PNG was unexpectedly small.");
    }
    await page.waitForTimeout(200);

    // 3b. Re-upload EXACT SAME warm PNG -> must trigger local dHash duplicate guard!
    await fileInput.setInputFiles(warmPath);
    await page.waitForTimeout(250);
    const dupNotice = await page.locator(".upload-notice").innerText();
    if (!/duplicate guard/i.test(dupNotice) || !/distance\s+0\s*<=\s*6/i.test(dupNotice)) {
      throw new Error(`Duplicate dHash guard did not trigger on repeat upload! Got: ${dupNotice}`);
    }

    // 3c. Upload dark contrast PNG #2 -> dominant swatch & photo tips must update!
    await fileInput.setInputFiles(darkPath);
    await page.waitForTimeout(250);
    const darkPrimaryColor = await page.locator(".swatch-dot").first().evaluate((el) => getComputedStyle(el).backgroundColor);
    const darkTipsText = await page.locator(".tips-list").innerText();
    if (darkPrimaryColor === warmPrimaryColor) {
      throw new Error(`Expected dominant coat swatch to update between warm and dark photos (both were ${darkPrimaryColor}).`);
    }
    if (!/bright window|light blanket/i.test(darkTipsText)) {
      throw new Error(`Expected low-light photo tip after dark PNG upload, got: ${darkTipsText}`);
    }

    // 3d. Upload transparent-background white-fur PNG -> dominant swatch must stay bright & NO false low-light tip!
    await fileInput.setInputFiles(transparentWhitePath);
    await page.waitForTimeout(250);
    const transpPrimaryColor = await page.locator(".swatch-dot").first().evaluate((el) => getComputedStyle(el).backgroundColor);
    const rgbMatch = transpPrimaryColor.match(/rgb\(\s*(\d+),\s*(\d+),\s*(\d+)\s*\)/i);
    if (!rgbMatch) {
      throw new Error(`Could not parse swatch RGB after transparent white PNG upload: ${transpPrimaryColor}`);
    }
    const [tr, tg, tb] = rgbMatch.slice(1).map(Number);
    if (tr < 205 || tg < 200 || tb < 190) {
      throw new Error(`Transparent white-fur PNG was misread as dark/gray (${transpPrimaryColor})!`);
    }
    const transpTipsText = await page.locator(".tips-list").innerText();
    if (/bright window|light blanket|光线偏暗/i.test(transpTipsText)) {
      throw new Error(`Transparent white-fur PNG falsely triggered low-light tip: ${transpTipsText}`);
    }

    // 3e. Upload invalid .txt file -> clears old notice and shows error alert
    await fileInput.setInputFiles(invalidTxtPath);
    await page.waitForTimeout(250);
    const invalidNoticeEl = page.locator(".upload-notice.is-error[role='alert']");
    if ((await invalidNoticeEl.count()) !== 1) {
      throw new Error("Uploading .txt non-image did not display an error alert.");
    }
    const invalidNoticeText = await invalidNoticeEl.innerText();
    if (/0 bytes uploaded/i.test(invalidNoticeText)) {
      throw new Error(`Old success notice remained after invalid .txt upload: ${invalidNoticeText}`);
    }

    // 3f. Restore preset photo (must restore real photographic preset, zero cartoon SVG)
    await page.getByRole("button", { name: "Restore preset photo" }).click();
    await page.waitForTimeout(200);
    if ((await page.locator(".pawcard-user-photo").count()) !== 0) {
      throw new Error("Restore preset photo did not clear uploaded photo preview.");
    }
    if ((await page.locator(".pet-avatar-svg").count()) !== 0) {
      throw new Error("Restore preset photo fell back to cartoon SVG instead of photorealistic preset!");
    }

    // 4. Switch preset to Soot, unlock ALL $2/$3/$5 tiers, verify care record + card & room PNG exports
    await page.getByRole("radio", { name: "Soot" }).click();
    await page.waitForTimeout(200);

    await page.locator("#support").scrollIntoViewIfNeeded();
    await page.getByRole("button", { name: /Try \$2 upgrade/i }).click();
    await page.getByRole("button", { name: /Try \$3 upgrade/i }).click();
    await page.getByRole("button", { name: /Try \$5 upgrade/i }).click();
    await page.waitForTimeout(300);

    const ledgerRows = await page.locator(".ledger-table tbody tr").count();
    if (ledgerRows !== 3) {
      throw new Error(`Expected 3 keepsake care record rows after unlocking $2/$3/$5, got ${ledgerRows}`);
    }

    // Audit ZH mode WITH unlocked tiers + populated care record table (ensures 24h time & ZH currency have 0 Latin words!)
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.getByRole("button", { name: "Switch language to Chinese" }).click();
    await page.waitForTimeout(250);
    await auditLanguageIsolation(page, "zh", "ZH with unlocked tiers & care record");
    await page.getByRole("button", { name: "切换为英文版" }).click();
    await page.waitForTimeout(200);

    // Set Goofy slider to 0% & capture all-perks workbench + exported keepsake card PNG
    await page.locator("#slider-goofy").fill("0");
    await page.waitForTimeout(200);
    await page.screenshot({ path: path.join(SHOTS_DIR, "desktop-studio-all-perks.png") });
    const [allPerksCardDl] = await Promise.all([
      page.waitForEvent("download"),
      page.getByRole("button", { name: "Save PNG keepsake card" }).click(),
    ]);
    const allPerksCardPath = path.join(SHOTS_DIR, "export-card-all-perks.png");
    await allPerksCardDl.saveAs(allPerksCardPath);
    if (fs.statSync(allPerksCardPath).size < 10_000) {
      throw new Error("Exported all-perks keepsake PNG was unexpectedly small.");
    }

    // Interact with Cozy Living Room + export room postcard PNG
    await page.getByRole("button", { name: "Offer treat" }).click();
    await page.getByRole("button", { name: "Toss feather toy" }).click();
    await page.getByRole("button", { name: "Rainy evening lamp" }).click();
    await page.waitForTimeout(650);
    const rainyMedia = await auditPhotorealisticMedia(page, "Desktop EN Rainy + All Perks");
    mediaSummary.push(`Rainy+Perks EN: imgs=${rainyMedia.imgResults.length} videos=${rainyMedia.videoResults.length}`);
    await page.screenshot({ path: path.join(SHOTS_DIR, "desktop-cozy-room.png") });

    // Capture Lookalike section screenshot with photorealistic shelter companion loop
    await page.locator("#lookalike").scrollIntoViewIfNeeded();
    await page.waitForTimeout(350);
    await page.screenshot({ path: path.join(SHOTS_DIR, "desktop-lookalike.png") });
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(200);

    // Capture ZH Rainy + All Perks screenshot for Oracle review
    await page.getByRole("button", { name: "Switch language to Chinese" }).click();
    await page.waitForTimeout(300);
    await auditLanguageIsolation(page, "zh", "ZH Rainy + All Perks");
    await page.screenshot({ path: path.join(SHOTS_DIR, "desktop-zh-rainy-perks.png") });
    await page.getByRole("button", { name: "切换为英文版" }).click();
    await page.waitForTimeout(250);

    const [roomPostcardDl] = await Promise.all([
      page.waitForEvent("download"),
      page.getByRole("button", { name: "Snap room postcard" }).click(),
    ]);
    const roomPostcardPath = path.join(SHOTS_DIR, "export-room-postcard.png");
    await roomPostcardDl.saveAs(roomPostcardPath);
    if (fs.statSync(roomPostcardPath).size < 10_000) {
      throw new Error("Exported room postcard PNG was unexpectedly small.");
    }

    await page.locator("#support").scrollIntoViewIfNeeded();
    await page.waitForTimeout(200);
    await page.screenshot({ path: path.join(SHOTS_DIR, "desktop-sandbox.png") });

    // 5. Mobile 390x844 graceful fallback check (EN & ZH)
    const mobileContext = await browser.newContext({
      viewport: { width: 390, height: 844 },
      locale: "en-US",
    });
    await mobileContext.addInitScript(() => {
      if ("speechSynthesis" in window && window.speechSynthesis) {
        window.speechSynthesis.speak = (u) => {
          if (u && typeof u.onend === "function") setTimeout(() => u.onend(new Event("end")), 0);
        };
      }
    });
    const mPage = await mobileContext.newPage();
    mPage.on("request", (req) => {
      if (req.method() !== "GET") {
        nonGetRequests.push(`mobile ${req.method()} ${req.url()}`);
      }
    });
    mPage.on("response", (res) => {
      if (res.status() >= 400) {
        failedResponses.push(`mobile ${res.status()} ${res.url()}`);
      }
    });
    mPage.on("console", (msg) => {
      if (msg.type() === "error") errors.push(`mobile console.error: ${msg.text()}`);
    });
    mPage.on("pageerror", (err) => {
      errors.push(`mobile pageerror: ${err.message}`);
    });

    await mPage.goto(url, { waitUntil: "networkidle" });
    await mPage.waitForTimeout(500);
    await auditLanguageIsolation(mPage, "en", "Mobile EN 390x844");
    const mEn = await auditLayoutMetrics(mPage, "Mobile EN 390x844", false);
    viewportSummary.push(`Mobile EN 390x844: main=${mEn.mainWidth}px overflow=${mEn.overflow}`);
    await mPage.screenshot({ path: path.join(SHOTS_DIR, "mobile-studio.png") });

    await mPage.locator("#room").scrollIntoViewIfNeeded();
    await mPage.getByRole("button", { name: "Toss feather toy" }).click();
    await mPage.waitForTimeout(400);
    await mPage.screenshot({ path: path.join(SHOTS_DIR, "mobile-cozy-room.png") });

    await mPage.evaluate(() => window.scrollTo(0, 0));
    await mPage.getByRole("button", { name: "Switch language to Chinese" }).click();
    await mPage.waitForTimeout(300);
    await auditLanguageIsolation(mPage, "zh", "Mobile ZH 390x844");
    const mZh = await auditLayoutMetrics(mPage, "Mobile ZH 390x844", false);
    viewportSummary.push(`Mobile ZH 390x844: main=${mZh.mainWidth}px overflow=${mZh.overflow}`);
    await mPage.screenshot({ path: path.join(SHOTS_DIR, "mobile-zh.png") });

    // 6. Reduced-Motion Static Fallback Audit (prefers-reduced-motion: reduce)
    const reducedContext = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      locale: "en-US",
      reducedMotion: "reduce",
    });
    await reducedContext.addInitScript(() => {
      if ("speechSynthesis" in window && window.speechSynthesis) {
        window.speechSynthesis.speak = (u) => {
          if (u && typeof u.onend === "function") setTimeout(() => u.onend(new Event("end")), 0);
        };
      }
    });
    const rPage = await reducedContext.newPage();
    rPage.on("response", (res) => {
      if (res.status() >= 400) {
        failedResponses.push(`reduced ${res.status()} ${res.url()}`);
      }
    });
    rPage.on("console", (msg) => {
      if (msg.type() === "error") errors.push(`reduced console.error: ${msg.text()}`);
    });
    rPage.on("pageerror", (err) => {
      errors.push(`reduced pageerror: ${err.message}`);
    });
    await rPage.goto(url, { waitUntil: "networkidle" });
    await rPage.locator("#lookalike").scrollIntoViewIfNeeded();
    await rPage.waitForTimeout(300);
    await rPage.evaluate(() => window.scrollTo(0, 0));
    await rPage.waitForTimeout(300);
    const reducedMedia = await auditPhotorealisticMedia(rPage, "Reduced-Motion EN 1440x900", {
      expectReducedMotion: true,
    });
    mediaSummary.push(`Reduced-Motion: imgs=${reducedMedia.imgResults.length} videos=${reducedMedia.videoResults.length}`);
    await rPage.screenshot({ path: path.join(SHOTS_DIR, "desktop-reduced-motion.png") });
    await reducedContext.close();

    // 7. Auto-detect zh-CN default language on first paint
    const zhAutoContext = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      locale: "zh-CN",
    });
    await zhAutoContext.addInitScript(() => {
      if ("speechSynthesis" in window && window.speechSynthesis) {
        window.speechSynthesis.speak = (u) => {
          if (u && typeof u.onend === "function") setTimeout(() => u.onend(new Event("end")), 0);
        };
      }
    });
    const zhAutoPage = await zhAutoContext.newPage();
    await zhAutoPage.goto(url, { waitUntil: "networkidle" });
    await zhAutoPage.waitForTimeout(300);
    const autoLang = await zhAutoPage.evaluate(() => document.documentElement.lang);
    if (autoLang !== "zh-CN") {
      throw new Error(`Expected navigator.language=zh-CN to initialize in zh-CN, got lang=${autoLang}`);
    }
    await auditLanguageIsolation(zhAutoPage, "zh", "Auto-detected ZH 1440x900");
    await zhAutoContext.close();

    if (failedResponses.length > 0) {
      throw new Error(`HTTP >=400 / 404 responses detected:\n${failedResponses.join("\n")}`);
    }
    if (nonGetRequests.length > 0) {
      throw new Error(`Zero-upload privacy violation — detected non-GET network requests:\n${nonGetRequests.join("\n")}`);
    }
    if (errors.length > 0) {
      throw new Error(`Browser console/page errors:\n${errors.join("\n")}`);
    }

    console.log("[PawCard Smoke] PASS");
    console.log("  Bilingual Isolation: EN CJK=0 | ZH LatinWords=0 (checked DOM, title, placeholders, aria-labels, img alt, unlocked care record)");
    console.log("  Cost & Transparency Panel: ABSENT from consumer UI (0 dialogs, 0 judge/margin/ML terms)");
    console.log("  Photorealistic Media Audit: 0 HTTP 4xx/5xx, all <img> complete & naturalWidth>0, all <video> muted/loop/playsInline & error-free:");
    for (const line of mediaSummary) {
      console.log(`    - ${line}`);
    }
    console.log("  Viewports:");
    for (const line of viewportSummary) {
      console.log(`    - ${line}`);
    }
    console.log("  Core Regressions: 0 console/page errors, 0 non-GET requests, warm/dark/transparent/invalid uploads + dHash dedup + $2/$3/$5 unlocks + EN/ZH PNG & postcard exports PASS");
  } finally {
    await browser.close();
    server.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

run().catch((err) => {
  console.error("[PawCard Smoke] FAIL:", err);
  process.exit(1);
});
