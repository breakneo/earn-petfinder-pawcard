# PawCard: Zero-Backend Pet Keepsake Fundraising for Overlooked Shelter Companions

**Contact:** `hi@breakneo.cv` | **Tracks:** Main Track, Premium Feature, Budget Deployment
**Links:** Live Demo `[PENDING_PHASE4_DEPLOY]` | Kaggle Notebook `https://www.kaggle.com/code/breakneo/pawcard-training-eval` | GitHub `breakneo/earn-petfinder-pawcard` (MIT + CC BY 4.0 upon submission) | Video (`<=3:00`) `[PENDING_PHASE4_DEPLOY]`

## 1. Problem & Real-World Shelter Impact (30% Impact)

Shelter fundraising faces two chronic bottlenecks. First, cold donation forms rarely convert casual visitors: a generic "Donate $10" button creates friction and sparks little sharing. Second, visibility skews toward young, brightly photographed pets, leaving seniors and medical-need companions waiting longest even though modest grants—vaccines, spay/neuter vouchers, and 14-day meal packs—accelerate adoption.

**PawCard** turns pet affection into warm micro-fundraising without adding shelter overhead. Visitors upload a local photo (or pick four original presets) to craft a living keepsake card, read plain-language photo tips, meet a **Lookalike Shelter Buddy**, and visit an interactive **Mini Cozy Living Room** where both pets hang out together.

Instead of cold charity prompts, PawCard offers pure-digital micro-upgrades (`$2` Seasonal Blossom Frame, `$3` Multi-Pet Cozy Pack with dual-pet portrait and tufted cushion, `$5` 30-Day Guardian Stamp Set with glowing lantern) delivering instant card and room delight with zero shipping overhead. Internally modeled payment-rail fees (`2.4% + $0.18`: `$0.23` on `$2`, `$0.25` on `$3`, `$0.30` on `$5`) plus amortized hosting (`$0.001/txn`) route net proceeds directly to each companion's care goals.

A 1,500-trial Monte Carlo simulation compares PawCard's `$2/$3/$5` funnel (including organic sharing) against a plain `$10` donate button per `1,000 MAU`. Across Conservative, Base, and Optimistic scenarios, median net shelter funding reaches `$64.07`, `$150.55`, and `$289.41` versus `$28.17`, `$65.78`, and `$112.60` (`2.27x`, `2.29x` base, and `2.57x` modeled uplift) at `$0.05-$0.35` monthly infrastructure cost.

Built-in anti-fraud and compliance safeguards:
- **64-bit Perceptual dHash Guard:** Photos hash locally in-browser; exact or near-duplicates (Hamming distance `<=6`) are blocked alongside a token-bucket rate limiter (six new mints per ten minutes).
- **Rule 4b & Platform Compliance:** Official Kaggle starter datasets remain strictly inside offline Kaggle Notebook training and evaluation. The public demo bundles zero competition photos or raw rows; all shelter profiles are original illustrative companions. PawCard never scrapes `PetFinder.my` and routes production payouts only to verified rescuer manifests.

## 2. Data Science Rigor, Calibration & Fairness Audit (30% Data Science)

All modeling runs in our reproducible Kaggle Notebook (`https://www.kaggle.com/code/breakneo/pawcard-training-eval`, backed by `ml/train_eval.py`) directly on `petfinder-adoption-prediction` (`14,993` listings, `5,595` unique rescuers) and `petfinder-pawpularity-score` (`9,912` photo rows), tagged `real_kaggle_starter`.

### Leakage-Safe Validation
Listings cluster strongly by rescuer, sharing lighting, captions, and intake velocity. Random K-fold splits leak rescuer identity and inflate scores. PawCard enforces **5-fold GroupKFold on RescuerID** (`5,595` groups) with an automated zero-overlap assertion guaranteeing no rescuer spans train and validation folds.

