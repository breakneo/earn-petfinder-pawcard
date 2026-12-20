# PROGRESS — PawCard (earn-petfinder-pawcard)

- **Selected Concept**: 方案 A+（PawCard 活体藏卡 + 迷你云客厅）
- **Linear**: NEO-164 (Parent: NEO-25)
- **Orca Item**: #347
- **Competition Deadline**: 2027-02-28 23:59 UTC (2027-03-01 07:59 BJT)
- **Active Branch**: `breakneo/r2-oracle-fixes`

## Milestones
- [x] Pre-dev prep pack, rules audit, Discussion #769579 check (2026-12-20)
- [x] Repo created & private GitHub backup initialized (2026-12-20)
- [x] **Phase 1**: PRD, Submission Checklist, leakage-safe ML training/eval pipeline + Kaggle Notebook template + unit tests, and working zero-backend Web MVP vertical slice (`web/`) (2026-12-20)
- [x] **Phase 1.5**: Kaggle account Join & starter data verification (`bot:Trinity`) + real dataset training run (`https://www.kaggle.com/code/breakneo/pawcard-training-eval`) — real weights (`real_kaggle_starter`, `2,768 bytes`) & eval report integrated verbatim (2026-12-20)
- [x] **Phase 2**: Cozy Living Room roommate distinction & warm props, full EN/ZH bilingual parity, uploaded photo circular/rounded framing & PNG export, real PNG upload + dHash duplicate guard E2E smoke test, and 1,467-word Kaggle Writeup draft (`docs/WRITEUP_DRAFT.md`) (2026-12-20)
- [ ] **Phase 3**: `bot:Oracle` UX gate review & fixes
- [ ] **Phase 4**: Deploy live static demo (Cloudflare/GitHub Pages), record <=3 min YouTube video, finalize Writeup, open-source MIT + CC BY 4.0, submit via `bot:Trinity`

## Phase 1 Delivered & Verified (2026-12-20)

### 1. Product & Competition Docs (`docs/`)
- `docs/PRD.md`: Main Track + Premium Feature + Budget Deployment design, core loop, Rule 4b safety boundary, anti-fraud architecture, `$0.05–$0.35 / 1,000 MAU` unit economics, 5-judge lens mapping, and `<= 3:00` demo video storyboard.
- `docs/SUBMISSION_CHECKLIST.md`: Kaggle Writeup (`<= 1,500` words) budget, Public Notebook, Live Demo, YouTube video, MIT + CC BY 4.0 post-competition open-source plan, and Superteam Earn Proof of Work draft (`hi@breakneo.cv`).

### 2. ML Pipeline & Kaggle Notebook (`ml/`)
- `ml/synthetic_data.py`: Strictly schema-aligned synthetic smoke fixtures (`petfinder-adoption-prediction` + `petfinder-pawpularity-score`), clearly marked `synthetic_smoke_fixture`.
- `ml/train_eval.py`: Auto-detects real starter CSVs (`data/raw/` or `/kaggle/input/`) or runs offline with `--synthetic`; enforces 5-fold `GroupKFold(RescuerID)` with zero-leakage assertion; benchmarks `dummy_prior` vs `linear_multinomial` vs `boosted_trees` (QWK, Macro-AUC, Multi-class & Urgent-Class-4 Brier); subgroup fairness audit (senior/dark/size/health); 12-flag composition weights; cosine + urgency lookalike ranking; 64-bit dHash helper; 1,500-trial Monte Carlo fundraising simulation; exports `< 4 KB` pure JSON weights (`ml/artifacts/pawcard_weights.json`, synced to `web/src/data/pawcard_weights.json`).
- `ml/build_notebook.py` → `ml/notebooks/pawcard_training_eval.ipynb`: Upload-ready Kaggle Notebook (`nbformat` v4).
- `ml/tests/test_pipeline.py`: 8/8 tests passed (`exit 0`).

