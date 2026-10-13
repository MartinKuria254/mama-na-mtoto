import { describe, it, expect } from "vitest";
import { exportFullJsonBackup, exportChildVaccineCalendar } from "@/lib/export/localDataExport";
import { InMemoryDatabase } from "@/lib/db/repositories";
import type { Child } from "@/lib/db/schema";

const SYNTHETIC_CHILD: Child = {
  id: "child-backup-test",
  first_name: "Baraka",
  last_name: "Otieno",
  sex: "male",
  date_of_birth: "2026-02-01",
  gestational_age_weeks: 40,
  birth_weight_kg: 3.5,
  birth_length_cm: 51.0,
  birth_head_circumference_cm: 35.0,
  malaria_vaccine_area: "yes",
  yellow_fever_area: "no",
  created_at: "2026-02-01T00:00:00Z",
  updated_at: "2026-02-01T00:00:00Z",
};

describe("localDataExport — Backup & Calendar Export", () => {
  it("exports full JSON backup with all tables", async () => {
    const db = new InMemoryDatabase();
    await db.children.create(SYNTHETIC_CHILD);
    await db.visits.create({
      id: "v-1",
      child_id: SYNTHETIC_CHILD.id,
      visit_date: "2026-03-01",
      age_in_days: 28,
      length_measured_lying: true,
      bilateral_oedema: false,
    });
    await db.immunizations.create({
      id: "i-1",
      child_id: SYNTHETIC_CHILD.id,
      vaccine_code: "BCG",
      dose_number: 1,
      date_administered: "2026-02-02",
    });
    await db.settings.set("show_child_name_in_notifications", "true");

    const result = await exportFullJsonBackup(db);
    expect(result.success).toBe(true);
    expect(result.message).toContain(".json");
  });

  it("exports ICS calendar reminders for a child", async () => {
    const db = new InMemoryDatabase();
    await db.children.create(SYNTHETIC_CHILD);

    const result = await exportChildVaccineCalendar(SYNTHETIC_CHILD, db, true);
    expect(result.success).toBe(true);
    expect(result.message).toContain(".ics");
  });
});