### Model Benchmark & Calibration
We benchmark three families on identical out-of-fold (OOF) splits—dummy prior, regularized multinomial logistic regression (exported for `<3 KB` browser matching), and LightGBM boosted trees—tracking Quadratic Weighted Kappa (QWK), Macro OvR AUC, Multi-class Brier score, and Urgent-Class-4 (`AdoptionSpeed==4`, `>100` days) ROC-AUC:

- **Dummy prior:** OOF QWK `0.0000`, Macro AUC `0.4759`, Brier `0.7591`, Urgent AUC `0.4732`.
- **Multinomial linear (browser export):** OOF QWK `0.1513`, Macro AUC `0.6052`, Brier `0.7377`, Urgent AUC `0.6602`.
- **LightGBM boosted trees:** OOF QWK `0.1963`, Macro AUC `0.6154`, Brier `0.7312`, Urgent AUC `0.7044`.

LightGBM improves QWK by `+0.0450`, Urgent AUC by `+0.0442`, and Brier by `-0.0065` over linear. Meanwhile, the compact linear export achieves a `93.7%` raw Urgent-AUC ratio vs LightGBM (`0.6602 / 0.7044`) and retains `78.4%` of LightGBM's lift above the `0.50` random baseline (`(0.6602 - 0.50) / (0.7044 - 0.50)`) inside `2.7 KB` of zero-dependency JSON.

### Subgroup Fairness & Photography Cues
Auditing real OOF disparities (`n=14,993`) corrected a common shelter assumption. Contrary to "black pet syndrome" intuition, dark-coat (`n=7,427`, actual slow rate `28.1%`, predicted `28.2%`) and non-dark-coat pets (`n=7,566`, actual `27.9%`, predicted `28.4%`) differ by only **`+0.21 pp`**. Instead, **age and health needs** drive large gaps: seniors (`>36m`, `n=958`, actual `34.0%`, predicted `34.4%`) lag young pets (`<=6m`, `n=10,214`, actual `21.9%`, predicted `22.5%`) by **`+12.1 pp`**, and pets with health needs (`n=515`) face a **`35.9%`** slow rate (predicted `34.5%`). Predicted urgent probabilities stay within `1.5 pp` of observed rates across every subgroup. Following empirical evidence, PawCard assigns visibility boosts of `1.25x` (health needs) and `1.121x` (seniors) while keeping dark coats near-neutral (`1.002x`), blended with RGB coat proximity and temperament cosine similarity.

Separately, we fit a ridge linear model over the 12 binary composition flags in Pawpularity (`n=9,912`, intercept `38.039`). `Blur` carries the steepest penalty (`-1.8887`, with `Info: -0.4052`), while `Accessory` (`+1.0848`), `Group` (`+1.0087`), and `Face` (`+0.5590`) score positively. Because co-occurring portrait flags (`Face`, `Eyes`, `Subject Focus`) exhibit collinearity in simultaneous partial regression—causing `Subject Focus` (`-1.2283`) and `Eyes` (`-0.3281`) to take negative partial slopes once `Face` is controlled—the browser frontend intentionally uses only the unambiguous `Blur < 0` weight from `composition_12flag` to gate its focus-steadiness tip, paired with direct canvas heuristics for brightness, RMS contrast, and framing. All scalers, weights, fairness boosts, and 12-flag weights export verbatim into `pawcard_weights.json` (`2,768 bytes`, well below `100 KB`).

## 3. Consumer Product & Tactile Experience (20% UX)

Nonprofit tools lose engagement when they resemble clinical dashboards. PawCard uses a sunlit botanical stationery aesthetic with a full-width single-screen desktop workbench (`1280x720`, `1440x900`, `1920x1080`, plus responsive mobile stacking) that places the live PawCard studio and interactive Mini Cozy Living Room side-by-side without wasted side gutters. Both English and Chinese modes enforce strict bilingual isolation (zero CJK characters in English; zero stray Latin UI words in Chinese) and **zero technical jargon** on consumer screens—terms like `AI`, `ONNX`, `LightGBM`, `neural`, or `inference`, as well as judge-facing cost, margin, and fairness disclosures, live exclusively in our Kaggle Notebook and this submission writeup rather than cluttering consumer screens.

