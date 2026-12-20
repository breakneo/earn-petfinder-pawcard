# PawCard: Turning Everyday Pet Photos into Zero-Backend Fundraising for Overlooked Shelter Companions

**Contact:** `hi@breakneo.cv` | **Tracks:** Main Track, Premium Feature, Budget Deployment
**Links:** Live Demo `[PENDING_PHASE4_DEPLOY]` | Public Kaggle Notebook `[PENDING_REAL_KAGGLE_RUN]` | GitHub `breakneo/earn-petfinder-pawcard` (MIT + CC BY 4.0 upon submission) | Video (`<=3:00`) `[PENDING_PHASE4_DEPLOY]`

## 1. Problem & Real-World Shelter Impact (30% Impact)

Animal welfare fundraising suffers from two chronic bottlenecks. First, cold donation forms struggle to convert casual visitors: asking pet lovers to click a generic "Donate $10" button creates friction and rarely sparks organic sharing. Second, shelter visibility skews heavily toward young, brightly photographed animals. Senior pets, dark-coated cats and dogs, larger adult mixes, and animals needing minor medical care wait longest for placement, even though modest targeted grants—vaccines, spay/neuter vouchers, and 14-day nutrition packs—directly accelerate adoption.

**PawCard** transforms everyday affection for household pets into warm, repeatable micro-fundraising for high-urgency shelter companions without adding administrative overhead to rescues. Visitors upload any local pet photo (or pick one of four original studio presets) and immediately craft a living collectible keepsake card, receive plain-language photography tips, meet a **Lookalike Shelter Buddy** matching their pet's coat palette and temperament, and step into an interactive **Mini Cozy Living Room** where both pets hang out together.

Instead of requesting cold charity, PawCard offers pure-digital micro-upgrades (`$2` Seasonal Blossom Frame, `$3` Multi-Pet Cozy Pack with dual-pet wall portrait and plush decor, and `$5` 30-Day Guardian Stamp Set with glowing room lantern) that unlock instant visual delight on both the keepsake card and living room. Because every perk is 100% digital, shelters carry zero inventory, zero warehousing, and zero shipping costs. A transparent directed ledger displays estimated payment-rail fees, amortized hosting (`<$0.001/txn`), and net funding directed to itemized care goals for the matched pet.

To evaluate fundraising impact quantitatively, our offline pipeline includes a 1,500-trial Monte Carlo simulator comparing PawCard's `$2/$3/$5` digital-keepsake funnel (including organic keepsake sharing) against a plain `$10` donate button across Conservative, Base, and Optimistic conversion scenarios. Real-data-calibrated uplift projections remain `[PENDING_REAL_KAGGLE_RUN]` pending execution on the official Kaggle datasets.

Anti-fraud and compliance safeguards are embedded from day one:
- **64-bit Perceptual dHash Guard:** Every uploaded photo is hashed locally in the browser; exact or near-duplicate uploads (Hamming distance `<=6`) are blocked immediately from inflating card mint counts or referral streaks, backed by a client-side token-bucket rate limiter (maximum six new photo mints per ten minutes).
- **Rule 4b & Platform Compliance:** Official Kaggle starter datasets stay strictly inside offline Kaggle Notebook training and evaluation. The public web demo bundles zero competition photos and zero raw dataset rows; all demo shelter profiles are original procedural companions explicitly labeled as illustrative. PawCard never scrapes `PetFinder.my` and never routes funds to arbitrary user-entered payout links; production payouts map solely to verified rescuer manifests.

## 2. Data Science Rigor, Calibration & Fairness Audit (30% Data Science)

All predictive modeling lives in our reproducible Kaggle Notebook (`ml/notebooks/pawcard_training_eval.ipynb`, powered by `ml/train_eval.py`) using `petfinder-adoption-prediction` and `petfinder-pawpularity-score`.

### Leakage-Safe Validation
Shelter listings cluster strongly by rescuer: prolific shelters upload dozens of animals sharing photography lighting, caption templates, and intake velocity. Standard random K-fold splits leak rescuer identity across folds and artificially inflate scores. PawCard enforces strict **5-fold `GroupKFold` grouped on `RescuerID`**, verified by an automated zero-overlap assertion guaranteeing no `RescuerID` ever spans both training and validation splits.

