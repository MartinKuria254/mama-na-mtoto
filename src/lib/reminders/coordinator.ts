import { subscribeDatabaseChanges } from "../db/repository-events";
import type { Database } from "../db/repositories";
import { buildSchedule } from "../kepi/schedule";
import type { VaccineChild } from "../kepi/types";
import { planReminders } from "./planner";
import { getDevReminderOverrides } from "./dev-overrides";
import type { NotificationPort, ReminderPermission } from "./notification-port";
import { readReminderSettings, setLastReminderSyncAt } from "./settings";

// UNREVIEWED ENGINEERING DEFAULT: needs clinician review.
export const REMINDER_SYNC_DEBOUNCE_MS = 1000;

export type ReminderSyncState = "idle" | "syncing" | "error";

export interface ReminderStatus {
  permission: ReminderPermission;
  remindersEnabled: boolean;
  state: ReminderSyncState;
  lastSync?: {
    at: string;
    scheduled: number;
    dropped: number;
    nextReminderAt: string | null;
    runwayEndAt: string | null;
  };
  error?: { code: string; message: string };
}

export interface ReminderLifecycleSource {
  subscribe(onResume: () => void): () => void;
}

export interface ReminderCoordinatorOptions {
  database: Database;
  notificationPort: NotificationPort;
  lifecycleSource?: ReminderLifecycleSource;
  getPlatform?: () => "android" | "ios" | "web";
  now?: () => Date;
  debounceMs?: number;
}

export interface ReminderTriggerLogEntry {
  reason: string;
  count: number;
  at: string;
}

const INITIAL_STATUS: ReminderStatus = {
  permission: "prompt",
  remindersEnabled: true,
  state: "idle",
};

let statusSnapshot = INITIAL_STATUS;
const statusListeners = new Set<() => void>();
let activeCoordinator: ReminderCoordinator | null = null;

export function setActiveReminderCoordinator(
  coordinator: ReminderCoordinator | null
): void {
  activeCoordinator = coordinator;
}

export function requestResync(reason: string): void {
  activeCoordinator?.requestResync(reason);
}

export function getReminderTriggerLog(): ReminderTriggerLogEntry[] {
  return activeCoordinator?.getTriggerLog() ?? [];
}

export async function ensureReminderPermission(
  explain: () => Promise<boolean>
): Promise<ReminderPermission> {
  if (activeCoordinator) return activeCoordinator.ensureReminderPermission(explain);
  const { checkReminderPermission, requestReminderPermission } = await import("./scheduler");
  const current = await checkReminderPermission();
  if (current === "granted" || current === "web" || !(await explain())) return current;
  const result = await requestReminderPermission();
  requestResync("permission");
  return result;
}

export function getReminderStatusSnapshot(): ReminderStatus {
  return statusSnapshot;
}

export function subscribeReminderStatus(listener: () => void): () => void {
  statusListeners.add(listener);
  return () => statusListeners.delete(listener);
}

function publishStatus(status: ReminderStatus): void {
  statusSnapshot = status;
  for (const listener of statusListeners) listener();
}

function localDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export class ReminderCoordinator {
  private readonly database: Database;
  private readonly port: NotificationPort;
  private readonly lifecycleSource?: ReminderLifecycleSource;
  private readonly getPlatform: NonNullable<ReminderCoordinatorOptions["getPlatform"]>;
  private readonly now: () => Date;
  private readonly debounceMs: number;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private started = false;
  private running = false;
  private rerunRequested = false;
  private pendingReasons = new Set<string>();
  private cleanups: Array<() => void> = [];
  private triggerLog: ReminderTriggerLogEntry[] = [];

  constructor(options: ReminderCoordinatorOptions) {
    this.database = options.database;
    this.port = options.notificationPort;
    this.lifecycleSource = options.lifecycleSource;
    this.getPlatform = options.getPlatform ?? (() => "web");
    this.now = options.now ?? (() => new Date());
    this.debounceMs = options.debounceMs ?? REMINDER_SYNC_DEBOUNCE_MS;
  }

  start(): void {
    if (this.started) return;
    this.started = true;
    this.cleanups.push(
      subscribeDatabaseChanges((event) => {
        this.requestResync(event.operation === "wipeAll" ? "wipeAll" : `${event.table}.${event.operation}`);
      })
    );
    if (this.lifecycleSource) {
      this.cleanups.push(
        this.lifecycleSource.subscribe(() => {
          void this.refreshPermission().finally(() => this.requestResync("resume"));
        })
      );
    }
    void this.refreshPermission();
    this.requestResync("launch");
  }

  stop(): void {
    if (!this.started) return;
    this.started = false;
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    for (const cleanup of this.cleanups.splice(0)) cleanup();
  }

  requestResync(reason: string): void {
    this.pendingReasons.add(reason);
    this.recordTrigger(reason);
    if (this.running) {
      this.rerunRequested = true;
      return;
    }
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      this.timer = null;
      void this.run();
    }, this.debounceMs);
  }

  getTriggerLog(): ReminderTriggerLogEntry[] {
    return this.triggerLog.slice();
  }

  async refreshPermission(): Promise<ReminderPermission> {
    try {
      const permission = await this.port.checkPermission();
      publishStatus({ ...statusSnapshot, permission });
      return permission;
    } catch {
      publishStatus({ ...statusSnapshot, permission: "denied" });
      return "denied";
    }
  }

  async ensureReminderPermission(
    explain: () => Promise<boolean>
  ): Promise<ReminderPermission> {
    const current = await this.port.checkPermission();
    publishStatus({ ...statusSnapshot, permission: current });
    if (current === "granted" || current === "web") return current;
    if (current === "denied") return current;
    if (!(await explain())) return current;
    const result = await this.port.requestPermission();
    publishStatus({ ...statusSnapshot, permission: result });
    this.requestResync("permission");
    return result;
  }

  private recordTrigger(reason: string): void {
    const existing = this.triggerLog.find((entry) => entry.reason === reason);
    if (existing) {
      existing.count += 1;
      existing.at = this.now().toISOString();
    } else {
      this.triggerLog.unshift({ reason, count: 1, at: this.now().toISOString() });
    }
    this.triggerLog = this.triggerLog.slice(0, 50);
  }

  private async run(): Promise<void> {
    if (this.running) {
      this.rerunRequested = true;
      return;
    }
    this.running = true;
    publishStatus({ ...statusSnapshot, state: "syncing", error: undefined });

    try {
      do {
        this.rerunRequested = false;
        this.pendingReasons.clear();
        await this.syncOnce();
      } while (this.rerunRequested);
      publishStatus({ ...statusSnapshot, state: "idle", error: undefined });
    } catch {
      publishStatus({
        ...statusSnapshot,
        state: "error",
        error: {
          code: "REMINDER_SYNC_FAILED",
          message: "Reminders could not be updated. Try again when the app is open.",
        },
      });
    } finally {
      this.running = false;
      if (this.pendingReasons.size > 0 && !this.timer) {
        this.timer = setTimeout(() => {
          this.timer = null;
          void this.run();
        }, this.debounceMs);
      }
    }
  }

  private async syncOnce(): Promise<void> {
    const settings = await readReminderSettings(this.database.settings);
    const permission = await this.port.checkPermission();
    const now = this.now();
    const today = localDate(now);
    const platform = this.getPlatform();

    if (!settings.remindersEnabled || (permission !== "granted" && permission !== "web")) {
      await this.port.cancelAll();
      await this.database.reminders.replaceAll([]);
      publishStatus({
        ...statusSnapshot,
        permission,
        remindersEnabled: settings.remindersEnabled,
        lastSync: {
          at: now.toISOString(),
          scheduled: 0,
          dropped: 0,
          nextReminderAt: null,
          runwayEndAt: null,
        },
      });
      await setLastReminderSyncAt(this.database.settings, now.toISOString());
      return;
    }

    const children = await this.database.children.findAll();
    const vaccineChildren: VaccineChild[] = children.map((child) => ({
      id: child.id,
      first_name: child.first_name,
      date_of_birth: child.date_of_birth,
      sex: child.sex,
      malaria_vaccine_area: child.malaria_vaccine_area,
      yellow_fever_area: child.yellow_fever_area,
    }));

    if (children.length === 0) {
      await this.port.cancelAll();
      await this.database.reminders.replaceAll([]);
      await setLastReminderSyncAt(this.database.settings, now.toISOString());
      publishStatus({
        ...statusSnapshot,
        permission,
        remindersEnabled: settings.remindersEnabled,
        lastSync: {
          at: now.toISOString(),
          scheduled: 0,
          dropped: 0,
          nextReminderAt: null,
          runwayEndAt: null,
        },
      });
      return;
    }

    const schedules = new Map<string, ReturnType<typeof buildSchedule>>();
    for (const child of children) {
      const doses = await this.database.immunizations.findByChildId(child.id);
      schedules.set(
        child.id,
        buildSchedule(
          vaccineChildren.find((item) => item.id === child.id)!,
          doses.map(({ vaccine_code, date_administered }) => ({ vaccine_code, date_administered })),
          today
        )
      );
    }

    const planned = planReminders({
      children: vaccineChildren,
      schedules,
      settings: {
        show_child_name_in_notifications: settings.showChildName,
        language: settings.language,
      },
      now: today,
      platform,
      ...getDevReminderOverrides(),
      currentTime: { hour: now.getHours(), minute: now.getMinutes() },
    });
    const report = await this.port.syncReminders(planned, this.database.reminders);
    const firstReminder = planned.reminders[0];

    await setLastReminderSyncAt(this.database.settings, now.toISOString());
    publishStatus({
      ...statusSnapshot,
      permission: report.permissionState,
      remindersEnabled: settings.remindersEnabled,
      lastSync: {
        at: now.toISOString(),
        scheduled: report.scheduledCount,
        dropped: report.droppedCount,
        nextReminderAt: firstReminder ? `${firstReminder.targetDate}T${firstReminder.time}` : null,
        runwayEndAt: planned.runwayEndAt,
      },
    });
  }
}