**Synthetic Smoke Verification Snapshot (NOT real competition scores)**:
- `python3 ml/train_eval.py --synthetic` (`exit 0`, pure Python stdlib backend):
  - `dummy_prior`: QWK `0.0000` | Macro-AUC `0.4533` | Brier `0.7809`
  - `linear_multinomial`: QWK `0.5473` | Macro-AUC `0.7301` | Brier `0.6969` | Urgent-AUC `0.8935`
  - `boosted_trees`: QWK `0.1886` | Macro-AUC `0.6350` | Brier `0.7439` | Urgent-AUC `0.7426`
  - Fairness gap exposed: `senior_vs_young=+0.3645`, `dark_vs_nondark=+0.1391`
  - Monte Carlo Base (`1,000 MAU`): PawCard p50 `$150.55` vs Direct Donate `$65.78` (`2.29x` uplift) at `$0.05–$0.35` monthly infra cost
  - Exported `pawcard_weights.json`: `3,221 bytes` (`< 100 KB` budget)

### 3. Zero-Backend Web Vertical Slice (`web/`)
- Vite + React + TypeScript (`npm run build` clean `exit 0`, `94.95 kB` gzip JS + `4.03 kB` gzip CSS).
- **PawCard Studio**: 4 original presets (`Mochi`, `Soot`, `Biscuit`, `Pebble`) + local drag-and-drop photo analyzer (`0` bytes uploaded, coat palette + luminance/contrast/framing/sharpness + local 64-bit dHash dedup), 3 personality sliders (`Goofy`, `Shy`, `Cuddly`), animated breathing/blinking/tail-wagging SVG card, plain-language Photo Tips, and 1-click high-res PNG keepsake export.
- **Lookalike Shelter Buddy**: 8 original illustrative profiles (`Illustrative demo profile · No competition dataset rows`), real-time coat + trait + calibrated urgency matching, live itemized care goals.
- **Mini Cozy Living Room**: 2D HTML5 Canvas emergent micro-world (4 pets with autonomous FSM: wander/greet/chase/nap/snack/window-watch + pairwise anti-overlap spacing), interactive Offer Treat / Gentle Pat / Toss Feather Toy / Rainy Evening Lamp toggle, instant `$3` / `$5` decor & lantern unlocks, and live Room Postcard PNG snapshot.
- **Micro-Payment Sandbox & Judge Transparency**: `$2 / $3 / $5` pure-digital sandbox (no real charge) with instant visual unlocks + directed care ledger, plus native `<dialog closedby="any">` `Impact & Cost` modal (`$0.05–$0.35 / 1,000 MAU`, live dHash duplicate-guard demo, privacy pledge).
- **Headless Chromium Smoke Check (`npm run smoke`, `exit 0`)**: Verified `0` console/page errors, `0` horizontal overflow on desktop (`1440x900`) and mobile (`390x844`), `0` To-C `AI`/ML jargon leaks, and 5 visual verification screenshots saved to `docs/screenshots/`.

## Phase 2 Delivered & Verified (2026-12-20)

### 1. Visual & Interactive Polish (`web/src/`)
- **Cozy Living Room Distinction & Props (`web/src/components/CozyLivingRoom.tsx`)**: Added deterministic per-pet visual profiles (`collar`, `earStyle`, `marking`, `tailStyle`, `eyeIris`) so `Soot` (pointed coral-tinted ears, coral collar + golden bell, white paw mittens, amber eyes, sleek curved tail) and `Charcoal` (rounded silver-tufted senior ears, meadow bowtie, silvery elder eyebrows, cream chest locket, sage-gold eyes, fluffy white-tipped plume tail) and every roommate are unmistakably distinct. Added restrained warm stationery props: low wooden bookshelf with pastel books and top perch cushion, compact sisal cat tree with swaying pom-pom, windowsill terracotta succulent, soft linen throw pillow, and a delicate dotted arc trail behind the bouncing feather toy.
- **Bilingual EN / 中文 Completeness**: Eliminated remaining untranslated English strings across presets (`nameZh`/`sourceLabelZh`), shelter buddy regions (`shelterRegionZh`), living room canvas bubbles and moment logs (`BilingualText`), sandbox ledger rows, upload notices, anti-fraud alerts, and `Impact & Cost` modal—strictly preserving zero `AI`/ML jargon in consumer UI.
- **Uploaded Photo Framing & PNG Export (`LivePetCard.tsx`, `PawCardStudio.tsx`, `cardExport.ts`)**: Added `Rounded frame` / `Circle portrait` toggle and `Restore illustration` switch right below the live card once a local photo is loaded; reset `<input type="file">` value on change so repeat uploads of the same file always trigger dHash verification; updated `cardExport.ts` with center-crop cover math, circular/rounded portrait framing, seasonal blossom border, Guardian Wax Seal, and EN/ZH localization.

