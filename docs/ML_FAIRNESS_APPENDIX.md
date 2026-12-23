# PawCard — Offline ML Evaluation & Long-Wait Fairness Appendix

> **Reproducibility Source**: [`ml/train_eval.py`](../ml/train_eval.py), [`ml/notebooks/pawcard_training_eval.ipynb`](../ml/notebooks/pawcard_training_eval.ipynb), [`ml/artifacts/eval_report.json`](../ml/artifacts/eval_report.json), [`ml/artifacts/pawcard_weights.json`](../ml/artifacts/pawcard_weights.json)  
> **Official Kaggle Notebook**: `https://www.kaggle.com/code/breakneo/pawcard-training-eval`  
> **Rule 4b Compliance**: All real-dataset metrics below were computed strictly inside the Kaggle Notebook on `petfinder-adoption-prediction` (`14,993` listings, `5,595` unique `RescuerID` groups) and `petfinder-pawpularity-score` (`9,912` photo rows), tagged `real_kaggle_starter`. Zero competition photos or raw rows are bundled in the public web application.

---

## 1. Evidence Provenance Legend

To ensure zero ambiguity for Kaggle judges, every table and metric below is explicitly tagged with its provenance:

- **Measured (`n=14,993` OOF / `n=9,912`)**: Directly evaluated inside the Kaggle Notebook under leakage-safe 5-fold `GroupKFold(RescuerID)` and saved verbatim in `ml/artifacts/eval_report.json` and `ml/artifacts/pawcard_weights.json`.
- **Analytical (Derived from Verified Priors)**: Deterministic arithmetic derived strictly from the verified `eval_report.json` OOF probabilities and `pawcard_weights.json` boost multipliers—zero invented row-level outcomes.
- **Simulated (`1,500` Monte Carlo Trials)**: Deterministic financial sensitivity model (`ml/train_eval.py`, `seed=2026`).
- **Pending Kaggle Notebook Rerun**: Row-level `Top-K` exposure metrics newly added to `ml/train_eval.py` (`evaluate_fairness_reranking`) and `ml/notebooks/pawcard_training_eval.ipynb` (Cell 5); requires one Kaggle Notebook rerun with `/kaggle/input/` mounted before reporting measured row-level `Top-K` numbers.

---

## 2. Leakage-Safe Model Benchmark (`Measured · n=14,993 OOF`)

5-fold `GroupKFold(RescuerID)` across `5,595` rescuers with an automated zero-overlap assertion (`assert len(set(groups[tr]) & set(groups[va])) == 0`):

| Model Family | Artifact Footprint | OOF QWK | Macro OvR AUC | Multi-Class Brier (↓) | Urgent Class-4 AUC (`>100d`) | Lift Above `0.50` Retained | Provenance |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :--- |
| **Dummy Prior Baseline** | — | `0.0000` | `0.4759` | `0.7591` | `0.4732` | `0.0%` | **Measured (`n=14,993` OOF)** |
| **Multinomial Linear (Browser Export)** | `2,768 bytes` JSON | `0.1513` | `0.6052` | `0.7377` | `0.6602` | `78.4%` (`93.7%` raw ratio) | **Measured (`n=14,993` OOF)** |
| **LightGBM Boosted Trees** | Offline Audit | `0.1963` | `0.6154` | `0.7312` | `0.7044` | `100.0%` | **Measured (`n=14,993` OOF)** |

- **LightGBM vs. Linear Delta**: `+0.0450` QWK, `+0.0442` Urgent Class-4 ROC-AUC, `-0.0065` Multi-class Brier.
- **Zero-Backend Compression Trade-off**: Exporting the regularized multinomial linear model into `2,768 bytes` of zero-dependency JSON preserves `78.4%` of LightGBM's Urgent-AUC lift above random (`(0.6602 - 0.50) / (0.7044 - 0.50)`) with `$0.00` inference compute and zero server egress.

---

