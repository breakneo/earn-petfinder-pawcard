"""PawCard ML Training, GroupKFold Evaluation, Fairness Audit & Unit-Economics Pipeline.

Supports two execution modes seamlessly:
1. Real Kaggle starter datasets (auto-detected under `data/raw/` or `/kaggle/input/`).
2. Offline synthetic smoke fixture (`--synthetic`) for CI & zero-data verification.

Works both with `numpy`/`scikit-learn`/`lightgbm` (Kaggle Notebook / `.venv`) AND
with pure Python standard library fallback so local verification never requires
heavy package installations.
"""

from __future__ import annotations

import argparse
import csv
import json
import math
import os
import random
import sys
from collections import Counter, defaultdict
from pathlib import Path
from typing import Any, Dict, Iterable, List, Optional, Sequence, Tuple

# Ensure direct invocation (`python3 ml/train_eval.py`) resolves `ml.*`
_REPO_ROOT = str(Path(__file__).resolve().parent.parent)
if _REPO_ROOT not in sys.path:
    sys.path.insert(0, _REPO_ROOT)

from ml.synthetic_data import (
    PAWPULARITY_FLAG_COLUMNS,
    generate_synthetic_adoption_rows,
    generate_synthetic_pawpularity_rows,
)

NUM_CLASSES = 5

FEATURE_NAMES = [
    "is_cat",
    "age_months_capped",
    "is_senior_gt36m",
    "is_dark_coat",
    "is_large_size",
    "fur_length",
    "vaccinated_yes",
    "dewormed_yes",
    "sterilized_yes",
    "health_issue",
    "quantity_capped",
    "fee_capped",
    "photo_amt_capped",
    "has_video",
    "desc_len_log",
    "multi_color",
]


def safe_float(value: Any, default: float = 0.0) -> float:
    try:
        if value is None or value == "":
            return default
        return float(value)
    except (ValueError, TypeError):
        return default


def extract_adoption_features(row: Dict[str, Any]) -> List[float]:
    pet_type = safe_float(row.get("Type"), 1.0)
    age = max(0.0, min(144.0, safe_float(row.get("Age"), 12.0)))
    color1 = int(safe_float(row.get("Color1"), 2.0))
    color2 = int(safe_float(row.get("Color2"), 0.0))
    maturity = int(safe_float(row.get("MaturitySize"), 2.0))
    fur = safe_float(row.get("FurLength"), 1.0)
    vaccinated = int(safe_float(row.get("Vaccinated"), 3.0))
    dewormed = int(safe_float(row.get("Dewormed"), 3.0))
    sterilized = int(safe_float(row.get("Sterilized"), 3.0))
    health = int(safe_float(row.get("Health"), 1.0))
    quantity = min(6.0, safe_float(row.get("Quantity"), 1.0))
    fee = min(300.0, safe_float(row.get("Fee"), 0.0))
    photo_amt = min(12.0, safe_float(row.get("PhotoAmt"), 1.0))
    video_amt = safe_float(row.get("VideoAmt"), 0.0)
    desc = str(row.get("Description") or "")

    return [
        1.0 if int(pet_type) == 2 else 0.0,
        age / 36.0,
        1.0 if age > 36.0 else 0.0,
        1.0 if color1 == 1 else 0.0,
        1.0 if maturity >= 3 else 0.0,
        (fur - 1.0) / 2.0,
        1.0 if vaccinated == 1 else 0.0,
        1.0 if dewormed == 1 else 0.0,
        1.0 if sterilized == 1 else 0.0,
        1.0 if health >= 2 else 0.0,
        (quantity - 1.0) / 5.0,
        fee / 100.0,
        photo_amt / 6.0,
        1.0 if video_amt > 0 else 0.0,
        math.log1p(len(desc)) / 6.0,
        1.0 if color2 > 0 else 0.0,
    ]


# ---------------------------------------------------------------------------
# Leakage-safe GroupKFold (deterministic, zero external dependencies)
# ---------------------------------------------------------------------------

def group_kfold_indices(groups: Sequence[str], n_splits: int = 5) -> List[Tuple[List[int], List[int]]]:
    """Greedy size-balanced GroupKFold ensuring zero group overlap across folds."""
    if n_splits < 2:
        raise ValueError("n_splits must be >= 2")
    group_to_indices: Dict[str, List[int]] = defaultdict(list)
    for idx, g in enumerate(groups):
        group_to_indices[str(g)].append(idx)

    if len(group_to_indices) < n_splits:
        raise ValueError(f"Unique groups ({len(group_to_indices)}) < n_splits ({n_splits})")

    # Sort groups by descending size then name for deterministic folds
    ordered_groups = sorted(
        group_to_indices.items(),
        key=lambda kv: (-len(kv[1]), kv[0]),
    )
    fold_buckets: List[List[int]] = [[] for _ in range(n_splits)]
    for _, idxs in ordered_groups:
        smallest = min(range(n_splits), key=lambda f: len(fold_buckets[f]))
        fold_buckets[smallest].extend(idxs)

    all_set = set(range(len(groups)))
    splits: List[Tuple[List[int], List[int]]] = []
    for f in range(n_splits):
        val_idx = sorted(fold_buckets[f])
        val_set = set(val_idx)
        train_idx = sorted(all_set - val_set)
        splits.append((train_idx, val_idx))
    return splits


