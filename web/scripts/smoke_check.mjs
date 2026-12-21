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
const DEFAULT_R5_SHOTS =
  "/Users/neo/Library/Application Support/orca/chat-scratch/5058db7c0f14e2a75a8c5ea039728a5d/pawcard-r5-shots";
const SHOTS_DIR = process.env.PAWCARD_SHOTS_DIR || DEFAULT_R5_SHOTS;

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

  const invalidTxtPath = path.join(tmpDir, "not_an_image.txt");
  const warmPath = path.join(tmpDir, "Marmalade-Warm.png");
  fs.writeFileSync(warmPath, encodePngRgba(size, size, warmBuf));
  fs.writeFileSync(invalidTxtPath, "Not an image.\n", "utf-8");
  return { warmPath, invalidTxtPath };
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
    const tablistCenterDiff = tRect
      ? Math.abs(tRect.left + tRect.width / 2 - vw / 2)
      : 999;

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

async function auditAudioClipsHttp200(baseUrl) {
  const locales = ["zh", "en"];
  const scenes = ["treat", "pat", "play", "rainy"];
  const speakers = ["a", "b"];
  let totalBytes = 0;
  const manifest = [];

  for (const loc of locales) {
    for (const sc of scenes) {
      for (const sp of speakers) {
        const rel = `/media/voice/${loc}/${sc}-${sp}.mp3`;
        const res = await fetch(`${baseUrl}${rel}`);
        if (res.status !== 200) {
          throw new Error(`Voice audio clip failed HTTP 200: ${rel} -> ${res.status}`);
        }
        const buf = await res.arrayBuffer();
        if (buf.byteLength < 1000) {
          throw new Error(`Voice audio clip unexpectedly tiny/empty: ${rel} (${buf.byteLength} bytes)`);
        }
        totalBytes += buf.byteLength;
        manifest.push({ rel, bytes: buf.byteLength });
      }
    }
  }
  if (totalBytes >= 1.5 * 1024 * 1024) {
    throw new Error(`Voice audio pack exceeds 1.5 MB budget: ${totalBytes} bytes`);
  }
  return { count: manifest.length, totalBytes, manifest };
}