### Model Benchmark & Calibration
We benchmark three model families on identical out-of-fold (OOF) splits—`dummy_prior`, regularized `linear_multinomial` logistic regression, and `boosted_trees`—tracking five metrics: Quadratic Weighted Kappa (QWK) for ordinal `AdoptionSpeed` ranking, Macro One-vs-Rest AUC across all five speed classes, Multi-class Brier score for probability calibration, and Urgent-Class-4 (`AdoptionSpeed==4`, unplaced after 100 days) AUC and Brier score:

- **`dummy_prior`:** OOF QWK `[PENDING_REAL_KAGGLE_RUN]`, Macro OvR AUC `[PENDING_REAL_KAGGLE_RUN]`, Multi-Class Brier `[PENDING_REAL_KAGGLE_RUN]`, Urgent Class-4 AUC `[PENDING_REAL_KAGGLE_RUN]`, Urgent Class-4 Brier `[PENDING_REAL_KAGGLE_RUN]`.
- **`linear_multinomial`:** OOF QWK `[PENDING_REAL_KAGGLE_RUN]`, Macro OvR AUC `[PENDING_REAL_KAGGLE_RUN]`, Multi-Class Brier `[PENDING_REAL_KAGGLE_RUN]`, Urgent Class-4 AUC `[PENDING_REAL_KAGGLE_RUN]`, Urgent Class-4 Brier `[PENDING_REAL_KAGGLE_RUN]`.
- **`boosted_trees`:** OOF QWK `[PENDING_REAL_KAGGLE_RUN]`, Macro OvR AUC `[PENDING_REAL_KAGGLE_RUN]`, Multi-Class Brier `[PENDING_REAL_KAGGLE_RUN]`, Urgent Class-4 AUC `[PENDING_REAL_KAGGLE_RUN]`, Urgent Class-4 Brier `[PENDING_REAL_KAGGLE_RUN]`.

*(Offline unit tests validate code integrity, leakage assertions, and JSON export bounds on schema-aligned synthetic smoke fixtures only; synthetic numbers are strictly excluded from competition reporting until replaced by the real Kaggle Notebook run.)*

### Subgroup Fairness & Photography Cues
Beyond aggregate accuracy, our evaluation pipeline audits subgroup disparities—actual slow-adoption rate, predicted urgency probability, and subgroup Brier calibration—across four vulnerable dimensions: age (`<=6m`, `7-36m`, `>36m` senior), coat color (`dark/black` vs non-dark), maturity size, and health status (`[PENDING_REAL_KAGGLE_RUN]` for real dataset gaps). From these audited disparities, the pipeline derives bounded fairness visibility boosts (`senior_gt36m`, `dark_coat`, `health_issue`) blended with RGB coat proximity and personality cosine similarity so overlooked companions surface naturally in lookalike matches rather than remaining buried behind puppies.

In parallel, we fit an interpretable ridge-regularized linear model over the 12 binary composition metadata flags from `petfinder-pawpularity-score` (`Eyes`, `Face`, `Near`, `Action`, `Blur`, `Occlusion`, `Info`, and related flags; OOF RMSE and flag weights `[PENDING_REAL_KAGGLE_RUN]`). These interpretable weights guide plain-language browser photography tips covering window light, background contrast, ear framing, and focus stability. Finally, the notebook exports standardized scalers, class weights, fairness boosts, and composition cues into one compact JSON artifact (`pawcard_weights.json`, `3.2 KB`, far below our `100 KB` budget) loaded directly in the browser.

## 3. Consumer Product & Tactile Experience (20% UX)

Nonprofit tools rarely sustain attention when they feel like clinical dashboards. PawCard embraces a sunlit botanical stationery aesthetic crafted for everyday pet parents, featuring seamless English and Chinese (`EN/中文`) localization and **zero technical jargon** on consumer screens—terms such as `AI`, `ONNX`, `LightGBM`, `neural`, or `inference` are strictly excluded from user-facing copy and verified automatically.

