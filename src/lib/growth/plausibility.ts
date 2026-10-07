/**
 * Plausibility checks for anthropometric measurements.
 *
 * Checks WHO Z-score plausibility ranges and absolute input bounds for data validation.
 */

import type { Indicator, Flag } from "./types";
import { PLAUSIBILITY_Z_RANGES, ABSOLUTE_INPUT_BOUNDS } from "./config";

/**
 * Checks if a Z-score is within WHO plausibility ranges.
 *
 * Source: WHO Child Growth Standards documentation (verified):
 * - WAZ: -6 to +5
 * - HAZ: -6 to +6
 * - WHZ: -5 to +5
 * - HCZ: -5 to +5 (from cdcanthro R package, lacks formal WHO publication)
 *
 * @param zScore - The calculated Z-score
 * @param indicator - The growth indicator
 * @returns Whether the Z-score is plausible
 */
export function isZScorePlausible(zScore: number, indicator: Indicator): boolean {
  const range = PLAUSIBILITY_Z_RANGES[indicator];
  return zScore >= range.min && zScore <= range.max;
}

/**
 * Checks if an absolute measurement value is within reasonable bounds.
 *
 * These are coarse bounds for catching obvious data entry errors (typos).
 * They are not clinical plausibility thresholds.
 *
 * UNREVIEWED ENGINEERING DEFAULT: These bounds need clinician review.
 *
 * @param value - The measurement value
 * @param indicator - The type of measurement
 * @returns Whether the value is within absolute bounds
 */
export function isAbsoluteValuePlausible(
  value: number,
  indicator: "weight_kg" | "length_height_cm" | "head_circumference_cm" | "muac_mm"
): boolean {
  const bounds = ABSOLUTE_INPUT_BOUNDS[indicator];
  return value >= bounds.min && value <= bounds.max;
}

/**
 * Gets the plausibility flags for a Z-score.
 *
 * @param zScore - The calculated Z-score
 * @param indicator - The growth indicator
 * @returns Array of flags (empty if plausible)
 */
export function getZScoreFlags(zScore: number, indicator: Indicator): Flag[] {
  const flags: Flag[] = [];

  if (!isZScorePlausible(zScore, indicator)) {
    flags.push("implausible_z");
  }

  return flags;
}

/**
 * Gets the plausibility flags for an absolute measurement value.
 *
 * @param value - The measurement value
 * @param indicator - The type of measurement
 * @returns Array of flags (empty if plausible)
 */
export function getAbsoluteValueFlags(
  value: number,
  indicator: "weight_kg" | "length_height_cm" | "head_circumference_cm" | "muac_mm"
): Flag[] {
  const flags: Flag[] = [];

  if (!isAbsoluteValuePlausible(value, indicator)) {
    flags.push("implausible_absolute");
  }

  return flags;
}

/**
 * Combined plausibility check result.
 */
export interface PlausibilityCheck {
  is_plausible: boolean;
  flags: Flag[];
}

/**
 * Performs a combined plausibility check for both Z-score and absolute value.
 *
 * @param zScore - The calculated Z-score
 * @param indicator - The growth indicator
 * @param absoluteValue - The absolute measurement value
 * @param absoluteIndicator - The type of absolute measurement
 * @returns Combined plausibility check result
 */
export function checkPlausibility(
  zScore: number,
  indicator: Indicator,
  absoluteValue: number,
  absoluteIndicator: "weight_kg" | "length_height_cm" | "head_circumference_cm" | "muac_mm"
): PlausibilityCheck {
  const zFlags = getZScoreFlags(zScore, indicator);
  const absFlags = getAbsoluteValueFlags(absoluteValue, absoluteIndicator);
  const allFlags = [...zFlags, ...absFlags];

  return {
    is_plausible: allFlags.length === 0,
    flags: allFlags,
  };
}