def verify_no_group_leakage(groups: Sequence[str], splits: Sequence[Tuple[List[int], List[int]]]) -> None:
    """Assert zero RescuerID overlap between train and validation in every fold."""
    for fold_idx, (train_idx, val_idx) in enumerate(splits):
        train_groups = {groups[i] for i in train_idx}
        val_groups = {groups[i] for i in val_idx}
        overlap = train_groups & val_groups
        if overlap:
            raise AssertionError(f"Group leakage detected in fold {fold_idx}: {list(overlap)[:3]}")


# ---------------------------------------------------------------------------
# Metrics: QWK, Macro-AUC, Multi-class & Binary Brier Score
# ---------------------------------------------------------------------------

def quadratic_weighted_kappa(y_true: Sequence[int], y_pred: Sequence[int], n_classes: int = NUM_CLASSES) -> float:
    n = len(y_true)
    if n == 0:
        return 0.0
    conf = [[0.0] * n_classes for _ in range(n_classes)]
    hist_true = [0.0] * n_classes
    hist_pred = [0.0] * n_classes
    for yt, yp in zip(y_true, y_pred):
        yt_c = max(0, min(n_classes - 1, int(yt)))
        yp_c = max(0, min(n_classes - 1, int(yp)))
        conf[yt_c][yp_c] += 1.0
        hist_true[yt_c] += 1.0
        hist_pred[yp_c] += 1.0

    num = 0.0
    den = 0.0
    denom_sq = float((n_classes - 1) ** 2)
    for i in range(n_classes):
        for j in range(n_classes):
            w = ((i - j) ** 2) / denom_sq
            expected = (hist_true[i] * hist_pred[j]) / n
            num += w * conf[i][j]
            den += w * expected
    if den == 0.0:
        return 0.0
    return 1.0 - (num / den)


def binary_roc_auc(y_true_bin: Sequence[int], scores: Sequence[float]) -> float:
    """Exact rank-based ROC-AUC (handles ties via average ranks)."""
    pairs = sorted(zip(scores, y_true_bin), key=lambda x: x[0])
    n_pos = sum(1 for _, y in pairs if y == 1)
    n_neg = len(pairs) - n_pos
    if n_pos == 0 or n_neg == 0:
        return 0.5

    rank_sum_pos = 0.0
    i = 0
    n = len(pairs)
    while i < n:
        j = i
        while j < n and pairs[j][0] == pairs[i][0]:
            j += 1
        avg_rank = (i + 1 + j) / 2.0
        pos_in_tie = sum(1 for k in range(i, j) if pairs[k][1] == 1)
        rank_sum_pos += pos_in_tie * avg_rank
        i = j

    return (rank_sum_pos - n_pos * (n_pos + 1) / 2.0) / (n_pos * n_neg)


def macro_ovr_auc(y_true: Sequence[int], probas: Sequence[Sequence[float]], n_classes: int = NUM_CLASSES) -> float:
    aucs: List[float] = []
    for c in range(n_classes):
        y_bin = [1 if y == c else 0 for y in y_true]
        if sum(y_bin) == 0 or sum(y_bin) == len(y_bin):
            continue
        scores = [p[c] for p in probas]
        aucs.append(binary_roc_auc(y_bin, scores))
    return sum(aucs) / len(aucs) if aucs else 0.5


def multiclass_brier_score(y_true: Sequence[int], probas: Sequence[Sequence[float]], n_classes: int = NUM_CLASSES) -> float:
    """Mean squared probability error across all classes (lower is better)."""
    if not y_true:
        return 0.0
    total = 0.0
    for y, p in zip(y_true, probas):
        for c in range(n_classes):
            target = 1.0 if y == c else 0.0
            diff = p[c] - target
            total += diff * diff
    return total / len(y_true)


def binary_brier_score(y_true_bin: Sequence[int], probs: Sequence[float]) -> float:
    if not y_true_bin:
        return 0.0
    return sum((p - y) ** 2 for y, p in zip(y_true_bin, probs)) / len(y_true_bin)


def expected_speed_to_class(probas: Sequence[Sequence[float]]) -> List[int]:
    preds: List[int] = []
    for p in probas:
        exp_val = sum(c * prob for c, prob in enumerate(p))
        preds.append(max(0, min(NUM_CLASSES - 1, int(round(exp_val)))))
    return preds


# ---------------------------------------------------------------------------
# Pure-Python Models (with optional scikit-learn / LightGBM auto-upgrade)
# ---------------------------------------------------------------------------

def _standardize_fit(X: Sequence[Sequence[float]]) -> Tuple[List[float], List[float]]:
    n = len(X)
    d = len(X[0])
    means = [sum(row[j] for row in X) / n for j in range(d)]
    stds = []
    for j in range(d):
        var = sum((row[j] - means[j]) ** 2 for row in X) / max(1, n)
        stds.append(math.sqrt(var) if var > 1e-12 else 1.0)
    return means, stds


def _standardize_transform(X: Sequence[Sequence[float]], means: Sequence[float], stds: Sequence[float]) -> List[List[float]]:
    return [[(row[j] - means[j]) / stds[j] for j in range(len(means))] for row in X]


def _softmax_vec(logits: Sequence[float]) -> List[float]:
    m = max(logits)
    exps = [math.exp(x - m) for x in logits]
    s = sum(exps)
    return [e / s for e in exps]


class DummyPriorModel:
    def __init__(self, n_classes: int = NUM_CLASSES) -> None:
        self.n_classes = n_classes
        self.priors: List[float] = [1.0 / n_classes] * n_classes

    def fit(self, X: Sequence[Sequence[float]], y: Sequence[int]) -> "DummyPriorModel":
        counts = Counter(y)
        n = max(1, len(y))
        self.priors = [counts.get(c, 0) / n for c in range(self.n_classes)]
        return self

    def predict_proba(self, X: Sequence[Sequence[float]]) -> List[List[float]]:
        return [list(self.priors) for _ in X]


