"""Unit tests for PawCard ML pipeline, leakage prevention, metrics, dHash, and unit economics.

Compatible with both `pytest` and Python's built-in `unittest` runner.
"""

from __future__ import annotations

import json
import tempfile
import unittest
from pathlib import Path

from ml.build_notebook import build_notebook
from ml.synthetic_data import (
    ADOPTION_COLUMNS,
    PAWPULARITY_COLUMNS,
    generate_synthetic_adoption_rows,
    generate_synthetic_pawpularity_rows,
)
from ml.train_eval import (
    FEATURE_NAMES,
    binary_brier_score,
    binary_roc_auc,
    compute_dhash_64,
    cosine_similarity,
    evaluate_fairness_reranking,
    group_kfold_indices,
    hamming_distance_64,
    macro_ovr_auc,
    multiclass_brier_score,
    quadratic_weighted_kappa,
    rank_lookalike_candidates,
    run_monte_carlo_fundraising,
    run_pipeline,
    verify_no_group_leakage,
)


class TestPawCardMLPipeline(unittest.TestCase):
    def test_synthetic_schemas_match_kaggle_starters(self) -> None:
        adopt_rows, adopt_meta = generate_synthetic_adoption_rows(n_rows=60, n_rescuers=10, seed=7)
        paw_rows, paw_meta = generate_synthetic_pawpularity_rows(n_rows=40, seed=9)
        self.assertEqual(adopt_meta["source"], "synthetic_smoke_fixture")
        self.assertEqual(paw_meta["source"], "synthetic_smoke_fixture")
        self.assertEqual(set(adopt_rows[0].keys()), set(ADOPTION_COLUMNS))
        self.assertEqual(set(paw_rows[0].keys()), set(PAWPULARITY_COLUMNS))

    def test_group_kfold_zero_rescuer_leakage(self) -> None:
        rows, _ = generate_synthetic_adoption_rows(n_rows=250, n_rescuers=20, seed=11)
        groups = [str(r["RescuerID"]) for r in rows]
        splits = group_kfold_indices(groups, n_splits=5)
        self.assertEqual(len(splits), 5)
        verify_no_group_leakage(groups, splits)
        covered = sorted(idx for _, val_idx in splits for idx in val_idx)
        self.assertEqual(covered, list(range(len(rows))))

    def test_metrics_qwk_auc_and_brier_exactness(self) -> None:
        # Perfect QWK = 1.0
        self.assertAlmostEqual(quadratic_weighted_kappa([0, 1, 2, 3, 4], [0, 1, 2, 3, 4]), 1.0, places=6)
        # Constant prediction QWK = 0.0
        self.assertAlmostEqual(quadratic_weighted_kappa([0, 1, 2, 3, 4], [2, 2, 2, 2, 2]), 0.0, places=6)
        # Perfect ROC-AUC = 1.0
        self.assertAlmostEqual(binary_roc_auc([0, 0, 1, 1], [0.1, 0.2, 0.8, 0.9]), 1.0, places=6)
        # Perfect multiclass Brier = 0.0
        probas = [[1.0, 0.0, 0.0], [0.0, 1.0, 0.0], [0.0, 0.0, 1.0]]
        self.assertAlmostEqual(multiclass_brier_score([0, 1, 2], probas, n_classes=3), 0.0, places=6)
        self.assertAlmostEqual(macro_ovr_auc([0, 1, 2], probas, n_classes=3), 1.0, places=6)
        self.assertAlmostEqual(binary_brier_score([0, 1], [0.2, 0.8]), 0.04, places=6)

    def test_lookalike_cosine_and_urgency_reranking(self) -> None:
        self.assertAlmostEqual(cosine_similarity([1.0, 0.0, 0.0], [1.0, 0.0, 0.0]), 1.0, places=6)
        self.assertAlmostEqual(cosine_similarity([1.0, 0.0], [0.0, 1.0]), 0.0, places=6)
        candidates = [
            {"id": "a", "name": "FastPup", "embedding": [0.9, 0.1, 0.0], "urgency_score": 0.10},
            {"id": "b", "name": "SeniorShadow", "embedding": [0.88, 0.12, 0.0], "urgency_score": 0.92},
        ]
        ranked = rank_lookalike_candidates([0.9, 0.1, 0.0], candidates, urgency_weight=0.35)
        self.assertEqual(ranked[0]["id"], "b")
        self.assertGreater(ranked[0]["match_score"], ranked[1]["match_score"])

    def test_dhash_64_consistency_and_hamming_distance(self) -> None:
        grad_a = [[float(c * 10 + r) for c in range(9)] for r in range(8)]
        grad_b = [[float(c * 10 + r) for c in range(9)] for r in range(8)]
        grad_flipped = [[float((8 - c) * 10 + r) for c in range(9)] for r in range(8)]
        ha = compute_dhash_64(grad_a)
        hb = compute_dhash_64(grad_b)
        hf = compute_dhash_64(grad_flipped)
        self.assertEqual(hamming_distance_64(ha, hb), 0)
        self.assertEqual(hamming_distance_64(ha, hf), 64)

    def test_monte_carlo_unit_economics_and_budget_bounds(self) -> None:
        mc = run_monte_carlo_fundraising(n_trials=300, mau=1000, seed=2026)
        for scenario in ("conservative", "base", "optimistic"):
            self.assertIn(scenario, mc)
            row = mc[scenario]
            self.assertLessEqual(row["monthly_infra_cost_usd"][1], 0.50)
            self.assertLessEqual(row["pawcard_net_usd_p10"], row["pawcard_net_usd_p50"])
            self.assertLessEqual(row["pawcard_net_usd_p50"], row["pawcard_net_usd_p90"])
            self.assertGreater(row["net_uplift_ratio"], 1.5)
        self.assertLess(mc["conservative"]["pawcard_net_usd_p50"], mc["base"]["pawcard_net_usd_p50"])
        self.assertLess(mc["base"]["pawcard_net_usd_p50"], mc["optimistic"]["pawcard_net_usd_p50"])

    def test_end_to_end_synthetic_pipeline_and_weights_schema(self) -> None:
        web_weights = Path("web/src/data/pawcard_weights.json")
        before_web_bytes = web_weights.read_bytes() if web_weights.exists() else None
        with tempfile.TemporaryDirectory() as tmpdir:
            out_dir = Path(tmpdir)
            report, weights = run_pipeline(use_synthetic=True, output_dir=out_dir, n_splits=5, max_rows=320)
            weights_file = out_dir / "pawcard_weights.json"
            self.assertTrue(weights_file.exists())
            self.assertLess(weights_file.stat().st_size, 100 * 1024)
            self.assertEqual(weights["data_source"], "synthetic_smoke_placeholder")
            self.assertEqual(weights["feature_names"], FEATURE_NAMES)
            self.assertEqual(len(weights["class_weights"]), 5)
            self.assertEqual(len(weights["class_weights"][0]), len(FEATURE_NAMES))
            # Linear model should beat dummy prior on calibration (lower Brier) and AUC
            self.assertLess(
                report["benchmark_oof"]["linear_multinomial"]["multiclass_brier"],
                report["benchmark_oof"]["dummy_prior"]["multiclass_brier"],
            )
            self.assertGreater(
                report["benchmark_oof"]["linear_multinomial"]["macro_ovr_auc"],
                report["benchmark_oof"]["dummy_prior"]["macro_ovr_auc"],
            )
        # Ensure offline synthetic unit tests never clobber production/real web weights
        if before_web_bytes is not None:
            self.assertEqual(web_weights.read_bytes(), before_web_bytes)

    def test_fairness_reranking_evaluator_lifts_vulnerable_exposure(self) -> None:
        rows, _ = generate_synthetic_adoption_rows(n_rows=300, n_rescuers=20, seed=17)
        # Calibrated-like OOF probabilities giving higher class-4 prob to actual class-4 & senior/health rows
        probas = []
        for r in rows:
            is_slow = int(r["AdoptionSpeed"]) == 4
            p4 = 0.62 if is_slow else 0.14
            p3 = 0.18 if is_slow else 0.20
            rem = (1.0 - p4 - p3) / 3.0
            probas.append([rem, rem, rem, p3, p4])
        boosts = {"senior_gt36m": 1.121, "dark_coat": 1.002, "health_issue": 1.25}
        res = evaluate_fairness_reranking(rows, probas, boosts, k_values=(50, 100))
        top50 = res["top_k_comparison"]["top_50"]
        self.assertGreater(
            top50["pawcard_urgency_fairness"]["urgent_class4_precision"],
            top50["photo_completeness_baseline"]["urgent_class4_precision"],
        )
        self.assertGreater(
            top50["pawcard_urgency_fairness"]["senior_exposure_share"],
            top50["photo_completeness_baseline"]["senior_exposure_share"],
        )
        self.assertGreater(
            top50["pawcard_urgency_fairness"]["health_exposure_share"],
            top50["photo_completeness_baseline"]["health_exposure_share"],
        )

    def test_notebook_builder_produces_valid_ipynb(self) -> None:
        with tempfile.TemporaryDirectory() as tmpdir:
            nb_path = build_notebook(Path(tmpdir) / "test.ipynb")
            nb = json.loads(nb_path.read_text(encoding="utf-8"))
            self.assertEqual(nb["nbformat"], 4)
            self.assertGreaterEqual(len(nb["cells"]), 4)


if __name__ == "__main__":
    unittest.main()
