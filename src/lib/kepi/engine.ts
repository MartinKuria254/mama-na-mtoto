/**
 * KEPI Immunization Schedule Engine.
 *
 * Computes dynamic vaccine schedules, dose statuses, and recommended dates
 * based on child's date of birth, administered records, and current date.
 *
 * CLINICAL GOVERNANCE NOTICE:
 * All schedule calculations MUST BE REVIEWED AND SIGNED OFF by a licensed Kenyan
 * clinician/pediatrician before clinical production deployment.
 */

import type { Child } from "../db/schema";
import type { Immunization } from "../db/schema";
import { getKepiSchedule, type VaccineDoseDefinition, type AgeSpecification, type IntervalSpecification } from "./schedule";
import { checkApplicability, shouldScheduleReminders } from "./applicability";
import { addDays, addWeeks, addMonths, addYears, diffDays, weeksToDays, monthsToDays, yearsToDays } from "../utils/date";
import { WHO_DAYS_PER_MONTH, WHO_DAYS_PER_YEAR, OVERDUE_GRACE_DAYS } from "./config";

export type DoseStatus = "given" | "due" | "upcoming" | "overdue" | "not_applicable" | "conditional";

export interface ScheduleResult {
  dose: VaccineDoseDefinition;
  earliest_valid_date: string | null;
  recommended_date: string;
  status: DoseStatus;
  blocked_by: string | null;
  warnings: string[];
  provenance: {
    schedule_version: string;
    rule: string;
  };
  date_administered?: string;
  days_overdue?: number;
  applicability: {
    status: "applicable" | "not_applicable" | "conditional";
    reason?: string;
  };
}

export interface ScheduleEngineConfig {
  today: string;
  overdue_grace_days?: number;
}

/**
 * Builds the complete immunization schedule for a child.
 *
 * @param child - Child record
 * @param administeredRecords - List of administered immunizations
 * @param config - Engine configuration
 * @returns Array of schedule results for all doses
 */
export function buildSchedule(
  child: Child,
  administeredRecords: Immunization[],
  config: ScheduleEngineConfig
): ScheduleResult[] {
  const schedule = getKepiSchedule();
  const { today, overdue_grace_days = OVERDUE_GRACE_DAYS } = config;

  // Build a map of administered records for quick lookup
  const administeredMap = new Map<string, Immunization>();
  for (const record of administeredRecords) {
    const key = `${record.vaccine_code}_${record.dose_number}`;
    administeredMap.set(key, record);
  }

  // Build results for each dose
  const results: ScheduleResult[] = [];

  for (const dose of schedule.doses) {
    const result = computeDoseSchedule(child, dose, administeredMap, today, overdue_grace_days);
    results.push(result);
  }

  // Sort by recommended date for display
  results.sort((a, b) => a.recommended_date.localeCompare(b.recommended_date));

  return results;
}

/**
 * Computes schedule information for a single dose.
 */
function computeDoseSchedule(
  child: Child,
  dose: VaccineDoseDefinition,
  administeredMap: Map<string, Immunization>,
  today: string,
  overdueGraceDays: number
): ScheduleResult {
  // Check applicability
  const applicability = checkApplicability(child, dose);

  // Calculate recommended date from DOB
  const recommendedDate = calculateDateFromAge(child.date_of_birth, dose.recommended_age);

  // Check if already administered
  const administeredKey = `${dose.code}_${dose.dose_number}`;
  const administered = administeredMap.get(administeredKey);

  if (administered) {
    return {
      dose,
      earliest_valid_date: administered.date_administered,
      recommended_date: recommendedDate,
      status: "given",
      blocked_by: null,
      warnings: [],
      provenance: {
        schedule_version: getKepiSchedule().schedule_version,
        rule: "administered_record",
      },
      date_administered: administered.date_administered,
      applicability,
    };
  }

  // If not applicable, return early
  if (applicability.status === "not_applicable") {
    return {
      dose,
      earliest_valid_date: null,
      recommended_date: recommendedDate,
      status: "not_applicable",
      blocked_by: null,
      warnings: [],
      provenance: {
        schedule_version: getKepiSchedule().schedule_version,
        rule: "not_applicable",
      },
      applicability,
    };
  }

  // If conditional, return conditional status
  if (applicability.status === "conditional") {
    return {
      dose,
      earliest_valid_date: null,
      recommended_date: recommendedDate,
      status: "conditional",
      blocked_by: null,
      warnings: [],
      provenance: {
        schedule_version: getKepiSchedule().schedule_version,
        rule: "conditional",
      },
      applicability,
    };
  }

  // Calculate earliest valid date (min_age and intervals)
  const earliestValidDate = calculateEarliestValidDate(
    child.date_of_birth,
    dose,
    administeredMap
  );

  // Check if blocked by previous dose
  const blockedBy = checkBlocking(dose, administeredMap);

  // Determine status
  const status = determineStatus(
    recommendedDate,
    earliestValidDate,
    today,
    overdueGraceDays,
    blockedBy
  );

  // Calculate days overdue if applicable
  let daysOverdue: number | undefined;
  if (status === "overdue") {
    daysOverdue = diffDays(recommendedDate, today);
  }

  // Generate warnings
  const warnings = generateWarnings(dose, blockedBy, earliestValidDate, today);

  return {
    dose,
    earliest_valid_date: earliestValidDate,
    recommended_date: recommendedDate,
    status,
    blocked_by: blockedBy,
    warnings,
    provenance: {
      schedule_version: getKepiSchedule().schedule_version,
      rule: "schedule_computation",
    },
    days_overdue: daysOverdue,
    applicability,
  };
}

