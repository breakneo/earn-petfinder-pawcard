# PawCard: Zero-Backend Pet Keepsake Fundraising for Overlooked Shelter Companions

**Contact:** `hi@breakneo.cv` | **Tracks:** Main Track, Premium Feature, Budget Deployment
**Links:** Live Demo `[PENDING_PHASE4_DEPLOY]` | Kaggle Notebook `https://www.kaggle.com/code/breakneo/pawcard-training-eval` | GitHub `breakneo/earn-petfinder-pawcard` (MIT + CC BY 4.0 upon submission) | Video (`<=3:00`) `[PENDING_PHASE4_DEPLOY]`

## 1. Problem & Real-World Shelter Impact (30% Impact)

Shelter fundraising faces two chronic bottlenecks. Cold donation forms rarely convert casual visitors ("Donate $10" creates friction and sparks little sharing), and visibility skews toward young, brightly photographed pets—leaving seniors and medical-need companions waiting longest even though modest grants (vaccines, spay/neuter vouchers, 14-day meal packs) accelerate adoption.

**PawCard** turns pet affection into warm micro-fundraising without shelter overhead. Visitors drop any local photo or 3–5s clip (or pick four original presets) to craft a living keepsake card, read plain-language photo tips, meet a **Lookalike Shelter Buddy**, and visit a **Dual-Pet Keepsake Room** framing their real pet beside their matched twin for 1-click **Keepsake Postcard PNG** sharing:

- **Free Tier (`$0` compute):** Real-photo Keepsake Room, 1920×1080 Postcard PNG (with an enlarged, thumbnail-scannable local ISO/IEC 18004 QR code resolving to `#/partner`), local 3–5s clips, and species-matched voice/SFX run 100% in-browser—zero GPU burn.
- **High-Margin Micro-Upgrades (`$2 / $3 / $5`):** Visitors preview an original synthetic 4s dual-cat sample clip (`audio=0`, zero real shelter footage) plus 3-species Sample Film Reels, and unlock `$2` Blossom Frame, **`$3` Guardian Certificate** (downloadable 1200×1500 keepsake certificate with QR, 3D wax seal nameplate, and Room sunbeam—`$0` compute), and **`$5` Dual-Pet Film Pack** (all `$3` perks, ambient lamp glow, plus on-demand 4s film commissioned after purchase). Modeled nonprofit rail fees (`2.4% + $0.18`: `$0.23/$0.25/$0.30`) plus `$0.25` avg craft cost (only on `$5`, range `$0.15–$0.35`) retain `88.5%–91.7%` net shelter proceeds (`$1.77`, `$2.75`, `$4.45`); standard Stripe (`2.9% + $0.30`) nets `$1.64` (`82%`), `$2.61` (`87%`), and `$4.30` (`86%`).

In a **simulated** 1,500-trial Monte Carlo model per `1,000 MAU` (`ml/train_eval.py`, `seed=2026`), median net shelter funding reaches `$64.07`, `$150.55`, and `$289.41` versus `$28.17`, `$65.78`, and `$112.60` for a plain `$10` donate button (`2.27x`, `2.29x` base, `2.57x` simulated uplift) at `$0.05–$0.35` base infra cost.

Built-in anti-fraud and compliance safeguards:
- **64-bit Perceptual dHash Guard:** Photos hash locally; exact/near-duplicates (Hamming distance `<=6`) are blocked alongside a token-bucket limiter (six mints per ten minutes).
- **Rule 4b Compliance:** Official starter datasets stay strictly inside offline Kaggle Notebook evaluation. The public demo bundles zero competition photos/rows; all profiles are original illustrative companions. PawCard never scrapes `PetFinder.my` and uses an explicit partner-authorization anchor (`#/partner`) until verified shelters sign on.
- **Direct-to-Shelter Fund Routing:** Production checkout routes licensed payment splits straight into verified shelter sub-accounts (never personal accounts), auto-closes upon adoption, and publishes redacted payout receipts; the public demo runs as a no-charge sandbox.

