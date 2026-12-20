import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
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

async function run() {
  fs.mkdirSync(SHOTS_DIR, { recursive: true });
  const { server, url } = await startStaticServer();
  const executablePath = findChromiumExecutable();

  const browser = await chromium.launch({
    executablePath,
    headless: true,
    args: ["--mute-audio", "--no-sandbox"],
  });

  const errors = [];

  try {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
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

    // 2. Audit To-C text for zero forbidden AI / ML jargon
    const bodyText = await page.evaluate(() => document.body.innerText);
    const forbiddenMatches = bodyText.match(/\b(AI|ONNX|LightGBM|machine learning|neural|inference)\b/gi);
    if (forbiddenMatches && forbiddenMatches.length > 0) {
      throw new Error(`Forbidden To-C technical term leaked on main page: ${forbiddenMatches.join(", ")}`);
    }

    // 3. Check desktop horizontal overflow
    const desktopOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    if (desktopOverflow) {
      throw new Error("Horizontal overflow detected on 1440x900 desktop viewport!");
    }

    // 4. Interactive flow: switch preset to Soot, interact with Cozy Room, unlock $2 + $5 tiers
    await page.getByRole("radio", { name: "Soot" }).click();
    await page.waitForTimeout(200);

    await page.locator("#room").scrollIntoViewIfNeeded();
    await page.getByRole("button", { name: "Offer treat" }).click();
    await page.getByRole("button", { name: "Rainy evening lamp" }).click();
    await page.waitForTimeout(450);

    await page.locator("#support").scrollIntoViewIfNeeded();
    await page.getByRole("button", { name: /Try \$2 upgrade/i }).click();
    await page.getByRole("button", { name: /Try \$5 upgrade/i }).click();
    await page.waitForTimeout(300);

    // Verify ledger populated
    const ledgerRows = await page.locator(".ledger-table tbody tr").count();
    if (ledgerRows !== 2) {
      throw new Error(`Expected 2 sandbox ledger rows after unlocking $2 and $5, got ${ledgerRows}`);
    }

    // Scroll back to Cozy Room to capture unlocked lantern + rainy evening scene
    await page.locator("#room").scrollIntoViewIfNeeded();
    await page.waitForTimeout(350);
    await page.screenshot({ path: path.join(SHOTS_DIR, "desktop-cozy-room.png") });

    // Capture Support Sandbox + Ledger
    await page.locator("#support").scrollIntoViewIfNeeded();
    await page.waitForTimeout(250);
    await page.screenshot({ path: path.join(SHOTS_DIR, "desktop-sandbox.png") });

    // Open Impact & Cost modal, test duplicate guard simulation, screenshot, and close
    await page.getByRole("button", { name: "Impact & Cost" }).click();
    await page.waitForTimeout(250);
    await page.getByRole("button", { name: /Simulate duplicate upload check/i }).click();
    await page.waitForTimeout(200);
    await page.screenshot({ path: path.join(SHOTS_DIR, "desktop-impact-dialog.png") });
    await page.getByRole("button", { name: "Close" }).click();
    await page.waitForTimeout(150);

    // 5. Mobile 390x844 check
    const mobileContext = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await mobileContext.addInitScript(() => {
      if ("speechSynthesis" in window && window.speechSynthesis) {
        window.speechSynthesis.speak = (u) => {
          if (u && typeof u.onend === "function") setTimeout(() => u.onend(new Event("end")), 0);
        };
      }
    });
    const mPage = await mobileContext.newPage();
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

    if (errors.length > 0) {
      throw new Error(`Browser console/page errors:\n${errors.join("\n")}`);
    }

    console.log("[PawCard Smoke] PASS — 0 errors, 0 overflow (desktop+mobile), 0 To-C AI jargon, 5 screenshots saved to docs/screenshots/");
  } finally {
    await browser.close();
    server.close();
  }
}

run().catch((err) => {
  console.error("[PawCard Smoke] FAIL:", err);
  process.exit(1);
});