### 2. Real File Upload & dHash Anti-Fraud E2E Smoke Test (`web/scripts/smoke_check.mjs`)
- Added zero-dependency pure-Node RGBA PNG fixture generator producing two original local test images (`Marmalade-Warm.png` & `Midnight-Soot.png`).
- Real `input[type="file"]` E2E assertions: ① warm PNG upload renders `.pawcard-user-photo`, activates circular frame toggle, and exports PNG cleanly; ② re-uploading the exact same PNG triggers local dHash duplicate guard (`distance 0 <= 6`) and increments `duplicatesBlocked`; ③ dark contrast PNG updates dominant coat swatch and activates low-light window photo tip; ④ `Restore illustration` clears preview cleanly; ⑤ Chinese mode passes full zero-English-leak, zero-AI-jargon, and zero-overflow checks on desktop and Impact dialog; ⑥ mobile (`390x844`) passes zero-overflow and room interaction checks.
- Saved 8 screenshots to `docs/screenshots/` (including new `desktop-uploaded-photo.png`, `desktop-zh.png`, `mobile-cozy-room.png`) with `--mute-audio` and `window.speechSynthesis.speak` silence patch.

### 3. Kaggle Writeup Draft (`docs/WRITEUP_DRAFT.md`)
- Authored full 5-dimension Writeup (`30% DS / 30% Impact / 20% UX / 10% Cost / 10% Video`) tailored to all 5 judge perspectives.
- **Verified Exact Word Count**: `1,467` words (`wc -w`) / `1,427` alphanumeric words — strictly within the `1,350–1,480` target and `< 1,500` Kaggle limit.
- All real-dataset metrics are explicitly marked `[PENDING_REAL_KAGGLE_RUN]` (zero synthetic smoke figures reported as real competition results).

### 4. Verification Results
- `python3 -m unittest discover -s ml/tests -v`: `8/8` passed (`exit 0`).
- `cd web && npm run build`: clean TypeScript + Vite build (`exit 0`, `99.20 kB` gzip JS + `4.19 kB` gzip CSS).
- `cd web && npm run smoke`: `PASS` (`exit 0`, `0` errors, `0` overflow EN/ZH desktop + mobile, `0` To-C AI jargon, real PNG upload + dHash guard verified, `8` screenshots saved).

## Phase 2.5 Delivered & Verified — Real Kaggle Weights & Empirical Writeup (2026-12-20)

### 1. Verbatim Real Kaggle Artifacts (`real_kaggle_starter`)
- Copied verbatim from `/Users/neo/.orca/bots/trinity/memory/pawcard-kaggle-run/` (SHA-256 verified, zero numerical tampering):
  - `ml/artifacts/pawcard_weights.json` & `web/src/data/pawcard_weights.json` (`2,768 bytes`, `2.7 KB`, `< 100 KB` budget, `"data_source": "real_kaggle_starter"`).
  - `ml/artifacts/eval_report.json` (`1,602 bytes`, `14,993` adoption rows / `5,595` rescuer groups / `9,912` Pawpularity photo rows, 5-fold `GroupKFold(RescuerID)`).
- **Real OOF Benchmark (`eval_report.json`)**:
  - `dummy_prior`: QWK `0.0000` | Macro-AUC `0.4759` | Multi-class Brier `0.7591` | Urgent Class-4 AUC `0.4732`
  - `linear_multinomial` (browser export): QWK `0.1513` | Macro-AUC `0.6052` | Multi-class Brier `0.7377` | Urgent Class-4 AUC `0.6602`
  - `boosted_trees` (LightGBM): QWK `0.1963` | Macro-AUC `0.6154` | Multi-class Brier `0.7312` | Urgent Class-4 AUC `0.7044`