## 2. Data Science Rigor, Calibration & Fairness Audit (30% Data Science)

All modeling runs in our reproducible Kaggle Notebook (`https://www.kaggle.com/code/breakneo/pawcard-training-eval`, backed by `ml/train_eval.py`) directly on `petfinder-adoption-prediction` (`14,993` listings, `5,595` unique rescuers) and `petfinder-pawpularity-score` (`9,912` photo rows), tagged `real_kaggle_starter`.

### Leakage-Safe Validation
Listings cluster strongly by rescuer, sharing lighting, captions, and intake velocity. Random K-fold splits leak rescuer identity and inflate scores. PawCard enforces **5-fold GroupKFold on RescuerID** (`5,595` groups) with an automated zero-overlap assertion guaranteeing no rescuer spans train and validation folds.

### Model Benchmark, Calibration & Long-Wait Fairness Gain
We benchmark three families on identical out-of-fold (OOF) splits (`ml/artifacts/eval_report.json`, **Measured `n=14,993` OOF**), tracking Quadratic Weighted Kappa (QWK), Macro OvR AUC, Multi-class Brier score, and Urgent-Class-4 (`AdoptionSpeed==4`, `>100` days) ROC-AUC, alongside **Analytical** subgroup priority weights derived strictly from verified OOF probabilities and exported boosts (full appendix in `docs/ML_FAIRNESS_APPENDIX.md`):

| Evaluation Slice | Baseline / Model | Key Metric (`Measured n=14,993 OOF`) | PawCard Upgrade (`Measured / Analytical`) |
| :--- | :--- | :--- | :--- |
| **OOF Ranking & Calibration** | Dummy Prior (`0.0000` QWK) | Macro AUC `0.4759` · Brier `0.7591` · Urgent AUC `0.4732` | Linear (`2.7 KB` JSON): QWK `0.1513`, Brier `0.7377`, Urgent AUC `0.6602` (`78.4%` lift retention); LightGBM: QWK `0.1963`, Brier `0.7312`, Urgent AUC `0.7044` |
| **Seniors (`>36m`, `n=958`)** | Flat `1.00x` gallery priority | Actual slow `34.03%` vs young `21.92%` (`+12.11 pp` gap; pred `34.41%`) | `1.121x` empirical boost → **`1.71x`** analytical urgency priority vs `<=6m` young (`0.3857` vs `0.2252`) |
| **Health Needs (`n=515`)** | Flat `1.00x` gallery priority | Actual slow `35.92%` (`+14.00 pp` vs young; pred `34.50%`) | `1.250x` boost → **`1.91x`** analytical urgency priority vs `<=6m` young (`0.4312` vs `0.2252`) |
| **Dark Coat (`n=7,427`)** | "Black pet" assumption | Actual slow `28.10%` vs non-dark `27.89%` (`+0.21 pp` gap; pred `28.16%`) | Near-neutral `1.002x` boost (`0.2822` vs `0.2835`), avoiding over-correction against empirical data |

Predicted urgent probabilities stay within `<=1.42 pp` of observed rates across every subgroup. Row-level `Top-K` exposure code (`evaluate_fairness_reranking`) is unit-tested in `ml/train_eval.py` and `ml/notebooks/pawcard_training_eval.ipynb` for the next Kaggle Notebook run (zero unmeasured `Top-K` numbers invented).

Separately, a ridge linear fit over Pawpularity's 12 binary flags (`n=9,912`, intercept `38.039`) shows `Blur` carries the steepest penalty (`-1.8887`, `Info: -0.4052`), while `Accessory` (`+1.0848`), `Group` (`+1.0087`), and `Face` (`+0.5590`) score positively. Due to partial-regression collinearity among `Face`, `Eyes` (`-0.3281`), and `Subject Focus` (`-1.2283`), the frontend uses only `Blur < 0` to gate its focus tip alongside direct canvas luminance, RMS contrast, and framing checks. All parameters export into `pawcard_weights.json` (`2,768 bytes`).

