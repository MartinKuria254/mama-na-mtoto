/**
 * Dynamic Immunization Status Computation.
 *
 * ARCHITECTURAL RULE:
 * Immunization statuses (DUE, UPCOMING, GIVEN, OVERDUE) and scheduled milestone dates
 * are NEVER persisted in SQLite. They are computed dynamically at read time from the child's
 * date of birth, current date, and the immutable administered records stored in `immunizations`.
 */

import type { Child } from "../db/schema";
import type { Immunization } from "../db/schema";
import { buildSchedule, type ScheduleResult } from "./engine";

// Re-export types from engine for backward compatibility
export type DoseStatus = import("./engine").DoseStatus;
export type ScheduleResult = import("./engine").ScheduleResult;

/**
 * Dynamically computes the immunization schedule for a child.
 *
 * This is the main entry point for the vaccine engine. It computes the complete
 * schedule including dose statuses, recommended dates, and blocking conditions.
 *
 * @param child - Child record
 * @param administeredRecords - List of administered immunizations from the database
 * @param today - Current evaluation date (ISO date string YYYY-MM-DD)
 * @returns Array of ScheduleResult for all doses in the KEPI schedule
 */
export function computeImmunizationStatuses(
  child: Child,
  administeredRecords: Immunization[],
  today: string = new Date().toISOString().split("T")[0]
): ScheduleResult[] {
  return buildSchedule(child, administeredRecords, { today });
}