## 3. Subgroup Slow-Adoption Disparity & Calibration Audit (`Measured · n=14,993 OOF`)

Auditing out-of-fold Class-4 (`AdoptionSpeed == 4`, `>100` days without adoption) rates across subgroups revealed that **age (`>36m`) and health needs (`Health >= 2`)—not dark coat alone—drive Malaysia's largest adoption delays**:

| Subgroup (`n=14,993`) | Count (`n`) | Dataset Share | Actual Slow Rate (`>100d`) | Pred. Urgent Prob (OOF) | Calibration Error | Gap vs. Ref | Exported Fairness Boost | Provenance |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :--- |
| **Young (`<=6m`)** | `10,214` | `68.13%` | `21.92%` | `22.52%` | `+0.60 pp` | Ref (`0.00 pp`) | `1.000x` | **Measured (`n=14,993` OOF)** |
| **Non-Dark Coat (`Color1 != 1`)** | `7,566` | `50.46%` | `27.89%` | `28.35%` | `+0.46 pp` | Ref (`0.00 pp`) | `1.000x` | **Measured (`n=14,993` OOF)** |
| **Dark Coat (`Color1 == 1`)** | `7,427` | `49.54%` | `28.10%` | `28.16%` | `+0.06 pp` | `+0.21 pp` | `1.002x` | **Measured (`n=14,993` OOF)** |
| **Senior (`>36m`)** | `958` | `6.39%` | `34.03%` | `34.41%` | `+0.38 pp` | **`+12.11 pp`** | **`1.121x`** | **Measured (`n=14,993` OOF)** |
| **Health Needs (`Health >= 2`)** | `515` | `3.43%` | `35.92%` | `34.50%` | `-1.42 pp` | **`+14.00 pp`** | **`1.250x`** | **Measured (`n=14,993` OOF)** |

- **Empirical Calibration Integrity**: Predicted urgent probabilities stay within `<= 1.42 pp` of observed Class-4 slow rates across all five subgroups.
- **Correcting "Black Pet Syndrome" Intuition**: Dark coats (`28.10%`) vs. non-dark coats (`27.89%`) differ by only `+0.21 pp` in this dataset; PawCard follows data over folklore by assigning a near-neutral `1.002x` dark-coat factor while focusing strong fairness lifts on seniors (`1.121x`) and medical-need companions (`1.250x`).

---

## 4. Baseline vs. PawCard Long-Wait Fairness Reranking Comparison

PawCard's client-side matcher (`web/src/lib/matcher.ts`) blends visual coat proximity (`0.48`), temperament cosine similarity (`0.24`), species alignment (`+0.09` same-species), and **fairness-calibrated urgency (`0.20 × urgencyScore`)**, where:

$$\text{urgencyScore} = \text{clip}\!\Big(\big(P(\text{Class }4) + 0.45 \cdot P(\text{Class }3)\big) \times b_{\text{senior}} \times b_{\text{dark}} \times b_{\text{health}},\; 0.18,\; 0.98\Big)$$

### Table 4A — Analytical Urgency-Priority Gain (`Derived strictly from Measured n=14,993 OOF + pawcard_weights.json`)

| Subgroup | Population Share (`Measured`) | Unweighted Baseline Priority Weight | PawCard Effective Urgency Priority (`pred_urgent × boost`) | Relative Priority vs. Young (`<=6m`) | Interpretation | Provenance |
| :--- | :---: | :---: | :---: | :---: | :--- | :--- |
| **Young (`<=6m`)** | `68.13%` | `1.00x` (flat) | `0.2252` | `1.00x` (ref) | High organic demand; no artificial boost needed | **Analytical (from `n=14,993` OOF)** |
| **Non-Dark Coat** | `50.46%` | `1.00x` (flat) | `0.2835` | `1.26x` | Driven purely by calibrated urgency prior | **Analytical (from `n=14,993` OOF)** |
| **Dark Coat** | `49.54%` | `1.00x` (flat) | `0.2822` | `1.25x` | Empirically neutral vs. non-dark (`1.002x`) | **Analytical (from `n=14,993` OOF)** |
| **Senior (`>36m`)** | `6.39%` | `1.00x` (flat) | **`0.3857`** | **`1.71x`** | Counters `+12.11 pp` observed slow-adoption gap | **Analytical (from `n=14,993` OOF)** |
| **Health Needs (`Health >= 2`)** | `3.43%` | `1.00x` (flat) | **`0.4312`** | **`1.91x`** | Counters `+14.00 pp` gap & funds itemized vet grants | **Analytical (from `n=14,993` OOF)** |

