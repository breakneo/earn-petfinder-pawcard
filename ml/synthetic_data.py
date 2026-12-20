"""Synthetic smoke fixtures strictly matching Kaggle PetFinder.my starter schemas.

IMPORTANT — RULE 4B & INTEGRITY NOTICE:
This module generates 100% synthetic test fixtures solely for offline CI and
end-to-end pipeline verification. All outputs are explicitly tagged as
`synthetic_smoke_fixture` and must NEVER be presented as real competition scores.
"""

from __future__ import annotations

import math
import random
from typing import Any, Dict, List, Tuple

ADOPTION_COLUMNS = [
    "PetID",
    "Type",
    "Name",
    "Age",
    "Breed1",
    "Breed2",
    "Gender",
    "Color1",
    "Color2",
    "Color3",
    "MaturitySize",
    "FurLength",
    "Vaccinated",
    "Dewormed",
    "Sterilized",
    "Health",
    "Quantity",
    "Fee",
    "State",
    "RescuerID",
    "VideoAmt",
    "Description",
    "PhotoAmt",
    "AdoptionSpeed",
]

PAWPULARITY_FLAG_COLUMNS = [
    "Subject Focus",
    "Eyes",
    "Face",
    "Near",
    "Action",
    "Accessory",
    "Group",
    "Collage",
    "Human",
    "Occlusion",
    "Info",
    "Blur",
]

PAWPULARITY_COLUMNS = ["Id", *PAWPULARITY_FLAG_COLUMNS, "Pawpularity"]


def _softmax(logits: List[float]) -> List[float]:
    m = max(logits)
    exps = [math.exp(x - m) for x in logits]
    s = sum(exps)
    return [e / s for e in exps]


def _sample_categorical(rng: random.Random, probs: List[float]) -> int:
    r = rng.random()
    acc = 0.0
    for idx, p in enumerate(probs):
        acc += p
        if r <= acc:
            return idx
    return len(probs) - 1


def generate_synthetic_adoption_rows(
    n_rows: int = 1200,
    n_rescuers: int = 45,
    seed: int = 42,
) -> Tuple[List[Dict[str, Any]], Dict[str, Any]]:
    """Generate synthetic rows matching `petfinder-adoption-prediction` train.csv."""
    rng = random.Random(seed)
    rescuer_ids = [f"SYN_RESCUER_{i:03d}" for i in range(n_rescuers)]
    # Rescuer-level random effect (why GroupKFold on RescuerID is mandatory)
    rescuer_bias = {rid: rng.gauss(0.0, 0.45) for rid in rescuer_ids}

    sample_phrases = [
        "Gentle and calm companion looking for a quiet forever home.",
        "Playful goofball who loves feather toys and sunny naps.",
        "Shy at first but melts for gentle chin scratches and treats.",
        "Senior sweetheart with warm eyes waiting patiently for adoption.",
        "Energetic buddy ready for daily walks and cozy evenings.",
    ]

    rows: List[Dict[str, Any]] = []
    for i in range(n_rows):
        pet_type = rng.choice([1, 2])  # 1 = Dog, 2 = Cat
        # Skewed age distribution with realistic senior tail (months)
        u = rng.random()
        if u < 0.42:
            age = rng.randint(1, 6)
        elif u < 0.80:
            age = rng.randint(7, 36)
        else:
            age = rng.randint(37, 132)

        breed1 = rng.choice([307, 266, 265, 299, 264, 141, 205, 179])
        breed2 = rng.choice([0, 0, 0, 307, 266])
        gender = rng.choice([1, 2, 3])
        # Color1: 1=Black (dark), 2=Brown, 3=Golden, 4=Yellow, 5=Cream, 6=Gray, 7=White
        color1 = rng.choices([1, 2, 3, 4, 5, 6, 7], weights=[24, 22, 12, 10, 10, 10, 12], k=1)[0]
        color2 = rng.choice([0, 2, 5, 7])
        color3 = rng.choice([0, 0, 7])
        maturity_size = rng.choices([1, 2, 3, 4], weights=[24, 52, 20, 4], k=1)[0]
        fur_length = rng.choices([1, 2, 3], weights=[58, 32, 10], k=1)[0]
        vaccinated = rng.choices([1, 2, 3], weights=[48, 40, 12], k=1)[0]  # 1=Yes, 2=No, 3=Not Sure
        dewormed = rng.choices([1, 2, 3], weights=[55, 34, 11], k=1)[0]
        sterilized = rng.choices([1, 2, 3], weights=[35, 52, 13], k=1)[0]
        health = rng.choices([1, 2, 3], weights=[84, 13, 3], k=1)[0]  # 1=Healthy, 2=Minor, 3=Serious
        quantity = rng.choices([1, 2, 3, 4], weights=[76, 14, 6, 4], k=1)[0]
        fee = rng.choices([0, 20, 50, 100, 200], weights=[68, 8, 10, 9, 5], k=1)[0]
        state = rng.choice([41326, 41401, 41327, 41336, 41330])
        rescuer_id = rng.choice(rescuer_ids)
        photo_amt = max(0, int(round(rng.gauss(3.5, 2.1))))
        video_amt = rng.choices([0, 1, 2], weights=[86, 11, 3], k=1)[0]
        desc_base = rng.choice(sample_phrases)
        extra_detail = " Fully litter trained and friendly with calm homes." if rng.random() < 0.5 else ""
        description = desc_base + extra_detail

        # Latent slow-adoption risk score (higher => slower adoption, AdoptionSpeed closer to 4)
        age_norm = min(age, 120) / 36.0
        is_dark = 1.0 if color1 == 1 else 0.0
        is_large = 1.0 if maturity_size >= 3 else 0.0
        has_health_issue = 1.0 if health >= 2 else 0.0
        low_photo = 1.0 if photo_amt <= 1 else 0.0
        unsterilized = 1.0 if sterilized == 2 else 0.0
        unvaccinated = 1.0 if vaccinated == 2 else 0.0
        desc_rich = 1.0 if len(description) > 75 else 0.0

        risk = (
            -0.35
            + 0.72 * age_norm
            + 0.58 * is_dark
            + 0.42 * is_large
            + 0.85 * has_health_issue
            + 0.55 * low_photo
            + 0.25 * unsterilized
            + 0.20 * unvaccinated
            + 0.12 * (quantity - 1)
            + 0.003 * fee
            - 0.14 * min(photo_amt, 8)
            - 0.25 * desc_rich
            + rescuer_bias[rescuer_id]
            + rng.gauss(0.0, 0.55)
        )

        # Map scalar latent risk to 5 ordered AdoptionSpeed classes (0=same day .. 4=no adoption >100d)
        centers = [-1.4, -0.4, 0.45, 1.25, 2.15]
        logits = [-((risk - c) ** 2) * 1.15 for c in centers]
        # Slightly lower prior on class 0 (same-day adoption is rare)
        logits[0] -= 0.7
        probs = _softmax(logits)
        adoption_speed = _sample_categorical(rng, probs)

        rows.append(
            {
                "PetID": f"SYN_PET_{i:05d}",
                "Type": pet_type,
                "Name": f"Companion_{i:04d}",
                "Age": age,
                "Breed1": breed1,
                "Breed2": breed2,
                "Gender": gender,
                "Color1": color1,
                "Color2": color2,
                "Color3": color3,
                "MaturitySize": maturity_size,
                "FurLength": fur_length,
                "Vaccinated": vaccinated,
                "Dewormed": dewormed,
                "Sterilized": sterilized,
                "Health": health,
                "Quantity": quantity,
                "Fee": fee,
                "State": state,
                "RescuerID": rescuer_id,
                "VideoAmt": video_amt,
                "Description": description,
                "PhotoAmt": photo_amt,
                "AdoptionSpeed": adoption_speed,
            }
        )

    metadata = {
        "source": "synthetic_smoke_fixture",
        "schema": "petfinder-adoption-prediction",
        "n_rows": len(rows),
        "n_rescuers": n_rescuers,
        "seed": seed,
        "warning": (
            "Synthetic smoke fixture for offline validation only. "
            "Do NOT report as real Kaggle competition metrics."
        ),
    }
    return rows, metadata


