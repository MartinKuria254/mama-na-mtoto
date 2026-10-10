/**
 * KEPI schedule data loader and schedule engine.
 *
 * The schedule is data (`src/data/kepi_schedule.json`), not code.
 * buildSchedule is a pure function: no React, Capacitor, or I/O.
 *
 * recommended_date is the later of (DOB + table age) and (prior same-vaccine
 * administered date + table interval, if recorded). That "same vaccine" /
 * "later of" reading is an assumption — see docs/KEPI_ENGINE.md.
 */

import kepiData from "@/data/kepi_schedule.json";
import { addAge, addDays, maxDate } from "../utils/date";
import { checkApplicability } from "./applicability";
import { OVERDUE_AFTER_DAYS, REMIND_WHEN_PREVIOUS_UNRECORDED } from "./config";
import type { AdministeredRecord, VaccineChild } from "./types";

export type { AdministeredRecord, VaccineChild } from "./types";

export interface AgeSpecification {
  unit: "days" | "weeks" | "months" | "years";
  value: number;
}

export interface IntervalSpecification {
  dose_code: string;
  unit: "days" | "weeks" | "months" | "years";
  value: number;
}

export interface VaccineDoseDefinition {
  code: string;
  vaccine_group: string;
  name: string;
  name_sw: string | null;
  dose_number: number;
  contact_number: number;
  recommended_age: AgeSpecification;
  min_age: AgeSpecification;
  max_age: AgeSpecification | null;
  min_interval_after: IntervalSpecification | null;
  sex_applicability: "male" | "female" | "both";
  condition: null | "malaria_area" | "yellow_fever_area" | "outbreak_or_hiv";
  dosage: string;
  route: string;
  catch_up_allowed: boolean;
  source_note: string;
}

export interface KepiScheduleData {
  _warning: string;
  schedule_version: string;
  source: {
    title: string;
    table_reference: string;
    authority: string;
    access_date: string;
  };
  transcription_notes: string[];
  doses: VaccineDoseDefinition[];
}

export function getKepiSchedule(): KepiScheduleData {
  return kepiData as KepiScheduleData;
}

export type DoseStatus =
  | "administered"
  | "upcoming"
  | "due"
  | "overdue"
  | "window_closed"
  | "conditional"
  | "not_applicable";

export type DateRule =
  | "dob_plus_recommended_age"
  | "later_of_age_and_prior_interval"
  | "administered_record"
  | "not_applicable"
  | "conditional"
  | "window_closed";

export interface ScheduleResult {
  dose: VaccineDoseDefinition;
  earliest_valid_date: string | null;
  recommended_date: string;
  status: DoseStatus;
  blocked_by: string | null;
  warnings: string[];
  provenance: {
    schedule_version: string;
    rule: DateRule;
  };
  date_administered?: string;
}

export interface ScheduleEngineConfig {
  overdue_after_days?: number;
  remind_when_previous_unrecorded?: boolean;
}

function recordFor(records: AdministeredRecord[], doseCode: string): AdministeredRecord | undefined {
  return records.find((r) => r.vaccine_code === doseCode);
}

export function buildSchedule(
  child: VaccineChild,
  administeredRecords: AdministeredRecord[],
  today: string,
  config: ScheduleEngineConfig = {}
): ScheduleResult[] {
  const schedule = getKepiSchedule();
  const overdueAfter = config.overdue_after_days ?? OVERDUE_AFTER_DAYS;
  const remindIfUnrecorded =
    config.remind_when_previous_unrecorded ?? REMIND_WHEN_PREVIOUS_UNRECORDED;

  void remindIfUnrecorded;

  const results: ScheduleResult[] = [];
  for (const dose of schedule.doses) {
    results.push(computeDose(child, dose, administeredRecords, today, overdueAfter, schedule.schedule_version));
  }
  return results;
}