### Table 4B — Row-Level Top-K Exposure Protocol (`Pending Kaggle Notebook Rerun`)

To complement the analytical priority comparison above with exact per-row `Top-K` (`K ∈ {50, 100, 250}`) exposure measurements (`Urgent@K`, `Senior@K`, `HealthIssue@K`) comparing a standard `photo_completeness_baseline` against `pawcard_urgency_fairness` over all `14,993` OOF listings, we have implemented and unit-tested `evaluate_fairness_reranking()` in [`ml/train_eval.py`](../ml/train_eval.py) and Cell 5 of [`ml/notebooks/pawcard_training_eval.ipynb`](../ml/notebooks/pawcard_training_eval.ipynb) (`ml/tests/test_pipeline.py`: `9/9` passing). Because local workspaces intentionally hold **zero raw Kaggle CSVs** (Rule 4b), row-level `n=14,993` `Top-K` exposure metrics are **not estimated or fabricated here** and will populate automatically on the next Kaggle Notebook execution.

---

## 5. Pawpularity 12-Flag Composition Weights (`Measured · n=9,912`)

Regularized linear effects (`l2 = 2.0`, intercept `38.039`) exported into `pawcard_weights.json`:

| Composition Flag | Weight | Consumer Tip Usage (`web/src/lib/photoAnalyzer.ts`) |
| :--- | :---: | :--- |
| **`Blur`** | **`-1.8887`** | Directly gates the sharpness/steadiness tip (`sharpness < 0.42 && compWeights.Blur < 0`) |
| **`Accessory`** | `+1.0848` | Reference positive signal (non-prescriptive) |
| **`Group`** | `+1.0087` | Supports dual-pet Keepsake Room framing |
| **`Face`** | `+0.5590` | Paired with local center-balance framing tip |
| **`Info`** | `-0.4052` | Reinforces uncluttered portrait stationery design |
| **`Subject Focus` / `Eyes`** | `-1.2283` / `-0.3281` | **Not used directly**: partial-regression collinearity once `Face` is controlled; replaced by direct local canvas luminance, RMS contrast, and framing heuristics |

---

## 6. Fundraising Unit Economics (`Simulated · 1,500 Monte Carlo Trials / 1,000 MAU`)

Reproducible simulation in `ml/train_eval.py` (`run_monte_carlo_fundraising(n_trials=1500, mau=1000, seed=2026)`) comparing PawCard's `$2 / $3 / $5` keepsake funnel (including organic postcard sharing and `3%–7%` local dHash duplicate blocking) against a plain `$10` direct donate button:

| Scenario (`1,000 MAU`) | Plain `$10` Donate Median (`p50`) | PawCard Net Median (`p50`) | Simulated Uplift | Base Infra Cost / `1,000 MAU` | Provenance |
| :--- | :---: | :---: | :---: | :---: | :--- |
| **Conservative** | `$28.17` | `$64.07` | `2.27x` | `$0.05 – $0.35` | **Simulated (`1,500` trials)** |
| **Base** | `$65.78` | `$150.55` | **`2.29x`** | `$0.05 – $0.35` | **Simulated (`1,500` trials)** |
| **Optimistic** | `$112.60` | `$289.41` | `2.57x` | `$0.05 – $0.35` | **Simulated (`1,500` trials)** |