def generate_synthetic_pawpularity_rows(
    n_rows: int = 800,
    seed: int = 108,
) -> Tuple[List[Dict[str, Any]], Dict[str, Any]]:
    """Generate synthetic rows matching `petfinder-pawpularity-score` train.csv."""
    rng = random.Random(seed)
    flag_priors = {
        "Subject Focus": 0.03,
        "Eyes": 0.78,
        "Face": 0.90,
        "Near": 0.86,
        "Action": 0.02,
        "Accessory": 0.07,
        "Group": 0.13,
        "Collage": 0.05,
        "Human": 0.16,
        "Occlusion": 0.17,
        "Info": 0.06,
        "Blur": 0.07,
    }
    true_weights = {
        "Subject Focus": 3.4,
        "Eyes": 5.2,
        "Face": 4.0,
        "Near": 2.6,
        "Action": 1.8,
        "Accessory": 2.1,
        "Group": -1.4,
        "Collage": -3.8,
        "Human": -1.2,
        "Occlusion": -3.2,
        "Info": -4.6,
        "Blur": -7.5,
    }

    rows: List[Dict[str, Any]] = []
    for i in range(n_rows):
        row: Dict[str, Any] = {"Id": f"syn_paw_{i:05d}"}
        score = 34.0
        for col in PAWPULARITY_FLAG_COLUMNS:
            val = 1 if rng.random() < flag_priors[col] else 0
            row[col] = val
            score += true_weights[col] * val
        score += rng.gauss(0.0, 12.5)
        row["Pawpularity"] = round(max(1.0, min(100.0, score)), 2)
        rows.append(row)

    metadata = {
        "source": "synthetic_smoke_fixture",
        "schema": "petfinder-pawpularity-score",
        "n_rows": len(rows),
        "seed": seed,
        "warning": (
            "Synthetic smoke fixture for offline validation only. "
            "Do NOT report as real Kaggle competition metrics."
        ),
    }
    return rows, metadata
