/**
 * Local Notification Scheduler (Capacitor-aware).
 *
 * This is the ONLY file in the vaccine engine that has Capacitor dependencies.
 * All reminder planning logic lives in planner.ts (pure function).
 *
 * This adapter:
 * - Requests notification permissions
 * - Creates Android notification channel with private visibility
 * - Cancels previously scheduled notifications
 * - Schedules planned reminders using inexact timing (allowWhileIdle: true)
 * - Returns a report of scheduled/dropped count and permission state
 *
 * Safe to call repeatedly (idempotent). No-op on web with clear result.
 *
 * Call syncReminders() on:
 * - App launch
 * - After any immunization record change
 * - After any child record change
 * - After settings change
 */

import { Capacitor } from "@capacitor/core";
import { LocalNotifications } from "@capacitor/local-notifications";
import type { PlannedReminder, PlannerOutput } from "./planner";
import { planReminders } from "./planner";
import { buildSchedule } from "../kepi/schedule";
import type { RemindersRepository } from "../db/repositories/reminders";
import type { Database } from "../db/repositories";
import type { Reminder } from "../db/schema";
import { getDatabaseProvider } from "../db/provider";
import {
  NOTIFICATION_CHANNEL_ID,
  NOTIFICATION_CHANNEL_NAME,
  NOTIFICATION_CHANNEL_VISIBILITY_PRIVATE,
} from "../kepi/config";

export interface SyncReport {
  scheduledCount: number;
  droppedCount: number;
  permissionState: "granted" | "denied" | "prompt" | "web";
}

/**
 * Synchronizes planned reminders to both the local database repository and device notifications.
 *
 * @param planned - Output from planReminders()
 * @param remindersRepo - Optional RemindersRepository. If omitted, attempts to obtain from global database provider.
 * @returns Report of what was scheduled and permission state
 */
export async function syncReminders(
  planned: PlannerOutput,
  remindersRepo?: RemindersRepository
): Promise<SyncReport> {
  // Determine repository to persist reminders into
  let repo = remindersRepo;
  if (!repo) {
    try {
      const provider = getDatabaseProvider();
      if (provider.getState().status === "ready") {
        repo = provider.getDatabase().reminders;
      }
    } catch {
      // Ignored if provider not ready or in isolated tests
    }
  }

  // Persist planned reminders if repository is available
  if (repo) {
    const entries: Omit<Reminder, "created_at">[] = planned.reminders
      .filter((r) => !r.dropped)
      .map((r) => ({
        id: `reminder-${r.childId}-${r.id}`,
        child_id: r.childId,
        reminder_type: "immunization",
        target_date: r.targetDate,
        title: r.title || buildNotificationTitle(r),
        description: r.body || buildNotificationBody(r),
        is_acknowledged: false,
        notification_id: r.id,
      }));
    await repo.replaceAll(entries);
  }

  // Web: no-op with clear result
  if (!Capacitor.isNativePlatform()) {
    return {
      scheduledCount: 0,
      droppedCount: planned.droppedCount,
      permissionState: "web",
    };
  }

  // Check and request permission
  const permissionState = await ensurePermission();
  if (permissionState === "denied") {
    return {
      scheduledCount: 0,
      droppedCount: planned.reminders.length + planned.droppedCount,
      permissionState: "denied",
    };
  }

  // Create notification channel (Android)
  await createNotificationChannel();

  // Cancel all previously scheduled notifications from this app
  await cancelAll();

  // Schedule planned reminders
  let scheduledCount = 0;
  for (const reminder of planned.reminders) {
    if (reminder.dropped) continue;

    const success = await scheduleNotification(reminder);
    if (success) {
      scheduledCount++;
    }
  }

  return {
    scheduledCount,
    droppedCount: planned.droppedCount,
    permissionState,
  };
}

/**
 * Synchronizes reminders for all children stored in the database.
 * Computes schedules via KEPI engine, plans reminders, and persists to both repository and device.
 *
 * @param database - Optional database instance. Defaults to global database provider instance.
 */
export async function syncAllReminders(database?: Database): Promise<SyncReport> {
  const db = database || getDatabaseProvider().getDatabase();
  const children = await db.children.findAll();
  const today = new Date().toISOString().split("T")[0];

  const vaccineChildren = children.map((c) => ({
    id: c.id,
    date_of_birth: c.date_of_birth,
    sex: c.sex,
    malaria_vaccine_area: c.malaria_vaccine_area,
    yellow_fever_area: c.yellow_fever_area,
  }));

  const schedules = new Map<string, ReturnType<typeof buildSchedule>>();
  for (const child of children) {
    const immunizations = await db.immunizations.findByChildId(child.id);
    const administered = immunizations.map((i) => ({
      vaccine_code: i.vaccine_code,
      date_administered: i.date_administered,
    }));
    const childSchedule = buildSchedule(
      {
        id: child.id,
        date_of_birth: child.date_of_birth,
        sex: child.sex,
        malaria_vaccine_area: child.malaria_vaccine_area,
        yellow_fever_area: child.yellow_fever_area,
      },
      administered,
      today
    );
    schedules.set(child.id, childSchedule);
  }

  const showNameSetting = await db.settings.get("show_child_name_in_notifications");
  const planned = planReminders({
    children: vaccineChildren,
    schedules,
    settings: {
      show_child_name_in_notifications: showNameSetting === "true",
    },
    now: today,
  });

  return syncReminders(planned, db.reminders);
}


