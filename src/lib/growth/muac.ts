/**
 * MUAC (Mid-Upper Arm Circumference) classification.
 *
 * MUAC is classified by fixed cutoffs, NOT as a Z-score.
 * Do not use arm circumference-for-age WHO tables.
 */

import type { Flag } from "./types";
import { MUAC_THRESHOLDS_MM } from "./config";

/**
 * MUAC classification result.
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
 * Classifies MUAC based on Kenya MOH 216 / WHO guidelines.
 *
 * UNREVIEWED ENGINEERING DEFAULT: Thresholds need verification against current
 * Kenya MOH 216 guidelines and WHO standards.
 *
 * Thresholds (in mm):
 * - < 115 mm: Severe Acute Malnutrition (SAM)
 * - 115-124 mm: Moderate Acute Malnutrition (MAM)
 * - >= 125 mm: Normal
 *
 * Age eligibility: 6 to 59 months only.
 *
 * @param muacMm - MUAC measurement in millimetres
 * @param ageDays - Child's age in days
 * @returns MUAC classification result
 */
export function classifyMuac(muacMm: number, ageDays: number): MuacResult {
  const flags: Flag[] = [];
  const { MIN_AGE_DAYS, MAX_AGE_DAYS, SEVERE_UPPER, MODERATE_UPPER } = MUAC_THRESHOLDS_MM;

  // Check age eligibility
  if (ageDays < MIN_AGE_DAYS || ageDays > MAX_AGE_DAYS) {
    flags.push("not_applicable_age");
    return {
      muac_mm: muacMm,
      age_days: ageDays,
      category: "not_applicable",
      flags,
    };
  }

  // Classify based on thresholds
  let category: "severe" | "moderate" | "normal";

  if (muacMm < SEVERE_UPPER) {
    category = "severe";
  } else if (muacMm < MODERATE_UPPER) {
    category = "moderate";
  } else {
    category = "normal";
  }

  return {
    muac_mm: muacMm,
    age_days: ageDays,
    category,
    flags,
  };
}

/**
 * Gets a clinical note for MUAC classification.
 *
 * UNREVIEWED ENGINEERING DEFAULT: These notes need clinician review.
 */
export function getMuacClinicalNote(category: "severe" | "moderate" | "normal" | "not_applicable"): string {
  switch (category) {
    case "severe":
      return "Severe Acute Malnutrition (SAM). Immediate referral to health facility for treatment.";
    case "moderate":
      return "Moderate Acute Malnutrition (MAM). Provide nutritional counseling and supplementary feeding.";
    case "normal":
      return "MUAC is within normal range.";
    case "not_applicable":
      return "MUAC is only applicable for children aged 6-59 months.";
  }
}

/**
 * Gets a recommended action for MUAC classification.
 *
 * UNREVIEWED ENGINEERING DEFAULT: These actions need clinician review.
 */
export function getMuacRecommendedAction(category: "severe" | "moderate" | "normal" | "not_applicable"): string {
  switch (category) {
    case "severe":
      return "Urgent referral to inpatient therapeutic feeding program.";
    case "moderate":
      return "Enroll in outpatient therapeutic feeding program and provide nutrition counseling.";
    case "normal":
      return "Continue routine growth monitoring.";
    case "not_applicable":
      return "MUAC assessment not applicable for this age group.";
  }
}