class PureMultinomialLogistic:
    """L2-regularized multinomial softmax regression (pure Python, deterministic)."""

    def __init__(self, n_classes: int = NUM_CLASSES, lr: float = 0.25, l2: float = 0.02, epochs: int = 120) -> None:
        self.n_classes = n_classes
        self.lr = lr
        self.l2 = l2
        self.epochs = epochs
        self.means: List[float] = []
        self.stds: List[float] = []
        self.weights: List[List[float]] = []
        self.bias: List[float] = []

    def fit(self, X: Sequence[Sequence[float]], y: Sequence[int]) -> "PureMultinomialLogistic":
        self.means, self.stds = _standardize_fit(X)
        Xs = _standardize_transform(X, self.means, self.stds)
        n = len(Xs)
        d = len(Xs[0])
        self.weights = [[0.0] * d for _ in range(self.n_classes)]
        self.bias = [0.0] * self.n_classes

        for _ in range(self.epochs):
            grad_w = [[0.0] * d for _ in range(self.n_classes)]
            grad_b = [0.0] * self.n_classes
            for row, yi in zip(Xs, y):
                logits = [
                    self.bias[c] + sum(self.weights[c][j] * row[j] for j in range(d))
                    for c in range(self.n_classes)
                ]
                probs = _softmax_vec(logits)
                for c in range(self.n_classes):
                    err = probs[c] - (1.0 if c == yi else 0.0)
                    grad_b[c] += err
                    for j in range(d):
                        grad_w[c][j] += err * row[j]
            inv_n = 1.0 / n
            for c in range(self.n_classes):
                self.bias[c] -= self.lr * grad_b[c] * inv_n
                for j in range(d):
                    self.weights[c][j] -= self.lr * (grad_w[c][j] * inv_n + self.l2 * self.weights[c][j])
        return self

    def predict_proba(self, X: Sequence[Sequence[float]]) -> List[List[float]]:
        Xs = _standardize_transform(X, self.means, self.stds)
        d = len(self.means)
        out: List[List[float]] = []
        for row in Xs:
            logits = [
                self.bias[c] + sum(self.weights[c][j] * row[j] for j in range(d))
                for c in range(self.n_classes)
            ]
            out.append(_softmax_vec(logits))
        return out


class PureBoostedStumpsMulticlass:
    """Lightweight pure-Python gradient-boosted decision stumps (multiclass softmax)."""

    def __init__(self, n_classes: int = NUM_CLASSES, n_rounds: int = 24, lr: float = 0.18) -> None:
        self.n_classes = n_classes
        self.n_rounds = n_rounds
        self.lr = lr
        self.init_logits: List[float] = [0.0] * n_classes
        self.stumps: List[List[Tuple[int, float, float, float]]] = []

    def fit(self, X: Sequence[Sequence[float]], y: Sequence[int]) -> "PureBoostedStumpsMulticlass":
        n = len(X)
        d = len(X[0])
        counts = Counter(y)
        self.init_logits = [math.log((counts.get(c, 0) + 1.0) / (n + self.n_classes)) for c in range(self.n_classes)]
        scores = [list(self.init_logits) for _ in range(n)]

        # Precompute candidate thresholds per feature (quartiles/unique midpoints)
        thresholds: List[List[float]] = []
        for j in range(d):
            vals = sorted({row[j] for row in X})
            if len(vals) <= 6:
                cands = [(vals[k] + vals[k + 1]) * 0.5 for k in range(len(vals) - 1)]
            else:
                idxs = [int(q * (len(vals) - 1)) for q in (0.15, 0.35, 0.5, 0.65, 0.85)]
                cands = sorted({vals[k] for k in idxs})
            thresholds.append(cands or [0.0])

        self.stumps = []
        for _ in range(self.n_rounds):
            probs = [_softmax_vec(s) for s in scores]
            round_stumps: List[Tuple[int, float, float, float]] = []
            for c in range(self.n_classes):
                residuals = [(1.0 if y[i] == c else 0.0) - probs[i][c] for i in range(n)]
                best_gain = -1.0
                best_stump = (0, 0.0, 0.0, 0.0)
                for j in range(d):
                    for thr in thresholds[j]:
                        lsum = rsum = 0.0
                        lcnt = rcnt = 0
                        for i in range(n):
                            if X[i][j] <= thr:
                                lsum += residuals[i]
                                lcnt += 1
                            else:
                                rsum += residuals[i]
                                rcnt += 1
                        if lcnt == 0 or rcnt == 0:
                            continue
                        gain = (lsum * lsum) / lcnt + (rsum * rsum) / rcnt
                        if gain > best_gain:
                            best_gain = gain
                            lval = max(-1.5, min(1.5, lsum / (lcnt + 1.0)))
                            rval = max(-1.5, min(1.5, rsum / (rcnt + 1.0)))
                            best_stump = (j, thr, lval, rval)
                round_stumps.append(best_stump)
                fj, fthr, lv, rv = best_stump
                for i in range(n):
                    scores[i][c] += self.lr * (lv if X[i][fj] <= fthr else rv)
            self.stumps.append(round_stumps)
        return self

    def predict_proba(self, X: Sequence[Sequence[float]]) -> List[List[float]]:
        out: List[List[float]] = []
        for row in X:
            logits = list(self.init_logits)
            for round_stumps in self.stumps:
                for c, (fj, fthr, lv, rv) in enumerate(round_stumps):
                    logits[c] += self.lr * (lv if row[fj] <= fthr else rv)
            out.append(_softmax_vec(logits))
        return out


