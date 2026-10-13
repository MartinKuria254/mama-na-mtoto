/**
 * Live Plausibility and Measurement Verification.
 *
 * Provides real-time interactive warnings for:
 * 1. Absolute input guardrails (0.5-30kg, 30-130cm, 20-55cm HC, 8-20cm MUAC)
 * 2. Lying vs. standing measurement mode appropriateness based on 24-month (731 days) threshold
 * 3. WHO Z-score flexible exclusion boundaries (WAZ: -6 to +5, HAZ: -6 to +6, WHZ: -5 to +5, HCZ: -5 to +5)
 * 4. Critical bilateral pitting oedema alerts
 */

import type { Child } from "../db/schema";
import { calculateAgeInDays } from "./age";
import { LENGTH_HEIGHT_THRESHOLD_DAYS, ABSOLUTE_INPUT_BOUNDS } from "./config";
import { isAbsoluteValuePlausible, isZScorePlausible } from "./plausibility";
import { assessVisit } from "./assess";
import type { VisitInput, Indicator } from "./types";

export interface MeasurementWarning {
  field: "weight" | "length" | "posture" | "head" | "muac" | "oedema" | "date";
  severity: "critical" | "warning" | "info";
  message: string;
  detail?: string;
}

export interface LivePlausibilityInput {
  child: Child;
  visitDate: string;
  weightKg: number | null;
  lengthHeightCm: number | null;
  lengthMeasuredLying: boolean;
  headCircumferenceCm?: number | null;
  muacCm?: number | null;
  bilateralOedema: boolean;
}

export interface LivePlausibilityResult {
  isValidForSubmission: boolean;
  ageInDays: number;
  postureRecommendation: {
    recommended: "lying" | "standing";
    matchesRecommendation: boolean;
    adjustmentWillApply: boolean;
    adjustmentNote: string;
  };
  warnings: MeasurementWarning[];
}

/**
 * Evaluates live plausibility warnings and posture guidance as the user types.
 */
