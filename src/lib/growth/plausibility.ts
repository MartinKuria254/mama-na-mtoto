/**
 * Biological Plausibility and Outlier Detection.
 *
 * Implements WHO biological plausibility cutoffs to detect likely data entry errors
 * or extreme outliers during clinical anthropometric assessments.
 *
 * WHO Plausibility Limits:
 * - WAZ: -6.0 to +5.0 SD
 * - HAZ: -6.0 to +6.0 SD
 * - WHZ: -5.0 to +5.0 SD
 * - HCZ: -5.0 to +5.0 SD
 */

import type { GrowthIndicator } from "./classify";

export interface PlausibilityLimits {
  minZ: number;
  maxZ: number;
}

export const WHO_PLAUSIBILITY_BOUNDS: Record<GrowthIndicator, PlausibilityLimits> = {
  wfa: { minZ: -6.0, maxZ: 5.0 },
  haz: { minZ: -6.0, maxZ: 6.0 },
  whz: { minZ: -5.0, maxZ: 5.0 },
  hcz: { minZ: -5.0, maxZ: 5.0 },
};

export interface PlausibilityCheckResult {
  isPlausible: boolean;
  indicator: GrowthIndicator;
  zScore: number;
  warningMessage?: string;
}

/**
 * Evaluates whether a calculated Z-score is biologically plausible under WHO criteria.
 *
 * @param indicator - The growth indicator.
 * @param zScore - The calculated Z-score.
 * @returns PlausibilityCheckResult indicating whether the score falls within expected biological bounds.
 * @throws Error("not implemented")
 */
export function checkBiologicalPlausibility(
  _indicator: GrowthIndicator,
  _zScore: number
): PlausibilityCheckResult {
  // TODO: Implement outlier flagging and user warning prompt for measurement re-verification.
  throw new Error("not implemented: checkBiologicalPlausibility");
}
