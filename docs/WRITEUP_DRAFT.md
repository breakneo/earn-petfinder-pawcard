# PawCard: Turning Everyday Pet Photos into Zero-Backend Fundraising for Overlooked Shelter Companions

**Contact:** `hi@breakneo.cv` | **Tracks:** Main Track, Premium Feature, Budget Deployment
**Links:** Live Demo `[PENDING_PHASE4_DEPLOY]` | Kaggle Notebook `https://www.kaggle.com/code/breakneo/pawcard-training-eval` | GitHub `breakneo/earn-petfinder-pawcard` (MIT + CC BY 4.0 upon submission) | Video (`<=3:00`) `[PENDING_PHASE4_DEPLOY]`

## 1. Problem & Real-World Shelter Impact (30% Impact)

Animal welfare fundraising faces two chronic bottlenecks. First, cold donation forms struggle to convert casual visitors: clicking a generic "Donate $10" button creates friction and rarely sparks organic sharing. Second, shelter visibility skews toward young, brightly photographed animals. Senior pets and companions needing medical care wait longest for placement, even though modest grants—vaccines, spay/neuter vouchers, and 14-day nutrition packs—directly accelerate adoption.

**PawCard** turns everyday pet affection into warm micro-fundraising for high-urgency shelter companions without adding rescue overhead. Visitors upload any local pet photo (or try four original studio presets) to craft a living collectible keepsake card, receive plain-language photography tips, meet a **Lookalike Shelter Buddy** matching coat palette and temperament, and enter an interactive **Mini Cozy Living Room** where both pets hang out together.

Instead of cold charity prompts, PawCard offers pure-digital micro-upgrades (`$2` Seasonal Blossom Frame, `$3` Multi-Pet Cozy Pack with dual-pet wall portrait and plush decor, `$5` 30-Day Guardian Stamp Set with glowing lantern) unlocking instant visual delight across card and room. Because every perk is 100% digital, shelters carry zero inventory or shipping costs. A directed ledger itemizes payment-rail fees, amortized hosting (`<$0.001/txn`), and net care funding.

To quantify fundraising impact, a 1,500-trial Monte Carlo simulation compares PawCard's `$2/$3/$5` digital-keepsake funnel (including organic sharing) against a plain `$10` donate button per `1,000 MAU`. Across Conservative, Base, and Optimistic scenarios, median net shelter funding reaches `$64.07`, `$150.55`, and `$289.41` versus `$28.17`, `$65.78`, and `$112.60` (`2.27x-2.57x` modeled uplift) at `$0.05-$0.35` monthly infrastructure cost.

Anti-fraud and compliance safeguards are built in:
- **64-bit Perceptual dHash Guard:** Uploaded photos hash locally in-browser; exact or near-duplicates (Hamming distance `<=6`) are blocked immediately alongside a token-bucket rate limiter (six new mints per ten minutes).
- **Rule 4b & Platform Compliance:** Official Kaggle starter datasets remain strictly inside offline Kaggle Notebook training and evaluation. The public demo bundles zero competition photos or raw rows; all demo shelter profiles are original illustrative companions. PawCard never scrapes `PetFinder.my` and routes production payouts exclusively to verified rescuer manifests.

## 2. Data Science Rigor, Calibration & Fairness Audit (30% Data Science)

All predictive modeling runs in our reproducible Kaggle Notebook (`https://www.kaggle.com/code/breakneo/pawcard-training-eval`, backed by `ml/train_eval.py`) directly on the official `petfinder-adoption-prediction` (`14,993` listings across `5,595` unique rescuers) and `petfinder-pawpularity-score` (`9,912` photo metadata rows) datasets (`data_source: "real_kaggle_starter"`).

### Leakage-Safe Validation
Shelter listings cluster strongly by rescuer: prolific shelters upload dozens of animals sharing lighting, caption templates, and intake velocity. Standard random K-fold splits leak rescuer identity across folds and inflate scores. PawCard enforces strict **5-fold `GroupKFold` grouped on `RescuerID`** (`5,595` groups), verified by an automated zero-overlap assertion guaranteeing no `RescuerID` ever spans both training and validation splits.

