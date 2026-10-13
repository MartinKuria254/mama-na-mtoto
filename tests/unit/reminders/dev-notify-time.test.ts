import { afterEach, describe, expect, it, vi } from "vitest";

describe("developer notify-time override", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it("cannot be enabled when developer tools are disabled", async () => {
    vi.stubEnv("NEXT_PUBLIC_ENABLE_DEV_TOOLS", "false");
    vi.resetModules();
    const overrides = await import("@/lib/reminders/dev-overrides");

    expect(overrides.setDevNotifyTimeOverride({ hour: 8, minute: 2 })).toBe(false);
    expect(overrides.getDevReminderOverrides()).toBeUndefined();
  });

  it("moves the next planned slot only when developer tools are enabled", async () => {
    vi.stubEnv("NEXT_PUBLIC_ENABLE_DEV_TOOLS", "true");
    vi.resetModules();
    const planner = await import("@/lib/reminders/planner");
    const overrides = await import("@/lib/reminders/dev-overrides");

    expect(overrides.setDevNotifyTimeOverride({ hour: 12, minute: 34 })).toBe(true);
    expect(overrides.setDevNextReminderAt("2026-10-13", { hour: 12, minute: 34 })).toBe(true);
    const child = {
      id: "SYNTHETIC-dev-time-child",
      first_name: "SYNTHETIC_Child",
      date_of_birth: "2026-10-13",
      sex: "female" as const,
      malaria_vaccine_area: "no" as const,
      yellow_fever_area: "no" as const,
    };
    const schedule = (await import("@/lib/kepi/schedule")).buildSchedule(child, [], "2026-10-13");
    const plan = planner.planReminders({
      children: [child],
      schedules: new Map([[child.id, schedule]]),
      settings: { show_child_name_in_notifications: false },
      now: "2026-10-13",
      ...overrides.getDevReminderOverrides(),
      currentTime: { hour: 8, minute: 0 },
    });

    expect(plan.reminders[0].targetDate).toBe("2026-10-13");
    expect(plan.reminders[0].time).toBe("12:34");
    overrides.clearDevNotifyTimeOverride();
  });
});