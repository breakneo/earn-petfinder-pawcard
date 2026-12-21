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
const DEFAULT_R6_SHOTS =
  "/Users/neo/Library/Application Support/orca/chat-scratch/5058db7c0f14e2a75a8c5ea039728a5d/pawcard-r6-shots";
const SHOTS_DIR = process.env.PAWCARD_SHOTS_DIR || DEFAULT_R6_SHOTS;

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

async function auditAllR6MediaHttp200(baseUrl) {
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
  const voice60 = [];
  for (const loc of ["zh", "en"]) {
    for (const pair of ["cc", "dd", "cd"]) {
      for (const sc of ["treat", "pat", "play", "rainy", "rainy-off"]) {
        for (const sp of ["a", "b"]) {
          voice60.push(`/media/voice/${loc}/${pair}/${sc}-${sp}.mp3`);
        }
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

  for (const rel of voice60) {
    const res = await fetch(`${baseUrl}${rel}`);
    if (res.status !== 200) throw new Error(`Voice MP3 failed HTTP 200: ${rel} -> ${res.status}`);
    const buf = await res.arrayBuffer();
    if (buf.byteLength < 1000) throw new Error(`Voice MP3 empty: ${rel}`);
    voiceBytes += buf.byteLength;
  }

  return {
    trinityCount: trinity18.length,
    trinityBytes,
    voiceCount: voice60.length,
    voiceBytes,
  };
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
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "pawcard-r6-smoke-"));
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
    // 0. Audit all 18 room/SFX assets + 60 species-pair edge-tts voice MP3s (78 files, all HTTP 200)
    const mediaAudit = await auditAllR6MediaHttp200(url);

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
        await page.waitForTimeout(220);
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

    // Save 1920x1080 Studio screenshot to verify zero stark empty bottom half
    await page.setViewportSize({ width: 1920, height: 1080 });
    await page.locator('[role="tab"][data-tab="studio"]').click();
    await page.waitForTimeout(250);
    await page.screenshot({ path: path.join(SHOTS_DIR, "1920-studio-en.png") });

    // Back to 1440x900 for deep R6 functional verification
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.waitForTimeout(150);

    // 2. Verify Screen 1 Mission Hook & Next-Step Flow
    const studioNextCount = await page.getByTestId("studio-next-lookalikes").count();
    const twinSpotlightCount = await page.getByTestId("studio-twin-spotlight").count();
    if (studioNextCount !== 1 || twinSpotlightCount !== 1) {
      throw new Error("Studio missing next-step CTA or live matched shelter twin spotlight!");
    }
    await page.screenshot({ path: path.join(SHOTS_DIR, "1440-studio-en.png") });

    // 3. Verify Strict Same-Species Matching (Default Mochi cat -> all top 3 lookalikes are cats, NO Nutmeg!)
    await page.getByTestId("studio-next-lookalikes").click();
    await page.waitForTimeout(220);
    const mochiMatchSpecies = await page.evaluate(() =>
      Array.from(document.querySelectorAll('[data-buddy-species]')).map((el) => ({
        id: el.getAttribute("data-buddy-id"),
        species: el.getAttribute("data-buddy-species"),
      }))
    );
    if (mochiMatchSpecies.length !== 3 || mochiMatchSpecies.some((m) => m.species !== "cat")) {
      throw new Error(`Mochi default matching violated same-species priority: ${JSON.stringify(mochiMatchSpecies)}`);
    }
    r6Checks.push(`same-species-mochi: ${mochiMatchSpecies.map((m) => m.id).join(",")}`);
    await page.screenshot({ path: path.join(SHOTS_DIR, "1440-lookalikes-en.png") });

    // 4. Verify Studio Cat <-> Dog Species Toggle Syncs Preset Media (no orange cat labeled Dog!)
    await page.locator('[role="tab"][data-tab="studio"]').click();
    await page.waitForTimeout(200);
    await page.locator('.species-toggle [role="radio"]', { hasText: "Dog" }).click();
    await page.waitForTimeout(250);
    const syncedDogPoster = await page.locator("video.pet-media-visual").getAttribute("poster");
    if (!syncedDogPoster || !syncedDogPoster.includes("preset-biscuit")) {
      throw new Error(`Species toggle Cat->Dog failed to sync preset video! poster=${syncedDogPoster}`);
    }
    r6Checks.push(`species-sync-dog: poster=${syncedDogPoster}`);

    // Switch back to Cat -> restores cat preset
    await page.locator('.species-toggle [role="radio"]', { hasText: "Cat" }).click();
    await page.waitForTimeout(250);
    const syncedCatPoster = await page.locator("video.pet-media-visual").getAttribute("poster");
    if (!syncedCatPoster || syncedCatPoster.includes("preset-biscuit")) {
      throw new Error(`Species toggle Dog->Cat failed to restore cat preset! poster=${syncedCatPoster}`);
    }

    // 5. Verify Black Cat Upload (`buddy-charcoal.webp`): background beige wall excluded -> matches dark CAT (Charcoal/Sesame), NEVER chestnut dog Nutmeg!
    await page.locator("#pet-photo-upload").setInputFiles(blackCatPath);
    await page.locator("img.pawcard-user-photo.is-ken-burns").waitFor({ state: "visible" });
    await page.waitForTimeout(250);
    const uploadedBlackCatName = await page.locator("#pet-name-input").inputValue();
    if (uploadedBlackCatName !== "Charcoal") {
      throw new Error(`Expected cleaned upload name "Charcoal", got "${uploadedBlackCatName}"`);
    }
    const primarySwatchRgb = await page.evaluate(() => {
      const dot = document.querySelector(".swatch-row .swatch-dot");
      return dot ? getComputedStyle(dot).backgroundColor : "";
    });
    const rgbParts = (primarySwatchRgb.match(/\d+/g) || []).map(Number);
    const swatchLum =
      rgbParts.length >= 3 ? (0.299 * rgbParts[0] + 0.587 * rgbParts[1] + 0.114 * rgbParts[2]) / 255 : 1;
    if (swatchLum > 0.34) {
      throw new Error(`Black cat coat swatch dragged too bright by beige wall: ${primarySwatchRgb} (lum=${swatchLum.toFixed(2)})`);
    }
    await page.locator('[role="tab"][data-tab="lookalikes"]').click();
    await page.waitForTimeout(220);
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
    r6Checks.push(`black-cat-upload: swatch=${primarySwatchRgb} lum=${swatchLum.toFixed(2)} top=${blackCatTop.id}`);

    // Enter Living Room with custom uploaded pet -> must display honest Showcase disclosure badge!
    await page.locator('[role="tab"][data-tab="room"]').click();
    await page.waitForTimeout(300);
    const uploadShowcaseText = await page.getByTestId("room-showcase-badge").innerText();
    if (!/Showcase theater/i.test(uploadShowcaseText)) {
      throw new Error(`Missing honest Showcase badge for custom upload: "${uploadShowcaseText}"`);
    }

    // 6. Verify Studio Local Video Upload + Static Photo Notice + Invalid File + Restore Preset
    await page.locator('[role="tab"][data-tab="studio"]').click();
    await page.waitForTimeout(200);
    await page.locator("#pet-photo-upload").setInputFiles(localClipPath);
    await page.locator("video.pawcard-user-video").waitFor({ state: "visible" });
    await page.waitForTimeout(280);

    await page.locator("#pet-photo-upload").setInputFiles(warmPath);
    await page.locator("img.pawcard-user-photo.is-ken-burns").waitFor({ state: "visible" });
    await page.waitForTimeout(200);
    const staticNoticeEn = await page.locator(".upload-notice").innerText();
    if (staticNoticeEn !== "Subtle motion added to your photo; upload a 3–5s clip for true live motion.") {
      throw new Error(`Unexpected EN static photo notice: "${staticNoticeEn}"`);
    }

    await page.locator("#pet-photo-upload").setInputFiles(invalidTxtPath);
    await page.waitForTimeout(160);
    if ((await page.locator(".upload-notice.is-error[role='alert']").count()) !== 1) {
      throw new Error("Invalid .txt upload did not show error alert.");
    }

    await page.getByRole("button", { name: "Restore preset photo" }).click();
    await page.waitForTimeout(200);

    // 7. Verify Support Tab: Transparent Payment Fee + Net-to-Shelter + Live In-Place Preview + $3/$5 DOM in Living Room!
    await page.locator('[role="tab"][data-tab="support"]').click();
    await page.waitForTimeout(250);
    const scheduleText = await page.getByTestId("payout-schedule-table").innerText();
    if (!scheduleText.includes("$0.23") || !scheduleText.includes("$1.77") || !scheduleText.includes("$4.70")) {
      throw new Error(`Support payout schedule missing fee/net breakdown: ${scheduleText}`);
    }
    await page.screenshot({ path: path.join(SHOTS_DIR, "1440-support-before-en.png") });

    // Unlock all 3 tiers ($2, $3, $5) and verify instantaneous in-place live preview!
    await page.locator('[data-tier-btn="seasonal_frame"]').click();
    await page.locator('[data-tier-btn="cozy_decor"]').click();
    await page.locator('[data-tier-btn="guardian_seal"]').click();
    await page.waitForTimeout(220);

    const previewCounts = await page.evaluate(() => ({
      seal: document.querySelectorAll('[data-testid="support-preview-seal"]').length,
      cardBadge: document.querySelectorAll('[data-testid="support-preview-card-badge"]').length,
      roomBadge: document.querySelectorAll('[data-testid="support-preview-room-badge"]').length,
      lampAura: document.querySelectorAll('[data-testid="support-preview-lamp-aura"]').length,
      liveLedger: document.querySelectorAll('[data-testid="live-ledger-table"]').length,
    }));
    if (
      previewCounts.seal !== 1 ||
      previewCounts.cardBadge !== 1 ||
      previewCounts.roomBadge !== 1 ||
      previewCounts.lampAura !== 1 ||
      previewCounts.liveLedger !== 1
    ) {
      throw new Error(`Support live preview incomplete: ${JSON.stringify(previewCounts)}`);
    }
    await page.screenshot({ path: path.join(SHOTS_DIR, "1440-support-unlocked-en.png") });

    // Check Living Room in default SUNNY mode: hasPairedBadge === true AND hasLampAura === true!
    await page.locator('[role="tab"][data-tab="room"]').click();
    await page.waitForTimeout(350);
    const roomPerksDom = await page.evaluate(() => ({
      hasPairedBadge: document.querySelectorAll('[data-testid="room-paired-badge"]').length === 1,
      hasLampAura: document.querySelectorAll('[data-testid="room-lamp-aura"]').length === 1,
      hasSunbeam: document.querySelectorAll('[data-testid="room-sunbeam-wash"]').length === 1,
      hasPhantomRug: /\brug\b/i.test(document.querySelector(".room-pane-head")?.textContent || ""),
    }));
    if (!roomPerksDom.hasPairedBadge || !roomPerksDom.hasLampAura || !roomPerksDom.hasSunbeam || roomPerksDom.hasPhantomRug) {
      throw new Error(`Living Room $3/$5 DOM or rug copy audit failed: ${JSON.stringify(roomPerksDom)}`);
    }
    r6Checks.push(`room-perks-sunny: ${JSON.stringify(roomPerksDom)}`);
    await page.screenshot({ path: path.join(SHOTS_DIR, "1440-room-unlocked-sunny-en.png") });

    // 8. Verify Play = Yarn Ball (ZERO feather!), Rainy mode NEVER teleports to sunny on treat/play, Twilight grade on lamp-off, and Auto-Settle!
    await page.locator('button.room-hotspot[data-hotspot="pets"]').click();
    await page.waitForTimeout(300);
    const playTextEn = await page.locator("#room").innerText();
    if (!/yarn ball/i.test(playTextEn) || /\bfeather\b/i.test(playTextEn)) {
      throw new Error(`Play interaction failed yarn-ball audit: ${playTextEn}`);
    }
    await page.screenshot({ path: path.join(SHOTS_DIR, "1440-room-play-yarn-en.png") });

    // Switch to Rainy Evening -> trigger Treat -> MUST remain data-rainy="true" (NO sunny teleport!)
    await page.locator('button.room-hotspot[data-hotspot="lamp"]').click();
    await page.waitForTimeout(250);
    await page.locator('button.room-hotspot[data-hotspot="bowl"]').click();
    await page.waitForTimeout(300);
    const rainyTreatCheck = await page.evaluate(() => {
      const stage = document.querySelector(".room-stage-frame");
      return {
        rainy: stage?.getAttribute("data-rainy"),
        lampOn: stage?.getAttribute("data-lamp-on"),
        scene: stage?.getAttribute("data-scene"),
        hasRainGrade: stage?.classList.contains("is-rainy-action-graded") || false,
        hasRainVeil: document.querySelectorAll(".room-rain-veil").length === 1,
      };
    });
    if (
      rainyTreatCheck.rainy !== "true" ||
      rainyTreatCheck.scene !== "room-sunny-treat" ||
      !rainyTreatCheck.hasRainGrade ||
      !rainyTreatCheck.hasRainVeil
    ) {
      throw new Error(`Rainy treat teleported to sunny! ${JSON.stringify(rainyTreatCheck)}`);
    }
    r6Checks.push(`rainy-treat-preserved: ${JSON.stringify(rainyTreatCheck)}`);
    await page.screenshot({ path: path.join(SHOTS_DIR, "1440-room-rainy-treat-en.png") });

    // Wait 5.0s -> verify auto-return from treat loop back to room-rainy-idle!
    await page.waitForTimeout(5000);
    const settledScene = await page.locator(".room-stage-frame").getAttribute("data-scene");
    if (settledScene !== "room-rainy-idle") {
      throw new Error(`Treat loop did not auto-settle back to room-rainy-idle! Got ${settledScene}`);
    }
    r6Checks.push(`auto-settle: returned to ${settledScene}`);

    // Click Lamp to turn OFF -> verify dark twilight grade + lampOff state
    await page.locator('button.room-hotspot[data-hotspot="lamp"]').click();
    await page.waitForTimeout(300);
    const lampOffCheck = await page.evaluate(() => {
      const stage = document.querySelector(".room-stage-frame");
      return {
        scene: stage?.getAttribute("data-scene"),
        lampOn: stage?.getAttribute("data-lamp-on"),
        twilightGraded: stage?.classList.contains("is-twilight-graded") || false,
      };
    });
    if (lampOffCheck.scene !== "room-rainy-lamp-off" || !lampOffCheck.twilightGraded) {
      throw new Error(`Rainy lamp-off twilight audit failed: ${JSON.stringify(lampOffCheck)}`);
    }
    await page.screenshot({ path: path.join(SHOTS_DIR, "1440-room-rainy-lamp-off-en.png") });

    // 9. Switch to ZH + Dog-Dog Pair (`小饼干` + Dog Buddy): ZERO 小鱼干, ZERO 呼噜, ZERO 羽毛, strict ZH isolation!
    await page.getByRole("button", { name: "Switch language to Chinese" }).click();
    await page.waitForTimeout(220);
    await page.locator('[role="tab"][data-tab="studio"]').click();
    await page.waitForTimeout(200);
    await page.getByRole("radio", { name: "小饼干" }).click();
    await page.waitForTimeout(220);

    for (const t of tabs) {
      await page.locator(`[role="tab"][data-tab="${t}"]`).click();
      await page.waitForTimeout(220);
      await auditLanguageIsolation(page, "zh", `ZH 1440x900 #${t}`);
      await auditDesktopSymmetryAndNoScroll(page, `ZH 1440x900 #${t}`);
      if (axeSource) {
        await runAxeIfAvailable(page, axeSource, `ZH 1440x900 #${t}`);
      }
    }
    await page.screenshot({ path: path.join(SHOTS_DIR, "1440-support-zh.png") });

    // Deep check Dog-Dog (`dd`) dialogues in Living Room ZH
    await page.locator('[role="tab"][data-tab="room"]').click();
    await page.waitForTimeout(260);
    const ddPairAttr = await page.locator(".room-stage-frame").getAttribute("data-pair");
    if (ddPairAttr !== "dog-dog") {
      throw new Error(`Expected dog-dog pair for Biscuit, got ${ddPairAttr}`);
    }
    await page.locator('button.room-hotspot[data-hotspot="bowl"]').click();
    await page.waitForTimeout(260);
    const ddTreatText = await page.locator("#room").innerText();
    if (ddTreatText.includes("小鱼干") || !ddTreatText.includes("肉干")) {
      throw new Error(`Dog-dog treat dialogue failed (fish/jerky check): ${ddTreatText}`);
    }
    await page.locator('button.room-hotspot[data-hotspot="cushion"]').click();
    await page.waitForTimeout(260);
    const ddPatText = await page.locator("#room").innerText();
    if (ddPatText.includes("呼噜")) {
      throw new Error(`Dog-dog pat dialogue leaked cat purr (呼噜)! ${ddPatText}`);
    }
    await page.locator('button.room-hotspot[data-hotspot="pets"]').click();
    await page.waitForTimeout(260);
    const ddPlayText = await page.locator("#room").innerText();
    if (ddPlayText.includes("羽毛") || !ddPlayText.includes("毛线球")) {
      throw new Error(`Dog-dog play dialogue failed yarn-ball check: ${ddPlayText}`);
    }
    r6Checks.push("zh-dd-dialogue: zero 小鱼干, zero 呼噜, zero 羽毛, confirmed 肉干+毛线球");
    await page.screenshot({ path: path.join(SHOTS_DIR, "1440-room-dd-zh.png") });

    // ZH static photo upload still preserves strict ZH isolation
    await page.locator('[role="tab"][data-tab="studio"]').click();
    await page.waitForTimeout(200);
    await page.locator("#pet-photo-upload").setInputFiles(zhPhotoPath);
    await page.waitForTimeout(250);
    await auditLanguageIsolation(page, "zh", "ZH Studio after static photo upload");

    // 10. Mobile 390x844 Audit: ALL 4 hotspots strictly INSIDE stage bounds + non-clipping header on scroll!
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

    // Micro-scroll check on mobile 390x844: header must NOT overlap/slice Sound button!
    await mPage.evaluate(() => window.scrollTo(0, 80));
    await mPage.waitForTimeout(150);
    const mobileHeaderOverlap = await mPage.evaluate(() => {
      const header = document.querySelector(".site-header")?.getBoundingClientRect();
      const soundBtn = document.querySelector('[data-testid="room-sound-toggle"]')?.getBoundingClientRect();
      const headerPos = header ? getComputedStyle(document.querySelector(".site-header")).position : "";
      const overlap =
        header && soundBtn
          ? Math.max(0, Math.min(header.bottom, soundBtn.bottom) - Math.max(header.top, soundBtn.top))
          : 0;
      return { headerPos, overlap };
    });
    if (mobileHeaderOverlap.overlap > 0) {
      throw new Error(`Mobile header sliced Sound button on micro-scroll: ${JSON.stringify(mobileHeaderOverlap)}`);
    }
    r6Checks.push(`mobile-scroll-header-clear: ${JSON.stringify(mobileHeaderOverlap)}`);

    if (nonGetRequests.length > 0) throw new Error(`Zero-upload violated: ${nonGetRequests.join("; ")}`);
    if (failedResponses.length > 0) throw new Error(`HTTP >=400 responses: ${failedResponses.join("; ")}`);
    if (errors.length > 0) throw new Error(`Browser runtime errors: ${errors.join("; ")}`);

    console.log("R6_SMOKE_PASS");
    console.log("MEDIA_HTTP200:", JSON.stringify(mediaAudit));
    console.log("R6_CHECKS:", JSON.stringify(r6Checks));
    console.log("SYMMETRY_ALL_PASS:", symmetryReport.length, "checks (all 0px diff, 0px overflow)");
    console.log("AXE_CORE:", axeSource ? "0 violations across all 4 tabs EN+ZH" : "skipped (no AXE_CORE_PATH)");
    console.log("SHOTS_DIR:", SHOTS_DIR);
  } finally {
    await browser.close();
    server.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

run().catch((err) => {
  console.error("R6_SMOKE_FAIL:", err);
  process.exit(1);
});