### Model Benchmark & Calibration
We benchmark three model families on identical out-of-fold (OOF) splits—`dummy_prior`, regularized `linear_multinomial` logistic regression (exported for `<3 KB` browser inference), and `boosted_trees` (LightGBM)—tracking Quadratic Weighted Kappa (QWK) for ordinal `AdoptionSpeed`, Macro One-vs-Rest AUC across all five speed classes, Multi-class Brier score for probability calibration, and Urgent-Class-4 (`AdoptionSpeed==4`, unplaced after `100` days) ROC-AUC:

- **`dummy_prior`:** OOF QWK `0.0000`, Macro OvR AUC `0.4759`, Multi-Class Brier `0.7591`, Urgent Class-4 AUC `0.4732`.
- **`linear_multinomial`:** OOF QWK `0.1513`, Macro OvR AUC `0.6052`, Multi-Class Brier `0.7377`, Urgent Class-4 AUC `0.6602`.
- **`boosted_trees` (LightGBM):** OOF QWK `0.1963`, Macro OvR AUC `0.6154`, Multi-Class Brier `0.7312`, Urgent Class-4 AUC `0.7044`.

LightGBM improves QWK by `+0.0450`, Urgent-Class-4 AUC by `+0.0442`, and Multi-class Brier by `-0.0065` over the linear baseline, while the compact linear model captures `94%` of LightGBM's urgent-pet discrimination inside `2.7 KB` of zero-dependency JSON for browser matching.

### Subgroup Fairness & Photography Cues
Auditing real OOF disparities on `n=14,993` listings uncovered an important empirical correction to common shelter assumptions. Contrary to conventional "black pet syndrome" intuition, `dark_coat` (`n=7,427`, actual slow rate `28.1%`, predicted `28.2%`) and `non_dark_coat` (`n=7,566`, actual `27.9%`, predicted `28.4%`) differ by only **`+0.21 pp`**. By contrast, **age and health needs** drive large, concrete placement gaps: `senior_gt36m` (`n=958`, actual slow rate `34.0%`, predicted `34.4%`) lags `kitten_puppy_le6m` (`n=10,214`, actual `21.9%`, predicted `22.5%`) by **`+12.1 pp`**, and `health_issue` pets (`n=515`) experience a **`35.9%`** slow-adoption rate (predicted `34.5%`). Predicted urgent probabilities stay within `1.5 pp` of observed slow rates across every audited subgroup. Following empirical evidence rather than stereotypes, PawCard sets data-derived visibility boosts to `health_issue: 1.25x` and `senior_gt36m: 1.121x` while keeping `dark_coat` near-neutral at `1.002x`, blended with RGB coat proximity and temperament cosine similarity.

In parallel, we fit an interpretable ridge-regularized linear model over the 12 binary composition flags in `petfinder-pawpularity-score` (`n=9,912`, intercept `38.039`). Real data confirms `Blur` carries the steepest negative penalty (`-1.8887`, alongside `Subject Focus: -1.2283` and `Info: -0.4052`), while `Accessory` (`+1.0848`), `Group` (`+1.0087`), and clear `Face` visibility (`+0.5590`) contribute positively. These weights directly drive plain-language browser tips for focus steadiness, window light, contrast, and ear framing. All scalers, class weights, fairness boosts, and 12-flag weights export verbatim into `pawcard_weights.json` (`2,768 bytes`, `2.7 KB`, far below our `100 KB` budget).

## 3. Consumer Product & Tactile Experience (20% UX)

Nonprofit tools rarely sustain attention when they feel like clinical dashboards. PawCard embraces a sunlit botanical stationery aesthetic crafted for everyday pet parents, featuring seamless English and Chinese (`EN/中文`) localization and **zero technical jargon** on consumer screens—terms such as `AI`, `ONNX`, `LightGBM`, `neural`, or `inference` are strictly excluded from user-facing copy and verified automatically.

