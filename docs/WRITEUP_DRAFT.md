# PawCard: Zero-Backend Pet Keepsake Fundraising for Overlooked Shelter Companions

**Contact:** `hi@breakneo.cv` | **Tracks:** Main Track, Premium Feature, Budget Deployment
**Links:** Live Demo `[PENDING_PHASE4_DEPLOY]` | Kaggle Notebook `https://www.kaggle.com/code/breakneo/pawcard-training-eval` | GitHub `breakneo/earn-petfinder-pawcard` (MIT + CC BY 4.0 upon submission) | Video (`<=3:00`) `[PENDING_PHASE4_DEPLOY]`

## 1. Problem & Real-World Shelter Impact (30% Impact)

Shelter fundraising faces two chronic bottlenecks. First, cold donation forms rarely convert casual visitors: a generic "Donate $10" button creates friction and sparks little sharing. Second, visibility skews toward young, brightly photographed pets, leaving seniors and medical-need companions waiting longest even though modest grants—vaccines, spay/neuter vouchers, and 14-day meal packs—accelerate adoption.

**PawCard** turns pet affection into warm micro-fundraising without shelter overhead. Visitors drop any local photo or 3–5s live clip (or pick four original presets) to craft a living keepsake card, read plain-language photo tips, meet a **Lookalike Shelter Buddy**, and visit a **Dual-Pet Keepsake Room** framing their real pet beside their matched shelter twin for 1-click **Keepsake Postcard PNG** sharing.

Instead of cold charity prompts or unsustainable free-tier video compute, PawCard pairs delight with unit economics across two layers:
- **Free Tier (`$0` compute):** Real-photo Keepsake Room, shareable rescue Postcard PNG, user-supplied 3–5s live clips, and species-matched voice/SFX interactions execute 100% locally in-browser—ensuring every black cat, tabby, corgi, or mixed-breed pet appears authentically with zero GPU burn.
- **High-Margin Micro-Upgrades (`$2 / $3 / $5`):** Visitors explore curated 3-species **Sample Film Previews** (`cat-cat`, `dog-dog`, `cat-dog`) and unlock pure-digital perks: `$2` Seasonal Blossom Frame, **`$3` Guardian Pack & Custom 4s Film** (sunbeam ambiance, paired badge, plus an **on-demand 4s dual-pet film** commissioned only after purchase), and `$5` 30-Day Guardian Stamp Set with glowing lamp halo. Modeled blended regional/nonprofit payment-rail fees (`2.4% + $0.18`: `$0.23`, `$0.25`, `$0.30`) plus `$0.15–$0.35` marginal on-demand film craft cost (only on `$3` paid unlocks) retain `80%–94%` net shelter proceeds (`$1.77`, `~$2.40–$2.60`, `$4.70`); even under standard Stripe card pricing (`2.9% + $0.30`), net shelter proceeds stay high at `$1.64` (`82%`), `$2.36` (`79%`), and `$4.55` (`91%`).

A 1,500-trial Monte Carlo simulation compares PawCard's `$2/$3/$5` funnel (including organic postcard sharing) against a plain `$10` donate button per `1,000 MAU`. Across Conservative, Base, and Optimistic scenarios, median net shelter funding reaches `$64.07`, `$150.55`, and `$289.41` versus `$28.17`, `$65.78`, and `$112.60` (`2.27x`, `2.29x` base, `2.57x` uplift) at `$0.05–$0.35` monthly base infrastructure cost.

Built-in anti-fraud and compliance safeguards:
- **64-bit Perceptual dHash Guard:** Photos hash locally in-browser; exact or near-duplicates (Hamming distance `<=6`) are blocked alongside a token-bucket limiter (six mints per ten minutes).
- **Rule 4b Compliance:** Official Kaggle starter datasets remain strictly inside offline Kaggle Notebook training and evaluation. The public demo bundles zero competition photos or raw rows; all shelter profiles are original illustrative companions. PawCard never scrapes `PetFinder.my` and routes payouts only to verified rescuer manifests.
- **Direct-to-Shelter Fund Routing:** Featured pets belong strictly to verified shelter institutions—never personal accounts. Production checkout uses licensed payment splits straight into each shelter's sub-account, auto-closes pledges upon adoption, and publishes redacted payout receipts; the public demo runs as a no-charge preview sandbox.

