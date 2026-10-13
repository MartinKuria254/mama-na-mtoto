/**
 * Tests for Reminder Planner (pure function).
 */

import { describe, it, expect } from "vitest";
import { planReminders } from "@/lib/reminders/planner";
import { KEEP_ALIVE_BODY, KEEP_ALIVE_NOTIFICATION_ID } from "@/lib/reminders/planner";
import { buildSchedule } from "@/lib/kepi/engine";
import type { VaccineChild } from "@/lib/kepi/types";

describe("Reminder Planner", () => {
  const createTestChild = (overrides: Partial<VaccineChild> = {}): VaccineChild => ({
    id: "test-child-1",
    date_of_birth: "2023-01-01",
    sex: "male",
    malaria_vaccine_area: "unknown",
    yellow_fever_area: "unknown",
    ...overrides,
  });

  it("is deterministic: same input produces same output", () => {
    const child = createTestChild();
    const schedule = buildSchedule(child, [], "2023-06-01");
    const schedules = new Map([[child.id, schedule]]);

    const input = {
      children: [child],
      schedules,
      settings: { show_child_name_in_notifications: false },
      now: "2023-06-01",
    };

    const result1 = planReminders(input);
    const result2 = planReminders(input);

    expect(result1.reminders).toEqual(result2.reminders);
    expect(result1.droppedCount).toBe(result2.droppedCount);
  });

  it("groups doses of the same child due the same day", () => {
    const child = createTestChild({ date_of_birth: "2023-01-01" });
    const schedule = buildSchedule(child, [], "2023-02-15"); // 6 weeks mark
    const schedules = new Map([[child.id, schedule]]);

    const input = {
      children: [child],
      schedules,
      settings: { show_child_name_in_notifications: false },
      now: "2023-02-15",
    };

    const result = planReminders(input);

    // Find reminders for the same date
    const dateGroups = new Map<string, typeof result.reminders>();
    for (const reminder of result.reminders) {
      if (!dateGroups.has(reminder.targetDate)) {
        dateGroups.set(reminder.targetDate, []);
      }
      dateGroups.get(reminder.targetDate)!.push(reminder);
    }

    // Check that any date with multiple doses is grouped into one reminder
    for (const [_date, reminders] of dateGroups) {
      if (reminders.length > 1) {
        // Should be grouped into a single reminder with multiple vaccine codes
        const groupedReminders = reminders.filter((r) => r.vaccineCodes.length > 1);
        expect(groupedReminders.length).toBeGreaterThan(0);
      }
    }
  });

  it("caps total reminders at MAX_PENDING", () => {
    const child = createTestChild({ date_of_birth: "2020-01-01" }); // Old child, many overdue
    const schedule = buildSchedule(child, [], "2023-06-01");
    const schedules = new Map([[child.id, schedule]]);

    const input = {
      children: [child],
      schedules,
      settings: { show_child_name_in_notifications: false },
      now: "2023-06-01",
    };

    const result = planReminders(input);

    expect(result.reminders.length).toBeLessThanOrEqual(60); // MAX_PENDING
    if (result.droppedCount > 0) {
      expect(result.reminders.length).toBe(60);
    }
  });

  it("only plans reminders within rolling window", () => {
    const child = createTestChild({ date_of_birth: "2023-01-01" });
    const schedule = buildSchedule(child, [], "2023-06-01");
    const schedules = new Map([[child.id, schedule]]);

    const input = {
      children: [child],
      schedules,
      settings: { show_child_name_in_notifications: false },
      now: "2023-06-01",
    };

    const result = planReminders(input);

    // All reminders should be within 45 days of now
    for (const reminder of result.reminders) {
      const targetDate = new Date(reminder.targetDate);
      const nowDate = new Date("2023-06-01");
      const diffDays = Math.floor((targetDate.getTime() - nowDate.getTime()) / (1000 * 60 * 60 * 24));
      expect(diffDays).toBeGreaterThanOrEqual(0);
      expect(diffDays).toBeLessThanOrEqual(45);
    }
  });

  it("generates unique and stable notification IDs", () => {
    const child = createTestChild({ date_of_birth: "2023-01-01" });
    const schedule = buildSchedule(child, [], "2023-06-01");
    const schedules = new Map([[child.id, schedule]]);

    const input = {
      children: [child],
      schedules,
      settings: { show_child_name_in_notifications: false },
      now: "2023-06-01",
    };

    const result = planReminders(input);

    // Check uniqueness
    const ids = result.reminders.map((r) => r.id);
    const uniqueIds = new Set(ids);
    expect(uniqueIds.size).toBe(ids.length);

    // Check stability (32-bit positive integer)
    for (const id of ids) {
      expect(id).toBeGreaterThanOrEqual(0);
      expect(id).toBeLessThan(Math.pow(2, 31));
    }
  });

  it("does not plan reminders for administered doses", () => {
    const child = createTestChild({ date_of_birth: "2023-01-01" });
    const schedule = buildSchedule(
      child,
      [{ vaccine_code: "BCG", date_administered: "2023-01-01" }],
      "2023-06-01"
    );
    const schedules = new Map([[child.id, schedule]]);

    const input = {
      children: [child],
      schedules,
      settings: { show_child_name_in_notifications: false },
      now: "2023-06-01",
    };

    const result = planReminders(input);

    // BCG should not have reminders
    const bcgReminders = result.reminders.filter((r) => r.vaccineCodes.includes("BCG"));
    expect(bcgReminders.length).toBe(0);
  });

  it("does not plan reminders for conditional doses", () => {
    const child = createTestChild({
      date_of_birth: "2023-01-01",
      malaria_vaccine_area: "unknown",
    });
    const schedule = buildSchedule(child, [], "2023-06-01");
    const schedules = new Map([[child.id, schedule]]);

    const input = {
      children: [child],
      schedules,
      settings: { show_child_name_in_notifications: false },
      now: "2023-06-01",
    };

    const result = planReminders(input);

    // MR_6M_CONDITIONAL should not have reminders
    const mrConditionalReminders = result.reminders.filter((r) =>
      r.vaccineCodes.includes("MR_6M_CONDITIONAL")
    );
    expect(mrConditionalReminders.length).toBe(0);
  });

  it("does not plan reminders for not_applicable doses", () => {
    const child = createTestChild({
      date_of_birth: "2023-01-01",
      sex: "male",
      malaria_vaccine_area: "no",
    });
    const schedule = buildSchedule(child, [], "2023-06-01");
    const schedules = new Map([[child.id, schedule]]);

    const input = {
      children: [child],
      schedules,
      settings: { show_child_name_in_notifications: false },
      now: "2023-06-01",
    };

    const result = planReminders(input);

    // Malaria vaccine (MAL_1) should not have reminders for non-malaria area
    const malReminders = result.reminders.filter((r) => r.vaccineCodes.includes("MAL_1"));
    expect(malReminders.length).toBe(0);
  });

  it("generates lead reminder 3 days before recommended date", () => {
    const child = createTestChild({ date_of_birth: "2023-01-01" });
    const schedule = buildSchedule(child, [], "2023-02-05"); // 6 weeks = Feb 12, but evaluating on Feb 5
    const schedules = new Map([[child.id, schedule]]);

    const input = {
      children: [child],
      schedules,
      settings: { show_child_name_in_notifications: false },
      now: "2023-02-05",
    };

    const result = planReminders(input);

    // Find lead reminder for a dose
    const leadReminders = result.reminders.filter((r) => r.kind === "lead");
    expect(leadReminders.length).toBeGreaterThan(0);

    // Check that lead reminder is 3 days before recommended date
    // OPV_1 recommended date is Feb 12, lead reminder should be Feb 9
    const opv1Lead = leadReminders.find((r) => r.vaccineCodes.includes("OPV_1"));
    expect(opv1Lead).toBeDefined();
    expect(opv1Lead?.targetDate).toBe("2023-02-09");
  });

  it("generates on-date reminder on recommended date", () => {
    const child = createTestChild({ date_of_birth: "2023-01-01" });
    const schedule = buildSchedule(child, [], "2023-02-05");
    const schedules = new Map([[child.id, schedule]]);

    const input = {
      children: [child],
      schedules,
      settings: { show_child_name_in_notifications: false },
      now: "2023-02-05",
    };

    const result = planReminders(input);

    // Find on-date reminders
    const onDateReminders = result.reminders.filter((r) => r.kind === "on_date");
    expect(onDateReminders.length).toBeGreaterThan(0);

    // Check that on-date reminder is on the recommended date (Feb 12 for OPV_1)
    const opv1OnDate = onDateReminders.find((r) => r.vaccineCodes.includes("OPV_1"));
    expect(opv1OnDate).toBeDefined();
    expect(opv1OnDate?.targetDate).toBe("2023-02-12");
  });

  it("generates nudge reminders for overdue doses", () => {
    const child = createTestChild({ date_of_birth: "2023-01-01" });
    // OPV_1 due Feb 12, overdue begins after the 14-day grace period.
    const schedule = buildSchedule(child, [], "2023-02-27");
    const schedules = new Map([[child.id, schedule]]);

    const input = {
      children: [child],
      schedules,
      settings: { show_child_name_in_notifications: false },
      now: "2023-02-27",
    };

    const result = planReminders(input);

    // Check that overdue doses exist in the schedule
    const overdueDoses = schedule.filter((r) => r.status === "overdue");
    expect(overdueDoses.length).toBeGreaterThan(0);

    const opvNudges = result.reminders.filter(
      (reminder) => reminder.kind === "nudge" && reminder.vaccineCodes.includes("OPV_1")
    );
    expect(opvNudges.map((reminder) => reminder.targetDate)).toEqual([
      "2023-02-27",
      "2023-03-06",
    ]);
  });

  it("sorts reminders by target date (nearest first)", () => {
    const child = createTestChild({ date_of_birth: "2023-01-01" });
    const schedule = buildSchedule(child, [], "2023-06-01");
    const schedules = new Map([[child.id, schedule]]);

    const input = {
      children: [child],
      schedules,
      settings: { show_child_name_in_notifications: false },
      now: "2023-06-01",
    };

    const result = planReminders(input);

    // Check that reminders are sorted by date
    for (let i = 1; i < result.reminders.length; i++) {
      const prevDate = result.reminders[i - 1].targetDate;
      const currDate = result.reminders[i].targetDate;
      expect(prevDate.localeCompare(currDate)).toBeLessThanOrEqual(0);
    }
  });

  it("handles multiple children correctly", () => {
    const child1 = createTestChild({ id: "child-1", date_of_birth: "2023-01-01" });
    const child2 = createTestChild({ id: "child-2", date_of_birth: "2023-05-01" }); // More recent, will have upcoming doses

    const schedule1 = buildSchedule(child1, [], "2023-06-01");
    const schedule2 = buildSchedule(child2, [], "2023-06-01");

    const schedules = new Map([
      [child1.id, schedule1],
      [child2.id, schedule2],
    ]);

    const input = {
      children: [child1, child2],
      schedules,
      settings: { show_child_name_in_notifications: false },
      now: "2023-06-01",
    };

    const result = planReminders(input);

    // Should have reminders for both children
    const child1Reminders = result.reminders.filter((r) => r.childId === "child-1");
    const child2Reminders = result.reminders.filter((r) => r.childId === "child-2");

    expect(child1Reminders.length).toBeGreaterThan(0);
    expect(child2Reminders.length).toBeGreaterThan(0);

    // Check that reminders are assigned to the correct child
    for (const reminder of child1Reminders) {
      expect(reminder.childId).toBe("child-1");
    }
    for (const reminder of child2Reminders) {
      expect(reminder.childId).toBe("child-2");
    }
  });

  it("updates plan dynamically after recording a dose", () => {
    const child = createTestChild({ date_of_birth: "2023-01-01" });
    const today = "2023-02-05"; // OPV_1 due Feb 12

    // Plan before recording OPV_1
    const scheduleBefore = buildSchedule(child, [], today);
    const planBefore = planReminders({
      children: [child],
      schedules: new Map([[child.id, scheduleBefore]]),
      settings: { show_child_name_in_notifications: false },
      now: today,
    });
    const opv1RemindersBefore = planBefore.reminders.filter((r) => r.vaccineCodes.includes("OPV_1"));
    expect(opv1RemindersBefore.length).toBeGreaterThan(0);

    // Record OPV_1 as administered
    const scheduleAfter = buildSchedule(
      child,
      [{ vaccine_code: "OPV_1", date_administered: "2023-02-05" }],
      today
    );
    const planAfter = planReminders({
      children: [child],
      schedules: new Map([[child.id, scheduleAfter]]),
      settings: { show_child_name_in_notifications: false },
      now: today,
    });
    const opv1RemindersAfter = planAfter.reminders.filter((r) => r.vaccineCodes.includes("OPV_1"));
    expect(opv1RemindersAfter.length).toBe(0);
  });

  it("includes child name in notification title when settings allow", () => {
    const child = createTestChild({ id: "child-1", first_name: "Amani", date_of_birth: "2023-01-01" });
    const schedule = buildSchedule(child, [], "2023-02-05");

    const planWithName = planReminders({
      children: [child],
      schedules: new Map([[child.id, schedule]]),
      settings: { show_child_name_in_notifications: true },
      now: "2023-02-05",
    });

    expect(planWithName.reminders.length).toBeGreaterThan(0);
    for (const reminder of planWithName.reminders) {
      if (reminder.kind === "keep_alive") {
        expect(reminder.title).not.toContain("Amani");
        expect(reminder.body).toBe(KEEP_ALIVE_BODY);
      } else {
        expect(reminder.title).toContain("Amani");
      }
    }
  });

  it("uses generic notification text by default", () => {
    const child = createTestChild({
      first_name: "SYNTHETIC_Name",
      date_of_birth: "2026-10-13",
    });
    const schedule = buildSchedule(child, [], "2026-10-13");
    const plan = planReminders({
      children: [child],
      schedules: new Map([[child.id, schedule]]),
      settings: { show_child_name_in_notifications: false },
      now: "2026-10-13",
    });

    expect(plan.reminders.length).toBeGreaterThan(0);
    for (const reminder of plan.reminders) {
      expect(reminder.title).not.toContain("SYNTHETIC_Name");
      expect(reminder.body).not.toContain("SYNTHETIC_Name");
      expect(reminder.body).not.toContain("2026-");
      expect(reminder.body).not.toContain("BCG");
    }
  });

  it("adds one generic, stable keep-alive only when the plan is truncated", () => {
    const child = createTestChild({ date_of_birth: "2026-10-13" });
    const schedule = buildSchedule(child, [], "2026-10-13");
    const input = {
      children: [child],
      schedules: new Map([[child.id, schedule]]),
      settings: { show_child_name_in_notifications: true },
      now: "2026-10-13",
      windowDaysOverride: 1,
    };

    const truncated = planReminders(input);
    const keepAlives = truncated.reminders.filter((item) => item.kind === "keep_alive");
    expect(truncated.truncated).toBe(true);
    expect(keepAlives).toHaveLength(1);
    expect(keepAlives[0].id).toBe(KEEP_ALIVE_NOTIFICATION_ID);
    expect(keepAlives[0].body).toBe(KEEP_ALIVE_BODY);
    expect(keepAlives[0].childId).toBe("");
    expect(truncated.reminders.length).toBeLessThanOrEqual(64);

    const samePlan = planReminders(input);
    expect(samePlan.reminders.find((item) => item.kind === "keep_alive")?.id).toBe(
      keepAlives[0].id
    );

    const complete = planReminders({ ...input, windowDaysOverride: 20000 });
    expect(complete.truncated).toBe(false);
    expect(complete.reminders.some((item) => item.kind === "keep_alive")).toBe(false);
  });

  it("reserves a keep-alive slot when the platform cap truncates the plan", () => {
    const children = Array.from({ length: 40 }, (_, index) =>
      createTestChild({ id: `SYNTHETIC-cap-child-${index}`, date_of_birth: "2026-10-13" })
    );
    const schedules = new Map(
      children.map((child) => [child.id, buildSchedule(child, [], "2026-10-13")])
    );
    const result = planReminders({
      children,
      schedules,
      settings: { show_child_name_in_notifications: false },
      now: "2026-10-13",
      platform: "android",
      windowDaysOverride: 180,
    });

    expect(result.truncated).toBe(true);
    expect(result.droppedCount).toBeGreaterThan(0);
    expect(result.reminders.length).toBeLessThanOrEqual(128);
    expect(result.reminders.filter((item) => item.kind === "keep_alive")).toHaveLength(1);
    expect(result.reminders.at(-1)?.id).toBe(KEEP_ALIVE_NOTIFICATION_ID);
  });

  it("uses platform windows/caps and configurable local notify time", () => {
    const child = createTestChild({ date_of_birth: "2026-10-13" });
    const schedule = buildSchedule(child, [], "2026-10-13");
    const shared = {
      children: [child],
      schedules: new Map([[child.id, schedule]]),
      settings: { show_child_name_in_notifications: false },
      now: "2026-10-13",
      notifyTime: { hour: 9, minute: 17 },
    };

    const iosPlan = planReminders({ ...shared, platform: "ios" });
    const androidPlan = planReminders({ ...shared, platform: "android" });
    expect(iosPlan.runwayEndAt).toBe("2026-11-27");
    expect(androidPlan.runwayEndAt).toBe("2027-04-11");
    expect(iosPlan.reminders.every((item) => item.time === "09:17")).toBe(true);
    expect(androidPlan.reminders.length).toBeLessThanOrEqual(128);
  });

  it("does not plan a reminder whose local delivery time has already passed today", () => {
    const child = createTestChild({ date_of_birth: "2026-10-13" });
    const schedule = buildSchedule(child, [], "2026-10-13");
    const plan = planReminders({
      children: [child],
      schedules: new Map([[child.id, schedule]]),
      settings: { show_child_name_in_notifications: false },
      now: "2026-10-13",
      currentTime: { hour: 9, minute: 0 },
    });

    expect(plan.reminders.every((item) => item.targetDate !== "2026-10-13")).toBe(true);
  });
});

