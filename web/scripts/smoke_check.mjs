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
const SHOTS_DIR = path.resolve(WEB_DIR, "..", "docs", "screenshots");

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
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
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0; // filter type None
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

/**
 * Create original programmatic test fixtures:
 * 1. Warm ginger-and-cream sunlit pet portrait (high brightness, rich ginger RGB, non-trivial dHash)
 * 2. Midnight dark charcoal contrast fixture (low brightness < 0.36, dark RGB, distinct dHash)
 * 3. Transparent-background white-fur pup cutout (alpha=0 outside pet, white fur inside — tests BUG-03)
 * 4. Non-image plain text file (tests BUG-03 invalid upload feedback)
 */
function createSyntheticFixtures(tmpDir) {
  const size = 240;

  // Fixture 1: Warm ginger-white cat-like portrait on sunlit cream backdrop
  const warmBuf = Buffer.alloc(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      // Soft sunlit cream backdrop with subtle diagonal gradient
      let r = Math.min(255, 244 + Math.round((x / size) * 8));
      let g = Math.min(255, 232 + Math.round(((size - y) / size) * 10));
      let b = 210;

      const dx = x - 120;
      const dy = y - 124;
      const headDist = Math.hypot(dx, dy / 0.92);

      // Pointy cat ears
      const inLeftEar = y >= 24 && y <= 92 && x >= 44 && x <= 104 && x + y > 118 && y - x < 42;
      const inRightEar = y >= 24 && y <= 92 && x >= 136 && x <= 196 && (240 - x) + y > 118 && y - (240 - x) < 42;

      if (headDist < 84 || inLeftEar || inRightEar) {
        // Rich warm ginger fur with subtle tabby bands
        const stripe = Math.sin(y * 0.22 + x * 0.05) > 0.55 ? -26 : 0;
        r = 224 + stripe;
        g = 122 + Math.round(stripe * 0.7);
        b = 46 + Math.round(stripe * 0.4);
      }

      // Warm cream muzzle & chin accent
      if (Math.hypot(dx, (y - 152) / 0.78) < 24) {
        r = 248;
        g = 224;
        b = 188;
      }

      // Dark expressive eyes & nose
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

  // Fixture 2: Low-key dark charcoal pet silhouette (brightness < 0.36, distinct diagonal dHash)
  const darkBuf = Buffer.alloc(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      // Dim evening slate room background with diagonal gradient from right to left
      let r = 34 + Math.round(((size - x) / size) * 26);
      let g = 40 + Math.round(((size - x) / size) * 24);
      let b = 50 + Math.round((y / size) * 20);

      // Dark midnight coat shifted slightly off-center for unique dHash + framing feedback
      const headDist = Math.hypot(x - 108, (y - 124) / 0.92);
      if (headDist < 74) {
        r = 26;
        g = 30;
        b = 38;
      }
      // Two bright amber eyes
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

  // Fixture 3: Transparent-background white-fur pup cutout (alpha = 0 outside pet)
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
        // Completely transparent surround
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

function assertNoForbiddenTerms(text, contextLabel, allowJudgeModelName = false) {
  const pattern = allowJudgeModelName
    ? /\b(AI|ONNX|machine learning|neural|inference)\b/gi
    : /\b(AI|ONNX|LightGBM|machine learning|neural|inference)\b/gi;
  const forbiddenMatches = text.match(pattern);
  if (forbiddenMatches && forbiddenMatches.length > 0) {
    throw new Error(`Forbidden To-C technical term leaked (${contextLabel}): ${forbiddenMatches.join(", ")}`);
  }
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
  const nonGetRequests = [];

  try {
    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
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
    page.on("console", (msg) => {
      if (msg.type() === "error") errors.push(`console.error: ${msg.text()}`);
    });
    page.on("pageerror", (err) => {
      errors.push(`pageerror: ${err.message}`);
    });

    await page.goto(url, { waitUntil: "networkidle" });
    await page.waitForTimeout(450);

    // 1. Desktop opening screenshot
    await page.screenshot({ path: path.join(SHOTS_DIR, "desktop-studio.png") });

    // 2. Audit To-C text for zero forbidden AI / ML jargon (EN)
    const bodyTextEn = await page.evaluate(() => document.body.innerText);
    assertNoForbiddenTerms(bodyTextEn, "EN main page");

    // 3. Check desktop horizontal overflow (EN)
    const desktopOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    if (desktopOverflow) {
      throw new Error("Horizontal overflow detected on 1440x900 desktop viewport!");
    }

    // 4. Real local file upload E2E + framing toggle + dHash duplicate guard + dark-photo contrast update
    const fileInput = page.locator("#pet-photo-upload");

    // 4a. Upload warm ginger-white PNG #1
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

    // Toggle to circular portrait frame and verify class switch + capture cleanly framed desktop-uploaded-photo.png
    await page.getByRole("radio", { name: "Circle portrait" }).click();
    await page.waitForTimeout(200);
    const hasCircleFrame = await page.locator(".pawcard-photo-frame.is-circle").count();
    if (hasCircleFrame !== 1) {
      throw new Error("Circle portrait frame toggle did not activate .is-circle class.");
    }
    await page.evaluate(() => window.scrollTo(0, 170));
    await page.waitForTimeout(200);
    await page.screenshot({ path: path.join(SHOTS_DIR, "desktop-uploaded-photo.png") });

    // Capture actual exported PNG keepsake card with uploaded circular photo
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

    // 4b. Re-upload the EXACT SAME warm PNG -> must trigger local dHash duplicate guard!
    await fileInput.setInputFiles(warmPath);
    await page.waitForTimeout(250);
    const dupNotice = await page.locator(".upload-notice").innerText();
    if (!/duplicate guard/i.test(dupNotice) || !/distance\s+0\s*<=\s*6/i.test(dupNotice)) {
      throw new Error(`Duplicate dHash guard did not trigger as expected on repeat upload! Got: ${dupNotice}`);
    }

    // 4c. Upload dark contrast PNG #2 -> dominant swatch & photo tips must update in real time!
    await fileInput.setInputFiles(darkPath);
    await page.waitForTimeout(250);
    const darkPrimaryColor = await page.locator(".swatch-dot").first().evaluate((el) => getComputedStyle(el).backgroundColor);
    const darkTipsText = await page.locator(".tips-list").innerText();
    if (darkPrimaryColor === warmPrimaryColor) {
      throw new Error(`Expected dominant coat swatch to update between warm and dark photos (both were ${darkPrimaryColor}).`);
    }
    if (!/bright window|light blanket/i.test(darkTipsText)) {
      throw new Error(`Expected low-light photo tip to activate after dark PNG upload, got: ${darkTipsText}`);
    }

    // 4d. [BUG-03] Upload transparent-background white-fur PNG -> dominant swatch must be bright warm off-white & NO low-light warning!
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
    const transpNotice = await page.locator(".upload-notice").innerText();
    if (!/0 bytes uploaded/i.test(transpNotice)) {
      throw new Error(`Expected local zero-upload notice after transparent PNG upload, got: ${transpNotice}`);
    }

    // 4e. [BUG-03] Upload invalid .txt file -> must clear old success notice and show friendly error alert!
    await fileInput.setInputFiles(invalidTxtPath);
    await page.waitForTimeout(250);
    const invalidNoticeEl = page.locator(".upload-notice.is-error[role='alert']");
    if ((await invalidNoticeEl.count()) !== 1) {
      throw new Error("Uploading .txt non-image did not display an error alert (.upload-notice.is-error[role='alert']).");
    }
    const invalidNoticeText = await invalidNoticeEl.innerText();
    if (/0 bytes uploaded/i.test(invalidNoticeText)) {
      throw new Error(`Old success notice remained after invalid .txt upload: ${invalidNoticeText}`);
    }
    if (!/unsupported|PNG, JPG, or WebP/i.test(invalidNoticeText)) {
      throw new Error(`Unexpected invalid-file error copy: ${invalidNoticeText}`);
    }

    // 4f. Test "Restore illustration" button returns cleanly to illustrated SVG
    await page.getByRole("button", { name: "Restore illustration" }).click();
    await page.waitForTimeout(150);
    if ((await page.locator(".pawcard-user-photo").count()) !== 0) {
      throw new Error("Restore illustration did not clear uploaded photo preview.");
    }

    // 5. Interactive flow: switch preset to Soot, unlock ALL tiers ($2, $3, $5), test 0% trait bar + PNG card & room postcard exports!
    await page.getByRole("radio", { name: "Soot" }).click();
    await page.waitForTimeout(200);

    // [BUG-05] Check Lookalike CTA button stays cleanly single-line on desktop (no orphan "keepsake" wrap)
    const lookalikeCtaBox = await page.locator(".lookalike-actions .btn-primary").boundingBox();
    if (!lookalikeCtaBox || lookalikeCtaBox.height > 54) {
      throw new Error(`Lookalike CTA button wrapped onto multiple lines on desktop (height=${lookalikeCtaBox?.height}).`);
    }

    await page.locator("#support").scrollIntoViewIfNeeded();
    await page.getByRole("button", { name: /Try \$2 upgrade/i }).click();
    await page.getByRole("button", { name: /Try \$3 upgrade/i }).click();
    await page.getByRole("button", { name: /Try \$5 upgrade/i }).click();
    await page.waitForTimeout(300);

    // Verify ledger populated with all 3 tiers & exact fee formula ($0.23, $0.25, $0.30)
    const ledgerRows = await page.locator(".ledger-table tbody tr").count();
    if (ledgerRows !== 3) {
      throw new Error(`Expected 3 sandbox ledger rows after unlocking $2/$3/$5, got ${ledgerRows}`);
    }
    const ledgerText = await page.locator(".ledger-table").innerText();
    for (const fee of ["$0.23", "$0.25", "$0.30"]) {
      if (!ledgerText.includes(fee)) {
        throw new Error(`Expected blended rail fee "${fee}" in ledger table.`);
      }
    }

    // Set Goofy slider to 0% to verify 0% progress bar draws zero artifact in exported PNG, then capture exported keepsake card PNG
    await page.evaluate(() => window.scrollTo(0, 0));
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

    // Scroll to Cozy Room: interact + capture live view + capture real room postcard PNG ($3 dual-pet wall art, fixed plant, tufted cushion)
    await page.locator("#room").scrollIntoViewIfNeeded();
    await page.getByRole("button", { name: "Offer treat" }).click();
    await page.getByRole("button", { name: "Toss feather toy" }).click();
    await page.getByRole("button", { name: "Rainy evening lamp" }).click();
    await page.waitForTimeout(550);
    await page.screenshot({ path: path.join(SHOTS_DIR, "desktop-cozy-room.png") });

    const [roomPostcardDl] = await Promise.all([
      page.waitForEvent("download"),
      page.getByRole("button", { name: "Snap room postcard" }).click(),
    ]);
    const roomPostcardPath = path.join(SHOTS_DIR, "export-room-postcard.png");
    await roomPostcardDl.saveAs(roomPostcardPath);
    if (fs.statSync(roomPostcardPath).size < 10_000) {
      throw new Error("Exported room postcard PNG was unexpectedly small.");
    }

    // Capture Support Sandbox + Ledger
    await page.locator("#support").scrollIntoViewIfNeeded();
    await page.waitForTimeout(250);
    await page.screenshot({ path: path.join(SHOTS_DIR, "desktop-sandbox.png") });

    // Open Impact & Cost modal, verify real Kaggle stats & real duplicate upload count (>=1), test simulation button, screenshot, and close
    await page.getByRole("button", { name: "Impact & Cost" }).click();
    await page.waitForTimeout(250);
    const dialogTextEn = await page.locator("dialog.impact-dialog").innerText();
    assertNoForbiddenTerms(dialogTextEn, "EN Impact dialog", true);
    for (const token of ["real_kaggle_starter", "14,993", "5,595", "0.1963", "0.7044", "0.7312"]) {
      if (!dialogTextEn.includes(token)) {
        throw new Error(`Expected real Kaggle benchmark token "${token}" in EN Impact dialog.`);
      }
    }
    const blockedCountBeforeSim = await page.locator(".impact-kv dd").nth(1).innerText();
    if (Number(blockedCountBeforeSim.trim()) < 1) {
      throw new Error(`Expected duplicate upload block count >= 1 after repeat file upload, got: ${blockedCountBeforeSim}`);
    }
    await page.getByRole("button", { name: /Simulate duplicate upload check/i }).click();
    await page.waitForTimeout(200);
    await page.screenshot({ path: path.join(SHOTS_DIR, "desktop-impact-dialog.png") });
    await page.getByRole("button", { name: "Close" }).click();
    await page.waitForTimeout(150);

    // 6. Bilingual Chinese mode full audit (zero English UI leaks, zero AI/ML terms, zero overflow)
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.getByRole("button", { name: /中文/ }).click();
    await page.waitForTimeout(300);

    const bodyTextZh = await page.evaluate(() => document.body.innerText);
    assertNoForbiddenTerms(bodyTextZh, "ZH main page");

    const leakedEnglishFragments = [
      "Turn your pet",
      "Try a studio companion",
      "Photo tips for your next snapshot",
      "Meet your lookalike",
      "Illustrative demo profile",
      "Foster Home",
      "Community Shelter",
      "Waiting ",
      "Mini Cozy Living Room",
      "Offer treat",
      "Gentle pat",
      "Toss feather toy",
      "Living room moments",
      "Sandbox · No real charge",
      "Directed shelter care ledger",
      "Seasonal Blossom Frame",
      "30-Day Guardian Stamp",
      "Studio Preset",
      "Local Photo",
    ];
    for (const frag of leakedEnglishFragments) {
      if (bodyTextZh.includes(frag)) {
        throw new Error(`Untranslated English UI string leaked in Chinese mode: "${frag}"`);
      }
    }

    const zhOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    if (zhOverflow) {
      throw new Error("Horizontal overflow detected in Chinese mode on 1440x900 desktop viewport!");
    }

    await page.screenshot({ path: path.join(SHOTS_DIR, "desktop-zh.png") });

    // Also audit Impact & Cost dialog in Chinese mode
    await page.getByRole("button", { name: "成本与透明面板" }).click();
    await page.waitForTimeout(200);
    const dialogTextZh = await page.locator("dialog.impact-dialog").innerText();
    assertNoForbiddenTerms(dialogTextZh, "ZH Impact dialog", true);
    for (const token of ["real_kaggle_starter", "14,993", "5,595", "0.1963", "0.7044", "0.7312"]) {
      if (!dialogTextZh.includes(token)) {
        throw new Error(`Expected real Kaggle benchmark token "${token}" in ZH Impact dialog.`);
      }
    }
    for (const frag of ["Monthly cost per", "/ month", "Active photo", "Simulate duplicate", "Privacy & dataset safety"]) {
      if (dialogTextZh.includes(frag)) {
        throw new Error(`Untranslated English string leaked in Chinese Impact dialog: "${frag}"`);
      }
    }
    await page.getByRole("button", { name: "关闭" }).click();
    await page.waitForTimeout(150);

    // 7. Mobile 390x844 check (Studio + Cozy Room + Chinese ImpactDialog single-line close button)
    const mobileContext = await browser.newContext({ viewport: { width: 390, height: 844 } });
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
    mPage.on("console", (msg) => {
      if (msg.type() === "error") errors.push(`mobile console.error: ${msg.text()}`);
    });
    mPage.on("pageerror", (err) => {
      errors.push(`mobile pageerror: ${err.message}`);
    });

    await mPage.goto(url, { waitUntil: "networkidle" });
    await mPage.waitForTimeout(350);
    const mobileOverflow = await mPage.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    if (mobileOverflow) {
      throw new Error("Horizontal overflow detected on 390x844 mobile viewport!");
    }
    await mPage.screenshot({ path: path.join(SHOTS_DIR, "mobile-studio.png") });

    await mPage.locator("#room").scrollIntoViewIfNeeded();
    await mPage.getByRole("button", { name: "Toss feather toy" }).click();
    await mPage.waitForTimeout(350);
    await mPage.screenshot({ path: path.join(SHOTS_DIR, "mobile-cozy-room.png") });

    // [BUG-05] Switch mobile to Chinese & open ImpactDialog -> assert "关闭" button is strictly single-line (height <= 44px, 1 line rect)
    await mPage.evaluate(() => window.scrollTo(0, 0));
    await mPage.getByRole("button", { name: /中文/ }).click();
    await mPage.waitForTimeout(250);
    const mobileZhOverflow = await mPage.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    if (mobileZhOverflow) {
      throw new Error("Horizontal overflow detected in Chinese mode on 390x844 mobile viewport!");
    }
    await mPage.getByRole("button", { name: "成本与透明面板" }).click();
    await mPage.waitForTimeout(250);
    const closeBtnInfo = await mPage.locator("dialog.impact-dialog .impact-close-btn").evaluate((btn) => {
      const rect = btn.getBoundingClientRect();
      const range = document.createRange();
      range.selectNodeContents(btn);
      const lineRects = range.getClientRects();
      return { height: rect.height, width: rect.width, lineCount: lineRects.length, text: btn.textContent?.trim() };
    });
    if (closeBtnInfo.height > 44 || closeBtnInfo.lineCount > 1) {
      throw new Error(
        `Mobile ZH ImpactDialog close button wrapped vertically! height=${closeBtnInfo.height}, lineCount=${closeBtnInfo.lineCount}`
      );
    }
    await mPage.screenshot({ path: path.join(SHOTS_DIR, "mobile-zh-impact-dialog.png") });
    await mPage.getByRole("button", { name: "关闭" }).click();
    await mPage.waitForTimeout(150);

    if (nonGetRequests.length > 0) {
      throw new Error(`Zero-upload privacy violation — detected non-GET network requests:\n${nonGetRequests.join("\n")}`);
    }
    if (errors.length > 0) {
      throw new Error(`Browser console/page errors:\n${errors.join("\n")}`);
    }

    console.log(
      "[PawCard Smoke] PASS — 0 errors, 0 non-GET requests (0 bytes uploaded), 0 overflow (desktop/mobile EN+ZH), 0 To-C AI jargon, transparent white PNG + invalid .txt error + dHash guard + $2/$3/$5 card/postcard PNG exports + mobile ZH single-line close button verified!"
    );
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
