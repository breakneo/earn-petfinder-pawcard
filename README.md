# PawCard (爪迹藏卡) — Kaggle × PetFinder.my AI Fur Good

> Live Pet Avatar Collectible Cards & Mini Cozy Living Room — zero-backend browser-first fundraising companion for [PetFinder.my - AI Fur Good](https://www.kaggle.com/competitions/petfinder-ai-fur-good) (`$50,000 USD`, deadline `2027-02-28 23:59 UTC` / `2027-03-01 07:59 BJT`).

- **Track Targets**: Main Track (`$20k / $10k / $5k`) + `Premium Feature` (`$5k`) + `Budget Deployment` (`$5k`)
- **Rule 4b Safety**: Official starter datasets are used strictly inside Kaggle Notebook training/evaluation. The public Web Demo contains **zero competition photos and zero raw CSV rows**—it ships only original procedural/illustrative companion cards and runs 100% locally in the browser on any user-uploaded photo (photos never leave the device).
- **Contact**: `hi@breakneo.cv`
- **License**: Private during development; competition submission will be released under MIT (code) and CC BY 4.0 (docs/art).

## Repository Layout

- [`docs/PRD.md`](docs/PRD.md) — Product requirements, core fundraising loop, `$0.05–$0.35 / 1,000 MAU` unit economics, 5-judge mapping, and `<= 3:00` demo video storyboard.
- [`docs/WRITEUP_DRAFT.md`](docs/WRITEUP_DRAFT.md) & [`docs/ML_FAIRNESS_APPENDIX.md`](docs/ML_FAIRNESS_APPENDIX.md) — Competition writeup (`< 1,500` words) and reproducible offline ML evaluation & long-wait fairness gain appendix (`real_kaggle_starter`, `n=14,993` / `9,912`).
- [`docs/SHELTER_PARTNER_ROUTE_SPEC.md`](docs/SHELTER_PARTNER_ROUTE_SPEC.md) & [`docs/shelter-partnership-authorization-draft.md`](docs/shelter-partnership-authorization-draft.md) — Public-safe `#/partner-demo` / `#/shelter-card` landing route specification and unsent bilingual shelter authorization outreach draft (awaiting owner approval; never auto-sent).
- [`docs/SUBMISSION_CHECKLIST.md`](docs/SUBMISSION_CHECKLIST.md) — Deliverables checklist, `<= 1,500`-word Kaggle Writeup budget, open-source plan, and Superteam Earn Proof of Work draft.
- [`ml/`](ml/) — Leakage-safe `GroupKFold(RescuerID)` training/evaluation pipeline (`train_eval.py`), schema-aligned synthetic smoke fixtures (`synthetic_data.py`), Kaggle Notebook generator (`build_notebook.py` → `ml/notebooks/pawcard_training_eval.ipynb`), lightweight exported browser weights (`ml/artifacts/pawcard_weights.json`), and unit tests (`ml/tests/test_pipeline.py`).
- [`docs/ULTRA_MEDIA_MANIFEST.md`](docs/ULTRA_MEDIA_MANIFEST.md) — Photorealistic media asset manifest mapping all 12 original pet characters (portraits + 3–4s seamless loops), 2 living room backdrops, and 6 transparent prop overlays under `web/public/media/`.
- [`web/`](web/) — Zero-backend Vite + React + TypeScript full-width desktop workbench (PawCard Studio, Lookalike Shelter Buddy, Keepsake Room, `$2` Blossom Frame / `$3` Gilded Guardian Certificate / `$5` Dual-Pet Film Pack preview, and `#/partner` showcase) plus headless Chromium + WebKit smoke test (`web/scripts/smoke_check.mjs`).

## Quickstart

### 1. Run ML Synthetic Pipeline & Unit Tests (zero external installs required)
```bash
python3 ml/build_notebook.py
python3 ml/train_eval.py --synthetic
python3 -m unittest discover -s ml/tests -v
```
> Note: `--synthetic` runs on clearly labeled synthetic placeholder data for offline verification. Mount official starter data in `/kaggle/input/` or `data/raw/` and run without `--synthetic` (or upload `ml/notebooks/pawcard_training_eval.ipynb` to Kaggle) to train production weights.

### 2. Run & Verify Web MVP Locally
```bash
cd web
npm install
npm run dev       # interactive dev server
npm run build     # TypeScript + Vite production build
npm run smoke     # headless Chromium desktop + mobile smoke check
```
