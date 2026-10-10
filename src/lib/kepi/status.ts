/**
 * Derived immunization status helpers.
 *
 * Statuses and scheduled dates are NEVER persisted. They are computed at read time.
 * validateAdministeredDate returns warnings only — it never blocks or alters records,
 * and it does not claim whether a dose is clinically valid.
 */

import { addAge, addDays } from "../utils/date";
import { DUE_SOON_DAYS } from "./config";
import {
  getKepiSchedule,
  type DoseStatus,
  type ScheduleResult,
} from "./schedule";
import type { AdministeredRecord, VaccineChild } from "./types";

export type { DoseStatus, ScheduleResult };

export type EntryWarningCode =
  | "future_date"
  | "before_date_of_birth"
  | "before_minimum_age"
  | "before_minimum_interval"
  | "duplicate_dose";

export interface EntryWarning {
  code: EntryWarningCode;
  message: string;
}

/**
 * Returns warnings for an administered-date entry. Never blocks.
 * Pass `today` (YYYY-MM-DD) so the future-date check is timezone-safe.
 */
export function validateAdministeredDate(
  child: VaccineChild,
  doseCode: string,
  date: string,
  records: AdministeredRecord[],
  today: string
): EntryWarning[] {
  const warnings: EntryWarning[] = [];
  const dose = getKepiSchedule().doses.find((d) => d.code === doseCode);
  if (!dose) return warnings;

  if (date > today) {
    warnings.push({ code: "future_date", message: "Date is in the future" });
  }

  if (date < child.date_of_birth) {
    warnings.push({ code: "before_date_of_birth", message: "Date is before date of birth" });
  }

  const minAgeDate = addAge(child.date_of_birth, dose.min_age);
  if (date < minAgeDate) {
    warnings.push({
      code: "before_minimum_age",
      message: `Date is before the minimum age (${minAgeDate}). This may not be counted; ask a health worker.`,
    });
  }

  if (dose.min_interval_after) {
    const prior = records.find((r) => r.vaccine_code === dose.min_interval_after!.dose_code);
    if (prior) {
      const intervalDate = addAge(prior.date_administered, {
        unit: dose.min_interval_after.unit,
        value: dose.min_interval_after.value,
      });
      if (date < intervalDate) {
        warnings.push({
          code: "before_minimum_interval",
          message:
            "Date is before the minimum interval since the previous dose. This may not be counted; ask a health worker.",
        });
      }
    }
  }

  if (records.some((r) => r.vaccine_code === doseCode)) {
    warnings.push({
      code: "duplicate_dose",
      message: "A record already exists for this dose",
    });
  }

  return warnings;
}

export interface DashboardGroups {
  overdue: ScheduleResult[];
  due_now: ScheduleResult[];
  due_soon: ScheduleResult[];
  later: ScheduleResult[];
  done: ScheduleResult[];
  not_applicable_or_conditional: ScheduleResult[];
}

export function getDashboard(
  schedule: ScheduleResult[],
  today: string,
  dueSoonDays: number = DUE_SOON_DAYS
): DashboardGroups {
  const groups: DashboardGroups = {
    overdue: [],
    due_now: [],
    due_soon: [],
    later: [],
    done: [],
    not_applicable_or_conditional: [],
  };

  const soonLimit = addDays(today, dueSoonDays);

  for (const row of schedule) {
    if (row.status === "administered") {
      groups.done.push(row);
      continue;
    }
    if (
      row.status === "not_applicable" ||
      row.status === "conditional" ||
      row.status === "window_closed"
    ) {
      groups.not_applicable_or_conditional.push(row);
      continue;
    }
    if (row.status === "overdue") {
      groups.overdue.push(row);
      continue;
    }
    if (row.status === "due") {
      groups.due_now.push(row);
      continue;
    }
    if (row.status === "upcoming") {
      if (row.recommended_date <= soonLimit) {
        groups.due_soon.push(row);
      } else {
        groups.later.push(row);
      }
    }
  }

  return groups;
}
