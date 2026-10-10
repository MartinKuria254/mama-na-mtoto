/**
 * Preterm birth and corrected age calculations.
 *
 * Corrected age accounts for preterm birth by subtracting the number of weeks
 * the child was born early from the chronological age.
 *
 * Corrected age = chronological age - (40 - gestational_age_weeks) * 7 days
 *
 * Applied only when gestational age < 37 weeks and child is under a configurable
 * chronological age (default 24 months).
 *
 * UNREVIEWED ENGINEERING DEFAULT: The 24-month limit for applying preterm correction
 * and the 37-week preterm threshold need clinical review.
 */

import { calculateCorrectedAge } from "./age";
import { PRETERM_CONFIG } from "./config";

/**
 * Preterm configuration for corrected age calculation.
 */
export interface PretermConfig {
  /** Gestational age threshold in weeks (below this is considered preterm) */
  preterm_threshold_weeks: number;
  /** Full-term gestational age in weeks */
  full_term_weeks: number;
  /** Maximum chronological age in days to apply preterm correction */
  max_correction_age_days: number;
}

/**
 * Corrected age result with preterm context.
 */
export interface CorrectedAgeResult {
  /** Chronological age in days */
  chronological_age_days: number;
  /** Corrected age in days */
  corrected_age_days: number;
  /** Whether corrected age was applied (child was preterm) */
  was_corrected: boolean;
  /** Gestational age in weeks at birth */
  gestational_age_weeks: number;
  /** Number of weeks preterm (0 if not preterm) */
  weeks_preterm: number;
  /** Number of days correction applied (0 if not preterm) */
  days_correction: number;
}

/**
 * Calculates corrected age with full preterm context.
 *
 * @param dateOfBirth - Child's date of birth (YYYY-MM-DD)
 * @param visitDate - Visit date (YYYY-MM-DD)
 * @param gestationalAgeWeeks - Gestational age in weeks at birth (optional)
 * @param maxCorrectionAgeDays - Maximum chronological age to apply correction (default from config)
 * @returns Corrected age result with preterm context
 */
export function calculateCorrectedAgeWithPretermContext(
  dateOfBirth: string,
  visitDate: string,
  gestationalAgeWeeks?: number,
  maxCorrectionAgeDays = PRETERM_CONFIG.MAX_CORRECTION_AGE_DAYS
): CorrectedAgeResult {
  const ga = gestationalAgeWeeks ?? PRETERM_CONFIG.FULL_TERM_WEEKS;
  const weeksPreterm = Math.max(0, PRETERM_CONFIG.FULL_TERM_WEEKS - ga);
  const daysCorrection = weeksPreterm * 7;

  const baseResult = calculateCorrectedAge(dateOfBirth, visitDate, gestationalAgeWeeks, maxCorrectionAgeDays);

  return {
    chronological_age_days: baseResult.chronological_age_days,
    corrected_age_days: baseResult.corrected_age_days,
    was_corrected: baseResult.was_corrected,
    gestational_age_weeks: ga,
    weeks_preterm: weeksPreterm,
    days_correction: daysCorrection,
  };
}

/**
 * Determines if a child is considered preterm based on gestational age.
 *
 * @param gestationalAgeWeeks - Gestational age in weeks
 * @param threshold - Preterm threshold in weeks (default from config)
 * @returns Whether the child is preterm
 */
export function isPreterm(gestationalAgeWeeks: number, threshold: number = PRETERM_CONFIG.PRETERM_THRESHOLD_WEEKS): boolean {
  return gestationalAgeWeeks < threshold;
}

/**
 * Gets the preterm category based on gestational age.
 *
 * Categories based on WHO definitions:
 * - Extremely preterm: < 28 weeks
 * - Very preterm: 28 to < 32 weeks
 * - Moderate to late preterm: 32 to < 37 weeks
 * - Term: >= 37 weeks
 *
 * @param gestationalAgeWeeks - Gestational age in weeks
 * @returns Preterm category
 */
export type PretermCategory = "extremely_preterm" | "very_preterm" | "moderate_late_preterm" | "term";

export function getPretermCategory(gestationalAgeWeeks: number): PretermCategory {
  if (gestationalAgeWeeks < 28) return "extremely_preterm";
  if (gestationalAgeWeeks < 32) return "very_preterm";
  if (gestationalAgeWeeks < 37) return "moderate_late_preterm";
  return "term";
}

/**
 * Gets a clinical note for preterm status.
 *
 * UNREVIEWED ENGINEERING DEFAULT: These notes need clinician review.
 */
export function getPretermClinicalNote(category: PretermCategory): string {
  switch (category) {
    case "extremely_preterm":
      return "Extremely preterm birth (< 28 weeks). Requires specialized neonatal care and close monitoring.";
    case "very_preterm":
      return "Very preterm birth (28-31 weeks). Requires close monitoring of growth and development.";
    case "moderate_late_preterm":
      return "Moderate to late preterm birth (32-36 weeks). Monitor growth using corrected age until 24 months.";
    case "term":
      return "Term birth (>= 37 weeks). Use chronological age for growth assessment.";
  }
}
