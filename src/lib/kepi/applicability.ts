/**
 * Vaccine Applicability Logic.
 *
 * Determines whether a vaccine dose is applicable to a specific child based on
 * sex, geographic area (malaria/yellow fever risk), and clinical conditions.
 */

import type { VaccineChild } from "./types";

export interface DoseApplicabilityFields {
  sex_applicability: "male" | "female" | "both";
  condition: null | "malaria_area" | "yellow_fever_area" | "outbreak_or_hiv";
}

export type ApplicabilityStatus = "applicable" | "not_applicable" | "conditional";

export interface ApplicabilityResult {
  status: ApplicabilityStatus;
  reason?: string;
}

/**
 * Determines if a vaccine dose is applicable to a child.
 *
 * Rules:
 * - Sex mismatch (e.g., HPV for males) = not_applicable
 * - Area "no" for condition-required vaccine = not_applicable
 * - Area "unknown" for condition-required vaccine = conditional (shown, no reminders)
 * - MR_6M_CONDITIONAL is always conditional, never gets reminders
 *
 * @param child - Child record
 * @param dose - Vaccine dose definition
 * @returns Applicability result
 */
export function checkApplicability(
  child: VaccineChild,
  dose: DoseApplicabilityFields
): ApplicabilityResult {
  // Check sex applicability
  if (dose.sex_applicability === "female" && child.sex !== "female") {
    return {
      status: "not_applicable",
      reason: "Vaccine is only for females",
    };
  }

  if (dose.sex_applicability === "male" && child.sex !== "male") {
    return {
      status: "not_applicable",
      reason: "Vaccine is only for males",
    };
  }

  // Check condition-specific vaccines
  if (dose.condition === "malaria_area") {
    if (child.malaria_vaccine_area === "no") {
      return {
        status: "not_applicable",
        reason: "Malaria vaccine only for high-risk counties",
      };
    }
    if (child.malaria_vaccine_area === "unknown") {
      return {
        status: "conditional",
        reason: "Malaria vaccine area status unknown - vaccine shown but no reminders",
      };
    }
  }

  if (dose.condition === "yellow_fever_area") {
    if (child.yellow_fever_area === "no") {
      return {
        status: "not_applicable",
        reason: "Yellow fever vaccine only for high-risk counties",
      };
    }
    if (child.yellow_fever_area === "unknown") {
      return {
        status: "conditional",
        reason: "Yellow fever vaccine area status unknown - vaccine shown but no reminders",
      };
    }
  }

  if (dose.condition === "outbreak_or_hiv") {
    // MR_6M_CONDITIONAL is always conditional
    return {
      status: "conditional",
      reason: "Conditional vaccine - only during measles-rubella outbreak or for HIV-infected infants not severely immunosuppressed",
    };
  }

  // No conditions blocking - applicable
  return {
    status: "applicable",
  };
}

/**
 * Determines if a dose should receive reminders.
 *
 * Reminders are scheduled for:
 * - Applicable doses (status = "applicable")
 * - NOT for conditional doses (status = "conditional")
 * - NOT for not_applicable doses
 *
 * @param applicability - Applicability result
 * @returns true if reminders should be scheduled
 */
export function shouldScheduleReminders(applicability: ApplicabilityResult): boolean {
  return applicability.status === "applicable";
}
