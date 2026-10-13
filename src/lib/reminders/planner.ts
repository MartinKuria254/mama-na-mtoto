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
  ANDROID_MAX_PENDING_NOTIFICATIONS,
  ANDROID_REMINDER_WINDOW_DAYS,
  IOS_MAX_PENDING_NOTIFICATIONS,
  IOS_REMINDER_WINDOW_DAYS,
  MAX_NUDGES,
  NUDGE_INTERVAL_DAYS,
  OVERDUE_AFTER_DAYS,
  REMINDER_HOUR_LOCAL,
  REMINDER_LEAD_DAYS,
  REMINDER_MINUTE_LOCAL,
} from "../kepi/config";
import type { ScheduleResult } from "../kepi/schedule";
import type { VaccineChild } from "../kepi/types";

export interface ReminderSettings {
  show_child_name_in_notifications: boolean;
  language?: "en" | "sw";
}

export interface NotifyTime {
  hour: number;
  minute: number;
}

export interface LocalClockTime {
  hour: number;
  minute: number;
}

export interface PlannerInput {
  children: VaccineChild[];
  schedules: Map<string, ScheduleResult[]>; // childId -> schedule
  settings: ReminderSettings;
  now: string; // ISO date YYYY-MM-DD
  platform?: "android" | "ios" | "web";
  notifyTime?: NotifyTime;
  currentTime?: LocalClockTime;
  devNextReminderAt?: { date: string; time: NotifyTime };
  windowDaysOverride?: number;
}

export interface PlannedReminder {
  id: number;
  childId: string;
  targetDate: string; // ISO date YYYY-MM-DD
  time: string; // HH:MM local time
  kind: "lead" | "on_date" | "nudge" | "keep_alive";
  vaccineCodes: string[]; // Grouped doses for this date
  doseNames: string[]; // Display names for grouping
  title: string;
  body: string;
  dropped?: boolean;
}

export interface PlannerOutput {
  reminders: PlannedReminder[];
  droppedCount: number;
  truncated: boolean;
  runwayEndAt: string;
}

export const KEEP_ALIVE_NOTIFICATION_ID = generateNotificationId(
  "mama-na-mtoto",
  "runway",
  "keep_alive",
  "generic"
);
export const KEEP_ALIVE_BODY =
  "Mama na Mtoto: open the app to keep your vaccine reminders up to date.";

/**
 * Plans notifications for all children based on their vaccine schedules.
 *
 * @param input - Planner input with children, schedules, settings, and current date
 * @returns Deterministic list of planned reminders with drop count
 */
export function planReminders(input: PlannerInput): PlannerOutput {
  const { children, schedules, settings, now } = input;
  const platform = input.platform ?? "ios";
  const windowDays =
    input.windowDaysOverride ??
    (platform === "android" ? ANDROID_REMINDER_WINDOW_DAYS : IOS_REMINDER_WINDOW_DAYS);
  const maxPending =
    platform === "android"
      ? ANDROID_MAX_PENDING_NOTIFICATIONS
      : IOS_MAX_PENDING_NOTIFICATIONS;
  const notifyTime = input.notifyTime ?? {
    hour: REMINDER_HOUR_LOCAL,
    minute: REMINDER_MINUTE_LOCAL,
  };
  const currentTime = input.currentTime;

  const allReminders: PlannedReminder[] = [];
  let hasDosesBeyondWindow = false;

  for (const child of children) {
    const schedule = schedules.get(child.id);
    if (!schedule) continue;

    if (
      schedule.some(
        (dose) => isActionableDose(dose) && diffDays(now, dose.recommended_date) > windowDays
      )
    ) {
      hasDosesBeyondWindow = true;
    }

    const childReminders = planChildReminders(
      child,
      schedule,
      now,
      settings,
      notifyTime,
      currentTime,
      windowDays
    );
    allReminders.push(...childReminders);
  }

  if (input.devNextReminderAt) {
    const nextReminder = allReminders.find((item) => item.kind !== "keep_alive");
    if (nextReminder) {
      nextReminder.targetDate = input.devNextReminderAt.date;
      nextReminder.time = formatTime(
        input.devNextReminderAt.time.hour,
        input.devNextReminderAt.time.minute
      );
      nextReminder.id = generateNotificationId(
        nextReminder.childId,
        nextReminder.targetDate,
        nextReminder.kind,
        nextReminder.vaccineCodes.join(",")
      );
    }
  }

  // Sort by target date (nearest first)
  allReminders.sort((a, b) => {
    if (a.targetDate !== b.targetDate) {
      return a.targetDate.localeCompare(b.targetDate);
    }
    return a.id - b.id;
  });

  const capTruncated = allReminders.length > maxPending;
  const truncated = hasDosesBeyondWindow || capTruncated;
  const regularCapacity = truncated ? Math.max(0, maxPending - 1) : maxPending;
  const droppedCount = Math.max(0, allReminders.length - regularCapacity);
  const cappedReminders = allReminders.slice(0, regularCapacity);

  if (truncated) {
    cappedReminders.push({
      id: KEEP_ALIVE_NOTIFICATION_ID,
      childId: "",
      targetDate: addDays(now, windowDays),
      time: formatTime(notifyTime.hour, notifyTime.minute),
      kind: "keep_alive",
      vaccineCodes: [],
      doseNames: [],
      title: "Mama na Mtoto",
      body:
        settings.language === "sw"
          ? "Mama na Mtoto: Fungua programu ili vikumbusho vya chanjo viendelee kusasishwa."
          : KEEP_ALIVE_BODY,
    });
  }

  cappedReminders.sort((a, b) => {
    if (a.targetDate !== b.targetDate) return a.targetDate.localeCompare(b.targetDate);
    return a.id - b.id;
  });

  return {
    reminders: cappedReminders,
    droppedCount,
    truncated,
    runwayEndAt: addDays(now, windowDays),
  };
}

