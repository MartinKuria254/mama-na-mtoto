/**
 * Configuration constants for the growth engine.
 *
 * All thresholds and limits are defined here.
 * Values marked as UNREVIEWED ENGINEERING DEFAULT need clinician review before production use.
 */

/**
 * WHO standard definition of an average month in days.
 * From WHO Child Growth Standards documentation: 365.25 / 12 = 30.4375
 * Used to convert months to days in age-based table lookups.
 */
export const WHO_DAYS_PER_MONTH = 365.25 / 12; // 30.4375

/**
 * The age threshold (in days) for switching between length and height tables.
 * At 24 months, children are typically measured standing rather than recumbent.
 * 24 months = 24 * 30.4375 = 730.5 days, rounded to 731 days per WHO convention.
 *
 * UNREVIEWED ENGINEERING DEFAULT: Needs clinician review to confirm the exact threshold
 * and whether it should be applied at exactly 24 months or a different age.
 */
export const LENGTH_HEIGHT_THRESHOLD_DAYS = Math.round(24 * WHO_DAYS_PER_MONTH); // 731 days

/**
 * The 0.7 cm adjustment between recumbent length and standing height.
 * Standing height is shorter than recumbent length due to spinal compression.
 * If a child under 24 months is measured standing, add 0.7 cm.
 * If a child 24 months or older is measured lying, subtract 0.7 cm.
 *
 * UNREVIEWED ENGINEERING DEFAULT: Confirmed from WHO documentation that the difference
 * is exactly 0.7 cm at 24 months, but needs clinical review for application at other ages.
 */
export const LENGTH_HEIGHT_ADJUSTMENT_CM = 0.7;

/**
 * WHO plausibility Z-score ranges for flexible exclusion.
 * Values outside these ranges are flagged as implausible.
 *
 * Source: WHO Child Growth Standards documentation (verified)
 * - WAZ: -6 to +5 (WHO macro documentation, cdcanthro R package)
 * - HAZ: -6 to +6 (WHO macro documentation, cdcanthro R package)
 * - WHZ: -5 to +5 (WHO macro documentation, cdcanthro R package)
 * - HCZ: -5 to +5 (cdcanthro R package, but WHO notes "doesn't appear to be any publications that justify these cutpoints")
 *
 * REVIEW NEEDED: HCZ range lacks formal WHO publication justification.
 */
export const PLAUSIBILITY_Z_RANGES = {
  WAZ: { min: -6, max: 5 },
  HAZ: { min: -6, max: 6 },
  WHZ: { min: -5, max: 5 },
  HCZ: { min: -5, max: 5 }, // From cdcanthro R package but lacks formal WHO publication
} as const;

/**
 * Coarse absolute input bounds for catching obvious typos.
 * These are for data validation, not clinical plausibility.
 *
 * UNREVIEWED ENGINEERING DEFAULT: These are engineering estimates for catching
 * obvious data entry errors. Needs clinician review to set appropriate limits.
 */
export const ABSOLUTE_INPUT_BOUNDS = {
  weight_kg: { min: 0.5, max: 30 }, // 0.5 kg minimum, 30 kg maximum for children
  length_height_cm: { min: 30, max: 130 }, // 30 cm minimum, 130 cm maximum
  head_circumference_cm: { min: 20, max: 55 }, // 20 cm minimum, 55 cm maximum
  muac_mm: { min: 80, max: 200 }, // 80 mm minimum, 200 mm maximum
} as const;

/**
 * MUAC classification thresholds in mm.
 * For children aged 6 to 59 months only.
 *
 * Source: Kenya National Nutrition Guidelines / WHO
 *
 * UNREVIEWED ENGINEERING DEFAULT: Thresholds need verification against current
 * Kenya MOH 216 guidelines and WHO standards.
 */
export const MUAC_THRESHOLDS_MM = {
  SEVERE_UPPER: 115, // < 115 mm = Severe Acute Malnutrition (SAM)
  MODERATE_UPPER: 125, // 115-124 mm = Moderate Acute Malnutrition (MAM)
  MIN_AGE_DAYS: 6 * 30.4375, // 6 months = ~183 days
  MAX_AGE_DAYS: 59 * 30.4375, // 59 months = ~1796 days
} as const;

/**
 * Z-score classification boundaries.
 * Per FR4: Z < -3 severely_low; -3 <= Z < -2 low; -2 <= Z <= 2 normal; Z > 2 high
 *
 * UNREVIEWED ENGINEERING DEFAULT: Boundary inclusivity needs clinician review.
 * Current implementation uses inclusive lower bounds, exclusive upper bounds for "low" and "high".
 */
export const Z_SCORE_BOUNDARIES = {
  SEVERELY_LOW_UPPER: -3,
  LOW_UPPER: -2,
  NORMAL_UPPER: 2,
} as const;

/**
 * Preterm correction configuration.
 * Corrected age = chronological age - (40 - gestational_age_weeks) * 7 days
 * Applied only when gestational age < 37 weeks and child is under a certain chronological age.
 *
 * UNREVIEWED ENGINEERING DEFAULT: The 24-month limit for applying preterm correction
 * is a common clinical practice but needs verification for this context.
 */
export const PRETERM_CONFIG = {
  /** Gestational age threshold in weeks (below this is considered preterm) */
  PRETERM_THRESHOLD_WEEKS: 37,
  /** Full-term gestational age in weeks */
  FULL_TERM_WEEKS: 40,
  /** Maximum chronological age in days to apply preterm correction */
  MAX_CORRECTION_AGE_DAYS: Math.round(24 * WHO_DAYS_PER_MONTH), // 731 days
} as const;

/**
 * Trend analysis thresholds.
 *
 * UNREVIEWED ENGINEERING DEFAULT: All trend thresholds are engineering estimates
 * and need clinician review to set appropriate clinical sensitivity.
 */
export const TREND_CONFIG = {
  /** Minimum total Z-score fall to flag downward trend */
  MIN_Z_FALL: 0.5,
  /** Minimum number of days between visits to consider weight change */
  MIN_INTERVAL_DAYS: 7,
  /** Minimum weight gain in kg to consider "weight gained" */
  MIN_WEIGHT_GAIN_KG: 0.05, // 50 grams
  /** Weight loss threshold in kg to flag separately */
  WEIGHT_LOSS_THRESHOLD_KG: 0.05, // 50 grams
} as const;

/**
 * Weight-for-length/height lookup behavior for values between 0.5 cm table rows.
 *
 * Options:
 * - "round": Round to nearest 0.5 cm
 * - "interpolate": Linearly interpolate between adjacent rows
 *
 * UNREVIEWED ENGINEERING DEFAULT: Need to verify WHO documentation for the exact
 * behavior recommended. Current default is interpolation for smoothness.
 */
export const WF_LOOKUP_MODE: "round" | "interpolate" = "interpolate";

/**
 * WHO reference version string.
 * Tracks which version of the WHO Child Growth Standards is being used.
 */
export const WHO_REFERENCE_VERSION = "2006.1";
