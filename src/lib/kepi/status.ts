/**
 * Dynamic Immunization Status Computation.
 *
 * ARCHITECTURAL RULE:
 * Immunization statuses (DUE, UPCOMING, GIVEN, OVERDUE) and scheduled milestone dates
 * are NEVER persisted in SQLite. They are computed dynamically at read time from the child's
 * date of birth, current date, and the immutable administered records stored in `immunizations`.
 */

import type { VaccineDoseDefinition } from "./schedule";

export type VaccineStatus =
  | "GIVEN" // Recorded administration exists in DB
  | "DUE" // Current date is within optimal window
  | "UPCOMING" // Target date is in the future
  | "OVERDUE" // Past maximum recommended milestone window without record
  | "NOT_ELIGIBLE"; // Minimum age or interval constraint not satisfied

export interface AdministeredVaccineRecord {
  vaccine_code: string;
  dose_number: number;
  date_administered: string; // ISO date YYYY-MM-DD
}

export interface ComputedVaccineStatus {
  vaccine: VaccineDoseDefinition;
  status: VaccineStatus;
  scheduledDate: string; // ISO date YYYY-MM-DD computed from DOB + target age
  dateAdministered?: string;
  daysOverdue?: number;
}

/**
 * Dynamically computes the immunization status for a child.
 *
 * @param dateOfBirth - Child's date of birth (ISO date string YYYY-MM-DD).
 * @param administeredRecords - List of administered vaccine doses from the database.
 * @param referenceDate - Current evaluation date (defaults to today).
 * @returns Array of ComputedVaccineStatus for all vaccines in the KEPI schedule.
 * @throws Error("not implemented")
 */
export function computeImmunizationStatuses(
  _dateOfBirth: string,
  _administeredRecords: AdministeredVaccineRecord[],
  _referenceDate: string = new Date().toISOString().split("T")[0]
): ComputedVaccineStatus[] {
  // TODO: Compute dynamic statuses by comparing chronological age against KEPI milestones.
  throw new Error("not implemented: computeImmunizationStatuses");
}