function computeDose(
  child: VaccineChild,
  dose: VaccineDoseDefinition,
  records: AdministeredRecord[],
  today: string,
  overdueAfter: number,
  scheduleVersion: string
): ScheduleResult {
  const applicability = checkApplicability(child, dose);
  const ageDate = addAge(child.date_of_birth, dose.recommended_age);
  const administered = recordFor(records, dose.code);

  const intervalShift = intervalDate(dose, records);
  const recommendedDate = intervalShift ? maxDate(ageDate, intervalShift.date) : ageDate;
  const dateRule: DateRule = intervalShift ? "later_of_age_and_prior_interval" : "dob_plus_recommended_age";

  const blockedBy =
    dose.min_interval_after && !recordFor(records, dose.min_interval_after.dose_code)
      ? dose.min_interval_after.dose_code
      : null;

  const earliestValidDate = earliestValid(child.date_of_birth, dose, records);

  if (administered) {
    return {
      dose,
      earliest_valid_date: earliestValidDate,
      recommended_date: recommendedDate,
      status: "administered",
      blocked_by: blockedBy,
      warnings: [],
      provenance: { schedule_version: scheduleVersion, rule: "administered_record" },
      date_administered: administered.date_administered,
    };
  }

  if (applicability.status === "not_applicable") {
    return {
      dose,
      earliest_valid_date: null,
      recommended_date: recommendedDate,
      status: "not_applicable",
      blocked_by: null,
      warnings: [],
      provenance: { schedule_version: scheduleVersion, rule: "not_applicable" },
    };
  }

  if (applicability.status === "conditional") {
    return {
      dose,
      earliest_valid_date: earliestValidDate,
      recommended_date: recommendedDate,
      status: "conditional",
      blocked_by: blockedBy,
      warnings: [],
      provenance: { schedule_version: scheduleVersion, rule: "conditional" },
    };
  }

  const maxAgeDate = dose.max_age ? addAge(child.date_of_birth, dose.max_age) : null;
  if (maxAgeDate && today > maxAgeDate) {
    return {
      dose,
      earliest_valid_date: earliestValidDate,
      recommended_date: recommendedDate,
      status: "window_closed",
      blocked_by: blockedBy,
      warnings: [],
      provenance: { schedule_version: scheduleVersion, rule: "window_closed" },
    };
  }

  const status = statusFromDates(recommendedDate, today, overdueAfter);
  const warnings: string[] = [];
  if (blockedBy) {
    warnings.push(`Previous dose ${blockedBy} is not recorded`);
  }
  if (earliestValidDate && today < earliestValidDate) {
    warnings.push(`Minimum age or interval not reached until ${earliestValidDate}`);
  }

  return {
    dose,
    earliest_valid_date: earliestValidDate,
    recommended_date: recommendedDate,
    status,
    blocked_by: blockedBy,
    warnings,
    provenance: { schedule_version: scheduleVersion, rule: dateRule },
  };
}

function intervalDate(
  dose: VaccineDoseDefinition,
  records: AdministeredRecord[]
): { date: string } | null {
  if (!dose.min_interval_after) return null;
  const prior = recordFor(records, dose.min_interval_after.dose_code);
  if (!prior) return null;
  return {
    date: addAge(prior.date_administered, {
      unit: dose.min_interval_after.unit,
      value: dose.min_interval_after.value,
    }),
  };
}

function earliestValid(
  dateOfBirth: string,
  dose: VaccineDoseDefinition,
  records: AdministeredRecord[]
): string {
  let earliest = addAge(dateOfBirth, dose.min_age);
  if (dose.min_interval_after) {
    const prior = recordFor(records, dose.min_interval_after.dose_code);
    if (prior) {
      earliest = maxDate(
        earliest,
        addAge(prior.date_administered, {
          unit: dose.min_interval_after.unit,
          value: dose.min_interval_after.value,
        })
      );
    }
  }
  return earliest;
}

function statusFromDates(recommendedDate: string, today: string, overdueAfter: number): DoseStatus {
  if (today < recommendedDate) return "upcoming";
  const lastDueDay = addDays(recommendedDate, overdueAfter);
  if (today <= lastDueDay) return "due";
  return "overdue";
}
