/**
 * Growth Indicator Classification.
 *
 * Classifies WHO Growth Z-Scores (WAZ, HAZ, WHZ, HCZ) according to WHO Child Growth Standards
 * and Kenya MOH 216 guidelines.
 */

export type GrowthIndicator = "wfa" | "haz" | "whz" | "hcz";

export type WeightForAgeClassification =
  | "severe_underweight" // Z < -3
  | "underweight" // -3 <= Z < -2
  | "normal" // -2 <= Z <= +1
  | "growth_problem_review"; // Z > +1 (may represent overweight; assess with WHZ)

export type HeightForAgeClassification =
  | "severely_stunted" // Z < -3
  | "stunted" // -3 <= Z < -2
  | "normal" // -2 <= Z <= +3
  | "tall"; // Z > +3

export type WeightForHeightClassification =
  | "sam" // Severe Acute Malnutrition / Severely Wasted (Z < -3 or presence of bilateral pitting oedema)
  | "mam" // Moderate Acute Malnutrition / Moderately Wasted (-3 <= Z < -2)
  | "normal" // -2 <= Z <= +1
  | "risk_of_overweight" // +1 < Z <= +2
  | "overweight" // +2 < Z <= +3
  | "obese"; // Z > +3

export type HeadCircumferenceClassification =
  | "severe_microcephaly" // Z < -3
  | "microcephaly" // -3 <= Z < -2
  | "normal" // -2 <= Z <= +2
  | "macrocephaly"; // Z > +2

export type AnyGrowthClassification =
  | WeightForAgeClassification
  | HeightForAgeClassification
  | WeightForHeightClassification
  | HeadCircumferenceClassification;

export interface ClassificationResult {
  indicator: GrowthIndicator;
  zScore: number;
  classification: AnyGrowthClassification;
  clinicalNote: string;
  actionRecommended: string;
}

/**
 * Classifies a calculated Z-score for a given growth indicator.
 *
 * @param indicator - The growth indicator (wfa, haz, whz, hcz).
 * @param zScore - The calculated Z-score.
 * @param hasBilateralOedema - Whether bilateral pitting oedema is clinically present (automatically classifies WHZ as SAM).
 * @returns ClassificationResult with clinical guidance.
 * @throws Error("not implemented")
 */
export function classifyZScore(
  _indicator: GrowthIndicator,
  _zScore: number,
  _hasBilateralOedema = false
): ClassificationResult {
  // TODO: Implement WHO threshold classification with clinical review from a pediatrician before release.
  throw new Error("not implemented: classifyZScore");
}
