import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createInMemoryDatabase } from "@/lib/db/repositories";
import { getReminderStatusSnapshot, ReminderCoordinator } from "@/lib/reminders/coordinator";
import type { NotificationPort, ReminderPermission } from "@/lib/reminders/notification-port";
import type { PlannerOutput } from "@/lib/reminders/planner";

const REPORT = {
  scheduledCount: 0,
  droppedCount: 0,
  permissionState: "granted" as const,
};

function makePort(permission: ReminderPermission = "granted") {
  let currentPermission = permission;
  const port: NotificationPort = {
    checkPermission: vi.fn(async () => currentPermission),
    requestPermission: vi.fn(async () => currentPermission),
    syncReminders: vi.fn(async (_planned: PlannerOutput) => REPORT),
    cancelAll: vi.fn(async () => {}),
    getPending: vi.fn(async () => []),
    fireTestReminder: vi.fn(async () => true),
  };
  return { port, setPermission: (next: ReminderPermission) => (currentPermission = next) };
}

async function addSyntheticChild(database: ReturnType<typeof createInMemoryDatabase>) {
  return database.children.create({
    id: `SYNTHETIC-child-${crypto.randomUUID()}`,
    first_name: "SYNTHETIC_Child",
    last_name: "SYNTHETIC_Family",
    sex: "female",
    date_of_birth: "2026-10-13",
  });
}

async function flushPromises() {
  for (let index = 0; index < 30; index += 1) await Promise.resolve();
}

describe("ReminderCoordinator", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("coalesces a burst of repository writes into one sync", async () => {
    const database = createInMemoryDatabase();
    const { port } = makePort();
    const coordinator = new ReminderCoordinator({
      database,
      notificationPort: port,
      debounceMs: 100,
      now: () => new Date(2026, 9, 13, 7, 0),
    });
    coordinator.start();
    await addSyntheticChild(database);
    await addSyntheticChild(database);
    await database.settings.set("show_child_name_in_notifications", "true");

    await vi.advanceTimersByTimeAsync(100);
    await flushPromises();

    expect(port.syncReminders).toHaveBeenCalledTimes(1);
    coordinator.stop();
  });

  it("runs exactly one follow-up for changes received during a sync", async () => {
    const database = createInMemoryDatabase();
    await addSyntheticChild(database);
    const { port } = makePort();
    let releaseFirst!: () => void;
    const firstRun = new Promise<void>((resolve) => (releaseFirst = resolve));
    let callCount = 0;
    port.syncReminders = vi.fn(async () => {
      callCount += 1;
      if (callCount === 1) await firstRun;
      return REPORT;
    });
    const coordinator = new ReminderCoordinator({
      database,
      notificationPort: port,
      debounceMs: 100,
      now: () => new Date(2026, 9, 13, 7, 0),
    });
    coordinator.start();
    await vi.advanceTimersByTimeAsync(100);
    await flushPromises();
    expect(port.syncReminders).toHaveBeenCalledTimes(1);

    await database.settings.set("show_child_name_in_notifications", "true");
    await database.settings.set("language", "sw");
    releaseFirst();
    await flushPromises();

    expect(port.syncReminders).toHaveBeenCalledTimes(2);
    coordinator.stop();
  });

  it("reports a failure and recovers on the next requested sync", async () => {
    const database = createInMemoryDatabase();
    await addSyntheticChild(database);
    const { port } = makePort();
    port.syncReminders = vi
      .fn()
      .mockRejectedValueOnce(new Error("synthetic adapter failure"))
      .mockResolvedValue(REPORT);
    const coordinator = new ReminderCoordinator({
      database,
      notificationPort: port,
      debounceMs: 100,
    });
    coordinator.requestResync("manual");
    await vi.advanceTimersByTimeAsync(100);
    await flushPromises();
    expect(coordinator.getTriggerLog()).toHaveLength(1);
    expect(getReminderStatusSnapshot().state).toBe("error");

    coordinator.requestResync("manual");
    await vi.advanceTimersByTimeAsync(100);
    await flushPromises();
    expect(port.syncReminders).toHaveBeenCalledTimes(2);
    expect(getReminderStatusSnapshot().state).toBe("idle");
    coordinator.stop();
  });

  it("cancels and does not schedule when reminders are disabled", async () => {
    const database = createInMemoryDatabase();
    await addSyntheticChild(database);
    await database.settings.set("reminders_enabled", "false");
    const { port } = makePort();
    const coordinator = new ReminderCoordinator({
      database,
      notificationPort: port,
      debounceMs: 100,
    });
    coordinator.requestResync("manual");
    await vi.advanceTimersByTimeAsync(100);
    await flushPromises();

    expect(port.cancelAll).toHaveBeenCalledTimes(1);
    expect(port.syncReminders).not.toHaveBeenCalled();
    coordinator.stop();
  });

  it("cancels and schedules nothing when permission is denied", async () => {
    const database = createInMemoryDatabase();
    await addSyntheticChild(database);
    const { port } = makePort("denied");
    const coordinator = new ReminderCoordinator({
      database,
      notificationPort: port,
      debounceMs: 100,
    });
    coordinator.requestResync("manual");
    await vi.advanceTimersByTimeAsync(100);
    await flushPromises();

    expect(port.cancelAll).toHaveBeenCalledTimes(1);
    expect(port.syncReminders).not.toHaveBeenCalled();
    coordinator.stop();
  });

  it("requests notification permission when the current status is denied", async () => {
    const { port } = makePort("denied");
    const coordinator = new ReminderCoordinator({
      database: createInMemoryDatabase(),
      notificationPort: port,
    });

    const result = await coordinator.ensureReminderPermission(async () => true);

    expect(port.requestPermission).toHaveBeenCalledOnce();
    expect(result).toBe("denied");
    coordinator.stop();
  });

  it("cancels all device notifications after wipeAll", async () => {
    const database = createInMemoryDatabase();
    await addSyntheticChild(database);
    const { port } = makePort();
    const coordinator = new ReminderCoordinator({
      database,
      notificationPort: port,
      debounceMs: 100,
    });
    coordinator.start();
    await database.wipeAll();
    await vi.advanceTimersByTimeAsync(100);
    await flushPromises();

    expect(port.cancelAll).toHaveBeenCalled();
    expect(port.syncReminders).not.toHaveBeenCalled();
    coordinator.stop();
  });
});