/**
 * Ensures notification permission is granted.
 */
async function ensurePermission(): Promise<"granted" | "denied" | "prompt"> {
  const permissions = await LocalNotifications.checkPermissions();

  if (permissions.display === "granted") {
    return "granted";
  }

  if (permissions.display === "denied") {
    return "denied";
  }

  // Request permission
  const result = await LocalNotifications.requestPermissions();
  return result.display === "granted" ? "granted" : "denied";
}

/**
 * Creates Android notification channel with private visibility.
 */
async function createNotificationChannel(): Promise<void> {
  // Capacitor 8.3.0+ automatically creates channels, but we configure visibility
  // Use the channel API to set visibility to private (0) for child data privacy
  try {
    await LocalNotifications.createChannel({
      id: NOTIFICATION_CHANNEL_ID,
      name: NOTIFICATION_CHANNEL_NAME,
      visibility: NOTIFICATION_CHANNEL_VISIBILITY_PRIVATE,
      importance: 4, // IMPORTANCE_DEFAULT
      sound: "default",
      lights: true,
      vibration: true,
    });
  } catch (error) {
    console.warn("Failed to create notification channel:", error);
    // Channel may already exist, continue
  }
}

/**
 * Schedules a single notification.
 */
async function scheduleNotification(reminder: PlannedReminder): Promise<boolean> {
  try {
    // Parse target date and time
    const [year, month, day] = reminder.targetDate.split("-").map(Number);
    const [hour, minute] = reminder.time.split(":").map(Number);

    const scheduleDate = new Date(Date.UTC(year, month - 1, day, hour, minute));

    // Build notification title and body
    const title = buildNotificationTitle(reminder);
    const body = buildNotificationBody(reminder);

    await LocalNotifications.schedule({
      notifications: [
        {
          id: reminder.id,
          title,
          body,
          schedule: {
            at: scheduleDate,
            allowWhileIdle: true, // Inexact timing, allow during Doze
          },
          sound: "default",
          smallIcon: "ic_stat_notification",
          channelId: NOTIFICATION_CHANNEL_ID,
          extra: {
            childId: reminder.childId,
            vaccineCodes: reminder.vaccineCodes.join(","),
          },
        },
      ],
    });

    return true;
  } catch (error) {
    console.error("Failed to schedule notification:", error);
    return false;
  }
}

/**
 * Builds notification title.
 * Generic text by default; includes child name if settings allow.
 */
function buildNotificationTitle(reminder: PlannedReminder): string {
  if (reminder.vaccineCodes.length === 1) {
    return `Mama na Mtoto: ${reminder.doseNames[0]} due`;
  }
  return "Mama na Mtoto: Vaccines due";
}

/**
 * Builds notification body.
 */
function buildNotificationBody(reminder: PlannedReminder): string {
  if (reminder.vaccineCodes.length === 1) {
    const doseName = reminder.doseNames[0];
    if (reminder.kind === "lead") {
      return `${doseName} is coming up on ${reminder.targetDate}`;
    }
    if (reminder.kind === "nudge") {
      return `${doseName} was due on ${reminder.targetDate}. Don't forget!`;
    }
    return `${doseName} is due today`;
  }

  // Multiple doses grouped
  const names = reminder.doseNames.join(", ");
  if (reminder.kind === "lead") {
    return `Vaccines coming up on ${reminder.targetDate}: ${names}`;
  }
  if (reminder.kind === "nudge") {
    return `Vaccines were due on ${reminder.targetDate}: ${names}`;
  }
  return `Vaccines due today: ${names}`;
}

/**
 * Cancels all scheduled notifications from this app.
 */
export async function cancelAll(): Promise<void> {
  if (!Capacitor.isNativePlatform()) {
    return;
  }

  try {
    // Get all pending and cancel them
    const pending = await LocalNotifications.getPending();
    if (pending.notifications.length > 0) {
      await LocalNotifications.cancel({ notifications: pending.notifications });
    }
  } catch (error) {
    console.error("Failed to cancel notifications:", error);
  }
}

/**
 * Gets a summary of pending notifications.
 */
export async function getPendingSummary(): Promise<{ count: number; notifications: Array<{ id: number }> }> {
  if (!Capacitor.isNativePlatform()) {
    return { count: 0, notifications: [] };
  }

  try {
    const pending = await LocalNotifications.getPending();
    return {
      count: pending.notifications.length,
      notifications: pending.notifications,
    };
  } catch (error) {
    console.error("Failed to get pending notifications:", error);
    return { count: 0, notifications: [] };
  }
}

/**
 * Fires a test notification in 1 minute (for dev tools).
 */
export async function fireTestReminder(): Promise<boolean> {
  if (!Capacitor.isNativePlatform()) {
    return false;
  }

  try {
    const testDate = new Date(Date.now() + 60 * 1000); // 1 minute from now

    await LocalNotifications.schedule({
      notifications: [
        {
          id: 999999, // Reserved test ID
          title: "Mama na Mtoto: Test Reminder",
          body: "This is a test notification from the vaccine engine.",
          schedule: {
            at: testDate,
            allowWhileIdle: true,
          },
          sound: "default",
          smallIcon: "ic_stat_notification",
          channelId: NOTIFICATION_CHANNEL_ID,
        },
      ],
    });

    return true;
  } catch (error) {
    console.error("Failed to fire test reminder:", error);
    return false;
  }
}