async function run() {
  fs.mkdirSync(SHOTS_DIR, { recursive: true });
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "pawcard-r5-smoke-"));
  const { warmPath, invalidTxtPath } = createSyntheticFixtures(tmpDir);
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
    // 0. Verify all 16 pre-generated edge-tts MP3 files serve HTTP 200 & fit < 1.5MB
    const audioAudit = await auditAudioClipsHttp200(url);

    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      locale: "en-US",
      acceptDownloads: true,
    });

    // Mandatory silent speechSynthesis override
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

    // 1. Audit all 4 tabs across 1440x900, 1280x720, and 1920x1080 (Symmetry <= 1px + Zero Scroll + EN Isolation)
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
        await page.waitForTimeout(200);
        const expectedHash = `#${t}`;
        if (new URL(page.url()).hash !== expectedHash) {
          throw new Error(`URL hash did not sync for tab ${t}: got ${page.url()}`);
        }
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

    // 2. Capture clean desktop 1440x900 screenshots of all 4 EN tabs
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.locator('[role="tab"][data-tab="studio"]').click();
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(SHOTS_DIR, "r5-desktop-1440-studio-en.png") });

    // Edit pet name + slider + upload local photo to verify state preservation across tabs + Back/Forward
    await page.locator("#pet-name-input").fill("Boba");
    await page.locator("#slider-goofy").fill("92");
    await page.locator("#pet-photo-upload").setInputFiles(warmPath);
    await page.locator(".pawcard-user-photo").waitFor({ state: "visible" });
    await page.locator("#pet-photo-upload").setInputFiles(invalidTxtPath);
    await page.waitForTimeout(180);
    if ((await page.locator(".upload-notice.is-error[role='alert']").count()) !== 1) {
      throw new Error("Invalid .txt upload did not trigger error alert.");
    }
    await page.getByRole("button", { name: "Restore preset photo" }).click();
    await page.locator("#pet-name-input").fill("Boba");

    // Switch to Lookalikes, check URL hash & back/forward + state preservation
    await page.locator('[role="tab"][data-tab="lookalikes"]').click();
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(SHOTS_DIR, "r5-desktop-1440-lookalikes-en.png") });

    // Switch to Support, unlock $2/$3/$5 tiers
    await page.locator('[role="tab"][data-tab="support"]').click();
    await page.waitForTimeout(250);
    await page.getByRole("button", { name: /Try \$2 upgrade/i }).click();
    await page.getByRole("button", { name: /Try \$3 upgrade/i }).click();
    await page.getByRole("button", { name: /Try \$5 upgrade/i }).click();
    await page.waitForTimeout(200);
    await auditDesktopSymmetryAndNoScroll(page, "EN 1440x900 #support (populated)");
    await page.screenshot({ path: path.join(SHOTS_DIR, "r5-desktop-1440-support-en.png") });

    // Browser Back/Forward check
    await page.goBack();
    await page.waitForTimeout(200);
    if (new URL(page.url()).hash !== "#lookalikes") {
      throw new Error(`Browser back failed: expected #lookalikes, got ${page.url()}`);
    }
    await page.goForward();
    await page.waitForTimeout(200);
    if (new URL(page.url()).hash !== "#support") {
      throw new Error(`Browser forward failed: expected #support, got ${page.url()}`);
    }

    // Verify Studio state was preserved across tab switches
    await page.locator('[role="tab"][data-tab="studio"]').click();
    await page.waitForTimeout(200);
    const preservedName = await page.locator("#pet-name-input").inputValue();
    const preservedGoofy = await page.locator("#slider-goofy").inputValue();
    if (preservedName !== "Boba" || preservedGoofy !== "92") {
      throw new Error(
        `Tab state lost after switching! name=${preservedName} goofy=${preservedGoofy}`
      );
    }

    // Export PNG keepsake card check
    const [cardDl] = await Promise.all([
      page.waitForEvent("download"),
      page.getByRole("button", { name: "Save PNG keepsake card" }).click(),
    ]);
    const cardOut = path.join(tmpDir, "export-card.png");
    await cardDl.saveAs(cardOut);
    if (fs.statSync(cardOut).size < 10_000) {
      throw new Error("Exported PNG keepsake card was unexpectedly small.");
    }

    // 3. Living Room Deep Audit: Zero old static props, Zero bouncing canvas circles, Sound default muted, 4 Hotspots (click + keyboard)
    await page.locator('[role="tab"][data-tab="room"]').click();
    await page.waitForTimeout(350);

    const legacyCheck = await page.evaluate(() => ({
      oldPropLayer: document.querySelectorAll(".room-prop-layer").length,
      oldPropImgs: document.querySelectorAll(
        ".room-prop-img, .prop-monstera-pot, .prop-ceramic-bowl, .prop-cat-tree, .prop-velvet-cushion, .prop-guardian-lantern"
      ).length,
      oldCanvas: document.querySelectorAll("canvas.room-canvas").length,
      hotspotCount: document.querySelectorAll("button.room-hotspot").length,
    }));

    if (legacyCheck.oldPropLayer !== 0 || legacyCheck.oldPropImgs !== 0) {
      throw new Error(
        `Old static foreground PNG prop overlays still present! propLayer=${legacyCheck.oldPropLayer}, propImgs=${legacyCheck.oldPropImgs}`
      );
    }
    if (legacyCheck.oldCanvas !== 0) {
      throw new Error(`Old bouncing-circle room canvas still present! count=${legacyCheck.oldCanvas}`);
    }
    if (legacyCheck.hotspotCount !== 4) {
      throw new Error(`Expected exactly 4 interactive hotspots, got ${legacyCheck.hotspotCount}`);
    }

    // Verify all 4 hotspots meet >=44px touch target
    const hotspotSizes = await page.evaluate(() =>
      Array.from(document.querySelectorAll("button.room-hotspot")).map((el) => {
        const r = el.getBoundingClientRect();
        return {
          id: el.getAttribute("data-hotspot"),
          w: Math.round(r.width),
          h: Math.round(r.height),
          ariaLabel: el.getAttribute("aria-label") || "",
        };
      })
    );
    for (const hs of hotspotSizes) {
      if (hs.w < 44 || hs.h < 44 || !hs.ariaLabel) {
        throw new Error(`Hotspot accessibility check failed: ${JSON.stringify(hs)}`);
      }
    }

    // Verify Sound toggle defaults to MUTED (aria-pressed="false")
    const soundBtn = page.getByTestId("room-sound-toggle");
    const initialPressed = await soundBtn.getAttribute("aria-pressed");
    if (initialPressed !== "false") {
      throw new Error(`Sound toggle must default to muted (aria-pressed="false"), got ${initialPressed}`);
    }

    // Toggle Sound ON (user gesture), then exercise all 4 hotspots via pointer + keyboard (Enter/Space)
    await soundBtn.click();
    await page.waitForTimeout(150);
    if ((await soundBtn.getAttribute("aria-pressed")) !== "true") {
      throw new Error("Sound toggle did not switch to aria-pressed='true' on click.");
    }

    // Hotspot 1: bowl -> click -> treat
    await page.locator('button.room-hotspot[data-hotspot="bowl"]').click();
    await page.waitForTimeout(300);
    let sceneAttr = await page.locator(".room-stage-frame").getAttribute("data-scene");
    let bubbleText = await page.getByTestId("room-dialogue-bubbles").innerText();
    if (sceneAttr !== "room-sunny-treat" || !/yummy treats/i.test(bubbleText)) {
      throw new Error(`Bowl hotspot failed: scene=${sceneAttr}, bubble=${bubbleText}`);
    }
    hotspotReport.push(`bowl(click): scene=${sceneAttr} bubbleOK=true`);
    await page.screenshot({ path: path.join(SHOTS_DIR, "r5-desktop-1440-room-sunny-treat-en.png") });

    // Hotspot 2: cushion -> keyboard Enter -> pat
    await page.locator('button.room-hotspot[data-hotspot="cushion"]').focus();
    await page.keyboard.press("Enter");
    await page.waitForTimeout(300);
    let interactionAttr = await page.locator(".room-stage-frame").getAttribute("data-interaction");
    bubbleText = await page.getByTestId("room-dialogue-bubbles").innerText();
    if (interactionAttr !== "pat" || !/chin scratches/i.test(bubbleText)) {
      throw new Error(`Cushion hotspot (Enter) failed: interaction=${interactionAttr}, bubble=${bubbleText}`);
    }
    hotspotReport.push(`cushion(Enter): interaction=${interactionAttr} bubbleOK=true`);

    // Hotspot 3: pets -> keyboard Space -> play
    await page.locator('button.room-hotspot[data-hotspot="pets"]').focus();
    await page.keyboard.press("Space");
    await page.waitForTimeout(300);
    sceneAttr = await page.locator(".room-stage-frame").getAttribute("data-scene");
    bubbleText = await page.getByTestId("room-dialogue-bubbles").innerText();
    if (sceneAttr !== "room-sunny-play" || !/bouncy feather/i.test(bubbleText)) {
      throw new Error(`Pets hotspot (Space) failed: scene=${sceneAttr}, bubble=${bubbleText}`);
    }
    hotspotReport.push(`pets(Space): scene=${sceneAttr} bubbleOK=true`);

    // Hotspot 4: lamp -> click -> rainy evening mode
    await page.locator('button.room-hotspot[data-hotspot="lamp"]').click();
    await page.waitForTimeout(450);
    sceneAttr = await page.locator(".room-stage-frame").getAttribute("data-scene");
    const rainyAttr = await page.locator(".room-stage-frame").getAttribute("data-rainy");
    bubbleText = await page.getByTestId("room-dialogue-bubbles").innerText();
    if (sceneAttr !== "room-rainy-idle" || rainyAttr !== "true" || !/soft rain/i.test(bubbleText)) {
      throw new Error(`Lamp hotspot failed: scene=${sceneAttr}, rainy=${rainyAttr}, bubble=${bubbleText}`);
    }
    hotspotReport.push(`lamp(click): scene=${sceneAttr} rainy=${rainyAttr} bubbleOK=true`);
    await page.screenshot({ path: path.join(SHOTS_DIR, "r5-desktop-1440-room-rainy-en.png") });

    // Capture 1280x720 Living Room screenshot too
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.waitForTimeout(200);
    await auditDesktopSymmetryAndNoScroll(page, "EN 1280x720 #room (rainy)");
    await page.screenshot({ path: path.join(SHOTS_DIR, "r5-desktop-1280-room-en.png") });

    // Switch to ZH and audit ALL 4 tabs for strict ZH isolation + zero scroll + symmetry!
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.getByRole("button", { name: "Switch language to Chinese" }).click();
    await page.waitForTimeout(300);
    // Reset pet name to preset ZH name so custom Latin "Boba" doesn't trip ZH isolation audit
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
    // Capture ZH screenshots of Studio & Living Room
    await page.locator('[role="tab"][data-tab="studio"]').click();
    await page.waitForTimeout(250);
    await page.screenshot({ path: path.join(SHOTS_DIR, "r5-desktop-1440-studio-zh.png") });

    await page.locator('[role="tab"][data-tab="room"]').click();
    await page.waitForTimeout(300);
    await page.locator('button.room-hotspot[data-hotspot="bowl"]').click();
    await page.waitForTimeout(350);
    await auditLanguageIsolation(page, "zh", "ZH 1440x900 #room after bowl hotspot");
    await page.screenshot({ path: path.join(SHOTS_DIR, "r5-desktop-1440-room-zh.png") });

    // Export room postcard PNG check
    const [postcardDl] = await Promise.all([
      page.waitForEvent("download"),
      page.getByRole("button", { name: "保存客厅明信片" }).click(),
    ]);
    const postcardOut = path.join(tmpDir, "export-room-postcard.png");
    await postcardDl.saveAs(postcardOut);
    if (fs.statSync(postcardOut).size < 10_000) {
      throw new Error("Exported room postcard PNG was unexpectedly small.");
    }

    // 4. Mobile 390x844 Symmetric 2x2 Tab Audit + Zero Horizontal Overflow (EN & ZH)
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
    mPage.on("response", (res) => {
      if (res.status() >= 400) failedResponses.push(`mobile ${res.status()} ${res.url()}`);
    });
    mPage.on("console", (msg) => {
      if (msg.type() === "error") errors.push(`mobile console.error: ${msg.text()}`);
    });
    mPage.on("pageerror", (err) => {
      errors.push(`mobile pageerror: ${err.message}`);
    });

    await mPage.goto(url, { waitUntil: "networkidle" });
    await mPage.waitForTimeout(350);

    const mobileGrid = await mPage.evaluate(() => {
      const vw = window.innerWidth;
      const sw = document.documentElement.scrollWidth;
      const cw = document.documentElement.clientWidth;
      const tabsEls = Array.from(document.querySelectorAll('[role="tab"]')).map((el) => {
        const r = el.getBoundingClientRect();
        return {
          id: el.getAttribute("data-tab"),
          left: Math.round(r.left),
          top: Math.round(r.top),
          width: Math.round(r.width),
          height: Math.round(r.height),
        };
      });
      return { vw, sw, cw, overflow: sw > cw, tabsEls };
    });

    if (mobileGrid.overflow) {
      throw new Error(`Mobile 390x844 horizontal overflow: sw=${mobileGrid.sw} > cw=${mobileGrid.cw}`);
    }
    // Check 2x2 symmetric grid: tabs 0&1 share top row, tabs 2&3 share bottom row, widths equal within 1px
    if (
      mobileGrid.tabsEls.length !== 4 ||
      Math.abs(mobileGrid.tabsEls[0].top - mobileGrid.tabsEls[1].top) > 2 ||
      Math.abs(mobileGrid.tabsEls[2].top - mobileGrid.tabsEls[3].top) > 2 ||
      mobileGrid.tabsEls[2].top <= mobileGrid.tabsEls[0].top ||
      Math.abs(mobileGrid.tabsEls[0].width - mobileGrid.tabsEls[1].width) > 2
    ) {
      throw new Error(`Mobile 2x2 symmetric tab grid check failed: ${JSON.stringify(mobileGrid.tabsEls)}`);
    }

    await auditLanguageIsolation(mPage, "en", "Mobile EN 390x844 #studio");
    await mPage.screenshot({ path: path.join(SHOTS_DIR, "r5-mobile-390-studio-en.png") });

    await mPage.locator('[role="tab"][data-tab="room"]').click();
    await mPage.waitForTimeout(350);
    await mPage.locator('button.room-hotspot[data-hotspot="lamp"]').click();
    await mPage.waitForTimeout(300);
    await mPage.screenshot({ path: path.join(SHOTS_DIR, "r5-mobile-390-room-en.png") });

    await mPage.getByRole("button", { name: "Switch language to Chinese" }).click();
    await mPage.waitForTimeout(250);
    await auditLanguageIsolation(mPage, "zh", "Mobile ZH 390x844 #room");
    await mPage.screenshot({ path: path.join(SHOTS_DIR, "r5-mobile-390-room-zh.png") });

    // 5. Reduced-motion static fallback check on Living Room
    const reducedContext = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      locale: "en-US",
      reducedMotion: "reduce",
    });
    const rPage = await reducedContext.newPage();
    rPage.on("response", (res) => {
      if (res.status() >= 400) failedResponses.push(`reduced ${res.status()} ${res.url()}`);
    });
    await rPage.goto(`${url}#room`, { waitUntil: "networkidle" });
    await rPage.waitForTimeout(300);
    const reducedVideos = await rPage.locator("video").count();
    const reducedRoomImg = await rPage.locator("img.room-backdrop-media").count();
    if (reducedVideos !== 0 || reducedRoomImg !== 1) {
      throw new Error(
        `Reduced-motion fallback failed on #room: videos=${reducedVideos}, roomImg=${reducedRoomImg}`
      );
    }

    if (nonGetRequests.length > 0) {
      throw new Error(`Zero-upload policy violated: ${nonGetRequests.join("; ")}`);
    }
    if (failedResponses.length > 0) {
      throw new Error(`HTTP >=400 responses detected: ${failedResponses.join("; ")}`);
    }
    if (errors.length > 0) {
      throw new Error(`Runtime browser errors detected: ${errors.join("; ")}`);
    }

    console.log("R5_SMOKE_PASS");
    console.log("AUDIO_AUDIT:", JSON.stringify({ count: audioAudit.count, totalBytes: audioAudit.totalBytes }));
    console.log("SYMMETRY_AND_SCROLL:");
    for (const line of symmetryReport) console.log("  -", line);
    console.log("HOTSPOTS_VERIFIED:");
    for (const line of hotspotReport) console.log("  -", line);
    console.log(
      "MOBILE_2X2:",
      JSON.stringify({
        vw: mobileGrid.vw,
        overflow: mobileGrid.overflow,
        widths: mobileGrid.tabsEls.map((t) => `${t.id}:${t.width}x${t.height}@y${t.top}`),
      })
    );
    console.log("LEGACY_REMOVAL:", JSON.stringify(legacyCheck));
    console.log("SHOTS_DIR:", SHOTS_DIR);
  } finally {
    await browser.close();
    server.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

run().catch((err) => {
  console.error("R5_SMOKE_FAIL:", err);
  process.exit(1);
});