- **Two-Second Onboarding & Privacy-First Framing:** Visitors without a pet photo handy can explore immediately via four original presets (`Mochi`, `Soot`, `Biscuit`, `Pebble`). Visitors who drop a local photo process every pixel strictly inside an in-browser `<canvas>` (`0` bytes uploaded): dominant coat palette, luminance, RMS contrast, sharpness, center balance, and 64-bit dHash execute in milliseconds. Users can switch between a rounded stationery mat and a circular portrait cameo, restore the living illustration at any time, and download a crisp PNG keepsake card preserving their uploaded portrait, seasonal blossom border, and Guardian Wax Seal.
- **Living Card & Emergent Mini Cozy Living Room:** Three expressive sliders (`Goofy`, `Shy`, `Cuddly`) animate card breathing, blinking, ear tilt, cheek blush, and tail wagging live while steering autonomous behaviors (`wander`, `greet`, `chase_toy`, `nap`, `snack`, `window_watch`) inside a 2D HTML5 Canvas living room. Every roommate carries distinct visual character—unique collars, bowties, ear shapes, senior silver brows, coat markings, and tail silhouettes—amid cozy props (low wooden bookshelf, sisal cat perch, windowsill succulent, linen throw pillow). Visitors can offer treats, give gentle pats, toss a feather toy leaving a delicate arc trail, toggle a rainy-evening floor lamp, and snap a shareable living-room postcard PNG.

## 4. Ultra-Low-Cost Budget Deployment (10% Cost)

Resource-constrained shelters cannot afford GPU servers or metered vision APIs. PawCard removes backend compute entirely through a zero-backend static architecture:

- **Static Web Hosting & Global CDN:** Cloudflare Pages or GitHub Pages free tier (`$0.00/month`).
- **Image Analysis, Perceptual dHash & Lookalike Matching:** 100% client-side HTML5 Canvas and JavaScript using `<4 KB` JSON weights (`$0.00/month`, zero GPU servers, zero photo egress).
- **Optional Verified Receipt Counter:** Cloudflare Workers free tier (`100k req/day`, `$0.00-$0.10/month`) for real-money Stripe or Malaysian FPX webhook counting.
- **Amortized Domain & DNS:** Single `.org`/`.cv` domain (`~$12/year`), amortized to `$0.05-$0.25` per `1,000 MAU` and scaling toward `$0.01` at higher traffic.
- **Total Operating Cost:** **`$0.05-$0.35` per `1,000 MAU`** (`<0.25%` infrastructure overhead), ensuring nearly all net digital proceeds after standard payment-rail fees reach verified shelter care goals while eliminating user photo storage and privacy liability.

## 5. Demo Video, Verification & Open-Source Reproducibility (10% Video)

Our `<=3:00` YouTube walkthrough (`[PENDING_PHASE4_DEPLOY]`) follows six focused beats: (1) contrasting cold donation forms against PawCard's living keepsake card (`0:00-0:25`); (2) dropping a local photo, toggling circular/rounded frames, tuning personality sliders, reading plain-language photo tips, and exporting a PNG card (`0:25-0:55`); (3) meeting the matched long-stay shelter lookalike and itemized care goals (`0:55-1:25`); (4) interacting inside the Mini Cozy Living Room with treats, feather toy arc trail, rainy lamp, and room postcard export (`1:25-2:00`); (5) triggering `$2` and `$5` sandbox digital keepsakes to demonstrate instant visual unlocks and directed shelter ledger updates (`2:00-2:35`); and (6) inspecting the judge `Impact & Cost` modal alongside our `GroupKFold` fairness summary and `$0.05-$0.35 / 1,000 MAU` cost sheet (`2:35-3:00`).

Engineering reliability is backed by automated Python ML unit tests (`GroupKFold` zero-leakage, calibration, fairness, dHash, and `<100 KB` export bounds), a zero-warning TypeScript/Vite production build, and headless desktop and mobile browser smoke checks verifying real PNG upload, duplicate dHash interception, bilingual parity, zero horizontal overflow, and zero console errors. At final competition submission, all source code will be open-sourced under the **MIT License** and documentation plus original artwork under **CC BY 4.0**.
