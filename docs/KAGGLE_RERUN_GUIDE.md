# PawCard — Turnkey 3-Step Kaggle Top-K Fairness Rerun Guide

> **Goal**: Run [`ml/notebooks/pawcard_training_eval.ipynb`](../ml/notebooks/pawcard_training_eval.ipynb) once on Kaggle's mounted `14,993`-row `petfinder-adoption-prediction` + `9,912`-row `petfinder-pawpularity-score` starter data (~2–3 minutes on CPU) to populate **Table 4B** (`Urgent@K`, `Senior@K`, `HealthIssue@K` for `K ∈ {50, 100, 250}`) in [`docs/ML_FAIRNESS_APPENDIX.md`](ML_FAIRNESS_APPENDIX.md) with 100% measured OOF figures.  
> **Rule 4b Discipline**: Local workspaces intentionally hold **zero raw Kaggle CSVs**, and zero Top-K numbers are ever estimated or invented offline.  
> **Official Kaggle Kernel**: `https://www.kaggle.com/code/breakneo/pawcard-training-eval`

---

## Step 1 — Upload or Push the Updated Notebook

Choose **either** the 60-second Browser flow **or** the Kaggle CLI flow:

### Option A: Kaggle Web UI (Zero CLI Setup)
1. Open `https://www.kaggle.com/code/breakneo/pawcard-training-eval` and click **Edit** (or create a new notebook under the `petfinder-ai-fur-good` competition page).
2. In the Notebook Editor menu, click **File → Import Notebook** and select `ml/notebooks/pawcard_training_eval.ipynb` from this repository.
3. Confirm in the right-hand **Input** sidebar that **`petfinder-ai-fur-good`** (containing both `petfinder-adoption-prediction/train/train.csv` and `petfinder-pawpularity-score/train.csv`) is attached. *(Cell 2 auto-detects `/kaggle/input/competitions/petfinder-ai-fur-good/...`, `/kaggle/input/petfinder-ai-fur-good/...`, and standalone dataset mounts.)*

### Option B: Kaggle CLI (`kaggle kernels push`)
1. Copy `ml/notebooks/pawcard_training_eval.ipynb` into a clean temporary push directory alongside a `kernel-metadata.json`:

```json
{
  "id": "breakneo/pawcard-training-eval",
  "title": "PawCard Training & Fairness Eval",
  "code_file": "pawcard_training_eval.ipynb",
  "language": "python",
  "kernel_type": "notebook",
  "is_private": "false",
  "enable_gpu": "false",
  "enable_tpu": "false",
  "enable_internet": "false",
  "competition_sources": ["petfinder-ai-fur-good"],
  "dataset_sources": [],
  "kernel_sources": []
}
```

2. Push and execute remotely on Kaggle CPU (requires local `~/.kaggle/kaggle.json` with valid API token; never commit credentials):

```sh
kaggle kernels push -p /tmp/pawcard-kaggle-push
kaggle kernels status breakneo/pawcard-training-eval
```

---

## Step 2 — Run All Cells & Verify `real_kaggle_starter` Guards (~2–3 Minutes)

Click **Save Version → Save & Run All (Commit)** (or wait for `COMPLETE` via `kaggle kernels status`). Confirm these four exact checkpoints in the output log before copying any numbers:

1. **Cell 2 (`DATA_SOURCE`)**: Prints BOTH:
   - `Loaded REAL adoption dataset: ... | shape=(14993, ...)`
   - `Loaded REAL Pawpularity dataset: ... | shape=(9912, ...)`
   - *(If you see `synthetic_smoke_placeholder`, STOP — the competition input dataset was not attached.)*
2. **Cell 3 (Zero Leakage)**: Prints `Verified 5-fold GroupKFold on RescuerID: ZERO group leakage across all folds.`
3. **Cell 4 (OOF Benchmark)**: Matches verified baseline/model OOF numbers (`n=14,993`, `5,595` rescuers; `LightGBM` Urgent Class-4 AUC `~0.7044`, `Linear` `~0.6602`).
4. **Cell 5 (Exports & Ready-to-Paste Table 4B)**:
   - Writes `/kaggle/working/pawcard_weights.json` (`< 100 KB`) and `/kaggle/working/eval_report.json` (including `fairness_reranking`).
   - Prints both the raw `Offline Top-K Fairness Reranking` JSON and a complete, ready-to-paste Markdown block starting with:
     `### Table 4B — Row-Level Top-K Exposure Comparison (**Measured (`n=14,993` OOF)**)`

---

## Step 3 — Paste Measured Table 4B Back Into Docs

1. **Update [`docs/ML_FAIRNESS_APPENDIX.md`](ML_FAIRNESS_APPENDIX.md)**:
   - Replace the `Pending Kaggle Notebook Rerun` paragraph under `### Table 4B` with the exact Markdown Table 4B printed by Cell 5.
   - Remove the `Pending Kaggle Notebook Rerun` bullet in Section 1 once populated.
2. **Sync Eval Report (Optional)**:
   - Download `/kaggle/working/eval_report.json` from the Kaggle Notebook Output tab and update `ml/artifacts/eval_report.json` (verify `"data_source": "real_kaggle_starter"` and zero raw rows or photos).
   - Keep `web/src/data/pawcard_weights.json` synced only if weights changed (`< 100 KB`).
3. **Optionally Cite 1 Sentence in [`docs/WRITEUP_DRAFT.md`](WRITEUP_DRAFT.md)**:
   - `docs/WRITEUP_DRAFT.md` is currently **`1,288` words** (`212` words below Kaggle's `1,500`-word cap), leaving ample headroom to replace the pending-rerun sentence in Section 2 with the measured `Top-50 / Top-100 / Top-250` lifts verbatim.
4. **Re-run Local Verification**:

```sh
python3 -m unittest discover -s ml/tests -v
wc -w docs/WRITEUP_DRAFT.md
```
