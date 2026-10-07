/**
 * Measurement mode and table selection logic.
 *
 * Handles the 0.7 cm adjustment between recumbent length and standing height,
 * and selects the appropriate WHO table based on age and measurement mode.
 */

import { LENGTH_HEIGHT_THRESHOLD_DAYS, LENGTH_HEIGHT_ADJUSTMENT_CM } from "./config";
import type { Sex } from "./types";

/**
 * Measurement mode for length/height.
 */
export type MeasurementMode = "length" | "height";

/**
 * Adjusted length/height result.
 */
export interface AdjustedMeasurement {
  /** The adjusted measurement in cm */
  adjusted_cm: number;
  /** Whether an adjustment was applied */
  was_adjusted: boolean;
  /** The measurement mode used for lookup */
  mode: MeasurementMode;
}

/**
 * Applies the 0.7 cm adjustment based on age and measurement position.
 *
 * Rules:
 * - Child < 24 months measured standing: add 0.7 cm (convert to recumbent)
 * - Child >= 24 months measured lying: subtract 0.7 cm (convert to standing)
 * - Otherwise: no adjustment
 *
 * @param lengthHeightCm - The measured length or height in cm
 * @param ageDays - Child's age in days
 * @param measuredLying - Whether the child was measured lying down (recumbent)
 * @returns Adjusted measurement with mode and adjustment flag
 */
export function adjustLengthHeight(
  lengthHeightCm: number,
  ageDays: number,
  measuredLying: boolean
): AdjustedMeasurement {
  const isUnder24Months = ageDays < LENGTH_HEIGHT_THRESHOLD_DAYS;

  // Child under 24 months measured standing: add 0.7 cm to convert to recumbent
  if (isUnder24Months && !measuredLying) {
    return {
      adjusted_cm: lengthHeightCm + LENGTH_HEIGHT_ADJUSTMENT_CM,
      was_adjusted: true,
      mode: "length",
    };
  }

  // Child 24 months or older measured lying: subtract 0.7 cm to convert to standing
  if (!isUnder24Months && measuredLying) {
    return {
      adjusted_cm: lengthHeightCm - LENGTH_HEIGHT_ADJUSTMENT_CM,
      was_adjusted: true,
      mode: "height",
    };
  }

  // No adjustment needed
  return {
    adjusted_cm: lengthHeightCm,
    was_adjusted: false,
    mode: isUnder24Months ? "length" : "height",
  };
}

/**
 * Determines which table to use for HAZ (length/height-for-age).
 *
 * @param ageDays - Child's age in days
 * @param measuredLying - Whether the child was measured lying down
 * @returns The table indicator to use ("lhfa" with appropriate mode embedded in lookup)
 */
export function selectHazardTable(_ageDays: number, _measuredLying: boolean): "lhfa" {
  // HAZ always uses lhfa table, but the mode determines whether to use
  // the length or height rows from the combined table
  return "lhfa";
}

/**
 * Determines which table to use for WHZ (weight-for-length/height).
 *
 * @param ageDays - Child's age in days
 * @returns The table indicator to use ("wfl" or "wfh")
 */
export function selectWhzTable(ageDays: number): "wfl" | "wfh" {
  return ageDays < LENGTH_HEIGHT_THRESHOLD_DAYS ? "wfl" : "wfh";
}

/**
 * Converts sex enum to WHO table file naming convention.
 */
export function sexToTableSex(sex: Sex): "boys" | "girls" {
  return sex === "male" ? "boys" : "girls";
}
