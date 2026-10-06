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

/** Native scheduling will use `@capacitor/local-notifications` when this stub is implemented. */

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
 * @param reminders - List of candidate reminders to schedule.
 * @param window - Active scheduling window configuration.
 * @throws Error("not implemented")
 */
export async function syncRollingReminders(
  _reminders: ScheduledReminder[],
  _window: ReminderWindowConfig = DEFAULT_REMINDER_WINDOW
): Promise<void> {
  // TODO: Request notification permission if needed (Android 13+ POST_NOTIFICATIONS)
  // and schedule inexact notification alarms through LocalNotifications.
  throw new Error("not implemented: syncRollingReminders");
}

/**
 * Cancels scheduled local notifications for a specific child or reminder ID.
 *
 * @param notificationId - Integer notification identifier.
 * @throws Error("not implemented")
 */
export async function cancelReminder(_notificationId: number): Promise<void> {
  // TODO: Cancel notification via LocalNotifications.cancel
  throw new Error("not implemented: cancelReminder");
}
