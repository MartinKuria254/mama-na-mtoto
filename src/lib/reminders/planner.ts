/**
 * Reminder Planner (Pure Function).
 *
 * Computes a deterministic list of planned notifications for vaccine reminders.
 * No React, no Capacitor, no I/O — pure TypeScript only.
 *
 * Planner rules:
 * - Actionable doses: status = upcoming | due | overdue (not conditional, not administered, not window_closed)
 * - Rolling window: ROLLING_WINDOW_DAYS (default 45)
 * - For each actionable dose:
 *   - Lead reminder: REMINDER_LEAD_DAYS before recommended_date
 *   - On-date reminder: on recommended_date
 *   - Overdue nudges: every NUDGE_INTERVAL_DAYS up to MAX_NUDGES
 * - All reminders at 08:00 local time, never in the past
 * - Group doses of the same child due the same day into ONE notification
 * - Cap total at MAX_PENDING (default 60), nearest first
 * - Deterministic 32-bit integer notification IDs
 * - Text from i18n keys / generic strings by default, child name opt-in
 */

import { addDays, diffDays } from "../utils/date";
import {
  MAX_NUDGES,
  MAX_PENDING,
  NUDGE_INTERVAL_DAYS,
  REMINDER_HOUR_LOCAL,
  REMINDER_LEAD_DAYS,
  REMINDER_MINUTE_LOCAL,
  ROLLING_WINDOW_DAYS,
} from "../kepi/config";
import type { ScheduleResult } from "../kepi/schedule";
import type { VaccineChild } from "../kepi/types";

export interface ReminderSettings {
  show_child_name_in_notifications: boolean;
}

export interface PlannerInput {
  children: VaccineChild[];
  schedules: Map<string, ScheduleResult[]>; // childId -> schedule
  settings: ReminderSettings;
  now: string; // ISO date YYYY-MM-DD
}

export interface PlannedReminder {
  id: number;
  childId: string;
  targetDate: string; // ISO date YYYY-MM-DD
  time: string; // HH:MM local time
  kind: "lead" | "on_date" | "nudge";
  vaccineCodes: string[]; // Grouped doses for this date
  doseNames: string[]; // Display names for grouping
  title: string;
  body: string;
  dropped?: boolean;
}

export interface PlannerOutput {
  reminders: PlannedReminder[];
  droppedCount: number;
}

/**
 * Plans notifications for all children based on their vaccine schedules.
 *
 * @param input - Planner input with children, schedules, settings, and current date
 * @returns Deterministic list of planned reminders with drop count
 */
export function planReminders(input: PlannerInput): PlannerOutput {
  const { children, schedules, settings, now } = input;

  const allReminders: PlannedReminder[] = [];

  for (const child of children) {
    const schedule = schedules.get(child.id);
    if (!schedule) continue;

    const childReminders = planChildReminders(child, schedule, now, settings);
    allReminders.push(...childReminders);
  }

  // Sort by target date (nearest first)
  allReminders.sort((a, b) => {
    if (a.targetDate !== b.targetDate) {
      return a.targetDate.localeCompare(b.targetDate);
    }
    return a.id - b.id;
  });

  // Cap at MAX_PENDING
  const droppedCount = Math.max(0, allReminders.length - MAX_PENDING);
  const cappedReminders = allReminders.slice(0, MAX_PENDING);

  // Mark dropped reminders
  for (let i = MAX_PENDING; i < allReminders.length; i++) {
    allReminders[i].dropped = true;
  }

  return {
    reminders: cappedReminders,
    droppedCount,
  };
}

/**
 * Plans reminders for a single child.
 */
function planChildReminders(
  child: VaccineChild,
  schedule: ScheduleResult[],
  now: string,
  settings: ReminderSettings
): PlannedReminder[] {
  const reminders: PlannedReminder[] = [];

  for (const dose of schedule) {
    const doseReminders = planDoseReminders(child, dose, now);
    reminders.push(...doseReminders);
  }

  // Group reminders by target date and attach localized/child-aware text
  const grouped = groupRemindersByDate(reminders, child, settings);

  // Merge groups into single notifications
  return Object.values(grouped);
}

/**
 * Plans reminders for a single dose.
 */
function planDoseReminders(
  child: VaccineChild,
  dose: ScheduleResult,
  now: string
): PlannedReminder[] {
  const reminders: PlannedReminder[] = [];

  // Skip non-actionable doses
  if (!isActionableDose(dose)) {
    return reminders;
  }

  const daysUntil = diffDays(now, dose.recommended_date);

  // Skip if outside rolling window
  if (daysUntil < 0 || daysUntil > ROLLING_WINDOW_DAYS) {
    return reminders;
  }

  // Lead reminder (3 days before recommended_date)
  const leadDate = addDays(dose.recommended_date, -REMINDER_LEAD_DAYS);
  if (leadDate >= now) {
    reminders.push({
      id: generateNotificationId(child.id, leadDate, "lead", dose.dose.code),
      childId: child.id,
      targetDate: leadDate,
      time: formatTime(REMINDER_HOUR_LOCAL, REMINDER_MINUTE_LOCAL),
      kind: "lead",
      vaccineCodes: [dose.dose.code],
      doseNames: [dose.dose.name],
      title: "",
      body: "",
    });
  }

  // On-date reminder
  if (dose.recommended_date >= now) {
    reminders.push({
      id: generateNotificationId(child.id, dose.recommended_date, "on_date", dose.dose.code),
      childId: child.id,
      targetDate: dose.recommended_date,
      time: formatTime(REMINDER_HOUR_LOCAL, REMINDER_MINUTE_LOCAL),
      kind: "on_date",
      vaccineCodes: [dose.dose.code],
      doseNames: [dose.dose.name],
      title: "",
      body: "",
    });
  }

  // Overdue nudges
  if (dose.status === "overdue") {
    const daysOverdue = diffDays(dose.recommended_date, now);
    const nudgeCount = Math.min(MAX_NUDGES, Math.floor(daysOverdue / NUDGE_INTERVAL_DAYS));

    for (let i = 1; i <= nudgeCount; i++) {
      const nudgeDate = addDays(dose.recommended_date, i * NUDGE_INTERVAL_DAYS);
      if (nudgeDate >= now) {
        reminders.push({
          id: generateNotificationId(child.id, nudgeDate, "nudge", dose.dose.code, i),
          childId: child.id,
          targetDate: nudgeDate,
          time: formatTime(REMINDER_HOUR_LOCAL, REMINDER_MINUTE_LOCAL),
          kind: "nudge",
          vaccineCodes: [dose.dose.code],
          doseNames: [dose.dose.name],
          title: "",
          body: "",
        });
      }
    }
  }

  return reminders;
}

