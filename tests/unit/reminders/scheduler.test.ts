import { describe, it, expect, beforeEach } from "vitest";
import { syncReminders, syncAllReminders } from "@/lib/reminders/scheduler";
import type { PlannerOutput } from "@/lib/reminders/planner";
import { InMemoryRemindersRepository } from "@/lib/db/repositories/reminders";
import { createInMemoryDatabase, type Database } from "@/lib/db/repositories";

describe("Reminder Scheduler Integration", () => {
  let remindersRepo: InMemoryRemindersRepository;
  let db: Database;

  beforeEach(() => {
    remindersRepo = new InMemoryRemindersRepository();
    db = createInMemoryDatabase();
  });

  it("persists planned reminders to the repository", async () => {
    const planned: PlannerOutput = {
      truncated: false,
      runwayEndAt: "2026-12-16",
      reminders: [
        {
          id: 101,
          childId: "child-synthetic-1",
          targetDate: "2026-11-01",
          time: "08:00",
          kind: "on_date",
          vaccineCodes: ["opv_0", "bcg"],
          doseNames: ["OPV Birth Dose", "BCG"],
          title: "Mama na Mtoto: Vaccines due",
          body: "Vaccines due today: OPV Birth Dose, BCG",
        },
        {
          id: 102,
          childId: "child-synthetic-1",
          targetDate: "2026-11-15",
          time: "08:00",
          kind: "nudge",
          vaccineCodes: ["penta_1"],
          doseNames: ["Pentavalent 1"],
          title: "Mama na Mtoto: Pentavalent 1 due",
          body: "Pentavalent 1 was due on 2026-11-15. Don't forget!",
          dropped: true, // Dropped should not be saved
        },
      ],
      droppedCount: 1,
    };

    const report = await syncReminders(planned, remindersRepo);

    expect(report.droppedCount).toBe(1);
    expect(report.permissionState).toBe("web");

    const saved = await remindersRepo.findByChildId("child-synthetic-1");
    expect(saved).toHaveLength(1);
    expect(saved[0].notification_id).toBe(101);
    expect(saved[0].reminder_type).toBe("immunization");
    expect(saved[0].target_date).toBe("2026-11-01");
    expect(saved[0].title).toBe("Mama na Mtoto: Vaccines due");
  });

  it("syncs all reminders across children in database with syncAllReminders", async () => {
    // Seed synthetic child born 6 weeks ago
    const dob = "2026-08-01";
    const child = await db.children.create({
      id: "child-test-sched",
      first_name: "SYNTHETIC_Amani",
      last_name: "SYNTHETIC_Juma",
      sex: "female",
      date_of_birth: dob,
      gestational_age_weeks: 40,
      birth_weight_kg: 3.2,
      birth_length_cm: 50,
      birth_head_circumference_cm: 34,
      malaria_vaccine_area: "no",
      yellow_fever_area: "no",
    });

    const report = await syncAllReminders(db);
    expect(report.permissionState).toBe("web");

    const saved = await db.reminders.findByChildId(child.id);
    expect(saved.length).toBeGreaterThan(0);
    expect(saved[0].child_id).toBe(child.id);
  });
});
