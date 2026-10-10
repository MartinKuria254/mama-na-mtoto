/**
 * Main assessment orchestration for growth indicators.
 *
 * This module provides the assessVisit function that orchestrates all growth calculations:
 * - Age calculation (chronological and corrected)
 * - Reference table lookup with interpolation
 * - Measurement mode adjustment
 * - Z-score calculation with tail adjustment
 * - Classification
 * - Plausibility checks
 * - MUAC classification
 * - Trend analysis (if history provided)
 *
 * Returns complete provenance and flags for every computed value.
 */

import type { VisitInput, AssessmentResult, ZScoreResult, Indicator, Provenance, Flag, MuacResult } from "./types";
import { calculateCorrectedAgeWithPretermContext } from "./preterm";
import { adjustLengthHeight, selectWhzTable, sexToTableSex } from "./measurement";
import { lookupAgeBased, lookupWeightForLengthHeight, type LookupResult } from "./reference";
import { calculatePureLmsZScore, calculateAdjustedZScore } from "./lms";
import { classifyZScore } from "./classify";
import { checkPlausibility } from "./plausibility";
import { classifyMuac } from "./muac";
import { toTrendVisits, analyzeTrends } from "./trend";
import { WHO_REFERENCE_VERSION } from "./config";

/**
 * Main assessment function for a single visit.
 *
 * This is the primary entry point for the growth engine. It calculates all indicators,
 * applies appropriate corrections, and returns complete results with provenance.
 *
 * @param visit - The visit input data
 * @param history - Optional historical visits for trend analysis
 * @returns Complete assessment result
 */
export async function assessVisit(visit: VisitInput, history?: VisitInput[]): Promise<AssessmentResult> {
  // Calculate age
  const ageResult = calculateCorrectedAgeWithPretermContext(
    visit.date_of_birth,
    visit.visit_date,
    visit.gestational_age_weeks
  );

  // Use corrected age for growth assessment if applied, otherwise chronological
  const ageForAssessment = ageResult.was_corrected ? ageResult.corrected_age_days : ageResult.chronological_age_days;

  // Convert sex to table format
  const tableSex = sexToTableSex(visit.sex);

  // Apply measurement mode adjustment for length/height
  const adjustedMeasurement = adjustLengthHeight(visit.length_height_cm, ageForAssessment, visit.measured_lying);

  // Calculate WAZ
  const wazResult = await calculateZScore(
    "WAZ",
    visit.weight_kg,
    ageForAssessment,
    tableSex,
    "wfa",
    WHO_REFERENCE_VERSION
  );

  // Calculate HAZ
  const hazResult = await calculateZScore(
    "HAZ",
    adjustedMeasurement.adjusted_cm,
    ageForAssessment,
    tableSex,
    "lhfa",
    WHO_REFERENCE_VERSION
  );

  // Calculate WHZ
  const whzTable = selectWhzTable(ageForAssessment);
  const whzResult = await calculateZScore(
    "WHZ",
    visit.weight_kg,
    adjustedMeasurement.adjusted_cm,
    tableSex,
    whzTable,
    WHO_REFERENCE_VERSION
  );

  // Calculate HCZ if head circumference provided
  let hczResult: ZScoreResult | null = null;
  if (visit.head_circumference_cm !== undefined) {
    hczResult = await calculateZScore(
      "HCZ",
      visit.head_circumference_cm,
      ageForAssessment,
      tableSex,
      "hcfa",
      WHO_REFERENCE_VERSION
    );
  }

  // Classify MUAC if provided
  const muacResult: MuacResult = visit.muac_mm !== undefined
    ? classifyMuac(visit.muac_mm, ageForAssessment)
    : {
        muac_mm: 0,
        age_days: ageForAssessment,
        category: "not_applicable",
        flags: ["missing_data"],
      };

  // Analyze trends if history provided
  let trendFlags = { downward_trend: false, weight_not_gained: false, weight_lost: false };
  if (history && history.length > 0) {
    const allVisits = [...history, visit];
    const trendVisits = toTrendVisits(allVisits);
    trendFlags = analyzeTrends(trendVisits);
  }

  // Build plausibility results
  const plausibilityResults: Record<Indicator, { is_plausible: boolean; flags: Flag[] }> = {
    WAZ: checkPlausibility(wazResult.final_z, "WAZ", visit.weight_kg, "weight_kg"),
    HAZ: checkPlausibility(hazResult.final_z, "HAZ", adjustedMeasurement.adjusted_cm, "length_height_cm"),
    WHZ: checkPlausibility(whzResult.final_z, "WHZ", visit.weight_kg, "weight_kg"),
    HCZ: { is_plausible: true, flags: [] },
  };

  if (hczResult) {
    plausibilityResults.HCZ = checkPlausibility(
      hczResult.final_z,
      "HCZ",
      visit.head_circumference_cm!,
      "head_circumference_cm"
    );
  }

  return {
    age: ageResult,
    z_scores: [wazResult, hazResult, whzResult, ...(hczResult ? [hczResult] : [])],
    muac: muacResult,
    trend: trendFlags,
    plausibility: plausibilityResults,
  };
}

/**
 * Calculates a Z-score for a specific indicator.
 *
 * @param indicator - The growth indicator
 * @param measurement - The measurement value
 * @param key - The lookup key (age in days or length/height in cm)
 * @param sex - The sex (boys/girls)
 * @param tableIndicator - The table indicator (wfa, lhfa, wfl, wfh, hcfa)
 * @param referenceVersion - The WHO reference version
 * @returns Z-score result with provenance
 */
async function calculateZScore(
  indicator: Indicator,
  measurement: number,
  key: number,
  sex: "boys" | "girls",
  tableIndicator: "wfa" | "lhfa" | "wfl" | "wfh" | "hcfa",
  referenceVersion: string
): Promise<ZScoreResult> {
  // Lookup LMS parameters
  let lookupResult: LookupResult;

  if (tableIndicator === "wfl" || tableIndicator === "wfh") {
    lookupResult = await lookupWeightForLengthHeight(key, sex, tableIndicator === "wfh");
  } else {
    lookupResult = await lookupAgeBased(tableIndicator, sex, key);
  }

  // Handle out of range
  if (lookupResult.out_of_range) {
    return {
      indicator,
      raw_z: 0,
      tail_adjusted: false,
      final_z: 0,
      category: "normal",
      flags: ["out_of_range"],
      provenance: {
        reference_version: referenceVersion,
        table_id: lookupResult.table_id,
        was_interpolated: false,
        lookup_key: key,
        L: 0,
        M: 0,
        S: 0,
      },
    };
  }

  const { lms } = lookupResult;

  // Calculate raw Z-score
  const rawZ = calculatePureLmsZScore(measurement, lms.L, lms.M, lms.S);

  // Apply tail adjustment for weight-based indicators only
  const isWeightBased = indicator === "WAZ" || indicator === "WHZ";
  const tailAdjusted = isWeightBased && Math.abs(rawZ) > 3;
  const finalZ = tailAdjusted ? calculateAdjustedZScore(measurement, lms) : rawZ;

  // Classify
  const category = classifyZScore(finalZ, indicator);

  // Build provenance
  const provenance: Provenance = {
    reference_version: referenceVersion,
    table_id: lookupResult.table_id,
    was_interpolated: lookupResult.was_interpolated,
    lookup_key: key,
    L: lms.L,
    M: lms.M,
    S: lms.S,
  };

  return {
    indicator,
    raw_z: Number(rawZ.toFixed(2)),
    tail_adjusted: tailAdjusted,
    final_z: Number(finalZ.toFixed(2)),
    category,
    flags: [],
    provenance,
  };
}