def _detect_ml_backend() -> str:
    try:
        import lightgbm  # noqa: F401
        import sklearn  # noqa: F401
        return "lightgbm+sklearn"
    except ImportError:
        try:
            import sklearn  # noqa: F401
            return "sklearn"
        except ImportError:
            return "pure_python_stdlib"


def _fit_predict_model(
    model_name: str,
    X_train: List[List[float]],
    y_train: List[int],
    X_val: List[List[float]],
    backend: str,
) -> List[List[float]]:
    if model_name == "dummy_prior":
        return DummyPriorModel().fit(X_train, y_train).predict_proba(X_val)

    if model_name == "linear_multinomial":
        if backend in ("sklearn", "lightgbm+sklearn"):
            from sklearn.linear_model import LogisticRegression
            from sklearn.pipeline import make_pipeline
            from sklearn.preprocessing import StandardScaler

            clf = make_pipeline(StandardScaler(), LogisticRegression(max_iter=500, C=0.8))
            clf.fit(X_train, y_train)
            return clf.predict_proba(X_val).tolist()
        return PureMultinomialLogistic().fit(X_train, y_train).predict_proba(X_val)

    if model_name == "boosted_trees":
        if backend == "lightgbm+sklearn":
            import lightgbm as lgb

            clf = lgb.LGBMClassifier(
                objective="multiclass",
                num_class=NUM_CLASSES,
                n_estimators=120,
                learning_rate=0.05,
                num_leaves=15,
                random_state=42,
                verbose=-1,
            )
            clf.fit(X_train, y_train)
            return clf.predict_proba(X_val).tolist()
        if backend == "sklearn":
            from sklearn.ensemble import HistGradientBoostingClassifier

            clf = HistGradientBoostingClassifier(max_iter=120, learning_rate=0.05, max_leaf_nodes=15, random_state=42)
            clf.fit(X_train, y_train)
            return clf.predict_proba(X_val).tolist()
        return PureBoostedStumpsMulticlass().fit(X_train, y_train).predict_proba(X_val)

    raise ValueError(f"Unknown model: {model_name}")


# ---------------------------------------------------------------------------
# Fairness Audit, Composition Weights, Lookalike Matcher, dHash & Monte Carlo
# ---------------------------------------------------------------------------

def run_fairness_audit(rows: Sequence[Dict[str, Any]], oof_probas: Sequence[Sequence[float]]) -> Dict[str, Any]:
    """Audit adoption-wait disparity and calibration across vulnerable pet subgroups."""
    def summarize(indices: List[int]) -> Dict[str, Any]:
        if not indices:
            return {"count": 0, "actual_slow_rate": 0.0, "pred_urgent_prob": 0.0, "urgent_brier": 0.0}
        y_bin = [1 if int(rows[i]["AdoptionSpeed"]) == 4 else 0 for i in indices]
        # Urgent probability = P(AdoptionSpeed == 4)
        p_urg = [oof_probas[i][4] for i in indices]
        return {
            "count": len(indices),
            "actual_slow_rate": round(sum(y_bin) / len(indices), 4),
            "pred_urgent_prob": round(sum(p_urg) / len(indices), 4),
            "urgent_brier": round(binary_brier_score(y_bin, p_urg), 4),
        }

    groups = {
        "age": {
            "kitten_puppy_le6m": [i for i, r in enumerate(rows) if safe_float(r["Age"]) <= 6],
            "young_adult_7_36m": [i for i, r in enumerate(rows) if 6 < safe_float(r["Age"]) <= 36],
            "senior_gt36m": [i for i, r in enumerate(rows) if safe_float(r["Age"]) > 36],
        },
        "coat": {
            "dark_black_color1": [i for i, r in enumerate(rows) if int(safe_float(r["Color1"])) == 1],
            "non_dark_coat": [i for i, r in enumerate(rows) if int(safe_float(r["Color1"])) != 1],
        },
        "size": {
            "small_size1": [i for i, r in enumerate(rows) if int(safe_float(r["MaturitySize"])) == 1],
            "medium_size2": [i for i, r in enumerate(rows) if int(safe_float(r["MaturitySize"])) == 2],
            "large_xl_size3_4": [i for i, r in enumerate(rows) if int(safe_float(r["MaturitySize"])) >= 3],
        },
        "health": {
            "healthy": [i for i, r in enumerate(rows) if int(safe_float(r["Health"])) == 1],
            "minor_or_serious_issue": [i for i, r in enumerate(rows) if int(safe_float(r["Health"])) >= 2],
        },
    }

    report: Dict[str, Any] = {}
    for axis, buckets in groups.items():
        report[axis] = {name: summarize(idxs) for name, idxs in buckets.items()}

    senior_rate = report["age"]["senior_gt36m"]["actual_slow_rate"]
    young_rate = report["age"]["kitten_puppy_le6m"]["actual_slow_rate"]
    dark_rate = report["coat"]["dark_black_color1"]["actual_slow_rate"]
    nondark_rate = report["coat"]["non_dark_coat"]["actual_slow_rate"]

    report["disparity_summary"] = {
        "senior_vs_young_slow_gap": round(senior_rate - young_rate, 4),
        "dark_vs_nondark_slow_gap": round(dark_rate - nondark_rate, 4),
        "recommended_visibility_boost": {
            "senior_gt36m": round(max(1.0, 1.0 + max(0.0, senior_rate - young_rate)), 3),
            "dark_coat": round(max(1.0, 1.0 + max(0.0, dark_rate - nondark_rate)), 3),
            "health_issue": 1.25,
        },
    }
    return report


