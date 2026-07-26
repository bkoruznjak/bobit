/**
 * Centralized scoring — material efficiency dominates.
 */
export const SCORING = {
  MATERIAL_POOL: 500,
  SPEED_POOL: 250,
  STABILITY_POOL: 160,
  INTEGRITY_POOL: 140,
  MATERIAL_COST_REF: 320,
  MATERIAL_CURVE: 1.15,
  SPEED_IDEAL: 5.5,
  SPEED_FAIL: 16,
  STABILITY_DEFLECTION_REF: 80,
  STABILITY_PEAK_STRESS_REF: 1,
  STABILITY_BOUNCE_REF: 300,
  INTEGRITY_FLOOR: 0.15,
  RATING_THRESHOLDS: [
    { min: 900, label: 'Master Engineer' },
    { min: 750, label: 'Efficient' },
    { min: 550, label: 'Solid' },
    { min: 350, label: 'Adequate' },
    { min: 0, label: 'Overbuilt' },
  ],
};

function clamp01(v) {
  return Math.max(0, Math.min(1, v));
}

function ratingFor(total) {
  var bands = SCORING.RATING_THRESHOLDS;
  for (var i = 0; i < bands.length; i++) {
    if (total >= bands[i].min) return bands[i].label;
  }
  return 'Overbuilt';
}

export function computeScore(stats, level) {
  var costRef = level.recommendedCost ? level.recommendedCost * 1.8 : SCORING.MATERIAL_COST_REF;
  var material = Math.round(
    SCORING.MATERIAL_POOL *
      Math.pow(clamp01(1 - stats.materialCost / costRef), SCORING.MATERIAL_CURVE)
  );
  var speed = Math.round(
    SCORING.SPEED_POOL *
      clamp01(
        1 -
          (stats.crossingTime - SCORING.SPEED_IDEAL) /
            (SCORING.SPEED_FAIL - SCORING.SPEED_IDEAL)
      )
  );
  var stability = Math.round(
    SCORING.STABILITY_POOL *
      clamp01(
        1 -
          clamp01(stats.peakDeflection / SCORING.STABILITY_DEFLECTION_REF) * 0.45 -
          clamp01(stats.peakStress / SCORING.STABILITY_PEAK_STRESS_REF) * 0.35 -
          clamp01(stats.peakBounce / SCORING.STABILITY_BOUNCE_REF) * 0.2
      )
  );
  var integrity = Math.round(
    SCORING.INTEGRITY_POOL *
      clamp01(
        (stats.integrity - SCORING.INTEGRITY_FLOOR) / (1 - SCORING.INTEGRITY_FLOOR)
      )
  );
  var total = material + speed + stability + integrity;
  return {
    material: material,
    speed: speed,
    stability: stability,
    integrity: integrity,
    total: total,
    rating: ratingFor(total),
  };
}

export function evaluateMedal(stats, level) {
  var m = level.medals || {};
  if (!stats.success) return 'none';
  var p = m.perfect;
  if (
    p &&
    stats.materialCost <= p.maxCost &&
    stats.crossingTime <= p.maxTime &&
    stats.integrity >= p.minIntegrity
  ) {
    return 'perfect';
  }
  var g = m.gold;
  if (g && stats.materialCost <= g.maxCost && stats.integrity >= g.minIntegrity) return 'gold';
  var s = m.silver;
  if (s && stats.materialCost <= s.maxCost && stats.integrity >= s.minIntegrity) return 'silver';
  return 'bronze';
}