- **Two-Second Onboarding & Privacy-First Framing:** Visitors without a photo can start immediately with four presets (`Mochi`, `Soot`, `Biscuit`, `Pebble`). Local uploads process strictly inside an in-browser `<canvas>` (`0` bytes uploaded): coat palette, luminance, RMS contrast, sharpness, center balance, and 64-bit dHash run in milliseconds. Users toggle rounded stationery or circular portrait frames, restore illustrations anytime, and export crisp PNG keepsake cards preserving their photo, seasonal border, and Guardian Wax Seal.
- **Living Card & Emergent Mini Cozy Living Room:** Three sliders (`Goofy`, `Shy`, `Cuddly`) drive live breathing, blinking, ear tilt, cheek blush, and tail wagging while steering autonomous behaviors (`wander`, `greet`, `chase_toy`, `nap`, `snack`, `window_watch`) in a 2D HTML5 Canvas room. Each roommate displays distinct collars, bowties, ear shapes, elder silver brows, coat markings, and tail silhouettes amid warm props (bookshelf, sisal perch, succulent, linen pillow). Visitors offer treats, pat pets, toss a feather toy with an arc trail, toggle a rainy-evening lamp, and save room postcards.

## 4. Ultra-Low-Cost Budget Deployment (10% Cost)

Resource-constrained shelters cannot afford GPU servers or metered vision APIs. PawCard removes backend compute entirely through a zero-backend static architecture:

- **Static Web Hosting & Global CDN:** Cloudflare Pages or GitHub Pages free tier (`$0.00/month`).
- **Image Analysis, Perceptual dHash & Lookalike Matching:** 100% client-side HTML5 Canvas and JavaScript using `2.7 KB` JSON weights (`$0.00/month`, zero GPU servers, zero photo egress).
- **Optional Verified Receipt Counter:** Cloudflare Workers free tier (`100k req/day`, `$0.00-$0.10/month`) for real-money Stripe or Malaysian FPX webhook counting.
- **Amortized Domain & DNS:** Single `.org`/`.cv` domain (`~$12/year`), amortized to `$0.05-$0.25` per `1,000 MAU` and scaling toward `$0.01` at higher traffic.
- **Total Operating Cost:** **`$0.05-$0.35` per `1,000 MAU`** (`<0.25%` infrastructure overhead), ensuring nearly all net digital proceeds after standard payment-rail fees reach verified shelter care goals while eliminating user photo storage and privacy liability.

## 5. Demo Video, Verification & Open-Source Reproducibility (10% Video)

Our `<=3:00` YouTube walkthrough (`[PENDING_PHASE4_DEPLOY]`) follows six focused beats: (1) contrasting cold donation forms against PawCard's living keepsake card (`0:00-0:25`); (2) dropping a local photo, toggling circular/rounded frames, tuning personality sliders, reading plain-language photo tips, and exporting a PNG card (`0:25-0:55`); (3) meeting the matched long-stay shelter lookalike and itemized care goals (`0:55-1:25`); (4) interacting inside the Mini Cozy Living Room with treats, feather toy arc trail, rainy lamp, and room postcard export (`1:25-2:00`); (5) triggering `$2` and `$5` sandbox digital keepsakes to demonstrate instant visual unlocks and directed shelter ledger updates (`2:00-2:35`); and (6) inspecting the judge `Impact & Cost` modal alongside our `GroupKFold` fairness summary and `$0.05-$0.35 / 1,000 MAU` cost sheet (`2:35-3:00`).

Engineering reliability is backed by automated Python ML unit tests (`GroupKFold` zero-leakage, calibration, fairness, dHash, and `<100 KB` export bounds), a zero-warning TypeScript/Vite production build, and headless desktop and mobile browser smoke checks verifying real PNG upload, duplicate dHash interception, bilingual parity, zero horizontal overflow, and zero console errors. At final competition submission, all source code will be open-sourced under the **MIT License** and documentation plus original artwork under **CC BY 4.0**.