/**
 * Plans reminders for a single child.
 */
function planChildReminders(
  child: VaccineChild,
  schedule: ScheduleResult[],
  now: string,
  settings: ReminderSettings,
  notifyTime: NotifyTime,
  currentTime: LocalClockTime | undefined,
  windowDays: number
): PlannedReminder[] {
  const reminders: PlannedReminder[] = [];

  for (const dose of schedule) {
    const doseReminders = planDoseReminders(child, dose, now, notifyTime, currentTime, windowDays);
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
  now: string,
  notifyTime: NotifyTime,
  currentTime: LocalClockTime | undefined,
  windowDays: number
): PlannedReminder[] {
  const reminders: PlannedReminder[] = [];

  // Skip non-actionable doses
  if (!isActionableDose(dose)) {
    return reminders;
  }

  if (dose.status === "overdue") {
    const overdueStartDate = addDays(dose.recommended_date, OVERDUE_AFTER_DAYS + 1);
    for (let index = 0; index < MAX_NUDGES; index += 1) {
      const nudgeDate = addDays(overdueStartDate, index * NUDGE_INTERVAL_DAYS);
      const daysUntilNudge = diffDays(now, nudgeDate);
      if (
        daysUntilNudge >= 0 &&
        daysUntilNudge <= windowDays &&
        isReminderTimeInFuture(nudgeDate, now, notifyTime, currentTime)
      ) {
        reminders.push({
          id: generateNotificationId(child.id, nudgeDate, "nudge", dose.dose.code, index + 1),
          childId: child.id,
          targetDate: nudgeDate,
          time: formatTime(notifyTime.hour, notifyTime.minute),
          kind: "nudge",
          vaccineCodes: [dose.dose.code],
          doseNames: [dose.dose.name],
          title: "",
          body: "",
        });
      }
    }
    return reminders;
  }

  const daysUntil = diffDays(now, dose.recommended_date);
  if (daysUntil < 0 || daysUntil > windowDays) return reminders;

  // Lead reminder (3 days before recommended_date)
  const leadDate = addDays(dose.recommended_date, -REMINDER_LEAD_DAYS);
  if (leadDate >= now && isReminderTimeInFuture(leadDate, now, notifyTime, currentTime)) {
    reminders.push({
      id: generateNotificationId(child.id, leadDate, "lead", dose.dose.code),
      childId: child.id,
      targetDate: leadDate,
      time: formatTime(notifyTime.hour, notifyTime.minute),
      kind: "lead",
      vaccineCodes: [dose.dose.code],
      doseNames: [dose.dose.name],
      title: "",
      body: "",
    });
  }

  // On-date reminder
  if (
    dose.recommended_date >= now &&
    isReminderTimeInFuture(dose.recommended_date, now, notifyTime, currentTime)
  ) {
    reminders.push({
      id: generateNotificationId(child.id, dose.recommended_date, "on_date", dose.dose.code),
      childId: child.id,
      targetDate: dose.recommended_date,
      time: formatTime(notifyTime.hour, notifyTime.minute),
      kind: "on_date",
      vaccineCodes: [dose.dose.code],
      doseNames: [dose.dose.name],
      title: "",
      body: "",
    });
  }

  return reminders;
}

/**
 * Builds reminder title based on kind, number of vaccines, and optional child name.
 */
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
    item.title = childName ? `${childName}: Mama na Mtoto` : "Mama na Mtoto";
    item.body = reminderBody(item.kind, settings.language ?? "en");
  }

  return grouped;
}

function reminderBody(kind: PlannedReminder["kind"], language: "en" | "sw"): string {
  if (language === "sw") {
    if (kind === "lead") return "Chanjo inakaribia kutolewa.";
    if (kind === "nudge") return "Chanjo inasubiri kutolewa.";
    return "Chanjo inapaswa kutolewa leo.";
  }
  if (kind === "lead") return "A vaccine is coming up.";
  if (kind === "nudge") return "A vaccine is overdue.";
  return "A vaccine is due today.";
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

function isReminderTimeInFuture(
  targetDate: string,
  today: string,
  notifyTime: NotifyTime,
  currentTime?: LocalClockTime
): boolean {
  if (targetDate > today || !currentTime) return true;
  return (
    notifyTime.hour > currentTime.hour ||
    (notifyTime.hour === currentTime.hour && notifyTime.minute > currentTime.minute)
  );
}
