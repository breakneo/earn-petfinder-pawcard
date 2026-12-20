# PawCard (爪迹藏卡) — Competition Submission Checklist & PoW Draft

> **Competition**: [Kaggle × PetFinder.my — AI Fur Good](https://www.kaggle.com/competitions/petfinder-ai-fur-good)  
> **Deadline**: `2027-02-28 23:59 UTC` (`2027-03-01 07:59 BJT`)  
> **Contact**: `hi@breakneo.cv`  
> **Tracks Targeted**: Main Track (`$20k / $10k / $5k`) + Premium Feature (`$5k`) + Budget Deployment (`$5k`)

---

## 1. Deliverables Master Checklist

| # | Deliverable | Requirement | Status | Target Owner / Phase |
| :-: | :--- | :--- | :---: | :--- |
| 1 | **Kaggle Writeup** | `<= 1,500` words covering problem, solution, modeling rigor, fairness, unit economics, deployment cost, and links | [ ] Draft in Phase 2, lock in Phase 4 | Phase 2–4 |
| 2 | **Public Kaggle Notebook** | Reproducible training + `GroupKFold(RescuerID)` evaluation + fairness audit + lightweight JSON weight export on official starter data | [x] Template built (`ml/notebooks/pawcard_training_eval.ipynb`); [ ] Run on official Kaggle data | Phase 1 (done) → Phase 1.5 (`bot:Trinity` Join + Run) |
| 3 | **Live Public Web Demo** | Static zero-backend deployment (Cloudflare Pages / GitHub Pages), Rule 4b compliant (zero competition photos/rows), mobile + desktop responsive | [x] Vertical slice built (`web/`); [ ] Public deploy after Oracle gate | Phase 1 (done) → Phase 3–4 |
| 4 | **GitHub Repository** | Clean repo structure, reproducible scripts, tests passing, clear README & `LICENSE` | [x] Private repo active; [ ] Make public with OSI license at submission | Phase 1 (done) → Phase 4 |
| 5 | **YouTube Demo Video** | `<= 3:00` concise walkthrough matching storyboard in `docs/PRD.md` §7 (public/unlisted link accessible to judges) | [ ] Script ready; record after Phase 2 polish | Phase 4 |
| 6 | **Rule 4b & Policy Audit** | Zero competition dataset rows/photos in public web bundle; zero PetFinder.my scraping; zero paid API keys; zero `AI` jargon in To-C UI | [x] Automated audit in smoke test | Re-verify before deploy |
| 7 | **Post-Competition Open-Source Plan** | Code under **MIT** (or Apache-2.0) + documentation under **CC BY 4.0** upon winning/final submission per Kaggle rules | [x] Documented below; add `LICENSE` before public flip | Phase 4 |

---

## 2. Kaggle Writeup Structure (`<= 1,500` Words Budget)

| Section | Word Budget | Key Evidence to Include |
| :--- | :---: | :--- |
| 1. Problem & Why Current Shelter Pages Stall | ~180 words | Low conversion of cold donate buttons + long-tail bias against senior/dark-coated pets |
| 2. PawCard + Mini Cozy Living Room Experience | ~260 words | Upload-free presets + 100% browser local photo processing → living collectible card → Lookalike Shelter Buddy → emergent 2D cozy room |
| 3. Modeling, Calibration & Fairness Audit | ~340 words | `GroupKFold(5)` by `RescuerID`, Dummy vs Linear vs Tree metrics (QWK, Macro-AUC, Brier), subgroup disparity analysis, JSON weight export (`< 100 KB`) |
| 4. Premium Digital Micro-Fundraising & Anti-Fraud | ~280 words | `$2/$3/$5` digital-only add-ons, instant visual reward, directed shelter split ledger, local dHash duplicate guard, Monte Carlo fundraising lift |
| 5. Budget Deployment Architecture | ~240 words | Static CDN + in-browser Canvas/SVG, `$0.05–$0.35 / 1,000 MAU`, zero GPU/server storage, zero privacy liability |
| 6. Links, Reproducibility & Open-Source Plan | ~150 words | Live Demo URL, Kaggle Public Notebook URL, GitHub Repo URL, `<=3 min` YouTube URL, MIT + CC BY 4.0 commitment |
| **Total** | **`~1,450 words`** | Strictly under `1,500`-word cap |

---

## 3. Open-Source License & Compliance Plan

- **During Development (Phases 1–3)**: Repository `breakneo/earn-petfinder-pawcard` remains private while iterating and awaiting Phase 1.5 official Kaggle dataset training.
- **At Final Submission (Phase 4)**:
  - Publish repository under **MIT License** for all source code (`web/`, `ml/`).
  - License documentation and media assets (`docs/`, original SVG illustrations) under **CC BY 4.0**.
  - Double-check `git history` and `web/dist` to guarantee **zero Kaggle competition CSVs, zero competition images, and zero personal credentials** ever entered git history.
  - Contact email in all public files strictly limited to `hi@breakneo.cv`.

---

## 4. Superteam Earn / Proof-of-Work Submission Template Draft

> Fill bracketed placeholders after Phase 4 live deployment and Kaggle final submission.

```markdown
# Proof of Work — PawCard (爪迹藏卡) for Kaggle × PetFinder.my AI Fur Good

- **Live Demo**: [https://pawcard.<domain>] (Zero-backend static app; photos never leave the browser)
- **GitHub Repository**: https://github.com/breakneo/earn-petfinder-pawcard
- **Kaggle Public Notebook**: [https://www.kaggle.com/code/breakneo/pawcard-training-eval]
- **Demo Video (<=3 min)**: [https://youtu.be/<video-id>]
- **Contact**: hi@breakneo.cv

## What Was Built
1. **PawCard Studio (100% Client-Side)**: Instant living collectible pet cards from any local photo or 4 original built-in presets, 3 personality sliders, plain-language photo tips, local 64-bit dHash anti-duplicate protection, and 1-click PNG keepsake export.
2. **Urgency-Calibrated Lookalike Match**: Matches user pet coat palette and traits to overlooked shelter buddies with itemized digital care goals (vaccines, spay/neuter, nourishment).
3. **Mini Cozy Living Room**: Emergent 2D Canvas micro-world where your pet avatar hangs out with its matched shelter buddy and roommates (feed, gentle pat, toss toy, rainy lamp toggle, snap room postcard).
4. **Digital Micro-Fundraising Sandbox ($2 / $3 / $5)**: Purely digital collectible frames, decor, and guardian stamps with instant visual unlocks and transparent net-to-shelter split modeling.
5. **Reproducible ML & Fairness Pipeline**: `GroupKFold(RescuerID)` leakage-safe benchmark (Dummy / Linear / Tree), QWK + Macro-AUC + Brier calibration, subgroup fairness audit, Monte Carlo fundraising simulation, and `< 100 KB` browser-ready JSON weight export.

## Verification & Budget Highlights
- **Operating Cost**: `$0.05 – $0.35` per `1,000 MAU` (static CDN + 100% browser inference; zero GPU servers).
- **Rule 4b Safety**: Zero competition photos or CSV rows in the public web app; starter datasets used strictly inside Kaggle Notebook training/evaluation.
- **Automated Checks**: Python ML unit test suite (`exit 0`), TypeScript/Vite production build (`exit 0`), headless desktop & mobile browser smoke verification (`0` console errors, `0` horizontal overflow).
```