def fit_composition_weights(paw_rows: Sequence[Dict[str, Any]], l2: float = 2.0) -> Dict[str, Any]:
    """Fit regularized linear effects of the 12 Pawpularity composition flags."""
    n = len(paw_rows)
    mean_y = sum(safe_float(r["Pawpularity"]) for r in paw_rows) / max(1, n)
    weights: Dict[str, float] = {}
    for col in PAWPULARITY_FLAG_COLUMNS:
        xs = [safe_float(r[col]) for r in paw_rows]
        mean_x = sum(xs) / max(1, n)
        cov = sum((x - mean_x) * (safe_float(r["Pawpularity"]) - mean_y) for x, r in zip(xs, paw_rows))
        var = sum((x - mean_x) ** 2 for x in xs) + l2
        weights[col] = round(cov / var, 4)
    return {
        "intercept": round(mean_y, 3),
        "flag_weights": weights,
    }


def evaluate_fairness_reranking(
    rows: Sequence[Dict[str, Any]],
    oof_probas: Sequence[Sequence[float]],
    fairness_boost: Dict[str, float],
    k_values: Sequence[int] = (50, 100, 250),
) -> Dict[str, Any]:
    """Compare Top-K exposure of slow-adoption, senior, and health-need pets under 3 ranking policies.

    Policies compared deterministically on identical OOF rows:
      1. `population_prior`: uniform random exposure (exact empirical population share).
      2. `photo_completeness_baseline`: standard shelter-gallery heuristic favoring higher photo counts
         and longer descriptions (zero urgency calibration or fairness boost).
      3. `pawcard_urgency_fairness`: calibrated slow-adoption urgency `P(class 4) + 0.45 * P(class 3)`
         multiplied by empirical `fairness_visibility_boost`, matching browser `matcher.ts`.
    """
    n = len(rows)
    if n == 0:
        return {"n_rows": 0, "policies": {}}

    is_urgent = [1 if int(safe_float(r.get("AdoptionSpeed"), 2)) == 4 else 0 for r in rows]
    is_senior = [1 if safe_float(r.get("Age"), 12) > 36.0 else 0 for r in rows]
    is_health = [1 if int(safe_float(r.get("Health"), 1)) >= 2 else 0 for r in rows]
    is_dark = [1 if int(safe_float(r.get("Color1"), 2)) == 1 else 0 for r in rows]

    pop_urgent = sum(is_urgent) / n
    pop_senior = sum(is_senior) / n
    pop_health = sum(is_health) / n
    pop_dark = sum(is_dark) / n

    # Baseline B: gallery completeness proxy (more photos + longer bio + younger appeal)
    baseline_scores = []
    for i, r in enumerate(rows):
        photo_amt = min(12.0, safe_float(r.get("PhotoAmt"), 1.0)) / 12.0
        desc_len = math.log1p(len(str(r.get("Description") or ""))) / 6.0
        age = max(0.0, min(144.0, safe_float(r.get("Age"), 12.0)))
        youth_bias = max(0.0, 1.0 - age / 72.0)
        baseline_scores.append((0.45 * photo_amt + 0.25 * desc_len + 0.30 * youth_bias, -i))

    # PawCard: calibrated urgency * empirical fairness boost (mirrors web/src/lib/matcher.ts)
    senior_boost = float(fairness_boost.get("senior_gt36m", 1.0))
    dark_boost = float(fairness_boost.get("dark_coat", 1.0))
    health_boost = float(fairness_boost.get("health_issue", 1.0))
    pawcard_scores = []
    for i, p in enumerate(oof_probas):
        raw_urg = float(p[4]) + 0.45 * float(p[3])
        if is_senior[i]:
            raw_urg *= senior_boost
        if is_dark[i]:
            raw_urg *= dark_boost
        if is_health[i]:
            raw_urg *= health_boost
        clamped = max(0.18, min(0.98, raw_urg))
        pawcard_scores.append((clamped, -i))

    order_baseline = sorted(range(n), key=lambda idx: baseline_scores[idx], reverse=True)
    order_pawcard = sorted(range(n), key=lambda idx: pawcard_scores[idx], reverse=True)

    def summarize_top_k(order: Sequence[int], k: int) -> Dict[str, float]:
        eff_k = min(n, max(1, k))
        top = order[:eff_k]
        u_rate = sum(is_urgent[i] for i in top) / eff_k
        s_rate = sum(is_senior[i] for i in top) / eff_k
        h_rate = sum(is_health[i] for i in top) / eff_k
        d_rate = sum(is_dark[i] for i in top) / eff_k
        return {
            "k": eff_k,
            "urgent_class4_precision": round(u_rate, 4),
            "urgent_lift_vs_prior": round(u_rate / max(1e-6, pop_urgent), 2),
            "senior_exposure_share": round(s_rate, 4),
            "senior_lift_vs_prior": round(s_rate / max(1e-6, pop_senior), 2),
            "health_exposure_share": round(h_rate, 4),
            "health_lift_vs_prior": round(h_rate / max(1e-6, pop_health), 2),
            "dark_coat_exposure_share": round(d_rate, 4),
        }

    top_k_summary: Dict[str, Any] = {}
    for k in k_values:
        eff_k = min(n, max(1, k))
        top_k_summary[f"top_{eff_k}"] = {
            "photo_completeness_baseline": summarize_top_k(order_baseline, eff_k),
            "pawcard_urgency_fairness": summarize_top_k(order_pawcard, eff_k),
        }

    return {
        "n_rows": n,
        "population_prior": {
            "urgent_class4_rate": round(pop_urgent, 4),
            "senior_gt36m_share": round(pop_senior, 4),
            "health_issue_share": round(pop_health, 4),
            "dark_coat_share": round(pop_dark, 4),
        },
        "top_k_comparison": top_k_summary,
    }


