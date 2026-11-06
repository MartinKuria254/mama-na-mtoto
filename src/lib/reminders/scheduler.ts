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
import { withLockSuspended } from "@/lib/lock/service";
import type { PlannedReminder, PlannerOutput } from "./planner";
import { planReminders } from "./planner";
import { buildSchedule } from "../kepi/schedule";
import type { RemindersRepository } from "../db/repositories/reminders";
import type { Database } from "../db/repositories";
import type { Reminder } from "../db/schema";
import { getDatabaseProvider } from "../db/provider";
import { readReminderSettings } from "./settings";
import type {
  NotificationPort,
  PendingNotification,
  ReminderPermission,
  SyncReport,
} from "./notification-port";
import {
  NOTIFICATION_CHANNEL_ID,
  NOTIFICATION_CHANNEL_NAME,
  NOTIFICATION_CHANNEL_VISIBILITY_PRIVATE,
} from "../kepi/config";

export type { SyncReport } from "./notification-port";

export const NOTIFICATION_PERMISSION_TIMEOUT_MS = 10_000;

let permissionRequestInFlight: Promise<ReminderPermission> | null = null;

export function withNotificationPermissionTimeout<T>(
  operation: Promise<T>,
  message = "Notification permission request timed out",
  timeoutMs = NOTIFICATION_PERMISSION_TIMEOUT_MS
): Promise<T> {
  let timeout: ReturnType<typeof setTimeout> | undefined;
  return Promise.race([
    operation,
    new Promise<never>((_, reject) => {
      timeout = setTimeout(() => reject(new Error(message)), timeoutMs);
    }),
  ]).finally(() => {
    if (timeout) clearTimeout(timeout);
  });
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
  const repo = remindersRepo ?? getReadyReminderRepository();
  const native = Capacitor.isNativePlatform();
  const permissionState = native ? await checkReminderPermission() : "web";

  if (native && permissionState !== "granted") {
    await cancelAll();
    await repo?.replaceAll([]);
    return {
      scheduledCount: 0,
      droppedCount: planned.reminders.length + planned.droppedCount,
      permissionState,
    };
  }

  if (repo) {
    const entries: Omit<Reminder, "created_at">[] = planned.reminders
      .filter((reminder) => !reminder.dropped && reminder.kind !== "keep_alive" && reminder.childId)
      .map((reminder) => ({
        id: `reminder-${reminder.childId}-${reminder.id}`,
        child_id: reminder.childId,
        reminder_type: "immunization",
        target_date: reminder.targetDate,
        title: reminder.title,
        description: reminder.body,
        is_acknowledged: false,
        notification_id: reminder.id,
      }));
    await repo.replaceAll(entries);
  }

  if (!native) {
    return { scheduledCount: 0, droppedCount: planned.droppedCount, permissionState: "web" };
  }

  await createNotificationChannel();
  await cancelAll();

  let scheduledCount = 0;
  for (const reminder of planned.reminders) {
    if (reminder.dropped) continue;
    await scheduleNotification(reminder);
    scheduledCount += 1;
  }

  return { scheduledCount, droppedCount: planned.droppedCount, permissionState };
}

/**
 * Synchronizes reminders for all children stored in the database.
 * Computes schedules via KEPI engine, plans reminders, and persists to both repository and device.
 *
 * @param database - Optional database instance. Defaults to global database provider instance.
 */
export async function syncAllReminders(database?: Database): Promise<SyncReport> {
  const db = database || getDatabaseProvider().getDatabase();
  const [children, settings] = await Promise.all([
    db.children.findAll(),
    readReminderSettings(db.settings),
  ]);
  const now = new Date();
  const today = localDate(now);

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

  const planned = planReminders({
    children: vaccineChildren,
    schedules,
    settings: {
      show_child_name_in_notifications: settings.showChildName,
      language: settings.language,
    },
    now: today,
    platform: Capacitor.getPlatform() === "android" ? "android" : "ios",
    currentTime: { hour: now.getHours(), minute: now.getMinutes() },
  });

  return syncReminders(planned, db.reminders);
}

/**
 * Ensures notification permission is granted.
 */
function getReadyReminderRepository(): RemindersRepository | undefined {
  try {
    const provider = getDatabaseProvider();
    return provider.getState().status === "ready" ? provider.getDatabase().reminders : undefined;
  } catch {
    return undefined;
  }
}

function normalizePermission(display: string): ReminderPermission {
  if (display === "granted") return "granted";
  if (display === "denied") return "denied";
  return "prompt";
}