- **Two-Second Onboarding & Local Privacy:** Visitors start immediately with four presets (`Mochi`, `Soot`, `Biscuit`, `Pebble`) or drop any local photo (`0` bytes uploaded). Transparent cutouts composite cleanly onto warm cream paper (`#FBFBF7`) before sampling alpha-weighted coat color, brightness, RMS contrast, sharpness, framing balance, and 64-bit dHash; non-image files surface friendly bilingual errors immediately. Users toggle rounded or circular frames, restore illustrations anytime, and export crisp PNG keepsake cards.
- **Living Card & Emergent Mini Cozy Living Room:** Three sliders (`Goofy`, `Shy`, `Cuddly`) drive live breathing, blinking, ear tilt, cheek blush, and tail wagging while steering autonomous behaviors (`wander`, `greet`, `chase_toy`, `nap`, `snack`, `window_watch`) on HTML5 Canvas. Distinct collars, bowties, ear shapes, elder silver brows, and tail silhouettes differentiate every roommate amid warm furniture. Visitors offer treats, pat pets, toss a feather toy, toggle a rainy-evening lamp, and save room postcards.

## 4. Ultra-Low-Cost Budget Deployment (10% Cost)

Resource-constrained shelters cannot fund GPU servers or vision APIs. PawCard eliminates backend compute with zero backend or API dependencies (optional webfonts fall back cleanly to system fonts offline):

- **Static Hosting & Global CDN:** Cloudflare Pages or GitHub Pages free tier (`$0.00/month`).
- **Image Analysis, dHash & Matching:** 100% client-side Canvas + `2.7 KB` JSON weights (`$0.00/month`, zero GPU servers, zero photo egress).
- **Optional Verified Receipt Counter:** Cloudflare Workers free tier (`100k req/day`, `$0.00-$0.10/month`) for production Stripe/FPX webhooks.
- **Amortized Domain & DNS:** Single `.org`/`.cv` domain (`~$12/year`), `$0.05-$0.25` per `1,000 MAU` (approaching `$0.01` at scale).
- **Total Operating Cost:** **`$0.05-$0.35` per `1,000 MAU`** (`<0.25%` infra overhead), preserving nearly all net digital proceeds after payment-rail fees while eliminating photo storage liability.

## 5. Demo Video, Verification & Open-Source Reproducibility (10% Video)

Our `<=3:00` YouTube walkthrough (`[PENDING_PHASE4_DEPLOY]`) covers six beats: (1) cold donation form vs PawCard (`0:00-0:25`); (2) local photo upload, frame toggle, personality sliders, photo tips, and PNG card export (`0:25-0:55`); (3) matched long-stay lookalike buddy and care goals (`0:55-1:25`); (4) Mini Cozy Living Room treats, feather toy, rainy lamp, and postcard snapshot (`1:25-2:00`); (5) `$2/$3/$5` preview unlocks updating card, dual-pet wall portrait, cushion, lantern, and care goals (`2:00-2:35`); and (6) reproducible Kaggle Notebook benchmark (`GroupKFold` fairness audit, `2.7 KB` weights) and `$0.05-$0.35 / 1,000 MAU` budget architecture (`2:35-3:00`).

Reliability is verified via Python ML unit tests (`GroupKFold` zero-leakage, calibration, fairness, dHash, `<100 KB` bounds), clean TypeScript/Vite builds, and automated headless desktop (`1280x720`, `1440x900`, `1920x1080`) and mobile (`390x844`) smoke tests covering opaque and transparent PNG uploads, invalid-file errors, duplicate dHash blocking, exported PNGs, strict bilingual isolation, full-width single-screen layout, zero overflow, and zero console errors. Upon submission, code ships under **MIT** and docs/artwork under **CC BY 4.0**.