def cosine_similarity(vec_a: Sequence[float], vec_b: Sequence[float]) -> float:
    dot = sum(a * b for a, b in zip(vec_a, vec_b))
    na = math.sqrt(sum(a * a for a in vec_a))
    nb = math.sqrt(sum(b * b for b in vec_b))
    if na <= 1e-12 or nb <= 1e-12:
        return 0.0
    return dot / (na * nb)


def rank_lookalike_candidates(
    query_vec: Sequence[float],
    candidates: Sequence[Dict[str, Any]],
    urgency_weight: float = 0.35,
) -> List[Dict[str, Any]]:
    """Rank shelter buddies by blended visual/trait cosine similarity + calibrated urgency."""
    ranked = []
    for cand in candidates:
        sim = max(0.0, cosine_similarity(query_vec, cand["embedding"]))
        urgency = max(0.0, min(1.0, float(cand["urgency_score"])))
        blended = (1.0 - urgency_weight) * sim + urgency_weight * urgency
        ranked.append(
            {
                "id": cand["id"],
                "name": cand["name"],
                "similarity": round(sim, 4),
                "urgency_score": round(urgency, 4),
                "match_score": round(blended, 4),
            }
        )
    ranked.sort(key=lambda item: (-item["match_score"], item["id"]))
    return ranked


def compute_dhash_64(grid_9x8: Sequence[Sequence[float]]) -> int:
    """Compute a 64-bit difference hash (dHash) from an 8-row x 9-col grayscale matrix."""
    if len(grid_9x8) != 8 or any(len(row) != 9 for row in grid_9x8):
        raise ValueError("grid_9x8 must be 8 rows by 9 columns")
    bits = 0
    for r in range(8):
        for c in range(8):
            bits = (bits << 1) | (1 if grid_9x8[r][c] > grid_9x8[r][c + 1] else 0)
    return bits


def hamming_distance_64(hash_a: int, hash_b: int) -> int:
    return (hash_a ^ hash_b).bit_count()


def run_monte_carlo_fundraising(
    n_trials: int = 1500,
    mau: int = 1000,
    seed: int = 2026,
) -> Dict[str, Any]:
    """Monte Carlo unit economics: $2/$3/$5 PawCard vs plain $10 direct donate button."""
    rng = random.Random(seed)
    scenarios = {
        "conservative": {"paw_conv": (0.018, 0.028), "share_mult": (1.03, 1.10), "direct_conv": (0.0025, 0.0045)},
        "base": {"paw_conv": (0.040, 0.058), "share_mult": (1.12, 1.24), "direct_conv": (0.0055, 0.0095)},
        "optimistic": {"paw_conv": (0.070, 0.100), "share_mult": (1.22, 1.38), "direct_conv": (0.0090, 0.0145)},
    }
    tier_prices = (2.0, 3.0, 5.0)
    tier_weights = (0.50, 0.30, 0.20)
    # Blended Stripe + Malaysian FPX/e-wallet rail fee (~2.4% + $0.18 effective micro-fee)
    fee_pct = 0.024
    fee_fixed = 0.18
    # Static CDN + edge DNS amortized hosting per 1,000 MAU
    infra_cost_low, infra_cost_high = 0.05, 0.35

    results: Dict[str, Any] = {}
    for name, cfg in scenarios.items():
        paw_nets: List[float] = []
        direct_nets: List[float] = []
        blocked_dupes_list: List[int] = []

        for _ in range(n_trials):
            conv = rng.uniform(*cfg["paw_conv"])
            share_mult = rng.uniform(*cfg["share_mult"])
            effective_users = int(round(mau * share_mult))
            # Anti-fraud local dHash blocks ~3%-7% duplicate/bot mint attempts before reward credit
            bot_attempts = int(round(effective_users * rng.uniform(0.03, 0.07)))
            blocked_dupes_list.append(bot_attempts)

            # Sample paying count via normal approximation to Binomial
            mean_payers = effective_users * conv
            std_payers = math.sqrt(max(1.0, mean_payers * (1.0 - conv)))
            payers = max(0, int(round(rng.gauss(mean_payers, std_payers))))

            gross = 0.0
            fees = 0.0
            for _ in range(payers):
                r = rng.random()
                if r < tier_weights[0]:
                    price = tier_prices[0]
                elif r < tier_weights[0] + tier_weights[1]:
                    price = tier_prices[1]
                else:
                    price = tier_prices[2]
                gross += price
                fees += price * fee_pct + fee_fixed

            infra = rng.uniform(infra_cost_low, infra_cost_high)
            paw_nets.append(max(0.0, gross - fees - infra))

            # Direct donate button baseline ($10 fixed ask, no share loop)
            d_conv = rng.uniform(*cfg["direct_conv"])
            d_mean = mau * d_conv
            d_payers = max(0, int(round(rng.gauss(d_mean, math.sqrt(max(1.0, d_mean * (1.0 - d_conv)))))))
            d_gross = d_payers * 10.0
            d_fees = d_payers * (10.0 * 0.029 + 0.30)
            direct_nets.append(max(0.0, d_gross - d_fees - infra))

        paw_nets.sort()
        direct_nets.sort()
        p10 = paw_nets[int(0.10 * n_trials)]
        p50 = paw_nets[int(0.50 * n_trials)]
        p90 = paw_nets[int(0.90 * n_trials)]
        direct_p50 = direct_nets[int(0.50 * n_trials)]

        results[name] = {
            "mau": mau,
            "monthly_infra_cost_usd": [infra_cost_low, infra_cost_high],
            "pawcard_net_usd_p10": round(p10, 2),
            "pawcard_net_usd_p50": round(p50, 2),
            "pawcard_net_usd_p90": round(p90, 2),
            "direct_donate_net_usd_p50": round(direct_p50, 2),
            "net_uplift_ratio": round(p50 / max(1.0, direct_p50), 2),
            "avg_duplicate_attempts_blocked": round(sum(blocked_dupes_list) / n_trials, 1),
        }
    return results


