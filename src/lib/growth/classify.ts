/**
 * Growth Indicator Classification.
 *
 * Classifies WHO Growth Z-Scores (WAZ, HAZ, WHZ, HCZ) according to WHO Child Growth Standards
 * and Kenya MOH 216 guidelines.
 */

import type { Indicator, Category, ClassificationResult } from "./types";
import { Z_SCORE_BOUNDARIES } from "./config";

/**
 * Classifies a Z-score into a category based on WHO thresholds.
 *
 * Per FR4: Z < -3 severely_low; -3 <= Z < -2 low; -2 <= Z <= 2 normal; Z > 2 high
 * Boundary inclusivity: lower bounds inclusive, upper bounds exclusive for "low" and "high"
 * HAZ special case: normal extends to +3 (WHO treats stunting/tall differently)
 *
 * @param zScore - The calculated Z-score
 * @param indicator - The growth indicator (affects HAZ upper bound)
 * @returns The classification category
 */
export function classifyZScore(zScore: number, indicator: Indicator): Category {
  const { SEVERELY_LOW_UPPER, LOW_UPPER, NORMAL_UPPER } = Z_SCORE_BOUNDARIES;

  // HAZ has a different upper bound for normal (inclusive +3 instead of +2)
  const normalUpper = indicator === "HAZ" ? 3 : NORMAL_UPPER;

  if (zScore < SEVERELY_LOW_UPPER) {
    return "severely_low";
  }

  if (zScore < LOW_UPPER) {
    return "low";
  }

  if (zScore <= normalUpper) {
    return "normal";
  }

  return "high";
}

/**
 * Gets a clinical note for a given classification.
 *
 * UNREVIEWED ENGINEERING DEFAULT: These notes need clinician review.
 */
export function getClinicalNote(
  indicator: Indicator,
  classification: Category
): string {
  const indicatorNames: Record<Indicator, string> = {
    WAZ: "Weight-for-age",
    HAZ: "Height-for-age",
    WHZ: "Weight-for-height",
    HCZ: "Head circumference-for-age",
  };

  const indicatorName = indicatorNames[indicator];

  switch (classification) {
    case "severely_low":
      return `${indicatorName} is severely below normal. Immediate clinical evaluation recommended.`;
    case "low":
      return `${indicatorName} is below normal. Monitor growth and nutrition.`;
    case "normal":
      return `${indicatorName} is within normal range.`;
    case "high":
      return `${indicatorName} is above normal. Assess for overweight or other factors.`;
    default:
      return "";
  }
}

/**
 * Gets a recommended action for a given classification.
 *
 * UNREVIEWED ENGINEERING DEFAULT: These actions need clinician review.
 */
export function getRecommendedAction(
  indicator: Indicator,
  classification: Category
): string {
  switch (classification) {
    case "severely_low":
      return "Refer to health facility for comprehensive assessment.";
    case "low":
      return "Provide nutritional counseling and schedule follow-up visit.";
    case "normal":
      return "Continue routine growth monitoring.";
    case "high":
      return "Assess feeding practices and provide nutrition guidance.";
    default:
      return "";
  }
}

/**
 * Classifies a Z-score with full clinical context.
 *
 * @param indicator - The growth indicator
 * @param zScore - The calculated Z-score
 * @param hasBilateralOedema - Whether bilateral pitting oedema is clinically present (automatically classifies WHZ as severely_low)
 * @returns ClassificationResult with clinical guidance
 */
export function classifyZScoreFull(
  indicator: Indicator,
  zScore: number,
  hasBilateralOedema = false
): ClassificationResult {
  // Bilateral oedema automatically classifies as severely low for weight-based indicators
  const classification =
    hasBilateralOedema && (indicator === "WAZ" || indicator === "WHZ")
      ? "severely_low"
      : classifyZScore(zScore, indicator);

  return {
    indicator,
    zScore,
    classification,
    clinicalNote: getClinicalNote(indicator, classification),
    actionRecommended: getRecommendedAction(indicator, classification),
  };
}
