# PROGRESS — PawCard (earn-petfinder-pawcard)

- **Selected Concept**: 方案 A+（PawCard 活体藏卡 + 迷你云客厅）
- **Linear**: NEO-164 (Parent: NEO-25)
- **Orca Item**: #347
- **Competition Deadline**: 2027-02-28 23:59 UTC (2027-03-01 07:59 BJT)
- **Active Branch**: `breakneo/phase1-pawcard-mvp`

## Milestones
- [x] Pre-dev prep pack, rules audit, Discussion #769579 check (2026-12-20)
- [x] Repo created & private GitHub backup initialized (2026-12-20)
- [x] **Phase 1**: PRD, Submission Checklist, leakage-safe ML training/eval pipeline + Kaggle Notebook template + unit tests, and working zero-backend Web MVP vertical slice (`web/`) (2026-12-20)
- [ ] **Phase 1.5**: Kaggle account Join & starter data verification (`bot:Trinity`) + real dataset training run (overwrite synthetic placeholder weights)
- [ ] **Phase 2**: Polish live card animations, uploaded photo framing preview, mini cozy room emergence & soundless visual feedback, anti-fraud pHash + 1,500-word Kaggle Writeup draft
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

## Known Limitations & Phase 2 Handoff Checklist
1. **Placeholder ML Weights (Critical)**: `ml/artifacts/pawcard_weights.json` and `web/src/data/pawcard_weights.json` are currently trained on `synthetic_smoke_placeholder`. In Phase 1.5, after `bot:Trinity` completes Kaggle Join and downloads/mounts official `petfinder-adoption-prediction` & `petfinder-pawpularity-score` inside Kaggle Notebook, run `ml/notebooks/pawcard_training_eval.ipynb` on real data and replace `pawcard_weights.json` + update `eval_report.json` with real OOF scores.
2. **Real-Photo Upload E2E Fixture**: Add a synthetic local PNG fixture upload test inside `web/scripts/smoke_check.mjs` in Phase 2 to assert the drag-drop photo medallion & real-file duplicate detection path automatically.
3. **Phase 2 Polish**: Refine bilingual Chinese/English micro-copy pass, add customizable cozy room props & richer roommate dialogue bubbles, draft the `<= 1,500`-word Kaggle Writeup in `docs/WRITEUP_DRAFT.md`, then submit to `bot:Oracle` UX gate before public deployment.