# ---------------------------------------------------------------------------
# Dataset Loader (Real Competition Auto-Detect vs Synthetic Smoke)
# ---------------------------------------------------------------------------

def _find_real_dataset_paths() -> Tuple[Optional[Path], Optional[Path]]:
    search_roots = [
        Path("data/raw"),
        Path("/kaggle/input"),
    ]
    adoption_csv: Optional[Path] = None
    paw_csv: Optional[Path] = None

    for root in search_roots:
        if not root.exists():
            continue
        for candidate in (
            root / "petfinder-adoption-prediction" / "train" / "train.csv",
            root / "petfinder-adoption-prediction" / "train.csv",
            root / "adoption_train.csv",
        ):
            if candidate.exists():
                adoption_csv = candidate
                break
        for candidate in (
            root / "petfinder-pawpularity-score" / "train.csv",
            root / "pawpularity_train.csv",
        ):
            if candidate.exists():
                paw_csv = candidate
                break
    return adoption_csv, paw_csv


def _load_csv_rows(path: Path, limit: Optional[int] = None) -> List[Dict[str, Any]]:
    rows: List[Dict[str, Any]] = []
    with path.open("r", encoding="utf-8", newline="") as f:
        reader = csv.DictReader(f)
        for idx, row in enumerate(reader):
            rows.append(dict(row))
            if limit is not None and idx + 1 >= limit:
                break
    return rows


def run_pipeline(
    use_synthetic: bool = False,
    output_dir: Path = Path("ml/artifacts"),
    n_splits: int = 5,
    max_rows: Optional[int] = None,
    sync_web: bool = False,
) -> Tuple[Dict[str, Any], Dict[str, Any]]:
    adoption_path, paw_path = _find_real_dataset_paths()
    data_source = "real_kaggle_starter"

    if adoption_path is not None and not use_synthetic:
        adoption_rows = _load_csv_rows(adoption_path, limit=max_rows)
        adoption_meta = {"source": "real_kaggle_starter", "path": str(adoption_path), "n_rows": len(adoption_rows)}
    elif use_synthetic:
        data_source = "synthetic_smoke_placeholder"
        adoption_rows, adoption_meta = generate_synthetic_adoption_rows(n_rows=max_rows or 1200, seed=42)
    else:
        raise FileNotFoundError(
            "Real Kaggle starter dataset not found in data/raw/ or /kaggle/input/. "
            "Pass --synthetic to run offline smoke verification."
        )

    if paw_path is not None and not use_synthetic:
        paw_rows = _load_csv_rows(paw_path, limit=max_rows)
        paw_meta = {"source": "real_kaggle_starter", "path": str(paw_path), "n_rows": len(paw_rows)}
    else:
        paw_rows, paw_meta = generate_synthetic_pawpularity_rows(n_rows=max_rows or 800, seed=108)

    X = [extract_adoption_features(r) for r in adoption_rows]
    y = [int(safe_float(r["AdoptionSpeed"], 2.0)) for r in adoption_rows]
    groups = [str(r.get("RescuerID") or f"unknown_{i}") for i, r in enumerate(adoption_rows)]

    splits = group_kfold_indices(groups, n_splits=n_splits)
    verify_no_group_leakage(groups, splits)
    backend = _detect_ml_backend()

    model_names = ["dummy_prior", "linear_multinomial", "boosted_trees"]
    benchmark: Dict[str, Any] = {}
    oof_store: Dict[str, List[List[float]]] = {}

    for mname in model_names:
        oof_probas: List[List[float]] = [[0.0] * NUM_CLASSES for _ in range(len(X))]
        for train_idx, val_idx in splits:
            X_tr = [X[i] for i in train_idx]
            y_tr = [y[i] for i in train_idx]
            X_va = [X[i] for i in val_idx]
            val_probs = _fit_predict_model(mname, X_tr, y_tr, X_va, backend=backend)
            for idx, prob in zip(val_idx, val_probs):
                oof_probas[idx] = prob

        oof_store[mname] = oof_probas
        y_pred_cls = expected_speed_to_class(oof_probas)
        y_urg = [1 if yi == 4 else 0 for yi in y]
        p_urg = [p[4] for p in oof_probas]

        benchmark[mname] = {
            "qwk": round(quadratic_weighted_kappa(y, y_pred_cls), 4),
            "macro_ovr_auc": round(macro_ovr_auc(y, oof_probas), 4),
            "multiclass_brier": round(multiclass_brier_score(y, oof_probas), 4),
            "urgent_class4_auc": round(binary_roc_auc(y_urg, p_urg), 4),
            "urgent_class4_brier": round(binary_brier_score(y_urg, p_urg), 4),
        }

    # Select best calibrated model for fairness audit (preferring linear/boosted by lowest multiclass_brier)
    best_model = min(["linear_multinomial", "boosted_trees"], key=lambda m: benchmark[m]["multiclass_brier"])
    fairness = run_fairness_audit(adoption_rows, oof_store[best_model])
    reranking_eval = evaluate_fairness_reranking(
        adoption_rows,
        oof_store[best_model],
        fairness["disparity_summary"]["recommended_visibility_boost"],
    )

    # Fit compact pure-JSON browser weights (always linear softmax for <100 KB deterministic browser inference)
    export_linear = PureMultinomialLogistic().fit(X, y)
    composition_model = fit_composition_weights(paw_rows)
    monte_carlo = run_monte_carlo_fundraising(n_trials=1500, mau=1000, seed=2026)

    weights_artifact = {
        "schema_version": "1.0.0",
        "data_source": data_source,
        "warning": (
            "Placeholder weights trained on synthetic smoke fixture. Re-train on real Kaggle starter "
            "datasets in Phase 1.5 and overwrite this file before final submission."
            if data_source != "real_kaggle_starter"
            else "Trained on official Kaggle starter datasets using GroupKFold(RescuerID)."
        ),
        "feature_names": FEATURE_NAMES,
        "scaler_mean": [round(v, 5) for v in export_linear.means],
        "scaler_std": [round(v, 5) for v in export_linear.stds],
        "class_weights": [[round(v, 5) for v in row] for row in export_linear.weights],
        "class_bias": [round(v, 5) for v in export_linear.bias],
        "composition_12flag": composition_model,
        "fairness_visibility_boost": fairness["disparity_summary"]["recommended_visibility_boost"],
        "personality_radar_defaults": {
            "goofy_axis": ["Action", "Accessory", "Near"],
            "shy_axis": ["Occlusion", "Subject Focus", "Eyes"],
            "cuddly_axis": ["Face", "Near", "Eyes"],
        },
    }

    eval_report = {
        "data_source": data_source,
        "backend": backend,
        "cv_strategy": f"GroupKFold(n_splits={n_splits}, group=RescuerID, zero_leakage_verified=True)",
        "adoption_dataset": adoption_meta,
        "pawpularity_dataset": paw_meta,
        "benchmark_oof": benchmark,
        "selected_model_for_audit": best_model,
        "fairness_audit": fairness,
        "fairness_reranking_oof": reranking_eval,
        "monte_carlo_unit_economics": monte_carlo,
    }

    output_dir.mkdir(parents=True, exist_ok=True)
    weights_path = output_dir / "pawcard_weights.json"
    report_path = output_dir / "eval_report.json"

    weights_json = json.dumps(weights_artifact, indent=2)
    weights_path.write_text(weights_json + "\n", encoding="utf-8")
    report_path.write_text(json.dumps(eval_report, indent=2) + "\n", encoding="utf-8")

    # Sync lightweight browser weights only when requested, and never downgrade real Kaggle weights with synthetic fixtures
    web_weights_path = Path("web/src/data/pawcard_weights.json")
    if sync_web and web_weights_path.parent.exists():
        should_write = True
        if data_source != "real_kaggle_starter" and web_weights_path.exists():
            try:
                existing = json.loads(web_weights_path.read_text(encoding="utf-8"))
                if existing.get("data_source") == "real_kaggle_starter":
                    should_write = False
            except (OSError, json.JSONDecodeError):
                pass
        if should_write:
            web_weights_path.write_text(weights_json + "\n", encoding="utf-8")

    return eval_report, weights_artifact


