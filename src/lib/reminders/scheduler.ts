/**
 * Local Notification and Reminder Scheduler.
 *
 * Schedules inexact on-device notifications for upcoming child welfare clinic visits
 * and immunization milestones within a rolling 30-60 day window.
 *
 * ANDROID CONSTRAINT:
 * Uses inexact local notifications (Capacitor Local Notifications plugin).
 * Avoids Android `SCHEDULE_EXACT_ALARM` and `USE_EXACT_ALARM` permissions to prevent
 * excessive battery consumption and Google Play policy restrictions.
 */

import { LocalNotifications } from "@capacitor/local-notifications";
import type { ScheduleResult } from "../kepi/engine";
import { REMINDER_LEAD_DAYS } from "../kepi/config";
import { addDays as addDaysUtil, diffDays as diffDaysUtil } from "../utils/date";

export interface ScheduledReminder {
  id: number;
  childId: string;
  title: string;
  body: string;
  targetDate: string; // ISO date YYYY-MM-DD
  reminderType: "clinic_visit" | "immunization" | "growth_monitoring";
}

export interface ReminderWindowConfig {
  minDaysAhead: number; // e.g. 0 (today)
  maxDaysAhead: number; // e.g. 60 (rolling 60-day horizon)
}

export const DEFAULT_REMINDER_WINDOW: ReminderWindowConfig = {
  minDaysAhead: 1,
  maxDaysAhead: 60,
};

/**
 * Synchronizes upcoming clinic and immunization reminders within the rolling 30-60 day window.
 *
 * @param scheduleResults - Schedule results from the vaccine engine
 * @param childId - Child ID for the reminders
 * @param today - Current date (ISO date YYYY-MM-DD)
 * @param window - Active scheduling window configuration
 */
export async function syncRollingReminders(
  scheduleResults: ScheduleResult[],
  childId: string,
  today: string,
  window: ReminderWindowConfig = DEFAULT_REMINDER_WINDOW
): Promise<void> {
  // Request notification permission on Android 13+
  const permissions = await LocalNotifications.checkPermissions();
  if (permissions.display !== "granted") {
    const result = await LocalNotifications.requestPermissions();
    if (result.display !== "granted") {
      console.warn("Notification permission not granted");
      return;
    }
  }

  // Cancel existing notifications for this child
  await cancelChildReminders(childId);

  // Filter doses within the reminder window
  const dosesToRemind = scheduleResults.filter((result) => {
    // Only remind for applicable doses (not conditional or not_applicable)
    if (result.applicability.status !== "applicable") {
      return false;
    }

    // Don't remind for given doses
    if (result.status === "given") {
      return false;
    }

    // Calculate days until recommended date
    const daysUntil = diffDaysUtil(today, result.recommended_date);

    // Check if within window
    return daysUntil >= window.minDaysAhead && daysUntil <= window.maxDaysAhead;
  });

  // Schedule notifications for each dose
  for (const dose of dosesToRemind) {
    await scheduleReminder(dose, childId);
  }
}

/**
 * Schedules a single reminder notification for a vaccine dose.
 */
async function scheduleReminder(
  result: ScheduleResult,
  childId: string
): Promise<void> {
  const notificationId = generateNotificationId(childId, result.dose.code, result.dose.dose_number);

  // Schedule reminder lead time before recommended date
  const reminderDate = addDaysUtil(result.recommended_date, -REMINDER_LEAD_DAYS);

  await LocalNotifications.schedule({
    notifications: [
      {
        id: notificationId,
        title: `Vaccine Reminder: ${result.dose.name}`,
        body: `${result.dose.name} is due on ${result.recommended_date}`,
        schedule: { at: new Date(reminderDate + "T09:00:00") },
        sound: "default",
        smallIcon: "ic_stat_notification",
      },
    ],
  });
}

/**
 * Cancels all scheduled notifications for a specific child.
 */
async function cancelChildReminders(childId: string): Promise<void> {
  const pending = await LocalNotifications.getPending();
  const childNotifications = pending.notifications.filter((n) =>
    n.extra?.childId === childId
  );

  for (const notification of childNotifications) {
    await LocalNotifications.cancel({ notifications: [notification] });
  }
}

/**
 * Cancels scheduled local notifications for a specific reminder ID.
 */
export async function cancelReminder(notificationId: number): Promise<void> {
  await LocalNotifications.cancel({ notifications: [{ id: notificationId }] });
}

/**
 * Generates a unique notification ID for a reminder.
 */
function generateNotificationId(childId: string, vaccineCode: string, doseNumber: number): number {
  // Simple hash-based ID generation
  const hash = (childId + vaccineCode + doseNumber).split("").reduce((acc, char) => {
    return acc + char.charCodeAt(0);
  }, 0);
  return Math.abs(hash) % 2147483647; // Keep within signed 32-bit integer range
}


