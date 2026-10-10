/**
 * Core types for the growth calculation engine.
 *
 * All types are pure TypeScript with no external dependencies.
 * This file defines the data structures used throughout the growth engine.
 */

/**
 * Biological sex of the child.
 */
export type Sex = "male" | "female";

/**
 * Growth indicators that can be calculated.
 * WAZ: Weight-for-Age Z-score
 * HAZ: Height-for-Age Z-score (Length/Height-for-Age)
 * WHZ: Weight-for-Height Z-score (Weight-for-Length/Height)
 * HCZ: Head Circumference-for-Age Z-score
 */
export type Indicator = "WAZ" | "HAZ" | "WHZ" | "HCZ";

/**
 * Growth classification categories based on Z-score thresholds.
 * Per FR4: Z < -3 severely_low; -3 <= Z < -2 low; -2 <= Z <= 2 normal; Z > 2 high
 * HAZ special case: normal extends to +3 (WHO treats stunting/tall differently)
 */
export type Category = "severely_low" | "low" | "normal" | "high";

/**
 * Flag indicating why a measurement was not classified.
 */
export type Flag =
  | "out_of_range"
  | "implausible_z"
  | "implausible_absolute"
  | "not_applicable_age"
  | "missing_data";

/**
 * Provenance information for a computed Z-score.
 * Records which reference data was used and how interpolation was applied.
 */
export interface Provenance {
  /** WHO reference version (e.g., "2006.1") */
  reference_version: string;
  /** Which table was used (e.g., "wfa_boys") */
  table_id: string;
  /** Whether L, M, S were interpolated between table rows */
  was_interpolated: boolean;
  /** The key used for lookup (age in days or length/height in cm) */
  lookup_key: number;
  /** The actual L, M, S values used (may be interpolated) */
  L: number;
  M: number;
  S: number;
}

/**
 * A complete Z-score calculation result with provenance.
 */
export interface ZScoreResult {
  /** The indicator this result is for */
  indicator: Indicator;
  /** The raw Z-score before tail adjustment */
  raw_z: number;
  /** Whether the WHO tail adjustment was applied */
  tail_adjusted: boolean;
  /** The final Z-score (2 decimals recommended for display) */
  final_z: number;
  /** Classification category */
  category: Category;
  /** Any flags associated with this result */
  flags: Flag[];
  /** Provenance information */
  provenance: Provenance;
}

/**
 * MUAC (Mid-Upper Arm Circumference) classification result.
 * MUAC is NOT converted to a Z-score.
 */
export interface MuacResult {
  /** MUAC value in mm */
  muac_mm: number;
  /** Child's age in days at measurement */
  age_days: number;
  /** Classification: severe, moderate, normal, or not_applicable */
  category: "severe" | "moderate" | "normal" | "not_applicable";
  /** Any flags (e.g., outside 6-59 month age range) */
  flags: Flag[];
}

/**
 * Clinical classification result for a growth indicator.
 */
export interface ClassificationResult {
  indicator: Indicator;
  zScore: number;
  classification: Category;
  clinicalNote: string;
  actionRecommended: string;
}

/**
 * Age calculation result with preterm correction information.
 */
export interface AgeResult {
  /** Chronological age in days */
  chronological_age_days: number;
  /** Corrected age in days (same as chronological if not preterm) */
  corrected_age_days: number;
  /** Whether corrected age was applied (child was preterm) */
  was_corrected: boolean;
  /** Gestational age in weeks at birth */
  gestational_age_weeks: number;
  /** Number of weeks preterm (0 if not preterm) */
  weeks_preterm?: number;
  /** Number of days correction applied (0 if not preterm) */
  days_correction?: number;
}

/**
 * Trend analysis flags per FR5.
 */
export interface TrendFlags {
  /** Whether a downward trend was detected */
  downward_trend: boolean;
  /** Whether weight was not gained across an interval */
  weight_not_gained: boolean;
  /** Whether weight was lost (negative change) */
  weight_lost: boolean;
}

/**
 * Plausibility check result.
 */
export interface PlausibilityResult {
  /** Whether the value is biologically plausible */
  is_plausible: boolean;
  /** Specific flags if not plausible */
  flags: Flag[];
}

/**
 * A complete assessment result for a single visit.
 * This is the main output of the growth engine.
 */
export interface AssessmentResult {
  /** Child's age at this visit */
  age: AgeResult;
  /** Z-score results for each indicator */
  z_scores: ZScoreResult[];
  /** MUAC classification result */
  muac: MuacResult;
  /** Trend analysis flags (if history provided) */
  trend: TrendFlags;
  /** Plausibility results per indicator */
  plausibility: Record<Indicator, PlausibilityResult>;
}

/**
 * Input data for a single child visit.
 */
export interface VisitInput {
  /** Child's sex */
  sex: Sex;
  /** Date of birth (ISO date string YYYY-MM-DD) */
  date_of_birth: string;
  /** Visit date (ISO date string YYYY-MM-DD) */
  visit_date: string;
  /** Optional gestational age in weeks (for preterm correction) */
  gestational_age_weeks?: number;
  /** Weight in kg */
  weight_kg: number;
  /** Length or height in cm */
  length_height_cm: number;
  /** Whether length was measured lying down (recumbent) vs standing */
  measured_lying: boolean;
  /** Head circumference in cm (optional) */
  head_circumference_cm?: number;
  /** MUAC in mm (optional) */
  muac_mm?: number;
}

/**
 * Historical visit data for trend analysis.
 */
export interface HistoricalVisit extends VisitInput {
  /** Previously computed Z-scores for trend analysis */
  previous_z_scores?: Partial<Record<Indicator, number>>;
}