/**
 * Calculates a date by adding an age specification to a base date.
 */
function calculateDateFromAge(baseDate: string, age: AgeSpecification): string {
  switch (age.unit) {
    case "days":
      return addDays(baseDate, age.value);
    case "weeks":
      return addWeeks(baseDate, age.value);
    case "months":
      return addMonths(baseDate, age.value);
    case "years":
      return addYears(baseDate, age.value);
  }
}

/**
 * Calculates the earliest valid date for administering a dose.
 * Considers minimum age and minimum interval after previous dose.
 */
function calculateEarliestValidDate(
  dateOfBirth: string,
  dose: VaccineDoseDefinition,
  administeredMap: Map<string, Immunization>
): string {
  // Start with minimum age from DOB
  let earliestDate = calculateDateFromAge(dateOfBirth, dose.min_age);

  // If there's a minimum interval after a previous dose, check it
  if (dose.min_interval_after) {
    const prevKey = `${dose.min_interval_after.dose_code}`;
    // Find the most recent administration of the previous dose (any dose number)
    const prevAdministered = Array.from(administeredMap.values()).find(
      (r) => r.vaccine_code === dose.min_interval_after!.dose_code
    );

    if (prevAdministered) {
      const intervalDate = calculateDateFromAge(
        prevAdministered.date_administered,
        {
          unit: dose.min_interval_after!.unit,
          value: dose.min_interval_after!.value,
        }
      );
      // Take the later of the two dates
      if (intervalDate > earliestDate) {
        earliestDate = intervalDate;
      }
    }
  }

  return earliestDate;
}

/**
 * Checks if a dose is blocked by a previous dose not being administered.
 */
function checkBlocking(
  dose: VaccineDoseDefinition,
  administeredMap: Map<string, Immunization>
): string | null {
  if (!dose.min_interval_after) {
    return null;
  }

  const prevKey = `${dose.min_interval_after.dose_code}`;
  const prevAdministered = Array.from(administeredMap.values()).find(
    (r) => r.vaccine_code === dose.min_interval_after!.dose_code
  );

  if (!prevAdministered) {
    return dose.min_interval_after.dose_code;
  }

  return null;
}

/**
 * Determines the status of a dose based on dates and blocking.
 */
function determineStatus(
  recommendedDate: string,
  earliestValidDate: string,
  today: string,
  overdueGraceDays: number,
  blockedBy: string | null
): DoseStatus {
  // If blocked, status is upcoming (waiting for previous dose)
  if (blockedBy) {
    return "upcoming";
  }

  const daysAfterRecommended = diffDays(today, recommendedDate);

  // If today is before recommended date (before grace period), it's upcoming
  if (daysAfterRecommended < -overdueGraceDays) {
    return "upcoming";
  }

  // If today is within grace period of recommended date, it's due
  if (daysAfterRecommended >= -overdueGraceDays && daysAfterRecommended <= overdueGraceDays) {
    return "due";
  }

  // If today is past recommended date by more than grace period, it's overdue
  if (daysAfterRecommended > overdueGraceDays) {
    return "overdue";
  }

  // Default to upcoming
  return "upcoming";
}

/**
 * Generates warnings for a dose.
 */
function generateWarnings(
  dose: VaccineDoseDefinition,
  blockedBy: string | null,
  earliestValidDate: string,
  today: string
): string[] {
  const warnings: string[] = [];

  if (blockedBy) {
    warnings.push(`Requires ${blockedBy} to be administered first`);
  }

  if (diffDays(today, earliestValidDate) < 0) {
    warnings.push(`Minimum age not reached until ${earliestValidDate}`);
  }

  return warnings;
}