## 3. Consumer Product & Tactile Experience (20% UX)

Nonprofit tools lose engagement when they resemble clinical dashboards. PawCard uses sunlit botanical stationery in a symmetric single-screen 4-tab desktop workbench (`1280x720`, `1440x900`, `1920x1080`, zero scroll, plus mobile `375x667`/`390x844`/`430x932` with `<=99px` header). English and Chinese modes enforce strict bilingual isolation and **zero technical jargon** on consumer screens (`AI`, `ONNX`, `LightGBM` appear only in our Notebook and writeup).

- **Two-Second Onboarding & Local Privacy:** Visitors start with four presets (`Mochi`, `Soot`, `Biscuit`, `Pebble`) or drop any local photo/GIF/3–5s video (`0` bytes uploaded), with local `localStorage` persistence and 1-click Reset Demo. Transparent cutouts composite onto cream paper (`#FBFBF7`) before sampling alpha-weighted coat color, brightness, RMS contrast, sharpness, framing, and 64-bit dHash.
- **Real-Photo Keepsake Room, Enlarged QR Postcard & Sample Film:** Tab 3 defaults to the **Keepsake Room**, framing the visitor's real photo (or 3–5s clip) beside their matched shelter buddy with clean 2-line Polaroid captions, voice/SFX dialogues, 1-click **Copy Share Caption**, and **Export Keepsake Postcard PNG** (1920×1080 with enlarged local QR code verified decodable down to `400px` mobile thumbnails, landing on `#/partner`). A switcher previews 3-species Sample Film Reels, while Support previews the 4s original synthetic dual-cat clip.

## 4. Ultra-Low-Cost Budget Deployment (10% Cost)

PawCard separates `$0` free browsing from self-funded paid media:
- **Static Hosting & Free Compute (`$0.00/month`):** Cloudflare/GitHub Pages hosting; all photo/clip analysis, 64-bit dHash, `2.7 KB` matching, Keepsake Room, and QR Postcard export run client-side with zero egress.
- **Self-Funded On-Demand Media (`$5` Tier Only):** Custom 4s film craft (`$0.15–$0.35`/order) runs strictly after verified `$5` checkout, preserving `89%` net margin with zero unpaid compute risk (`$2`/`$3` perks render locally at `$0` compute).
- **Base Operating Cost:** Optional receipt webhook + amortized domain total **`$0.05–$0.35` per `1,000 MAU`** (`<0.25%` infra overhead).

## 5. Demo Video, Verification & Open-Source Reproducibility (10% Video)

Our `<=3:00` YouTube walkthrough (`[PENDING_PHASE4_DEPLOY]`) covers six beats: (1) cold donate form vs PawCard (`0:00–0:25`); (2) local photo/clip upload, sliders, tips, and PNG export (`0:25–0:55`); (3) long-stay lookalike match and care goals (`0:55–1:25`); (4) Keepsake Room, dialogues, enlarged-QR Postcard export, and Sample Film (`1:25–2:05`); (5) `$2/$3/$5` unlocks, 4s synthetic sample, and payout ledger (`2:05–2:35`); and (6) reproducible Kaggle Notebook (`GroupKFold`, fairness appendix, `2.7 KB` weights) and `$0.05–$0.35 / 1,000 MAU` cost (`2:35–3:00`).

Reliability is verified via Python ML tests (`9/9`), TypeScript/Vite builds, `axe-core` zero-violation audits, CoreImage QR verification (`1920px–400px` postcards and `1200×1500` Guardian Certificates), and Chromium + WebKit desktop/mobile smoke tests (`0` errors, `0` overflow, strict EN/ZH isolation). Code ships under **MIT**, docs/art under **CC BY 4.0**.
