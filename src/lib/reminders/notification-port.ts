import type { RemindersRepository } from "../db/repositories/reminders";
import type { PlannerOutput } from "./planner";

export type ReminderPermission = "granted" | "denied" | "prompt" | "web";

export interface SyncReport {
  scheduledCount: number;
  droppedCount: number;
  permissionState: ReminderPermission;
}

export interface PendingNotification {
  id: number;
  title?: string;
  body?: string;
  schedule?: { at?: Date | string };
  extra?: unknown;
}

export interface NotificationPort {
  checkPermission(): Promise<ReminderPermission>;
  requestPermission(): Promise<ReminderPermission>;
  syncReminders(
    planned: PlannerOutput,
    remindersRepository?: RemindersRepository
  ): Promise<SyncReport>;
  cancelAll(): Promise<void>;
  getPending(): Promise<PendingNotification[]>;
  fireTestReminder(at?: Date): Promise<boolean>;
}