/**
 * Builds reminder title based on kind, number of vaccines, and optional child name.
 */
function buildReminderTitle(
  kind: "lead" | "on_date" | "nudge",
  vaccineCount: number,
  childName?: string
): string {
  if (childName) {
    if (vaccineCount > 1) {
      if (kind === "lead") return `Mama na Mtoto: ${childName} - vaccines coming up`;
      if (kind === "nudge") return `Mama na Mtoto: ${childName} - vaccines overdue`;
      return `Mama na Mtoto: ${childName} - vaccines due`;
    }
    if (kind === "lead") return `Mama na Mtoto: ${childName} - a vaccine is coming up`;
    if (kind === "nudge") return `Mama na Mtoto: ${childName} - a vaccine is overdue`;
    return `Mama na Mtoto: ${childName} - a vaccine is due`;
  }

  if (vaccineCount > 1) {
    if (kind === "lead") return "Mama na Mtoto: vaccines are coming up";
    if (kind === "nudge") return "Mama na Mtoto: vaccines are overdue";
    return "Mama na Mtoto: vaccines are due";
  }

  if (kind === "lead") return "Mama na Mtoto: a vaccine is coming up";
  if (kind === "nudge") return "Mama na Mtoto: a vaccine is overdue";
  return "Mama na Mtoto: a vaccine is due";
}

/**
 * Builds reminder body based on kind, dose names, and target date.
 */
function buildReminderBody(
  kind: "lead" | "on_date" | "nudge",
  doseNames: string[],
  targetDate: string
): string {
  if (doseNames.length === 1) {
    const doseName = doseNames[0];
    if (kind === "lead") return `${doseName} is coming up on ${targetDate}`;
    if (kind === "nudge") return `${doseName} was due on ${targetDate}. Don't forget!`;
    return `${doseName} is due today`;
  }

  const names = doseNames.join(", ");
  if (kind === "lead") return `Vaccines coming up on ${targetDate}: ${names}`;
  if (kind === "nudge") return `Vaccines were due on ${targetDate}: ${names}`;
  return `Vaccines due today: ${names}`;
}

/**
 * Groups reminders by child ID and target date.
 */
function groupRemindersByDate(
  reminders: PlannedReminder[],
  child: VaccineChild,
  settings: ReminderSettings
): Record<string, PlannedReminder> {
  const grouped: Record<string, PlannedReminder> = {};

  for (const reminder of reminders) {
    const key = `${reminder.childId}|${reminder.targetDate}`;

    if (grouped[key]) {
      // Merge into existing group
      const existing = grouped[key];
      existing.vaccineCodes.push(...reminder.vaccineCodes);
      existing.doseNames.push(...reminder.doseNames);
      // Remove duplicates
      existing.vaccineCodes = [...new Set(existing.vaccineCodes)];
      existing.doseNames = [...new Set(existing.doseNames)];
    } else {
      grouped[key] = { ...reminder };
    }
  }

  // Populate formatted title and body for each group
  const childName = settings.show_child_name_in_notifications ? child.first_name : undefined;
  for (const key of Object.keys(grouped)) {
    const item = grouped[key];
    item.title = buildReminderTitle(item.kind, item.vaccineCodes.length, childName);
    item.body = buildReminderBody(item.kind, item.doseNames, item.targetDate);
  }

  return grouped;
}

/**
 * Determines if a dose is actionable (should receive reminders).
 */
function isActionableDose(dose: ScheduleResult): boolean {
  return (
    dose.status !== "administered" &&
    dose.status !== "not_applicable" &&
    dose.status !== "conditional" &&
    dose.status !== "window_closed"
  );
}

/**
 * Generates a deterministic 32-bit integer notification ID.
 *
 * Scheme: hash(childId + targetDate + kind + vaccineCode + nudgeIndex) mod 2^31
 * Uses a simple FNV-1a-style hash for determinism.
 */
function generateNotificationId(
  childId: string,
  targetDate: string,
  kind: string,
  vaccineCode: string,
  nudgeIndex: number = 0
): number {
  const input = `${childId}|${targetDate}|${kind}|${vaccineCode}|${nudgeIndex}`;

  let hash = 2166136261; // FNV offset basis
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619); // FNV prime
  }

  // Ensure positive 32-bit integer
  return Math.abs(hash) >>> 0;
}

/**
 * Formats time as HH:MM string.
 */
function formatTime(hour: number, minute: number): string {
  const h = String(hour).padStart(2, "0");
  const m = String(minute).padStart(2, "0");
  return `${h}:${m}`;
}