export async function checkReminderPermission(): Promise<ReminderPermission> {
  if (!Capacitor.isNativePlatform()) return "web";
  return withNotificationPermissionTimeout(
    (async () => {
      const result = await LocalNotifications.checkPermissions();
      return normalizePermission(result.display);
    })(),
    "Notification permission check timed out"
  );
}

export function requestReminderPermission(): Promise<ReminderPermission> {
  if (!Capacitor.isNativePlatform()) return Promise.resolve("web");
  if (permissionRequestInFlight) {
    return permissionRequestInFlight;
  }

  const startedAt = Date.now();
  const request = (async () => {
    const remainingMs = Math.max(0, NOTIFICATION_PERMISSION_TIMEOUT_MS - (Date.now() - startedAt));
    return withNotificationPermissionTimeout(
      withLockSuspended(async () => {
        const permission = await withNotificationPermissionTimeout(
          (async () => {
            const current = await LocalNotifications.checkPermissions();
            if (current.display === "granted") return "granted";
            const result = await LocalNotifications.requestPermissions();
            return normalizePermission(result.display);
          })(),
          "Notification permission request timed out",
          remainingMs
        );
        return permission;
      }),
      "Notification permission flow timed out",
      remainingMs
    );
  })().finally(() => {
    if (permissionRequestInFlight === request) permissionRequestInFlight = null;
  });

  permissionRequestInFlight = request;
  return request;
}

/**
 * Creates Android notification channel with private visibility.
 */
async function createNotificationChannel(): Promise<void> {
  await LocalNotifications.createChannel({
    id: NOTIFICATION_CHANNEL_ID,
    name: NOTIFICATION_CHANNEL_NAME,
    visibility: NOTIFICATION_CHANNEL_VISIBILITY_PRIVATE,
    importance: 4,
    sound: "default",
    lights: true,
    vibration: true,
  });
}

/**
 * Schedules a single notification.
 */
async function scheduleNotification(reminder: PlannedReminder): Promise<void> {
  const [year, month, day] = reminder.targetDate.split("-").map(Number);
  const [hour, minute] = reminder.time.split(":").map(Number);
  const scheduleDate = new Date(year, month - 1, day, hour, minute);
  await LocalNotifications.schedule({
    notifications: [
      {
        id: reminder.id,
        title: reminder.title,
        body: reminder.body,
        schedule: { at: scheduleDate, allowWhileIdle: true },
        isExactNotification: false,
        sound: "default",
        smallIcon: "ic_stat_notification",
        channelId: NOTIFICATION_CHANNEL_ID,
        extra: reminder.childId ? { childId: reminder.childId } : {},
      },
    ],
  });
}

/**
 * Cancels all scheduled notifications from this app.
 */
export async function cancelAll(): Promise<void> {
  if (!Capacitor.isNativePlatform()) {
    return;
  }

  await LocalNotifications.cancelAll();
}

/**
 * Gets a summary of pending notifications.
 */
export async function getPendingSummary(): Promise<{
  count: number;
  notifications: Array<{ id: number }>;
}> {
  if (!Capacitor.isNativePlatform()) {
    return { count: 0, notifications: [] };
  }

  const pending = await getPendingNotifications();
  return { count: pending.length, notifications: pending };
}

export async function getPendingNotifications(): Promise<PendingNotification[]> {
  if (!Capacitor.isNativePlatform()) return [];
  return (await LocalNotifications.getPending()).notifications;
}

/**
 * Fires a test notification in 1 minute (for dev tools).
 */
export async function fireTestReminder(at = new Date(Date.now() + 60 * 1000)): Promise<boolean> {
  if (!Capacitor.isNativePlatform()) {
    return false;
  }

  if ((await checkReminderPermission()) !== "granted") return false;
  await LocalNotifications.schedule({
    notifications: [
      {
        id: 999999,
        title: "Mama na Mtoto",
        body: "This is a test reminder.",
        schedule: { at, allowWhileIdle: true },
        isExactNotification: false,
        sound: "default",
        smallIcon: "ic_stat_notification",
        channelId: NOTIFICATION_CHANNEL_ID,
      },
    ],
  });
  return true;
}

function localDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export const notificationPort: NotificationPort = {
  checkPermission: checkReminderPermission,
  requestPermission: requestReminderPermission,
  syncReminders,
  cancelAll,
  getPending: getPendingNotifications,
  fireTestReminder,
};