## 2. Data Science Rigor, Calibration & Fairness Audit (30% Data Science)

All modeling runs in our reproducible Kaggle Notebook (`https://www.kaggle.com/code/breakneo/pawcard-training-eval`, backed by `ml/train_eval.py`) directly on `petfinder-adoption-prediction` (`14,993` listings, `5,595` unique rescuers) and `petfinder-pawpularity-score` (`9,912` photo rows), tagged `real_kaggle_starter`.

### Leakage-Safe Validation
Listings cluster strongly by rescuer, sharing lighting, captions, and intake velocity. Random K-fold splits leak rescuer identity and inflate scores. PawCard enforces **5-fold GroupKFold on RescuerID** (`5,595` groups) with an automated zero-overlap assertion guaranteeing no rescuer spans train and validation folds.

### Model Benchmark & Calibration
We benchmark three families on identical out-of-fold (OOF) splits—dummy prior, regularized multinomial logistic regression (exported for `<3 KB` browser matching), and LightGBM boosted trees—tracking Quadratic Weighted Kappa (QWK), Macro OvR AUC, Multi-class Brier score, and Urgent-Class-4 (`AdoptionSpeed==4`, `>100` days) ROC-AUC:

- **Dummy prior:** OOF QWK `0.0000`, Macro AUC `0.4759`, Brier `0.7591`, Urgent AUC `0.4732`.
- **Multinomial linear (browser export):** OOF QWK `0.1513`, Macro AUC `0.6052`, Brier `0.7377`, Urgent AUC `0.6602`.
- **LightGBM boosted trees:** OOF QWK `0.1963`, Macro AUC `0.6154`, Brier `0.7312`, Urgent AUC `0.7044`.

LightGBM improves QWK by `+0.0450`, Urgent AUC by `+0.0442`, and Brier by `-0.0065` over linear. Meanwhile, the compact linear export achieves a `93.7%` raw Urgent-AUC ratio vs LightGBM (`0.6602 / 0.7044`) and retains `78.4%` of LightGBM's lift above the `0.50` random baseline inside `2.7 KB` of zero-dependency JSON.

### Subgroup Fairness & Photography Cues
Auditing real OOF disparities (`n=14,993`) corrected a common shelter assumption. Contrary to "black pet syndrome" intuition, dark-coat (`n=7,427`, actual slow rate `28.1%`, predicted `28.2%`) and non-dark-coat pets (`n=7,566`, actual `27.9%`, predicted `28.4%`) differ by only **`+0.21 pp`**. Instead, **age and health needs** drive large gaps: seniors (`>36m`, `n=958`, actual `34.0%`, predicted `34.4%`) lag young pets (`<=6m`, `n=10,214`, actual `21.9%`, predicted `22.5%`) by **`+12.1 pp`**, and pets with health needs (`n=515`) face a **`35.9%`** slow rate (predicted `34.5%`). Predicted urgent probabilities stay within `1.5 pp` of observed rates across every subgroup. Following empirical evidence, PawCard assigns visibility boosts of `1.25x` (health needs) and `1.121x` (seniors) while keeping dark coats near-neutral (`1.002x`), blended with RGB coat proximity and temperament cosine similarity.

Separately, we fit a ridge linear model over the 12 binary composition flags in Pawpularity (`n=9,912`, intercept `38.039`). `Blur` carries the steepest penalty (`-1.8887`, with `Info: -0.4052`), while `Accessory` (`+1.0848`), `Group` (`+1.0087`), and `Face` (`+0.5590`) score positively. Because co-occurring portrait flags (`Face`, `Eyes`, `Subject Focus`) exhibit collinearity in simultaneous partial regression—causing `Subject Focus` (`-1.2283`) and `Eyes` (`-0.3281`) to take negative partial slopes once `Face` is controlled—the frontend intentionally uses only the unambiguous `Blur < 0` weight from `composition_12flag` to gate its focus-steadiness tip, paired with direct canvas heuristics for brightness, RMS contrast, and framing. All scalers, weights, fairness boosts, and 12-flag weights export verbatim into `pawcard_weights.json` (`2,768 bytes`, `<100 KB`).

## 3. Consumer Product & Tactile Experience (20% UX)