- **Empirical Fairness & 12-Flag Composition Insights**:
  - `health_issue` (`n=515`): `35.92%` slow rate (pred `34.50%`) → boost `1.25x`
  - `senior_gt36m` (`n=958`): `34.03%` vs `kitten_puppy_le6m` (`n=10,214`): `21.92%` (`+12.11 pp` gap) → boost `1.121x`
  - `dark_coat` (`n=7,427`): `28.10%` vs `non_dark_coat` (`n=7,566`): `27.89%` (`+0.21 pp` empirical gap, correcting "black pet syndrome" assumption) → boost `1.002x`
  - Composition weights (`intercept: 38.039`): `Blur: -1.8887`, `Accessory: +1.0848`, `Group: +1.0087`, `Face: +0.5590`.

### 2. Web Integration & Judge Transparency (`web/src/`)
- Verified `matcher.ts` and `photoAnalyzer.ts` numerical stability across all 8 illustrative shelter companions (`clamped urgency` `[0.298..0.980]`, zero `NaN` / out-of-bounds).
- Updated `ImpactDialog.tsx` (EN/ZH judge transparency modal) to display `real_kaggle_starter`, `14,993` rows / `5,595` rescuers / `9,912` photo rows, `LightGBM QWK 0.1963` / `Urgent AUC 0.7044` / `Brier 0.7312`, and empirical fairness gaps—while keeping consumer main screens strictly free of `AI`/ML jargon.

### 3. Competition Writeup Updated (`docs/WRITEUP_DRAFT.md`)
- Replaced all `[PENDING_REAL_KAGGLE_RUN]` placeholders with exact real Kaggle Notebook metrics, empirical fairness insights, 12-flag weights, and Kaggle Notebook URL (`https://www.kaggle.com/code/breakneo/pawcard-training-eval`).
- Preserved `[PENDING_PHASE4_DEPLOY]` solely for Live Demo URL and `<= 3:00` YouTube URL.
- **Verified Exact Word Count**: `1,420` words (`wc -w`, strictly `<= 1,480`).

### 4. Verification Results & Test-Isolation Guard
- Hardened `ml/train_eval.py` (`sync_web` defaults `False` and refuses to downgrade `real_kaggle_starter` weights with synthetic fixtures) + added regression assertion in `ml/tests/test_pipeline.py` so offline `unittest` runs never overwrite real production web weights.
- `python3 -m unittest discover -s ml/tests -v`: `8/8` passed (`exit 0`, real `web/src/data/pawcard_weights.json` byte-for-byte intact).
- `cd web && npm run build`: clean TypeScript + Vite production build (`exit 0`, `99.91 kB` gzip JS + `4.20 kB` gzip CSS).
- `cd web && npm run smoke`: `PASS` (`exit 0`, `0` errors, `0` overflow EN/ZH desktop + mobile, `0` To-C AI jargon, EN/ZH ImpactDialog real Kaggle stats verified, real PNG upload + dHash guard verified, `8` screenshots refreshed).

## R1 → R2 Oracle UX Gate Fixes (`breakneo/r2-oracle-fixes`, 2026-12-20)