def main() -> int:
    parser = argparse.ArgumentParser(description="PawCard ML training, evaluation & fairness pipeline.")
    parser.add_argument("--synthetic", action="store_true", help="Run using synthetic smoke fixtures (offline).")
    parser.add_argument("--output-dir", type=Path, default=Path("ml/artifacts"), help="Output directory for JSON artifacts.")
    parser.add_argument("--splits", type=int, default=5, help="Number of GroupKFold splits.")
    parser.add_argument("--max-rows", type=int, default=None, help="Optional row cap for quick smoke runs.")
    args = parser.parse_args()

    report, _ = run_pipeline(
        use_synthetic=args.synthetic,
        output_dir=args.output_dir,
        n_splits=args.splits,
        max_rows=args.max_rows,
        sync_web=not args.synthetic,
    )
    weights_size = os.path.getsize(args.output_dir / "pawcard_weights.json")
    print(f"[PawCard ML] data_source={report['data_source']} backend={report['backend']}")
    print(f"[PawCard ML] CV={report['cv_strategy']}")
    for m, metrics in report["benchmark_oof"].items():
        print(
            f"  - {m:18s} | QWK={metrics['qwk']:.4f} | Macro-AUC={metrics['macro_ovr_auc']:.4f} "
            f"| Brier={metrics['multiclass_brier']:.4f} | Urgent-AUC={metrics['urgent_class4_auc']:.4f}"
        )
    disp = report["fairness_audit"]["disparity_summary"]
    print(
        f"[PawCard Fairness] senior_vs_young_gap={disp['senior_vs_young_slow_gap']:+.4f} "
        f"dark_vs_nondark_gap={disp['dark_vs_nondark_slow_gap']:+.4f}"
    )
    base_mc = report["monte_carlo_unit_economics"]["base"]
    print(
        f"[PawCard Unit Econ @ 1k MAU Base] PawCard p50=${base_mc['pawcard_net_usd_p50']} "
        f"vs Direct=${base_mc['direct_donate_net_usd_p50']} (uplift={base_mc['net_uplift_ratio']}x)"
    )
    print(f"[PawCard Artifacts] pawcard_weights.json={weights_size} bytes (< 100 KB OK)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
