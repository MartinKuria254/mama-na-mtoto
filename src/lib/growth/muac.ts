/**
 * Mid-Upper Arm Circumference (MUAC) Assessment.
 *
 * Implements fixed clinical cutoff classification for children aged 6 to 59 months
 * according to WHO and Kenya MOH 216 Nutrition guidelines.
 *
 * CRITICAL RULE:
 * MUAC is ALWAYS evaluated using fixed clinical millimeter/centimeter cutoffs, NOT Z-scores.
 * Arm-circumference-for-age Z-score tables must NOT be used for acute malnutrition triage.
 *
 * Fixed Clinical Thresholds (children 6 to 59 months):
 * - Red (SAM): < 11.5 cm (< 115 mm) -> Severe Acute Malnutrition
 * - Yellow (MAM): 11.5 cm to < 12.5 cm (115 mm to < 125 mm) -> Moderate Acute Malnutrition
 * - Green (Normal): >= 12.5 cm (>= 125 mm) -> Adequate nutritional status
 */

export type MuacCategory = "red_sam" | "yellow_mam" | "green_normal" | "under_age_limit";

export interface MuacAssessmentResult {
  muacCm: number;
  category: MuacCategory;
  label: "Severe Acute Malnutrition (SAM)" | "Moderate Acute Malnutrition (MAM)" | "Normal" | "Not Applicable";
  actionRequired: string;
}

export const MUAC_THRESHOLDS = {
  SAM_UPPER_EXCLUSIVE: 11.5, // < 11.5 cm
  MAM_UPPER_EXCLUSIVE: 12.5, // >= 11.5 and < 12.5 cm
  MIN_ELIGIBLE_AGE_DAYS: 180, // Standard MUAC tape applies to 6-59 months
  MAX_ELIGIBLE_AGE_DAYS: 1826,
} as const;

/**
 * Classifies Mid-Upper Arm Circumference (MUAC) in centimeters for a child.
 *
 * @param muacCm - MUAC reading in centimeters.
 * @param ageInDays - Child's age in days at measurement time.
 * @returns MuacAssessmentResult with category and triage guidance.
 * @throws Error("not implemented")
 */
export function classifyMuac(_muacCm: number, _ageInDays: number): MuacAssessmentResult {
  // TODO: Implement fixed clinical cutoff classification.
  // Must be verified by a Kenyan clinical nutritionist before release.
  throw new Error("not implemented: classifyMuac");
}
