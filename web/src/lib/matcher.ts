import weightsData from "../data/pawcard_weights.json";
import type { MatchedShelterBuddy, PetProfile, ShelterBuddy } from "../types";

function softmax(logits: number[]): number[] {
  const maxVal = Math.max(...logits);
  const exps = logits.map((v) => Math.exp(v - maxVal));
  const sum = exps.reduce((a, b) => a + b, 0);
  return exps.map((e) => e / sum);
}

function cosineSimilarity(a: number[], b: number[]): number {
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < Math.min(a.length, b.length); i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  if (na <= 1e-12 || nb <= 1e-12) return 0;
  return dot / (Math.sqrt(na) * Math.sqrt(nb));
}

/**
 * Compute calibrated long-wait urgency score [0..1] for an illustrative shelter profile
 * using compact exported browser weights (`pawcard_weights.json`, < 100 KB).
 */
export function computeCalibratedUrgency(buddy: ShelterBuddy): number {
  const { scaler_mean, scaler_std, class_weights, class_bias, fairness_visibility_boost } = weightsData;
  const standardized = buddy.featureVector.map((v, idx) => {
    const mean = scaler_mean[idx] ?? 0;
    const std = scaler_std[idx] || 1;
    return (v - mean) / std;
  });

  const logits = class_weights.map((row, clsIdx) => {
    let acc = class_bias[clsIdx] ?? 0;
    for (let j = 0; j < standardized.length; j++) {
      acc += (row[j] ?? 0) * standardized[j];
    }
    return acc;
  });

  const probs = softmax(logits);
  // Slow-adoption urgency combines P(class 3: 31-90d) * 0.45 + P(class 4: >100d)
  let rawUrgency = (probs[3] ?? 0) * 0.45 + (probs[4] ?? 0);

  // Apply fairness visibility boost for senior, dark-coated, and special-care companions
  const isSenior = buddy.ageMonths > 36;
  const isDarkCoat = buddy.featureVector[3] >= 0.5;
  const hasHealthCare = buddy.featureVector[9] >= 0.5;

  if (isSenior) rawUrgency *= fairness_visibility_boost.senior_gt36m;
  if (isDarkCoat) rawUrgency *= fairness_visibility_boost.dark_coat;
  if (hasHealthCare) rawUrgency *= fairness_visibility_boost.health_issue;

  return Math.max(0.18, Math.min(0.98, rawUrgency));
}

export function matchShelterBuddies(
  pet: PetProfile,
  buddies: ShelterBuddy[]
): MatchedShelterBuddy[] {
  const userColor = pet.palette.rgbNormalized;
  const userTraits = [pet.traits.goofy / 100, pet.traits.shy / 100, pet.traits.cuddly / 100];

  const ranked = buddies.map((buddy) => {
    // Combine Euclidean color closeness + RGB cosine so dark coats match dark coats accurately
    const bColor = buddy.palette.rgbNormalized;
    const colorDist = Math.sqrt(
      (userColor[0] - bColor[0]) ** 2 +
        (userColor[1] - bColor[1]) ** 2 +
        (userColor[2] - bColor[2]) ** 2
    );
    const colorProximity = Math.max(0, 1 - colorDist / 1.45);
    const colorCos = cosineSimilarity(userColor, bColor);
    const colorSimilarity = 0.65 * colorProximity + 0.35 * colorCos;

    const bTraits = [buddy.traits.goofy / 100, buddy.traits.shy / 100, buddy.traits.cuddly / 100];
    const traitSimilarity = cosineSimilarity(userTraits, bTraits);
    const speciesBonus = buddy.species === pet.species ? 0.1 : 0.0;
    const urgencyScore = computeCalibratedUrgency(buddy);

    const matchScore = Math.min(
      0.99,
      0.42 * colorSimilarity + 0.24 * traitSimilarity + 0.26 * urgencyScore + speciesBonus
    );

    return {
      buddy,
      colorSimilarity: Number(colorSimilarity.toFixed(3)),
      traitSimilarity: Number(traitSimilarity.toFixed(3)),
      urgencyScore: Number(urgencyScore.toFixed(3)),
      matchScore: Number(matchScore.toFixed(3)),
    };
  });

  ranked.sort((a, b) => b.matchScore - a.matchScore);
  return ranked;
}