| Defect | Severity | Root Cause & Fix Applied | Files Touched |
| :--- | :---: | :--- | :--- |
| `BUG-01` | **P1** | Bounded footer text (`17px`/`22px` + `maxWidth=684`), enlarged Guardian Wax Seal (`r=60/50`) with `12.5px` EN / `14px` ZH text, skipped `t.value <= 0` bar fills & clamped rounded-rect radii, confined seasonal blossom petals to safe portrait-stage/bottom corners (0 overlap on title/swatches), and upgraded exported canvas pet illustration (tail, outlined paws, inner ears, forehead curve, whiskers, tongue). | `web/src/lib/cardExport.ts`, `web/src/components/LivePetCard.tsx`, `web/src/styles.css` |
| `BUG-02` | **P1** | Replaced `$3` dual-pet wall art black dots with a warm-matted dual-pet bust portrait (coat colors, collars/bowties, ears, iris/highlights, elder brows, vector coral heart); split left potted monstera leaves (plus windowsill succulent & cloud) into independent non-self-intersecting paths with veins & rimmed pot; upgraded `$3` cushion with shadow, gradient, stitched piping, tuft creases & center button. | `web/src/components/CozyLivingRoom.tsx` |
| `BUG-03` | **P1** | Composited uploaded images onto `#FBFBF7` warm cream paper before JPEG preview, dHash, luminance & edge calculations while alpha-weighting coat color sampling (transparent white-fur PNGs now yield bright warm off-white palette & zero false low-light tips); routed non-image / decode failures through `uploadNotice` with `is-error` (`role="alert"`) clearing old success notices immediately in EN/ZH. | `web/src/lib/photoAnalyzer.ts`, `web/src/App.tsx`, `web/src/components/PawCardStudio.tsx`, `web/src/styles.css` |
| `BUG-04` | **P2** | Trimmed `docs/WRITEUP_DRAFT.md` to `1,291` words (`wc -w`) / `1,439` stripped-Markdown words (all `<= 1,460`, safely below `1,500`); accurately scoped frontend `composition_12flag` usage to `Blur < 0` with collinearity explanation for `Subject Focus` & `Eyes`; clarified Urgent-AUC raw ratio (`93.7%`) and lift-above-0.50 retention (`78.4%`); aligned PRD, Writeup & SupportSandbox rail fee formula (`2.4% + $0.18`: `$0.23 / $0.25 / $0.30`). | `docs/WRITEUP_DRAFT.md`, `docs/PRD.md`, `web/src/components/SupportSandbox.tsx` |
| `BUG-05` | **P2** | Added `white-space: nowrap; flex-shrink: 0` to `ImpactDialog` close button (`390×844` ZH single-line verified), widened `.lookalike-actions` (`440px` + `text-wrap: balance`) to eliminate desktop `keepsake` orphan wrap, and added treat-to-pill clearance offsets & spacing in `CozyLivingRoom`. | `web/src/components/ImpactDialog.tsx`, `web/src/components/CozyLivingRoom.tsx`, `web/src/styles.css` |

### R2 Verification Snapshot (All Exit Code `0`)
- `python3 -m unittest discover -s ml/tests -v`: `8/8` passed (`exit 0`); `ml/artifacts/pawcard_weights.json` == `web/src/data/pawcard_weights.json` (`2,768 bytes`, untouched).
- `cd web && npm run build`: clean TypeScript + Vite production build (`exit 0`, `102.41 kB` gzip JS + `4.30 kB` gzip CSS).
- `cd web && npm run smoke`: `PASS` (`exit 0`, muted Playwright `--mute-audio` + silenced `speechSynthesis`):
  - `0` console/page errors, `0` non-GET requests (`0` bytes uploaded), `0` horizontal overflow (desktop & mobile, EN & ZH), `0` To-C `AI`/ML jargon leaks;
  - Transparent white-fur PNG upload → bright warm cream swatch + zero low-light false tip;
  - `.txt` non-image upload → `.upload-notice.is-error[role="alert"]` shown, old success text cleared;
  - Duplicate dHash guard (`distance 0 <= 6`) + `$2/$3/$5` sandbox ledger fees (`$0.23`, `$0.25`, `$0.30`);
  - Real downloaded PNG exports saved & visually audited: `docs/screenshots/export-card-all-perks.png`, `docs/screenshots/export-card-circle-photo.png`, `docs/screenshots/export-room-postcard.png`, `docs/screenshots/desktop-studio-all-perks.png`, `docs/screenshots/mobile-zh-impact-dialog.png`;
  - Mobile `390×844` ZH `ImpactDialog` close button verified single-line (`height <= 44px`, `lineCount === 1`).
- `docs/WRITEUP_DRAFT.md` word count: `1,291` (`wc -w`) / `1,439` (Markdown-symbol stripped) / `1,278` (clean plain text) — all `<= 1,460`.

## Remaining Handoff Checklist (Phase 3–4)
1. **UX Gate R2 (`Phase 3`)**: Merge `breakneo/r2-oracle-fixes` and submit to `bot:Oracle` for R2 re-verification.
2. **Final Deploy & Submission (`Phase 4`)**: Replace `[PENDING_PHASE4_DEPLOY]` links in `docs/WRITEUP_DRAFT.md` with public Cloudflare/GitHub Pages URL and `<= 3:00` YouTube walkthrough URL; publish MIT + CC BY 4.0 licenses.