export async function evaluateLivePlausibility(
  input: LivePlausibilityInput
): Promise<LivePlausibilityResult> {
  const {
    child,
    visitDate,
    weightKg,
    lengthHeightCm,
    lengthMeasuredLying,
    headCircumferenceCm,
    muacCm,
    bilateralOedema,
  } = input;

  const warnings: MeasurementWarning[] = [];

  // 1. Visit Date validation
  let ageInDays = 0;
  try {
    if (visitDate) {
      ageInDays = calculateAgeInDays(child.date_of_birth, visitDate);
      if (ageInDays < 0) {
        warnings.push({
          field: "date",
          severity: "critical",
          message: "Visit date is before child's date of birth",
          detail: `Child's birth date is ${child.date_of_birth}.`,
        });
      }
    }
  } catch {
    warnings.push({
      field: "date",
      severity: "critical",
      message: "Invalid visit date",
    });
  }

  const today = new Date().toISOString().split("T")[0];
  if (visitDate > today) {
    warnings.push({
      field: "date",
      severity: "critical",
      message: "Visit date cannot be in the future",
    });
  }

  // 2. Posture (Lying vs Standing) guidance based on 24 months (731 days)
  const isUnder24Months = ageInDays < LENGTH_HEIGHT_THRESHOLD_DAYS;
  const recommendedPosture: "lying" | "standing" = isUnder24Months ? "lying" : "standing";
  const matchesRecommendation = isUnder24Months ? lengthMeasuredLying : !lengthMeasuredLying;

  let adjustmentWillApply = false;
  let adjustmentNote = "";

  if (isUnder24Months && !lengthMeasuredLying) {
    adjustmentWillApply = true;
    adjustmentNote =
      "Child is under 24 months and measured standing: WHO standard specifies adding +0.7 cm to convert to recumbent length.";
    warnings.push({
      field: "posture",
      severity: "info",
      message: "Measured standing under 2 years: +0.7 cm adjustment will apply",
      detail: adjustmentNote,
    });
  } else if (!isUnder24Months && lengthMeasuredLying) {
    adjustmentWillApply = true;
    adjustmentNote =
      "Child is 24 months or older and measured lying: WHO standard specifies subtracting -0.7 cm to convert to standing height.";
    warnings.push({
      field: "posture",
      severity: "info",
      message: "Measured lying at 2+ years: -0.7 cm adjustment will apply",
      detail: adjustmentNote,
    });
  }

  // 3. Absolute Bounds Validation
  if (weightKg !== null && weightKg > 0) {
    if (!isAbsoluteValuePlausible(weightKg, "weight_kg")) {
      warnings.push({
        field: "weight",
        severity: "warning",
        message: `Weight (${weightKg} kg) is outside typical boundaries (${ABSOLUTE_INPUT_BOUNDS.weight_kg.min}–${ABSOLUTE_INPUT_BOUNDS.weight_kg.max} kg)`,
        detail: "Please check for a typing error or decimal point mistake.",
      });
    }
  }

  if (lengthHeightCm !== null && lengthHeightCm > 0) {
    if (!isAbsoluteValuePlausible(lengthHeightCm, "length_height_cm")) {
      warnings.push({
        field: "length",
        severity: "warning",
        message: `Length/height (${lengthHeightCm} cm) is outside typical boundaries (${ABSOLUTE_INPUT_BOUNDS.length_height_cm.min}–${ABSOLUTE_INPUT_BOUNDS.length_height_cm.max} cm)`,
        detail: "Please verify measurement and check for typing errors.",
      });
    }
  }

  if (headCircumferenceCm !== null && headCircumferenceCm !== undefined && headCircumferenceCm > 0) {
    if (!isAbsoluteValuePlausible(headCircumferenceCm, "head_circumference_cm")) {
      warnings.push({
        field: "head",
        severity: "warning",
        message: `Head circumference (${headCircumferenceCm} cm) is outside typical boundaries (${ABSOLUTE_INPUT_BOUNDS.head_circumference_cm.min}–${ABSOLUTE_INPUT_BOUNDS.head_circumference_cm.max} cm)`,
      });
    }
  }

  if (muacCm !== null && muacCm !== undefined && muacCm > 0) {
    const muacMm = muacCm * 10;
    if (!isAbsoluteValuePlausible(muacMm, "muac_mm")) {
      warnings.push({
        field: "muac",
        severity: "warning",
        message: `MUAC (${muacCm} cm) is outside typical boundaries (8–20 cm)`,
      });
    }
  }

  // 4. Bilateral Oedema Clinical Alert
  if (bilateralOedema) {
    warnings.push({
      field: "oedema",
      severity: "critical",
      message: "Bilateral pitting oedema indicated — Emergency Clinical Flag",
      detail:
        "Bilateral oedema indicates Kwashiorkor (Severe Acute Malnutrition). WHO guidelines automatically classify nutritional status as severely low.",
    });
  }

  // 5. Dynamic WHO Z-Score Plausibility Checks
  // If both weight and height are provided with valid dates, run assessVisit
  if (
    weightKg !== null &&
    weightKg >= 0.5 &&
    lengthHeightCm !== null &&
    lengthHeightCm >= 30 &&
    visitDate &&
    ageInDays >= 0
  ) {
    try {
      const visitInput: VisitInput = {
        sex: child.sex,
        date_of_birth: child.date_of_birth,
        visit_date: visitDate,
        gestational_age_weeks: child.gestational_age_weeks,
        weight_kg: weightKg,
        length_height_cm: lengthHeightCm,
        measured_lying: lengthMeasuredLying,
        head_circumference_cm: headCircumferenceCm ?? undefined,
        muac_mm: muacCm ? muacCm * 10 : undefined,
      };

      const assessment = await assessVisit(visitInput);

      for (const z of assessment.z_scores) {
        const ind = z.indicator as Indicator;
        if (!isZScorePlausible(z.final_z, ind)) {
          const fieldMap: Record<Indicator, MeasurementWarning["field"]> = {
            WAZ: "weight",
            HAZ: "length",
            WHZ: "weight",
            HCZ: "head",
          };
          warnings.push({
            field: fieldMap[ind] || "weight",
            severity: "warning",
            message: `Implausible WHO ${ind} Z-score: ${z.final_z > 0 ? "+" : ""}${z.final_z} SD`,
            detail: `Value falls outside the WHO biological plausibility range for ${ind}. Confirm child DOB and measurements.`,
          });
        }
      }
    } catch {
      // In case lookup fails during typing
    }
  }

  const hasCritical = warnings.some((w) => w.severity === "critical");
  const isValidForSubmission =
    !hasCritical &&
    weightKg !== null &&
    weightKg >= 0.5 &&
    weightKg <= 30 &&
    lengthHeightCm !== null &&
    lengthHeightCm >= 30 &&
    lengthHeightCm <= 130 &&
    Boolean(visitDate);

  return {
    isValidForSubmission,
    ageInDays,
    postureRecommendation: {
      recommended: recommendedPosture,
      matchesRecommendation,
      adjustmentWillApply,
      adjustmentNote,
    },
    warnings,
  };
}