Nonprofit tools lose engagement when they resemble clinical dashboards. PawCard uses a sunlit botanical stationery aesthetic with a symmetric single-screen 4-tab desktop workbench (`1280x720`, `1440x900`, `1920x1080`, zero scroll, plus mobile `390x844`). Both English and Chinese modes enforce strict bilingual isolation and **zero technical jargon** on consumer screens—terms like `AI`, `ONNX`, `LightGBM`, or internal model names live solely in our Kaggle Notebook and writeup.

- **Two-Second Onboarding & Local Privacy:** Visitors start with four presets (`Mochi`, `Soot`, `Biscuit`, `Pebble`) or drop any local photo/GIF/3–5s video (`0` bytes uploaded). Transparent cutouts composite onto cream paper (`#FBFBF7`) before sampling alpha-weighted coat color, brightness, RMS contrast, sharpness, framing balance, and 64-bit dHash; invalid files surface friendly bilingual alerts.
- **Real-Photo Keepsake Room & Sample Film Preview:** Tab 3 defaults to the **Keepsake Room**, framing the visitor's 100% real uploaded photo (or 3–5s clip) beside their matched shelter buddy's portrait inside a sunlit or rainy-lamp gallery room, with species-matched voice/SFX dialogues, `$3` paired keepsake badge, `$5` warm lamp halo, and 1-click **Export Keepsake Postcard PNG** featuring both real photos, wait-days badge, and rescue share message. A clean switcher also previews 3 curated species-pair **Sample Film Reels** (`cat-cat`, `dog-dog`, `cat-dog`) with interactive hotspots and clear disclosure that custom 4s films commission on-demand with the `$3` Guardian Pack.

## 4. Ultra-Low-Cost Budget Deployment (10% Cost)

Resource-constrained shelters cannot subsidize free GPU inference. PawCard separates `$0` free browsing from self-funded paid media:

- **Static Hosting & CDN:** Cloudflare Pages or GitHub Pages free tier (`$0.00/month`).
- **Free-Tier Compute (`$0.00/month`):** Local photo/clip analysis, 64-bit dHash, `2.7 KB` JSON matching, Real-Photo Keepsake Room, and Postcard PNG export run 100% client-side with zero photo egress.
- **Self-Funded On-Demand Media (`$3` Tier Only):** Custom 4s dual-pet film craft (`$0.15–$0.35`/order) runs strictly after verified `$3` checkout, preserving `>80%` net shelter margin with zero unpaid compute risk.
- **Optional Receipt Webhook & Domain:** Cloudflare Workers free tier (`$0.00–$0.10/month`) plus amortized domain (`$0.05–$0.25 / 1,000 MAU`).
- **Base Operating Cost:** **`$0.05–$0.35` per `1,000 MAU`** (`<0.25%` infra overhead), uniting **Budget Deployment** eligibility with self-sustaining charity monetization.

## 5. Demo Video, Verification & Open-Source Reproducibility (10% Video)

Our `<=3:00` YouTube walkthrough (`[PENDING_PHASE4_DEPLOY]`) covers six beats: (1) cold donation form vs PawCard (`0:00-0:25`); (2) local photo/clip upload, personality sliders, tips, and PNG card export (`0:25-0:55`); (3) matched long-stay lookalike buddy and care goals (`0:55-1:25`); (4) Real-Photo Keepsake Room, voice dialogues, 1-click Keepsake Postcard PNG export, and Sample Film Preview toggle (`1:25-2:05`); (5) `$2/$3/$5` unlocks updating live previews and transparent payout ledger (`2:05-2:35`); and (6) reproducible Kaggle Notebook (`GroupKFold`, fairness audit, `2.7 KB` weights) and `$0.05–$0.35 / 1,000 MAU` architecture (`2:35-3:00`).

Reliability is verified via Python ML unit tests, clean TypeScript/Vite builds, `axe-core` zero-violation audits, and automated desktop (`1280x720`, `1440x900`, `1920x1080`) and mobile (`390x844`) smoke tests covering real photo/video uploads, invalid-file alerts, duplicate dHash blocking, exported Postcard PNGs, strict EN/ZH isolation, zero overflow, and zero console errors. Upon submission, code ships under **MIT** and docs/artwork under **CC BY 4.0**.
