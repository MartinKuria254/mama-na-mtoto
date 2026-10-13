import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createInMemoryDatabase } from "@/lib/db/repositories";
import { ReminderCoordinator } from "@/lib/reminders/coordinator";
import { routeForNotification } from "@/lib/reminders/lifecycle";
import type { NotificationPort, ReminderPermission } from "@/lib/reminders/notification-port";

describe("reminder lifecycle", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("rechecks permission and syncs on an injected resume event, then cleans up", async () => {
    const database = createInMemoryDatabase();
    await database.children.create({
      id: "SYNTHETIC-lifecycle-child",
      first_name: "SYNTHETIC_Child",
      last_name: "SYNTHETIC_Family",
      sex: "female",
      date_of_birth: "2026-10-13",
    });

    let permission: ReminderPermission = "granted";
    let resume: (() => void) | undefined;
    let removed = false;
    const port: NotificationPort = {
      checkPermission: vi.fn(async () => permission),
      requestPermission: vi.fn(async () => permission),
      syncReminders: vi.fn(async () => ({
        scheduledCount: 0,
        droppedCount: 0,
        permissionState: "granted" as const,
      })),
      cancelAll: vi.fn(async () => {}),
      getPending: vi.fn(async () => []),
      fireTestReminder: vi.fn(async () => true),
    };
    const coordinator = new ReminderCoordinator({
      database,
      notificationPort: port,
      debounceMs: 100,
      lifecycleSource: {
        subscribe(callback) {
          resume = callback;
          return () => {
            removed = true;
          };
        },
      },
    });

    coordinator.start();
    await vi.advanceTimersByTimeAsync(100);
    await Promise.resolve();
    const callsAtLaunch = vi.mocked(port.checkPermission).mock.calls.length;

    permission = "denied";
    resume?.();
    await Promise.resolve();
    await Promise.resolve();
    await vi.advanceTimersByTimeAsync(100);
    for (let index = 0; index < 30; index += 1) await Promise.resolve();

    expect(vi.mocked(port.checkPermission).mock.calls.length).toBeGreaterThan(callsAtLaunch);
    expect(port.cancelAll).toHaveBeenCalledTimes(1);
    expect(port.syncReminders).toHaveBeenCalledTimes(1);
    expect(coordinator.getTriggerLog().some((entry) => entry.reason === "resume")).toBe(true);

    coordinator.stop();
    expect(removed).toBe(true);
  });

  it("routes notification actions to Reminders settings", () => {
    const navigate = vi.fn();
    routeForNotification({ childId: "internal-id-only" }, navigate);
    expect(navigate).toHaveBeenCalledWith("/settings/reminders/");
  });
});